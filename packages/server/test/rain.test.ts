// 雨: 屋根の無いおけは10倍の速さでたまり、畑の土もぬれる。屋根の下は、いつもと同じ。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Boxes } from '#shared/boxes.ts'
import { FIRST } from '#shared/station.ts'
import { sky } from '#shared/sky.ts'
import { TICK } from '#shared/protocol.ts'
import { newFire } from '#server/burn.ts'
import { World } from '#server/world.ts'

test('雨の1分で、おけは約8、畑は20たまる。屋根の下のおけは約1で、畑はぬれない', () => {
  let rain = 0
  while (sky(rain).rain < 1 || sky(rain + 60 * TICK).rain < 1) rain += TICK
  const one = (kind: string, n: number) => ({ id: FIRST + n, kind, i: n * 8, j: 0, turn: 0, y: 1, lit: false, fire: newFire(), hp: 50, known: [] })
  const wets = (roof: boolean) => {
    const boxes = new Boxes()
    if (roof) boxes.add({ low: [-9, 4, -9], high: [9, 4.2, 9] })
    const w = new World({ height: () => 1, boxes }, [0, 0])
    w.load(w.save().set('tick', String(rain)).set('builds', JSON.stringify([one('prop_rain_catch', 0), one('prop_raised_planter', 1)])))
    for (let n = 0; n < 60 * TICK; n++) w.step()
    return JSON.parse(w.save().get('builds')!).map((b: { wet?: number }) => Math.round((b.wet ?? 0) * 10) / 10)
  }
  assert.deepEqual([wets(false), wets(true)], [[8.3, 20], [.8, 0]])
})
