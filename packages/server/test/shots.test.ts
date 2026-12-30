// 撃ち合いの試験。遅れがあっても見えた所に当たり、倒れて、また目覚める。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import body from '#content/body.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { DEV_LAG, lagged, type Lag } from '#shared/lag.ts'
import { linkPair } from '#shared/link.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { addBots } from '#server/bots.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

const BEAT = 1000 / TICK, PLACE = { height: () => 0, boxes: new Boxes() }, IDLE = { right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: 0, slot: 3 }

function start(lag: Lag | null) {
  const clock = new FakeClock(), world = new World(PLACE, [100, 100])
  runLoop(() => world.step(), clock)
  const join = (seed: number) => { const [a, b] = linkPair(clock); world.join(b); return new Session(lag ? lagged(a, lag, clock, seeded(seed)) : a, clock, PLACE) }
  const a = join(1), b = join(2)
  clock.advance(1000)
  const [me, foe] = world.people as [typeof world.people[0], typeof world.people[0]]
  return { clock, world, a, b, me, foe }
}
// 見えている相手の dy の高さを狙う。lead = 弾が届くまでに動く分
function aim(s: Session, now: number, dy: number, lead = 0) {
  const q = s.others.at(now)[0]!, p = { ...q, x: q.x + lead }, { x, y, z } = s.me!, far = Math.hypot(p.x - x, p.z - z)
  return { yaw: Math.atan2(x - p.x, z - p.z), pitch: Math.atan2(p.y + dy - y - body.stand.eye, far) }
}

test('往復100ミリ秒の遅れで、横に走る相手を、見えた所を撃てば当たる', () => {
  const { clock, a, b, me, foe } = start(DEV_LAG)
  Object.assign(foe, { x: me.x - 15, z: me.z - 30 })
  let shots = 0, hits = 0, was = 0
  for (let n = 0; n < TICK * 20; n++) {
    foe.hp = 100
    b.act({ ...IDLE, ahead: 1, yaw: n % 120 < 60 ? Math.PI / 2 : -Math.PI / 2, buttons: BUTTON.run })
    // 見えている速さの分だけ先を撃つ
    const now = clock.now(), x = a.others.at(now)[0]!.x, lead = (x - was) * TICK * 34 / 380
    was = x
    if (a.act({ ...IDLE, ...n > 30 ? aim(a, now, 1.2, lead) : {}, buttons: BUTTON.aim | (n > 30 && n % 10 === 0 ? BUTTON.fire : 0) })) shots++
    clock.advance(BEAT)
    hits += a.hits.splice(0).length
  }
  assert.ok(shots > 40 && hits / shots > .9, `${shots}発のうち${hits}発`)
  assert.ok(b.hurts.length === hits || b.hurts.length > hits - 3)
  clock.advance(500)
  assert.ok(a.worst < .001 && b.shots(clock.now()).length > shots * .9)
})

test('4発で倒れ、見えなくなり、3秒たって浜を選ぶと、満タンで目覚める', () => {
  const { clock, a, b, me, foe } = start(null)
  Object.assign(foe, { x: me.x, z: me.z - 20 })
  let last = 0
  const step = (n: number, fire = false) => { for (; n > 0; n--) { a.act({ ...IDLE, ...a.others.at(clock.now()).length ? aim(a, clock.now(), 1.2) : {}, buttons: BUTTON.aim | (fire && n % 6 === 0 ? BUTTON.fire : 0) }); b.act({ ...IDLE, ahead: 1 }); clock.advance(BEAT) } }
  Object.assign(b.me!, foe)
  step(20)
  while (foe.hp > 0 && last < 200) { step(6, true); last++ }
  assert.equal(a.hits.length, 4)
  assert.deepEqual(a.hits.at(-1), { zone: 1, dead: true })
  assert.ok(Math.abs(b.hurts[0]!.yaw - Math.PI) < .1, `撃った人は後ろ ${b.hurts[0]!.yaw}`)
  step(15)
  assert.deepEqual([a.others.at(clock.now()).length, b.me!.hp], [0, 0])
  const { z } = foe
  step(20)
  assert.equal(foe.z, z, '倒れている間は動けない')
  step(TICK * 3)
  assert.equal(foe.hp, 0, '選ぶまで倒れたまま')
  b.wake(0); step(20)
  assert.deepEqual([foe.hp, b.me!.hp, a.others.at(clock.now()).length], [100, 100, 1])
})

test('壁の向こうと、昔すぎる姿には当たらない', () => {
  const { clock, world, a, me, foe } = start(null)
  const shoot = (off = 0) => { for (let n = 0; n < 12; n++) { a.act({ ...IDLE, ...aim(a, clock.now(), 1.2, off), buttons: BUTTON.aim | (n === 6 ? BUTTON.fire : 0) }); clock.advance(BEAT) } }
  Object.assign(foe, { x: me.x, z: me.z - 20 })
  clock.advance(500)
  // 前にいた所を撃ち、1秒前に見えていたと言いはる
  a.others.seen = () => world.tick - TICK
  foe.x += 2.5
  clock.advance(400)
  shoot(-2.5)
  clock.advance(300)
  assert.equal(foe.hp, 100)
  shoot()
  clock.advance(300)
  const end = () => foe.hp - foe.bleed      // 血が止まったあとの体力
  assert.equal(end(), 64)
  PLACE.boxes.add({ low: [me.x - 5, 0, me.z - 11], high: [me.x + 5, 3, me.z - 10] })
  shoot()
  clock.advance(300)
  assert.equal(end(), 64)
})

test('1人用の相手3体は、散らばって立つ', () => {
  const clock = new FakeClock(), world = new World({ height: () => 0, boxes: new Boxes() }, [100, 100])
  addBots(world, clock, [100, 100])
  runLoop(() => world.step(), clock)
  clock.advance(30000)
  const far = world.people.map(p => Math.hypot(p.x - 100, p.z - 100))
  assert.ok(far.length === 3 && [12, 30, 70].every((v, n) => Math.abs(far[n]! - v) < 3), `${far}`)
})
