// 研究台の試験。拾った物と部品で調べると、作り方を覚える。覚えるまでは作れない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import loot from '#content/loot.json' with { type: 'json' }
import { RECIPES, taskOf } from '#shared/craft.ts'
import { ITEMS, STATION_OF, have, make, type Slot } from '#shared/items.ts'
import { TICK } from '#shared/protocol.ts'
import { spotFor } from '#shared/station.ts'
import { start, yard } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), recipe = (id: string) => RECIPES.findIndex(r => r.item === no(id)), GUN = recipe('gun_semi_rifle'), COST = RECIPES[GUN]!.learn!

// 作業台2と研究台の前に立つ人
function desk(bag: Slot[]) {
  const { world, all, wait } = start(1, 0, ['prop_research_table', 'prop_workbench_2']), s = all[0]!, man = world.people[0]!
  const at = (from: number, yaw: number) => { wait(15, { yaw }); s.build(from, spotFor(STATION_OF[s.slots[from]!.item]!, s.me!, 0, yard().place)); wait(15, { yaw }) }
  at(0, 0); at(1, Math.PI)
  assert.equal(world.builds.length, 2)
  man.bag = man.bag.map((_, n) => bag[n] ?? null)
  man.told = false
  wait()
  return { world, s, man, wait, count: (id: string) => have([...man.hands.belt, ...man.bag], no(id)) }
}

test('調べる物は、漁って拾える', () => {
  const found = new Set(Object.values(loot.kinds).flatMap(k => k.list.map(l => l.item)))
  for (const r of RECIPES) if (r.learn) assert.ok(found.has(ITEMS[r.item]!.id), ITEMS[r.item]!.id)
  assert.ok(RECIPES.some(r => r.learn))
})

test('覚えるまで作れない。現物と部品を使って調べると作れ、銃の弾は戻る。同じ物は2度調べない', () => {
  const { s, man, wait, count } = desk([make('gun_semi_rifle'), make('scrap', COST * 2 + 5), make('wood', 50), make('iron', 400), make('good_iron', 10), make('gun_semi_rifle')]), load = make('gun_semi_rifle').load
  s.craft(GUN, 1); wait()
  assert.equal(s.works.length, 0, '覚えていない')
  s.learn(recipe('arrow')); s.learn(recipe('shell')); s.learn(200); wait()
  assert.equal(s.works.length, 0, '始めから知っている、持っていない、でたらめ')
  s.learn(GUN); s.learn(GUN); wait()
  assert.deepEqual([s.works.map(w => [w.recipe, w.left, w.learn]), count('gun_semi_rifle'), count('scrap'), count('rifle_ammo')], [[[GUN, 1, true]], 1, COST + 5, load])
  wait(TICK * taskOf({ recipe: GUN, learn: true })!.time)
  assert.deepEqual([[...s.known], s.works.length, count('gun_semi_rifle')], [[GUN], 0, 1])
  assert.ok(s.gots.some(g => g.item === no('gun_semi_rifle') && !g.count), '覚えた合図')
  s.learn(GUN); wait()
  assert.equal(count('scrap'), COST + 5)
  s.craft(GUN, 1); wait(TICK * RECIPES[GUN]!.time + 20)
  assert.deepEqual([count('gun_semi_rifle'), count('iron')], [2, 0])
  assert.equal(man.works.all.length, 0)
})

test('途中でやめると、現物と部品が戻る。部品が足りないか、研究台が遠いと始まらない', () => {
  const { s, man, wait, count } = desk([make('gun_semi_rifle'), make('scrap', COST)])
  s.learn(GUN); wait(); s.stop(s.works[0]!.id); wait(TICK * 12)
  assert.deepEqual([count('gun_semi_rifle'), count('scrap'), s.known.size], [1, COST, 0])
  man.x += 20; wait(); s.learn(GUN); wait()
  assert.equal(s.works.length, 0, '遠い')
  man.x -= 20; man.bag = man.bag.map(x => x?.item === no('scrap') ? { ...x, count: COST - 1 } : x); man.told = false; wait(); s.learn(GUN); wait()
  assert.equal(s.works.length, 0, '足りない')
})

test('覚えた物と調べている途中の物は、保存しても、倒れても残る。前の保存には何も無い', () => {
  const { man } = desk([make('shell', 1), make('scrap', 1000)]), { works } = man
  works.known.add(GUN)
  assert.ok(works.add([make('shell', 1), make('scrap', 1000)], recipe('shell'), 1, true))
  const kept = JSON.parse(JSON.stringify(works.save()))
  works.known.clear(); works.all = []
  works.load(kept)
  assert.deepEqual([[...works.known], works.all.map(w => [w.recipe, w.learn])], [[GUN], [[recipe('shell'), true]]])
  works.load({ wait: 0, all: [] })
  assert.equal(works.known.size, 0)
  const w = start(1), p = w.world.people[0]!
  p.works.known.add(GUN); p.hp = 0
  w.wait(TICK * 4); w.all[0]!.wake(0); w.wait(TICK)
  assert.deepEqual([p.hp > 0, [...p.works.known]], [true, [GUN]])
})
