// 風車の試験。昼も夜も、風の強さに合わせて電気を出し、羽根の回る所か上に何かあれば止まる。地面か土台の上にだけ置ける。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Builds } from '#server/builds.ts'
import { newFire } from '#server/burn.ts'
import { Stores } from '#server/stores.ts'
import { ITEMS } from '#shared/items.ts'
import { TICK, type Me } from '#shared/protocol.ts'
import { sky } from '#shared/sky.ts'
import { FIRST, KINDS, giveOf, plan, stationOf } from '#shared/station.ts'
import { GALE, blow } from '#shared/wind.ts'
import { man, yard } from './yard.ts'

const MILL = KINDS.findIndex(k => k.wind), all = Array.from({ length: 20000 }, (_, n) => n * 5 * TICK)
const find = (ok: (tick: number) => boolean) => all.find(ok)!
const world = (home = yard(() => .9)) => {
  const b = new Builds(home.place, new Stores(home.place, [], Math.random), Math.random)
  b.load([{ id: FIRST, kind: 'prop_wind_turbine', i: 0, j: 0, turn: 0, y: Math.fround(.9), lit: false, fire: newFire() }])
  return { b, on: (tick: number) => { b.step(tick); return giveOf(stationOf(b.all[0]!)) } }
}

test('風は、晴れの間は2〜4段でゆれ、雨の盛りは6、砂ぼこりの盛りは8。向きは急に変わらない', () => {
  const clear = new Set<number>()
  let was = blow(0), most = 0
  for (const t of all) {
    const now = blow(t), { rain, dust } = sky(t)
    if (!rain && !dust) clear.add(now.force)
    if (rain === 1) assert.equal(now.force, 6)
    if (dust === 1) assert.equal(now.force, GALE)
    most = Math.max(most, Math.abs(now.way - was.way))
    was = now
  }
  assert.deepEqual([...clear].sort(), [2, 3, 4])
  assert.ok(most < .1, `5秒で ${most}`)
})
test('電気は、晴れで10〜20、雨で30、砂ぼこりで40', () => {
  const { on } = world()
  assert.deepEqual([on(find(t => blow(t).force === 2)), on(find(t => blow(t).force === 4 && !sky(t).rain && !sky(t).dust)), on(find(t => sky(t).rain === 1)), on(find(t => sky(t).dust === 1))], [10, 20, 30, 40])
})
test('羽根の回る所に壁があるか、上に床があると止まる。低い物は、じゃまにならない。ハンマーで外せる', () => {
  const home = yard(() => .9), { b, on } = world(home), { boxes } = home.place, side = (low: number, high: number) => ({ low: [2.3, low, 0] as [number, number, number], high: [2.5, high, 2] as [number, number, number] })
  boxes.add(side(.9, 5.9))
  assert.ok(on(0) > 0, '羽根より低い壁')
  const tall = side(5.9, 8.9), roof = { low: [0, 12, 0] as [number, number, number], high: [3, 12.2, 3] as [number, number, number] }
  boxes.add(tall)
  assert.equal(on(TICK), 0, '羽根の高さの壁')
  boxes.drop(tall)
  assert.ok(on(TICK * 2) > 0)
  boxes.add(roof)
  assert.equal(on(TICK * 3), 0, '上の床')
  const me = { ...man(1, .9, 3), who: 1 } as unknown as Me & { who: number }
  assert.equal(b.raze(FIRST, me), ITEMS.findIndex(i => i.id === 'prop_wind_turbine'))
})
test('地面には置けて、床の上には置けない', () => {
  const { place } = yard(() => .9), at = { i: 0, j: 0, turn: 0 }, me = man(1, .9, 3)
  assert.ok(plan(MILL, at, me, [], place).ok)
  place.boxes.add({ low: [-1, 1, -1], high: [3, 1.2, 2.2] })
  assert.ok(!plan(MILL, at, me, [], place).ok)
})
