// 太陽の発電板の試験。昼だけ、日の高さに合わせて電気を出し、上に何かあれば止まる。燃料の発電機と足し合わさる。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Builds } from '#server/builds.ts'
import { newFire } from '#server/burn.ts'
import { Stores } from '#server/stores.ts'
import { BRIGHT, DAY, FIRST as DAWN, NIGHT, bright } from '#shared/day.ts'
import { ITEMS } from '#shared/items.ts'
import { TICK, type Me } from '#shared/protocol.ts'
import { FIRST, KINDS, giveOf, stationOf } from '#shared/station.ts'
import { man, yard } from './yard.ts'

const at = (way: number) => Math.ceil((way * DAY - DAWN + DAY + NIGHT) / TICK) * TICK      // 日の出から日の入りまでの way の刻み
const row = (id: number, kind: string, i: number, lit = false) => ({ id, kind, i, j: 0, turn: 0, y: Math.fround(.9), lit, fire: { ...newFire(), left: 9999 } })
const world = (home = yard(() => .9), lamps = 5) => {
  const b = new Builds(home.place, new Stores(home.place, [], Math.random), Math.random), all = Array.from({ length: lamps }, (_, n) => row(FIRST + 1 + n, 'prop_shop_lamps_desk', 8 + n * 3))
  b.load([row(FIRST, 'prop_solar_panel', 0), ...all], all.map(l => [FIRST, l.id]))
  return { b, on: (tick: number) => { b.step(tick); return [giveOf(stationOf(b.all[0]!)), b.all.slice(1).filter(l => l.lit).length] } }
}

test('日の強さは、夜は0、朝から上がって昼に最大、夕方に下がる', () => {
  const all = [.02, .08, .12, .2, .5, .8, .88, .92, .98].map(w => bright(at(w)))
  assert.deepEqual(all, [0, 1, 2, 3, BRIGHT, 3, 2, 1, 0])
  assert.equal(bright(at(1) + NIGHT / 2), 0)
})
test('昼は灯り4つ、朝は少なく、夜は0。読みこんだ直後も、すぐに出る', () => {
  const { b, on } = world()
  assert.deepEqual([on(at(.5)), on(at(.12)), on(at(1) + NIGHT / 2)], [[20, 4], [10, 2], [0, 0]])
  on(at(.5))
  const { place } = yard(() => .9), again = new Builds(place, new Stores(place, [], Math.random), Math.random)
  again.load(JSON.parse(JSON.stringify(b.save())), b.wires.all)
  again.step(at(.5) + 1)
  assert.deepEqual(again.all.map(s => s.lit), b.all.map(s => s.lit))
})
test('上に床があると止まる。手では止められず、ハンマーで外せる', () => {
  const home = yard(() => .9), { b, on } = world(home), me = { ...man(.75, .9, 2.4), who: 1 } as unknown as Me & { who: number }
  b.light(FIRST, me)
  assert.deepEqual(on(at(.5)), [20, 4])
  home.place.boxes.add({ low: [0, 3.9, 0], high: [3, 4, 3] })
  assert.deepEqual(on(at(.5) + TICK), [0, 0], '屋根の下')
  assert.equal(b.raze(FIRST, me), ITEMS.findIndex(i => i.id === 'prop_solar_panel'))
  assert.deepEqual([b.all.length, b.wires.all, KINDS.find(k => k.sun)!.sun!.give], [5, [], 20])
})
