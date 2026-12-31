// 石油のくみ上げ機の試験。燃料1つが2分もち、使い終わると原油が1つ出る。60でいっぱい。地面にだけ置け、空ならハンマーで外せる。首は、棒が井戸元から抜けない幅で上下する。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newFire } from '#server/burn.ts'
import { rig } from '#server/rig.ts'
import { swing } from '#shared/jack.ts'
import { ALL, ITEMS, STATION_OF, make, type Slot } from '#shared/items.ts'
import { TICK } from '#shared/protocol.ts'
import { FIRST, KINDS, plan, spotFor } from '#shared/station.ts'
import { fold, man, start, yard } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), JACK = no('building_pump_jack'), KIND = STATION_OF[JACK]!, { power, well } = KINDS[KIND]!, ONE = power!.time * TICK
const run = (slots: Slot[], most = 1e6) => { const f = newFire(); let n = 0; while (n < most && rig(f, slots, power!, well!).lit) n++; return n }

test('燃料1つで2分動き、原油が1つ出る。いっぱいなら、燃料を使わずに止まる', () => {
  const slots: Slot[] = [make('fuel', 3), null]
  assert.deepEqual([run(slots, ONE - 1), slots[1]], [ONE - 1, null], '使い終わるまでは出ない')
  const two: Slot[] = [make('fuel', 2), null]
  assert.deepEqual([run(two), two[0], two[1]?.item, two[1]?.count], [ONE * 2, null, no('crude_oil'), 2])
  const full: Slot[] = [make('fuel', 5), make('crude_oil', well!.most - 1)]
  assert.deepEqual([run(full), full[0]?.count, full[1]?.count], [ONE, 4, well!.most])
})
test('置いて燃料を入れると動き、原油を取り出せる。原油のマスには何も入らず、空のときだけ外せる', () => {
  const { world, all, wait } = start(1, 0, ['building_pump_jack', 'fuel', 'wood']), s = all[0]!, belt = world.people[0]!.hands.belt, inside = () => s.store.map(x => x && [ITEMS[x.item]!.id, x.count])
  belt[1]!.count = 2
  s.build(0, spotFor(KIND, s.me!, 0, yard().place)); wait()
  s.open(FIRST); wait()
  s.move(2, ALL, 1); wait()
  assert.deepEqual([inside(), belt[2]!.item], [[null, null], no('wood')])
  s.move(1, ALL + 1, 1); wait()
  assert.deepEqual(inside(), [null, null], '燃料も、原油のマスには入らない')
  s.move(1, ALL, 2); wait(); s.light(FIRST); wait(TICK * 2)
  assert.deepEqual([world.builds[0]!.lit, world.builds[0]!.level, inside()], [true, 1, [['fuel', 1], null]])
  fold(world, s, FIRST, wait)
  assert.equal(world.builds.length, 1, '中身があると外れない')
  wait(ONE * 2)
  assert.deepEqual([world.builds[0]!.lit, inside()], [false, [null, ['crude_oil', 2]]])
  s.move(ALL + 1, 3, 2); wait(TICK * 2)
  const { bag, hands } = world.people[0]!
  assert.deepEqual([[...bag, ...hands.belt].find(x => x?.item === no('crude_oil'))?.count, world.builds[0]!.level], [2, 0])
  fold(world, s, FIRST, wait)
  assert.equal(world.builds.filter(b => !b.gone).length, 0)
})
test('地面にだけ置け、床にも土台の上にも置けない', () => {
  const { place } = yard(() => .9), at = { i: 0, j: 0, turn: 0 }, me = man(1.5, .9, 9)
  assert.ok(plan(KIND, at, me, [], place).ok)
  const { place: base, put } = yard(() => .9)
  assert.ok(put('base', { i: 0, h: 2, j: 0, turn: 0 }))
  assert.ok(!plan(KIND, at, me, [], base).ok)
})
test('首は、上へ0.98m、下へ1.25mより小さく動き、急に飛ばない', () => {
  const at = (t: number) => swing([2.35, 1.62], [-.05, 4.95], [2.45, 4.89], 3.16, t).lift, all = Array.from({ length: 721 }, (_, n) => at(n * Math.PI / 360))
  assert.ok(Math.abs(all[0]!) < 1e-9 && Math.abs(all[720]!) < 1e-9)
  assert.ok(Math.max(...all) > .5 && Math.max(...all) < .98 && Math.min(...all) < -1 && Math.min(...all) > -1.25, `${Math.min(...all)} ${Math.max(...all)}`)
  // 上がりすぎると棒が井戸元から抜け、下がりすぎると黄色い金具が当たる
  assert.ok(all.every((v, n) => !n || Math.abs(v - all[n - 1]!) < .02))
})
