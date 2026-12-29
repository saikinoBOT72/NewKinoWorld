// 通信の形、遅らせる仕組み、歩きの試験。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lagged, parseLag } from '#shared/lag.ts'
import { linkPair } from '#shared/link.ts'
import { move } from '#shared/move.ts'
import { BUTTON, TICK, packInputs, packState, readInputs, readState, type Body } from '#shared/protocol.ts'
import { FakeClock, seeded } from './fake.ts'

const close = (a: number, b: number, by = 1e-3) => assert.ok(Math.abs(a - b) <= by, `${a} と ${b}`)

test('操作は、詰めて読んでも同じ', () => {
  const { seq, inputs: [a, b] } = readInputs(packInputs(70000, [
    { right: 1, ahead: -.5, yaw: -1, pitch: 1.2, buttons: 5 },
    { right: 9, ahead: 0, yaw: Math.PI * 2, pitch: -9, buttons: 0 },
  ]))
  assert.equal(seq, 70000)
  assert.equal(a!.right, 1); close(a!.ahead, -.5, .005); close(a!.yaw, Math.PI * 2 - 1); close(a!.pitch, 1.2); assert.equal(a!.buttons, 5)
  assert.equal(b!.right, 1); assert.equal(b!.yaw, 0); close(b!.pitch, -Math.PI / 2)
})

test('状態は、詰めて読んでも同じ。1人18バイト', () => {
  const people = Array.from({ length: 30 }, (_, n) => ({ id: n + 1, x: n * 10.5, y: -2, z: 1500.25, yaw: 1, pitch: .5, crouch: n % 2 === 1 }))
  const data = packState({ tick: 9, ack: 8, people }), back = readState(data)
  assert.equal(data.length, 10 + 30 * 18)
  assert.deepEqual([back.tick, back.ack, back.people.length], [9, 8, 30])
  const p = back.people[29]!
  assert.deepEqual([p.id, p.x, p.y, p.z, p.crouch], [30, 304.5, -2, 1500.25, true])
})

test('遅れ: 最新だけの物は2%消える。必ず届ける物は全部、順番どおり', () => {
  const clock = new FakeClock(), [a, b] = linkPair(clock), far = lagged(a, { delay: 100, jitter: 30, loss: .02 }, clock, seeded(1))
  const sure: number[] = [], waits: number[] = [], N = 5000
  let closed = 0
  b.onData = d => { const n = d[1]! + d[2]! * 256; if (d[0] === 1) sure.push(n); else waits.push(clock.now() - n * 5) }
  b.onClose = () => { closed = sure.length }
  for (let n = 0; n < N; n++) {
    far.send(Uint8Array.of(1, n, n >> 8))
    far.send(Uint8Array.of(128, n, n >> 8))
    clock.advance(5)
  }
  far.close()
  clock.advance(5000)
  assert.deepEqual(sure, Array.from({ length: N }, (_, n) => n))
  assert.equal(closed, N, '閉じるのは、送った物が全部届いた後')
  close(1 - waits.length / N, .02, .008)
  assert.ok(waits.every(w => w >= 50 - 1e-6 && w <= 80 + 1e-6))
})

test('遅れの書き方', () => {
  assert.deepEqual(parseLag('100,2,10'), { delay: 100, jitter: 10, loss: .02 })
  assert.equal(parseLag('0'), null)
  assert.equal(parseLag('x'), null)
  assert.equal(parseLag('50,100')!.loss, .5)
})

test('歩き: 1秒の距離と向き。斜めでも速くならない', () => {
  const go = (right: number, ahead: number, yaw: number, buttons = 0) => {
    const b: Body = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: false }
    for (let n = 0; n < TICK; n++) move(b, { right, ahead, yaw, pitch: 0, buttons })
    return b
  }
  close(go(0, 1, 0).z, -3)
  close(go(0, 1, Math.PI / 2).x, -3)
  close(go(1, 0, 0).x, 3)
  const b = go(1, 1, .7, BUTTON.run)
  close(Math.hypot(b.x, b.z), 5.5)
  close(go(0, 1, 0, BUTTON.run | BUTTON.crouch).z, -1.6)
})
