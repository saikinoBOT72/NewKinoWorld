// 電気の炉の試験。電気が来ている間だけ、薪なしで鉱石を溶かし、炭は出ない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Builds } from '#server/builds.ts'
import { newFire } from '#server/burn.ts'
import { Stores } from '#server/stores.ts'
import { ITEMS, make } from '#shared/items.ts'
import { TICK, type Me } from '#shared/protocol.ts'
import { FIRST } from '#shared/station.ts'
import { man, yard } from './yard.ts'

test('電気が来ている間だけ、0.8秒に1つ溶かす。手では付かず、発電機1台で2つまで動く', () => {
  const { place } = yard(() => .9), stores = new Stores(place, [], Math.random), b = new Builds(place, stores, Math.random), row = (id: number, kind: string, i: number) => ({ id, kind, i, j: 0, turn: 0, y: Math.fround(.9), lit: false, fire: { ...newFire(), left: 99999 } })
  const kinds = ['prop_fuel_generator', ...Array(3).fill('prop_electric_furnace')], ids = kinds.map((_, n) => FIRST + n)
  b.load(kinds.map((k, n) => row(ids[n]!, k, n * 8)), ids.slice(1).map(id => [FIRST, id]))
  const slots = stores.slotsOf(ids[1]!)!, count = (id: string) => slots.reduce((n, s) => n + (s && ITEMS[s.item]!.id === id ? s.count : 0), 0)
  slots[0] = make('iron_ore', 100)
  let tick = 0
  const run = (s: number) => { for (let n = 0; n < s * TICK; n++) b.step(++tick) }, by = (x: number) => ({ ...man(x, .9, 2.4), who: 1 }) as unknown as Me, lit = () => b.all.slice(1).map(s => s.lit)
  b.light(ids[1]!, by(2.75))
  run(8)
  assert.deepEqual([count('iron'), lit()], [0, [false, false, false]], '電気なし')
  b.light(FIRST, by(.75))
  run(8.1)
  assert.deepEqual([count('iron'), count('iron_ore'), count('charcoal'), lit()], [10, 90, 0, [true, true, false]])
  b.light(FIRST, by(.75))
  run(8)
  assert.deepEqual([count('iron'), lit()], [10, [false, false, false]], '止まった')
})
