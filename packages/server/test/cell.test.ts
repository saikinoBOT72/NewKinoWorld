// 電池の試験。余った電気だけをため、足りないときだけ出す。空になったら、少したまるまで出さない。何台でも足し合わさり、残りは保存に残る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Builds } from '#server/builds.ts'
import { newFire } from '#server/burn.ts'
import { Stores } from '#server/stores.ts'
import { ITEMS } from '#shared/items.ts'
import { TICK, readBuilt, packBuilt, type Me } from '#shared/protocol.ts'
import { FIRST, KINDS } from '#shared/station.ts'
import { man, yard } from './yard.ts'

const LAMP = 'prop_shop_lamps_desk', CELL = 'prop_battery_case', { most } = KINDS.find(k => k.cell)!.cell!, MINUTE = 60 * TICK
// cells = 電池ごとの残り、power = 発電機の残りの燃料 (分)
const world = (cells: number[], lamps: number, power = 0) => {
  const { place } = yard(() => .9), b = new Builds(place, new Stores(place, [], Math.random), Math.random), row = (n: number, kind: string, left: number, lit = false) => ({ id: FIRST + n, kind, i: n * 3, j: 0, turn: 0, y: Math.fround(.9), lit, fire: { ...newFire(), left, melt: kind === CELL && left ? 1 : 0 } })
  const all = [row(0, 'prop_fuel_generator', power * MINUTE, power > 0), ...cells.map((c, n) => row(1 + n, CELL, c)), ...Array.from({ length: lamps }, (_, n) => row(1 + cells.length + n, LAMP, 0))]
  b.load(all, all.slice(1).map((a, n) => [n < 5 ? FIRST : FIRST + 1, a.id]))
  return { b, left: () => b.save().filter(s => s.kind === CELL).map(s => Math.round(s.fire.left * 10) / 10), on: () => b.all.filter(s => KINDS[s.kind]!.id === LAMP && s.lit).length, run: (minutes: number) => { for (let n = Math.round(minutes * MINUTE); n > 0; n--) b.step(n) }, cells: () => b.all.filter(s => KINDS[s.kind]!.id === CELL).map(s => [s.lit, s.sprouts]) }
}

test('余りだけをため、満タンで止まる。灯りの分は減らない', () => {
  const w = world([0], 2, 60)      // 40のうち10を使い、30余る
  w.run(1)
  assert.deepEqual([w.left(), w.on(), w.cells()], [[30], 2, [[true, 10]]])
  w.run(most / 30)
  assert.deepEqual([w.left(), w.on(), w.cells()], [[most], 2, [[false, 100]]])
})
test('発電が止まると、電池が灯りをつけ、空になると消える。4つなら15分', () => {
  const w = world([most], 4)
  w.run(14.9)
  assert.deepEqual([w.on(), w.cells()], [4, [[true, 5]]])
  w.run(.2)
  assert.deepEqual([w.left(), w.on(), w.cells()], [[0], 0, [[false, 0]]])
})
test('2台は、出す強さも量も足し合わさる。電池どうしは、ためあわない', () => {
  assert.deepEqual([[100], [100, 60]].map(cells => { const w = world(cells, 10); w.run(1); return [w.on(), w.left()] }), [[8, [60]], [10, [75, 35]]])
  const idle = world([100, 0], 0)
  idle.run(1)
  assert.deepEqual([idle.left(), idle.cells().map(c => c[0])], [[100, 0], [false, false]])
})
test('空のあとは、1割たまるまで出さず、点いたり消えたりしない', () => {
  const w = world([0], 9, 60)      // 40で8つ。余り0
  w.run(.5)
  assert.deepEqual([w.on(), w.left()], [8, [0]])
  const v = world([0], 0, 60), was = most * .1 / 40
  v.run(was - .1)
  assert.equal(v.b.all[1]!.level, 0)
  v.run(.2)
  assert.equal(v.b.all[1]!.level, 1)
})
test('残りは保存と通信に残る。ハンマーで外せる', () => {
  const w = world([most / 2], 4), me = { ...man(2, .9, 1.9), who: 1 } as unknown as Me & { who: number }
  w.run(1)
  const again = world([], 0).b
  again.load(JSON.parse(JSON.stringify(w.b.save())), w.b.wires.all)
  again.step(1)
  assert.deepEqual(again.all.map(s => [s.lit, s.sprouts, s.level]), w.b.all.map(s => [s.lit, s.sprouts, s.level]))
  assert.equal(readBuilt(packBuilt(true, w.b.all)).list[1]!.sprouts, 45)
  assert.equal(w.b.raze(FIRST + 1, me), ITEMS.findIndex(i => i.id === CELL))
  w.run(.01)
  assert.equal(w.on(), 0)
})
