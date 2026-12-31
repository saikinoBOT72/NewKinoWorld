// 電気の扉開けの試験。戸口の上にだけ付き、電気が来ると扉を開け、止まると閉める。人に当たるなら待つ。腕の先は、いつも扉の上にある。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Builds } from '#server/builds.ts'
import { newFire } from '#server/burn.ts'
import { Houses } from '#server/houses.ts'
import { Stores } from '#server/stores.ts'
import { SWING } from '#shared/door.ts'
import { ITEMS, STATION_OF } from '#shared/items.ts'
import { doorOf, limbs } from '#shared/opener.ts'
import type { Me } from '#shared/protocol.ts'
import { FIRST, KINDS, plan, spotFor, stationOf } from '#shared/station.ts'
import { K, cell, man, yard } from './yard.ts'

const ITEM = ITEMS.findIndex(i => i.id === 'prop_door_opener'), KIND = STATION_OF[ITEM]!
function home(turn = 0) {
  const all = yard(() => .9), { frame, put } = all
  for (const n of [-3, 0, 3]) put('base', cell(n, 1, 0))
  assert.ok(put('doorway', cell(0, 2, 0)) && put('wall', cell(-3, 2, 0)))
  const door = (way = turn) => assert.ok(put('door', cell(0, 2, 0, way)))
  door()
  return { ...all, door, leaf: () => frame.all.find(p => p.kind === K('door'))! }
}
const front = { ...man(.75, 1, 1.6), who: 1 } as Me & { who: number }, back = { ...front, z: -1.6, yaw: Math.PI }
const place1 = (me: Me, place: ReturnType<typeof yard>['place']) => plan(KIND, spotFor(KIND, me, 0, place), me, [], place)

test('見ている扉か戸口の上の、自分の側に付く。ただの壁には付かず、扉を外しても残り、戸口が無くなると壊れる', () => {
  const { place, frame, leaf } = home(), [a, b] = [front, back].map(me => place1(me, place)), up = place1({ ...front, pitch: .6 }, place)
  assert.deepEqual([a!.ok, a!.station.turn, b!.ok, b!.station.turn, up.ok, up.station.at], [true, 0, true, 2, true, a!.station.at])
  assert.ok(a!.station.outer.low[1] - 1 >= 2.2 && a!.station.outer.high[1] - 1 <= 2.5)
  assert.ok(!place1({ ...front, x: -.75 }, place).ok, '壁')
  assert.ok(!plan(KIND, { ...a!.station.at, i: a!.station.at.i - 1 }, front, [], place).ok, 'ずれた所')
  const builds = new Builds(place, new Stores(place, [], Math.random), Math.random)
  assert.ok(builds.add(ITEM, a!.station.at, front, []))
  assert.equal(doorOf(a!.station, place), leaf())
  frame.drop(leaf().id); builds.settle()
  assert.deepEqual([builds.all.length, doorOf(a!.station, place)], [1, undefined])
  frame.drop(frame.all.find(p => p.kind === K('doorway'))!.id); builds.settle()
  assert.equal(builds.all.length, 0)
})
test('電気が来ると開き、止まると閉まる。人に当たる間は待ち、手で動かした扉は、そのまま。動く途中なのは保存に残る', () => {
  const { place, frame, leaf } = home(), make = () => new Builds(place, new Stores(place, [], Math.random), Math.random), builds = make(), houses = new Houses(frame), power = STATION_OF[ITEMS.findIndex(i => i.id === 'prop_fuel_generator')]!
  builds.load([{ id: FIRST, kind: KINDS[power]!.id, i: 6, j: 12, turn: 0, y: Math.fround(.9), lit: false, fire: { ...newFire(), left: 9999 } }])
  assert.ok(builds.add(ITEM, spotFor(KIND, front, 0, place), front, []))
  builds.wires.turn(FIRST, FIRST + 1)
  const run = (people: { x: number; y: number; z: number }[] = [], b = builds) => { b.step(1, people, s => houses.pull(s, people)); return [b.all[1]!.lit, leaf().open > 0] }, gen = { ...front, x: 3, z: 5 }
  assert.deepEqual(run(), [false, false])
  builds.light(FIRST, gen)
  assert.deepEqual(run(), [true, true])
  assert.equal(leaf().open, 2, '扉開けと反対の側へ')
  houses.swing(leaf().id, front, [])
  assert.deepEqual(run(), [true, false], '手で閉めた')
  houses.swing(leaf().id, front, [])
  builds.light(FIRST, gen)
  const stuck = { x: .75, y: 1, z: 0 }
  assert.deepEqual(run([stuck]), [false, true], '戸口に人')
  const again = make()
  again.load(JSON.parse(JSON.stringify(builds.save())), builds.wires.all)
  assert.deepEqual(run([stuck], again), [false, true])
  assert.deepEqual(run([], again), [false, false])
})
test('腕の先は、扉がどちらへどれだけ開いても、溝の中にある', () => {
  for (const turn of [0, 2]) for (const me of [front, back]) {
    const { place, leaf } = home(turn), { station } = place1(me, place)
    for (let k = 0; k <= 20; k++) for (const end of SWING.slice(1)) {
      const { arm, rail, far } = limbs(stationOf({ ...station, ...station.at }), leaf(), end * k / 20)
      assert.ok(far > .08 && far < .96, `${far}`)
      assert.ok([arm.x, arm.z, arm.turn, rail.turn].every(Number.isFinite) && Math.abs(arm.x) < .31 && arm.z < 0)
    }
  }
})
