// サーバーの試験。ずるい操作、こわれた通信、にせのプレイヤー30体。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEV_LAG, lagged, type Lag } from '#shared/lag.ts'
import { linkPair } from '#shared/link.ts'
import { REFUSE, TICK, packHello, packInputs, type Input } from '#shared/protocol.ts'
import { runLoop } from '#server/loop.ts'
import { MAX_PEOPLE, World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

const AHEAD: Input = { right: 0, ahead: 1, yaw: 0, pitch: 0, buttons: 0 }
const BEAT = 1000 / TICK

function start() {
  const clock = new FakeClock(), world = new World()
  runLoop(() => world.step(), clock)
  const raw = () => { const [a, b] = linkPair(clock); world.join(b); return a }
  const join = (lag?: Lag, seed = 1) => new Session(lag ? lagged(raw(), lag, clock, seeded(seed)) : raw(), clock)
  return { clock, world, raw, join }
}

test('入って、歩いて、出る', () => {
  const { clock, world, join, raw } = start(), s = join()
  clock.advance(100)
  assert.equal(s.status, 'on')
  for (let n = 0; n < TICK; n++) { s.act(AHEAD); clock.advance(BEAT) }
  clock.advance(200)
  assert.ok(Math.abs(s.me!.z + 3) < .01, `z = ${s.me!.z}`)
  const link = raw(), other = new Session(link, clock)
  clock.advance(100)
  assert.equal(s.state.people.length, 2)
  link.close()
  clock.advance(100)
  assert.equal(other.status, 'lost')
  assert.equal(s.state.people.length, 1)
  assert.equal(world.people.length, 1)
})

test('遅れ100ミリ秒、取りこぼし2%でも、操作は1つも消えない', () => {
  const { clock, join } = start(), s = join(DEV_LAG)
  clock.advance(1000)
  for (let n = 0; n < TICK * 60; n++) { s.act(AHEAD); clock.advance(BEAT) }
  clock.advance(1000)
  assert.ok(Math.abs(s.me!.z + 180) < .05, `z = ${s.me!.z}`)
  assert.ok(s.rtt > 100 && s.rtt < 200, `rtt = ${s.rtt}`)
})

test('速く送っても、速く動けない', () => {
  const { clock, world, raw } = start(), link = raw()
  link.send(packHello())
  clock.advance(100)
  for (let n = 0, seq = 0; n < TICK * 10; n++) {
    for (let k = 0; k < 5; k++) link.send(packInputs(seq += 8, Array(8).fill(AHEAD)))
    clock.advance(BEAT)
  }
  assert.ok(-world.people[0]!.z < 31, `z = ${world.people[0]!.z}`)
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

test('300mより遠い人は送られない', () => {
  const { clock, world, join } = start(), s = join()
  join()
  clock.advance(100)
  world.people[1]!.x = 301
  clock.advance(100)
  assert.equal(s.state.people.length, 1)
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
  clock.advance(1000)
  for (const b of bots) {
    assert.equal(b.s.status, 'on')
    assert.equal(b.s.state.people.length, 30)
    assert.ok(Math.hypot(b.s.me!.x, b.s.me!.z) > .5)
  }
  times.sort((a, b) => a - b)
  t.diagnostic(`1回の計算: 中央値 ${times[times.length >> 1]!.toFixed(2)}、遅いとき ${times.at(-1)!.toFixed(2)} ミリ秒 (目標 20)`)
  assert.ok(times[times.length >> 1]! < 20)
})
