// 解体機の試験。作った材料の半分が、出る所へ戻る。端数はたまり、作り方の無い物は残り、つまると止まる。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newFire } from '#server/burn.ts'
import { crush } from '#server/crush.ts'
import { RECIPES } from '#shared/craft.ts'
import { ALL, ITEMS, STATION_OF, have, make, type Slot } from '#shared/items.ts'
import { TICK } from '#shared/protocol.ts'
import { KINDS, spotFor } from '#shared/station.ts'
import { roomOf } from '#shared/store.ts'
import { fold, start, yard } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), KIND = STATION_OF[no('prop_recycler')]!, SET = KINDS[KIND]!.crush!, ROOM = roomOf('prop_recycler'), ONCE = SET.time * TICK
const box = (...all: Slot[]) => Array.from({ length: ROOM }, (_, n) => all[n] ?? null)
// 止まるまで動かし、動いた刻みを返す
function run(slots: Slot[], f = newFire(), most = 1e5) { let n = 0; while (n < most && crush(f, slots, SET).lit) n++; return n }

test('作れる物は、どれも材料の半分になる。もう砕けない', () => {
  assert.ok(SET.into < ROOM && ITEMS.every(i => i.stack * SET.part < i.stack || i.stack === 1))
  for (const r of RECIPES) {
    const { id, stack } = ITEMS[r.item]!, count = Math.floor(stack / r.count / 2) * 2 * r.count || 1, slots = box({ ...make(id, count), load: 0 })
    run(slots)
    assert.deepEqual(slots.slice(0, SET.into).filter(s => s), [], id)
    for (const n of r.needs) assert.equal(have(slots, n.item), Math.floor(n.count * count / r.count * SET.back + .001), id)
  }
})

test('銃の弾は全部戻る。作り方の無い物は残る。端数は、次の分に足す', () => {
  const gun = make('gun_semi_rifle'), slots = box(make('food_can', 2), gun), f = newFire()
  assert.equal(run(slots, f), ONCE)
  assert.deepEqual([slots[0]!.count, have(slots, no('iron')), have(slots, no('good_iron')), have(slots, no('rifle_ammo'))], [2, 200, 5, gun.load])
  const one = box(make('shell', 1)), g = newFire()
  run(one, g)
  assert.deepEqual([have(one, no('iron')), g.rest], [1, { iron: .25, gunpowder: .5 }])
  one[0] = make('shell', 3); run(one, g)
  assert.deepEqual([have(one, no('iron')), have(one, no('gunpowder'))], [5, 10])
})

test('出る所がいっぱいなら、何も減らさずに止まり、空けると続く', () => {
  const slots = box(make('prop_recycler')), f = newFire()
  for (let n = SET.into; n < ROOM; n++) slots[n] = make('stone', 1000)
  slots[ROOM - 1] = make('iron', 800)
  const was = structuredClone(slots)
  run(slots, f)
  assert.deepEqual([slots, f.rest], [was, undefined])
  slots[SET.into] = null
  run(slots, f)
  assert.deepEqual([slots[0], have(slots, no('iron')), have(slots, no('scrap'))], [null, 1000, 25])
})

test('置いて、入れて動かすと、半分が出て、終わると止まる。空では動かない。途中の様子は保存に残る', () => {
  const { world, all, wait } = start(1, 0, ['prop_recycler', 'gun_semi_rifle']), s = all[0], man = world.people[0]!
  s!.build(0, spotFor(KIND, s!.me!, 0, yard().place)); wait()
  const { id } = world.builds[0]!
  s!.open(id); wait()
  assert.equal(s!.store.length, ROOM)
  s!.light(id); wait()
  assert.equal(world.builds[0]!.lit, false, '空')
  s!.move(1, ALL, 1); wait(); s!.light(id); wait(30)
  assert.ok(world.builds[0]!.lit)
  const text = world.save().get('builds')!
  assert.ok(/"melt":[1-9]/.test(text) && text.includes('prop_recycler'))
  fold(world, s!, id, wait)
  assert.equal(world.builds.length, 1, '中身があると、片付かない')
  wait(ONCE)
  assert.deepEqual([world.builds[0]!.lit, have(s!.store, no('iron')), man.hands.belt[1]], [false, 200, null])
})
