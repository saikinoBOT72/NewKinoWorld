// 維持費の試験。広さで変わる割合、毎日引く、切れるか管理箱が無いと朽ちる、登録した人だけが開ける、壊すと中身が散らばる。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import table from '#content/pieces.json' with { type: 'json' }
import { make } from '#shared/items.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { FIRST } from '#shared/station.ts'
import { DAY, billOf, lasts } from '#shared/upkeep.ts'
import type { World } from '#server/world.ts'
import type { Session } from '../../client/src/session.ts'
import { K, cell, start } from './yard.ts'

const WOOD = make('wood').item, ON = { i: -1, j: -7, turn: 0 }, near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} と ${b}`)
// 1秒ごとの仕事だけを進める
const pass = (world: World, seconds: number) => { for (; seconds > 0; seconds--) { world.tick += TICK - 1 - world.tick % TICK; world.step() } }
// みんな出て、世界だけが残る。通信をためない
const empty = ({ world, all, clock }: ReturnType<typeof start>) => { all.forEach(s => s.leave()); clock.advance(1000); assert.equal(world.people.length, 0); return world }
const box = (world: World) => world.stores.find(s => s.at.id === FIRST)!
const house = (people = 1) => {
  const w = start(people, 900, ['tool_framing_hammer', 'prop_base_cabinet']), a = w.all[0]!
  a.raise(K('base'), cell(-1, 1, -4)); w.wait(); a.build(1, ON); w.wait()
  assert.equal(w.world.builds.length, 1)
  return w
}

test('1日の材料は、枚数が増えるほど割合が上がり、段階の材料で数える', () => {
  const walls = (count: number, grade: number) => billOf(Array.from({ length: count }, () => ({ kind: K('wall'), grade })))
  near(walls(10, 1).get(WOOD)!, 100)
  near(walls(25, 1).get(WOOD)!, 100 * (15 * .1 + 10 * .15))
  near(walls(200, 2).get(make('stone').item)!, 160 * (1.5 + 35 * .15 + 125 * .2 + 25 * .33))
  const bill = new Map([...walls(10, 1), ...walls(10, 3)])
  near(lasts(bill, [make('wood', 200), make('iron', 50)]), DAY / 2)
  assert.deepEqual([lasts(bill, [make('wood', 200)]), lasts(new Map(), []), lasts(billOf([]), [])], [0, Infinity, Infinity])
})

test('管理箱の材料から毎日引き、切れると朽ちるが、HP1で止まる。余りは保存に残る', () => {
  const world = empty(house()), hp = () => world.pieces[0]?.hp, twig = table.grades[0]!
  box(world).slots[0] = make('wood', 10)
  pass(world, DAY)
  assert.deepEqual([box(world).slots[0]?.count, hp()], [8, twig.hp], '20の1割を、1日で')
  const { rest } = JSON.parse(world.save().get('builds')!)[0]
  assert.ok(rest.wood >= 0 && rest.wood < 1)
  box(world).slots[0] = null
  pass(world, twig.rot * 3600 / 2)
  assert.ok(hp()! < twig.hp * .7 && hp()! > twig.hp * .2, `${hp()}`)
  box(world).slots[0] = make('wood', 10); pass(world, 60)
  const left = hp(); pass(world, 3600)
  assert.equal(hp(), left, '足すと止まる')
  box(world).slots[0] = null; pass(world, DAY / 2 + twig.rot * 3600)
  assert.deepEqual([world.pieces.length, hp(), world.builds.length], [1, 1, 1], '管理箱が空でも、残る')
})

test('管理箱が無いと朽ちる。足りない材料の部品だけが朽ちる', () => {
  const w1 = start(1), { world, all, wait } = w1, rot = table.grades[0]!.rot * 3600
  all[0]!.raise(K('base'), cell(-1, 1, -4)); wait(); empty(w1)
  pass(world, rot * .8); assert.equal(world.pieces.length, 1)
  pass(world, rot * .3); assert.equal(world.pieces.length, 0)
  const w = house(), rows = w.world.save(), [one] = JSON.parse(rows.get('pieces')!), next = empty(start(1))
  next.load(rows.set('pieces', JSON.stringify([one, [2, 'base', 'stone', 2, 1, -4, 0, 500, 0, null]])))
  box(next).slots[0] = make('wood', 50)
  pass(next, 3600)
  const [wood, stone] = next.pieces
  assert.ok(wood!.hp === 10 && stone!.hp < 500 && stone!.hp > 450, `${wood!.hp} ${stone!.hp}`)
})

test('登録した人だけが開ける。全員の登録を消すと閉じる。壊すと中身が散らばる', () => {
  const { world, all, wait } = house(2), [a, b] = all as [Session, Session], [me, you] = world.people, open = () => all.map(s => s.store.length)
  Object.assign(you!, { x: 1.2, z: 0 }); wait()
  a.open(FIRST); b.open(FIRST); wait()
  assert.deepEqual(open(), [12, 0])
  b.enlist(FIRST); wait(); b.open(FIRST); wait()
  assert.deepEqual(open(), [12, 12])
  box(world).slots[0] = make('wood', 500); box(world).slots[5] = make('stone', 40)
  b.enlist(FIRST, true); wait()
  assert.deepEqual(open(), [0, 0])
  Object.assign(you!, { x: 9 }); me!.hands.belt[0] = make('tool_metal_axe'); me!.told = false
  for (let n = 0; world.builds.length && n < 15000; n += 30) wait(30, { buttons: BUTTON.fire, pitch: -.3 })
  assert.deepEqual(world.loose.map(l => [l.item, l.count]).sort(), [[WOOD, 499], [make('stone').item, 40]].sort(), '1つは、維持費に引かれた')
  assert.ok(world.loose.every(l => Math.abs(l.y - 1) < .1 && Math.hypot(l.x, l.z + 1.5) < 1), JSON.stringify(world.loose))
})
