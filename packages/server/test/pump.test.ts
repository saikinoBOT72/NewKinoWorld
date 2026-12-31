// 電気の水くみの試験。地面か土台の上にだけ置け、電気が来ている間だけ真水がたまり、雨は入らない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Builds } from '#server/builds.ts'
import { newFire } from '#server/burn.ts'
import { Stores } from '#server/stores.ts'
import { ITEMS, STATION_OF, make } from '#shared/items.ts'
import { TICK, type Me } from '#shared/protocol.ts'
import { sky } from '#shared/sky.ts'
import { FIRST, KINDS, plan, spotFor } from '#shared/station.ts'
import { cell, man, yard } from './yard.ts'

const KIND = STATION_OF[ITEMS.findIndex(i => i.id === 'prop_water_tank')]!, TUB = KINDS[KIND]!.tub!
const fits = (me: ReturnType<typeof man>, { place }: ReturnType<typeof yard>) => plan(KIND, spotFor(KIND, me, 0, place), me, [], place).ok

test('地面と土台の上には置け、2階の床には置けない', () => {
  const home = yard(() => .9), { put } = home
  for (const i of [0, 3]) for (const j of [0, 3]) assert.ok(put('base', cell(i, 1, j)))
  assert.deepEqual([fits(man(20, .9, 20), home), fits(man(1.5, 1, 2.9), home)], [true, true])
  for (const i of [0, 3]) for (const j of [0, 3]) for (const turn of [0, 1]) put('wall', cell(i, 2, j, turn))
  const floors = [0, 3].flatMap(i => [0, 3].map(j => [8, 7, 9].some(h => put('floor', cell(i, h, j)))))
  assert.ok(floors.every(Boolean), `${floors}`)
  const top = home.place.boxes.floor(1.5, 1.5, .1, 9)
  assert.ok(top > 3 && !fits(man(1.5, top, 2.9), home), `${top}`)
})
test('電気が来ている間だけ、1分に10たまる。止まると、たまった水は残り、水筒にくめる。雨は入らない', () => {
  const { place } = yard(() => .9), b = new Builds(place, new Stores(place, [], Math.random), Math.random), row = (id: number, kind: string, i: number) => ({ id, kind, i, j: 0, turn: 0, y: Math.fround(.9), lit: false, fire: { ...newFire(), left: 99999 } })
  b.load([row(FIRST, 'prop_fuel_generator', 0), row(FIRST + 1, 'prop_water_tank', 8)], [[FIRST, FIRST + 1]])
  let tick = 0
  while (sky(tick).rain < 1 || sky(tick + 150 * TICK).rain < 1) tick += TICK
  const run = (s: number) => { for (let n = 0; n < s * TICK; n++) b.step(++tick); return Math.round((b.save()[1]!.wet ?? 0) * 10) / 10 }, me = { ...man(2.75, .9, 2.4), hands: { belt: [{ ...make('water_canteen'), load: 0 }], slot: 1 } } as unknown as Me
  assert.deepEqual([run(60), b.all[1]!.lit], [0, false], '電気なし')
  b.light(FIRST, { ...man(.75, .9, 2.4), who: 1 } as unknown as Me)
  assert.deepEqual([Math.round(run(61)), b.all[1]!.lit], [TUB.hour / 60, true])
  b.light(FIRST, { ...man(.75, .9, 2.4), who: 1 } as unknown as Me)
  const kept = run(1)
  assert.deepEqual([run(20), b.all[1]!.lit], [kept, false], '止まった')
  b.light(FIRST + 1, me)
  assert.equal(me.hands.belt[0]!.load, Math.floor(kept))
})
