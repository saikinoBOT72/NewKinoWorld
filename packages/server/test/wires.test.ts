// 電線の試験。線は発電機の電気を灯りへ届け、足りる分だけ点く。壁の灯りは、建てた壁にだけ付き、壁が無くなると壊れる。スイッチは、入れてある間だけ先へ通す。時計は、残りが無くなると切れる。踏み板は、人が乗っている間と、降りて少しの間だけ通す。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Builds } from '#server/builds.ts'
import { newFire } from '#server/burn.ts'
import { Stores } from '#server/stores.ts'
import { fed } from '#server/wires.ts'
import { World } from '#server/world.ts'
import { Boxes } from '#shared/boxes.ts'
import { ALL, ITEMS, STATION_OF } from '#shared/items.ts'
import { backed } from '#shared/mount.ts'
import { TICK, type Me } from '#shared/protocol.ts'
import { FIRST, KINDS, plan, spotFor, stationOf } from '#shared/station.ts'
import { LONG, MOST, plugOf, ties, type Wire } from '#shared/wire.ts'
import { cell, man, start, yard, fold } from './yard.ts'

const no = (id: string) => STATION_OF[ITEMS.findIndex(i => i.id === id)]!, POWER = no('prop_fuel_generator'), DESK = no('prop_shop_lamps_desk'), CAGE = no('prop_shop_lamps_cage'), SWITCH = no('prop_switch_set_lever'), TIMER = no('prop_switch_set_timer'), PLATE = no('prop_step_plate'), COIL = 'tool_wire_coil'
const at = (id: number, kind: number, i = 0, lit = false) => stationOf({ id, kind, i, j: 0, turn: 0, y: 1, lit })
const share = Math.floor(KINDS[POWER]!.power!.give / KINDS[DESK]!.bulb!.draw)

test('つないだ先の先まで届き、足りる分だけ、番号の小さい灯りから点く。止まった発電機と、離れた灯りは点かない', () => {
  const lamps = Array.from({ length: share + 2 }, (_, n) => at(n + 2, DESK)), chain: Wire[] = lamps.map(({ id }) => [id - 1, id]), on = (lit: boolean, wires: Wire[], more = [at(1, POWER, 0, lit)]) => [...fed([...more, ...lamps], wires)]
  assert.deepEqual(on(true, chain), lamps.slice(0, share).map(s => s.id))
  assert.deepEqual([on(false, chain), on(true, []), on(true, [[1, 5], [6, 7]])], [[], [], [5]])
  assert.equal(on(true, [...chain, [1, 99]], [at(1, POWER, 0, true), at(99, POWER, 0, true)]).length, share + 2, '発電機2つ')
})
test('スイッチは、入れてある間だけ先へ通し、電気は使わない。発電機が動いていなければ、入れても電気は来ない', () => {
  const on = (power: boolean, gate: boolean) => [...fed([at(1, POWER, 0, power), at(2, SWITCH, 0, gate), at(3, DESK), at(4, DESK)], [[1, 4], [1, 2], [2, 3]])].sort()
  assert.deepEqual([on(true, true), on(true, false), on(false, true)], [[2, 3, 4], [4], []])
  const lamps = Array.from({ length: share }, (_, n) => at(n + 3, DESK))
  assert.equal(fed([at(1, POWER, 0, true), at(2, SWITCH, 0, true), ...lamps], lamps.map((s, n): Wire => [n ? 2 + n : 2, s.id]).concat([[1, 2]])).size, share + 1, '電気を使わない')
})
test('壁のスイッチを入れると先の灯りが点き、切ると消える。入れたままなのは保存に残り、壁が無くなると線ごと消える', () => {
  const { place, frame, put } = yard(() => .9), builds = new Builds(place, new Stores(place, [], Math.random), Math.random), me = { ...man(.75, 1, 1.7), who: 1 } as Me & { who: number }
  for (const n of [0, 3]) put('base', cell(n, 1, 0))
  put('wall', cell(0, 2, 0))
  const row = (id: number, kind: number, i: number, lit: boolean) => ({ id, kind: KINDS[kind]!.id, i, j: 12, turn: 0, y: Math.fround(.9), lit, fire: { ...newFire(), left: 9999 } })
  builds.load([row(FIRST, POWER, 0, true), row(FIRST + 1, DESK, 8, false)])
  assert.ok(builds.add(ITEMS.findIndex(i => i.id === 'prop_switch_set_lever'), spotFor(SWITCH, me, 0, place), me, []))
  for (const id of [FIRST, FIRST + 1]) builds.wires.turn(FIRST + 2, id)
  const now = (b = builds) => { b.step(1); return b.all.map(s => [s.lit, s.level]) }
  assert.deepEqual(now(), [[true, 0], [false, 0], [false, 0]])
  builds.light(FIRST + 2, me)
  assert.deepEqual(now(), [[true, 0], [true, 0], [true, 1]])
  const again = new Builds(place, new Stores(place, [], Math.random), Math.random)
  again.load(JSON.parse(JSON.stringify(builds.save())), builds.wires.all)
  assert.deepEqual(now(again), now())
  builds.light(FIRST + 2, me)
  assert.deepEqual(now(), [[true, 0], [false, 0], [false, 0]])
  frame.drop(frame.all.at(-1)!.id)
  builds.settle()
  assert.deepEqual([builds.all.length, builds.wires.all], [2, []])
})
test('時計のスイッチは、使うたびに1分足し、残りは保存に残り、無くなると切れる。8分でもう一度使うと0へ戻る', () => {
  const { place, put } = yard(() => .9), make = () => new Builds(place, new Stores(place, [], Math.random), Math.random), builds = make(), me = { ...man(.75, 1, 1.7), who: 1 } as Me & { who: number }
  for (const n of [0, 3]) put('base', cell(n, 1, 0))
  put('wall', cell(0, 2, 0))
  const row = (id: number, kind: number, i: number, lit: boolean) => ({ id, kind: KINDS[kind]!.id, i, j: 12, turn: 0, y: Math.fround(.9), lit, fire: { ...newFire(), left: 99999 } }), clock = FIRST + 2, minute = 60 * TICK, { most } = KINDS[TIMER]!.switch!
  builds.load([row(FIRST, POWER, 0, true), row(FIRST + 1, DESK, 8, false)])
  assert.ok(builds.add(ITEMS.findIndex(i => i.id === 'prop_switch_set_timer'), spotFor(TIMER, me, 0, place), me, []))
  for (const id of [FIRST, FIRST + 1]) builds.wires.turn(clock, id)
  const run = (n: number, b = builds) => { while (n--) b.step(1); const [, lamp, s] = b.all; return [lamp!.lit, s!.lit, s!.brine] }
  assert.deepEqual(run(1), [false, false, 0])
  builds.light(clock, me)
  assert.deepEqual(run(minute / 2), [true, true, 1])
  builds.light(clock, me)
  assert.deepEqual([run(1), run(minute / 2)], [[true, true, 2], [true, true, 1]])
  const again = make()
  again.load(JSON.parse(JSON.stringify(builds.save())), builds.wires.all)
  assert.deepEqual([run(1, again), run(minute, again)], [[true, true, 1], [false, false, 0]])
  assert.deepEqual(run(minute), [false, false, 0])
  for (let n = 0; n < most!; n++) builds.light(clock, me)
  assert.deepEqual(run(1), [true, true, most])
  builds.light(clock, me)
  assert.deepEqual(run(1), [false, false, 0])
})
test('踏み板は、乗っている間と、降りて1秒だけ先へ通す。使っても入らず、上にも重ねても置けない', () => {
  const { place } = yard(), builds = new Builds(place, new Stores(place, [], Math.random), Math.random), me = { ...man(1, 1, 3), who: 1 } as Me & { who: number }, plate = FIRST + 2
  const row = (id: number, kind: number, i: number, lit: boolean) => ({ id, kind: KINDS[kind]!.id, i, j: 0, turn: 0, y: 1, lit, fire: { ...newFire(), left: 9999 * +lit } }), item = (id: string) => ITEMS.findIndex(i => i.id === id)
  builds.load([row(FIRST, POWER, -8, true), row(FIRST + 1, DESK, 12, false), row(plate, PLATE, 2, false)])
  for (const id of [FIRST, FIRST + 1]) builds.wires.turn(plate, id)
  const { x, z, outer: { high } } = stationOf({ id: 0, kind: PLATE, i: 2, j: 0, turn: 0, y: 1, lit: false }), top = high[1]
  const run = (n: number, ...at: number[][]) => { while (n--) builds.step(1, at.map(([x, y, z]) => ({ x: x!, y: y!, z: z! }))); const [, lamp, s] = builds.all; return [lamp!.lit, s!.lit, s!.level] }
  assert.ok(top > 1.05 && top < 1.1, `${top}`)
  for (const at of [[x + 2, 1, z], [x, top + 1, z], [x, top - 3, z]]) assert.deepEqual(run(2, at), [false, false, 0], `${at}`)
  builds.light(plate, { ...me, x, z: z + 1 })
  assert.deepEqual(run(1), [false, false, 0], '使っても入らない')
  assert.deepEqual([run(1, [x, top, z]), run(TICK * 3, [x + 5, 1, z], [x, top, z])], [[true, true, 1], [true, true, 1]])
  assert.deepEqual([run(TICK - 1), run(1)], [[true, true, 1], [false, false, 0]], '降りて1秒')
  const far = { ...me, x, z: z + 1.5 }
  for (const id of ['prop_step_plate', 'prop_shop_lamps_desk', 'prop_braided_rug']) assert.ok(!builds.add(item(id), { i: 2, j: 0, turn: 0 }, far, []), id)
  assert.equal(builds.raze(plate, far), item('prop_step_plate'))
  for (const id of ['prop_shop_lamps_desk', 'prop_step_plate']) assert.equal(builds.add(item(id), { i: 2, j: 0, turn: 0 }, far, []), id === 'prop_shop_lamps_desk', `空いた所に ${id}`)
})
test('線は長さと数に限りがあり、つないである組は、いつでも外せる', () => {
  const a = at(1, POWER), far = at(2, DESK, (LONG + 2) * 4), b = at(3, DESK, 4), full = Array.from({ length: MOST }, (_, n): Wire => [1, 10 + n])
  assert.deepEqual([ties(a, b, []), ties(a, far, []), ties(a, a, []), ties(a, b, full), ties(b, a, [...full.slice(1), [1, 3]])], [true, false, false, false, true])
  const turned = stationOf({ id: 1, kind: POWER, i: 0, j: 0, turn: 1, y: 1, lit: false }), p = plugOf(turned), { low, high } = turned.outer
  assert.ok(p.x > low[0] && p.x < high[0] + .1 && p.z > low[2] - .1 && p.z < high[2] + .1)
})
test('発電機から灯りへつなぐと点き、保存にも残り、もう一度で消える。束が無いとつなげず、外した灯りの線は消える', () => {
  const { world, all, wait } = start(1, 0, ['prop_fuel_generator', 'prop_shop_lamps_desk', COIL, 'fuel']), s = all[0]!, place = yard().place, lit = () => world.builds.map(b => b.lit)
  world.people[0]!.hands.belt[3]!.count = 9
  s.build(0, spotFor(POWER, { ...s.me!, yaw: 0 }, 0, place)); wait()
  s.build(1, spotFor(DESK, { ...s.me!, yaw: Math.PI / 2 }, 0, place)); wait()
  s.open(FIRST); wait(); s.move(3, ALL, 9); wait(); s.shut(); s.light(FIRST); wait()
  assert.deepEqual(lit(), [true, false])
  s.tie(FIRST, FIRST + 1); wait()
  assert.deepEqual([lit(), s.wires], [[true, false], []], '束を持っていない')
  wait(TICK, { slot: 3 })
  s.tie(FIRST, FIRST + 1); wait(15, { slot: 3 })
  assert.deepEqual([lit(), s.wires, JSON.parse(world.save().get('wires')!)], [[true, true], [[FIRST, FIRST + 1]], [[FIRST, FIRST + 1]]])
  const again = new World({ height: () => 1, boxes: new Boxes() }, [0, 0])
  again.load(world.save()); again.step()
  assert.deepEqual([again.builds.map(b => b.lit), JSON.parse(again.save().get('wires')!)], [[true, true], [[FIRST, FIRST + 1]]])
  s.light(FIRST); wait(15, { slot: 3 })
  assert.deepEqual(lit(), [false, false], '発電機を止めた')
  s.light(FIRST); s.tie(FIRST + 1, FIRST); wait(15, { slot: 3 })
  assert.deepEqual([lit(), s.wires], [[true, false], []])
  s.tie(FIRST, FIRST + 1); wait(15, { slot: 3 }); fold(world, s, FIRST + 1, wait)
  assert.deepEqual([lit(), s.wires], [[true], []])
})
test('壁の灯りは、見ている壁の面に付く。床と地面には付かず、壁が無くなると支えが無い', () => {
  const { place, frame, put } = yard(() => .9)
  for (const n of [0, 3]) assert.ok(put('base', cell(n, 1, 0)))
  assert.ok(put('wall', cell(0, 2, 0)))
  const me = man(.75, 1, 1.7), spot = spotFor(CAGE, me, 0, place), { station, ok } = plan(CAGE, spot, me, [], place), side = plan(CAGE, spotFor(CAGE, { ...me, pitch: -1.2 }, 0, place), me, [], place)
  assert.deepEqual([ok, station.turn, +station.outer.low[2].toFixed(3), side.ok], [true, 0, .25, false])
  assert.ok(station.y > 1.8 && station.y < 2.8, `${station.y}`)
  const back = man(.75, 1, -1.2, Math.PI), other = plan(CAGE, spotFor(CAGE, back, 0, place), back, [], place)
  assert.deepEqual([other.ok, other.station.turn, +other.station.outer.high[2].toFixed(3)], [true, 2, -.25])
  assert.ok(!plan(CAGE, { ...spot, i: spot.i + 6 }, me, [], place).ok, '壁の外')
  frame.drop(frame.all.at(-1)!.id)
  assert.ok(!backed(station, place))
})
