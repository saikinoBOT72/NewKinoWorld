// サーバーの試験。ずるい操作、こわれた通信、にせのプレイヤー30体。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEV_LAG, lagged, type Lag } from '#shared/lag.ts'
import { Boxes } from '#shared/boxes.ts'
import { linkPair } from '#shared/link.ts'
import { BUTTON, REFUSE, TICK, packHello, packInputs, packMove, type Input } from '#shared/protocol.ts'
import { runLoop } from '#server/loop.ts'
import { MAX_PEOPLE, World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

const AHEAD: Input = { right: 0, ahead: 1, yaw: 0, pitch: 0, buttons: 0, slot: 1, seen: 0 }
const BEAT = 1000 / TICK

// なだらかな坂と、25cmの段が続く道
const boxes = new Boxes()
for (let n = 0; n < 40; n++) boxes.add({ low: [-50, -9, -6 - n * 3], high: [50, n % 2 * .25 + .25, -3 - n * 3] })
const PLACE = { height: (x: number, z: number) => Math.sin(x / 9) * .2 + (z > 0 ? z * .1 : 0), boxes }

function start() {
  const clock = new FakeClock(), world = new World(PLACE, [0, 0])
  runLoop(() => world.step(), clock)
  const raw = () => { const [a, b] = linkPair(clock); world.join(b); return a }
  const join = (lag?: Lag, seed = 1) => new Session(lag ? lagged(raw(), lag, clock, seeded(seed)) : raw(), clock, PLACE)
  return { clock, world, raw, join }
}

test('入って、歩いて、出る', () => {
  const { clock, world, join, raw } = start(), s = join()
  clock.advance(100)
  assert.equal(s.status, 'on')
  const z = s.me!.z
  for (let n = 0; n < TICK; n++) { s.act(AHEAD); clock.advance(BEAT) }
  clock.advance(200)
  assert.ok(Math.abs(s.me!.z - z + 2.9) < .15, `z = ${s.me!.z - z}`)
  const link = raw(), other = new Session(link, clock, PLACE)
  clock.advance(100)
  assert.equal(s.others.at(clock.now() + 200).length, 1)
  link.close()
  clock.advance(100)
  assert.equal(other.status, 'lost')
  assert.equal(s.others.at(clock.now() + 200).length, 0)
  assert.equal(world.people.length, 1)
})

test('遅れ100ミリ秒、取りこぼし2%でも、先読みはサーバーとずれず、段差と跳びでもやり直しが起きない', () => {
  const { clock, world, join } = start(), s = join(DEV_LAG), random = seeded(5)
  clock.advance(1000)
  let yaw = 0
  for (let n = 0; n < TICK * 60; n++) {
    s.act({ right: random() - .5, ahead: random(), yaw: yaw += (random() - .5) * .2, pitch: 0, buttons: (random() < .1 ? BUTTON.jump : 0) | (n % 90 < 30 ? BUTTON.crouch : BUTTON.run), slot: 1 })
    clock.advance(BEAT)
  }
  assert.ok(s.rtt > 100 && s.rtt < 200, `rtt = ${s.rtt}`)
  assert.ok(s.worst < .001, `やり直し ${s.worst}m`)
  for (let n = 0; n < TICK; n++) { s.act({ ...AHEAD, ahead: 0 }); clock.advance(BEAT) }
  const { x, z } = world.people[0]!
  assert.ok(Math.hypot(x - s.me!.x, z - s.me!.z) < .001)
})

test('サーバーだけが知る力で動かされたら、サーバーの位置に合う', () => {
  const { clock, world, join } = start(), s = join(DEV_LAG)
  clock.advance(1000)
  world.people[0]!.x += 2
  for (let n = 0; n < TICK; n++) { s.act(AHEAD); clock.advance(BEAT) }
  assert.ok(Math.abs(s.worst - 2) < .1, `${s.worst}`)
  clock.advance(1000)
  assert.ok(Math.abs(world.people[0]!.x - s.me!.x) < .001)
})

test('サーバーが1秒止まっても、操作の遅れは元に戻る', () => {
  const { clock, world, join } = start(), s = join(DEV_LAG), step = world.step.bind(world)
  const play = (n: number) => { for (; n > 0; n--) { s.act(AHEAD); clock.advance(BEAT) } }
  clock.advance(1000)
  play(TICK)
  world.step = () => {}
  play(TICK)
  world.step = step
  play(TICK * 8)
  assert.ok(s.rtt < 200, `rtt = ${s.rtt}`)
})

test('空中で操作が途切れても、地面へ落ちる', () => {
  const { clock, world, join } = start(), s = join()
  clock.advance(100)
  for (let n = 0; n < 6; n++) { s.act({ ...AHEAD, buttons: BUTTON.jump }); clock.advance(BEAT) }
  assert.ok(!world.people[0]!.ground)
  clock.advance(1500)
  assert.ok(world.people[0]!.ground && s.me!.ground)
})

test('ほかの人は、少し前の姿がなめらかに動く', () => {
  const { clock, join } = start(), s = join(DEV_LAG), other = join(DEV_LAG, 2)
  clock.advance(1000)
  let last = 0, most = 0
  for (let n = 0; n < TICK * 10; n++) {
    other.act({ ...AHEAD, yaw: Math.PI })
    for (let k = 0; k < 3; k++) {
      clock.advance(BEAT / 3)
      const z = s.others.at(clock.now())[0]!.z
      if (n > TICK) most = Math.max(most, Math.abs(z - last - 3 / TICK / 3))
      last = z
    }
  }
  assert.ok(most < .05, `1コマのずれ ${most}m`)
})

test('速く送っても、速く動けない', () => {
  const { clock, world, raw } = start(), link = raw()
  link.send(packHello())
  clock.advance(100)
  const from = world.people[0]!.z
  for (let n = 0, seq = 0; n < TICK * 10; n++) {
    for (let k = 0; k < 5; k++) link.send(packInputs(seq += 8, Array(8).fill(AHEAD)))
    clock.advance(BEAT)
  }
  assert.ok(from - world.people[0]!.z < 31, `z = ${world.people[0]!.z}`)
})

test('こわれた通信、古い版、あいさつなし、満員は断る', () => {
  const { clock, world, raw, join } = start()
  const closed: string[] = []
  const bad = (name: string, ...data: Uint8Array[]) => { const l = raw(); l.onClose = () => closed.push(name); data.forEach(d => l.send(d)) }
  bad('短い', packHello(), Uint8Array.of(128, 1))
  bad('空', new Uint8Array(0))
  bad('途中で切れる', packHello(), packInputs(3, [AHEAD, AHEAD]).slice(0, -3))
  bad('古い版', Uint8Array.of(1, 255, 255))
  clock.advance(100)
  assert.deepEqual(closed.sort(), ['古い版', '短い', '途中で切れる'].sort())
  clock.advance(11000)
  assert.ok(closed.includes('空'), 'あいさつをしない相手は、10秒で切る')
  assert.equal(world.people.length, 0)
  for (let n = 0; n < MAX_PEOPLE; n++) join()
  clock.advance(100)
  const late = join()
  clock.advance(100)
  assert.deepEqual([late.status, late.refused, world.people.length], ['lost', REFUSE.full, MAX_PEOPLE])
})

test('持ち物を動かすと両方で合い、持っている銃を外すと撃てない。死んでも残る', () => {
  const { clock, world, join, raw } = start(), s = join(DEV_LAG), play = (n: number, buttons = 0) => { let shots = 0; for (; n > 0; n--) { if (s.act({ ...AHEAD, ahead: 0, buttons, slot: 3 })) shots++; clock.advance(BEAT) } return shots }
  clock.advance(1000)
  const mine = () => [...world.people[0]!.hands.belt, ...world.people[0]!.bag]
  assert.ok(play(60, BUTTON.fire) > 3)
  const left = s.slots[2]!.load
  s.move(2, 20, 1)
  for (const [from, to, count] of [[0, 200, 1], [255, 3, 1], [9, 10, 5]]) s.move(from!, to!, count!)      // でたらめは無視
  play(30)
  assert.deepEqual(s.slots, mine())
  assert.deepEqual([s.slots.length, s.slots[2], s.slots[20]!.load], [30, null, left])
  assert.equal(play(30, BUTTON.fire), 0)
  world.people[0]!.hp = 0
  s.move(20, 2, 1)
  play(10)
  assert.equal(mine()[2], null, '倒れている間は動かせない')
  s.wake(0); play(TICK * 4)
  s.move(20, 2, 1)
  play(30)
  assert.ok(play(60, BUTTON.fire) > 3)
  assert.deepEqual([s.slots, s.worst < .001], [mine(), true])
  const early = raw()      // あいさつの前
  early.send(packMove(0, 5, 1))
  clock.advance(100)
  assert.equal(world.people.length, 1)
})

test('300mより遠い人は送られない', () => {
  const { clock, world, join } = start(), s = join()
  join()
  clock.advance(100)
  world.people[1]!.x = 301
  clock.advance(100)
  assert.equal(s.others.at(clock.now() + 200).length, 0)
})

test('にせのプレイヤー30体が、遅れの中を10秒歩き回る', t => {
  const { clock, world, join } = start(), random = seeded(7)
  const bots = Array.from({ length: 30 }, (_, n) => ({ s: join(DEV_LAG, n + 1), yaw: random() * 6 }))
  clock.advance(1000)
  const step = world.step.bind(world), times: number[] = []
  world.step = () => { const t0 = performance.now(); step(); times.push(performance.now() - t0) }
  for (let n = 0; n < TICK * 10; n++) {
    for (const b of bots) b.s.act({ ...AHEAD, yaw: b.yaw += random() - .5 })
    clock.advance(BEAT)
  }
  for (const b of bots) assert.ok(b.s.worst < .001, `やり直し ${b.s.worst}m`)
  clock.advance(1000)
  for (const b of bots) {
    assert.equal(b.s.status, 'on')
    assert.equal(b.s.others.at(clock.now()).length, 29)
  }
  times.sort((a, b) => a - b)
  t.diagnostic(`1回の計算: 中央値 ${times[times.length >> 1]!.toFixed(2)}、遅いとき ${times.at(-1)!.toFixed(2)} ミリ秒 (目標 20)`)
  assert.ok(times[times.length >> 1]! < 20)
})
