// 武器の扱いと弾の試験。連射、装填、弓、弾の落ち方、壁と人への当たり。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import body from '#content/body.json' with { type: 'json' }
import { Boxes, type Box } from '#shared/boxes.ts'
import { WEAPONS, act, newHands, ticks } from '#shared/hands.ts'
import { make } from '#shared/items.ts'
import { newBody } from '#shared/move.ts'
import { BUTTON, TICK, type Me, type Shot } from '#shared/protocol.ts'
import { along, bullets, wound, fly, struck, wall, type Bullet } from '#shared/shot.ts'
import { seeded } from './fake.ts'

const FLAT = { height: () => 0, boxes: new Boxes() }
const man = (slot: number): Me => ({ ...newBody(0, 0, FLAT), hp: 100, food: 100, water: 100, bleed: 0, hands: { ...newHands(), slot } })
// 刻みごとに押す印を決めて進め、撃った刻みと弾のもとを返す
function play(me: Me, count: number, press: (n: number) => number) {
  const shots: { n: number; shot: Shot }[] = [], bag = [make('arrow', 64), make('shell', 64), make('rifle_ammo', 128)]
  for (let n = 0; n < count; n++) {
    const shot = act(me, { right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: press(n), slot: me.hands.slot, seen: 0 }, FLAT, n, bag)
    if (shot) shots.push({ n, shot })
  }
  return shots
}

test('小銃は、押し続けても速く押しても決まった間かく、空なら自動で装填', () => {
  assert.equal(play(man(3), TICK, () => BUTTON.fire).length, 6, '押し続けて1秒に6発')
  assert.equal(play(man(3), TICK, n => n < 1 ? BUTTON.fire : 0).length, 1)
  const rifle = WEAPONS[2]!, me = man(3), shots = play(me, TICK * 9, n => n % 2 ? BUTTON.fire : 0)
  const gaps = shots.slice(1).map((s, k) => s.n - shots[k]!.n)
  assert.ok(gaps.slice(0, rifle.clip - 1).every(g => g >= ticks(rifle.wait) && g <= ticks(rifle.wait) + 1), `${gaps}`)
  assert.ok(gaps[rifle.clip - 1]! >= ticks(rifle.reload), `装填 ${gaps[rifle.clip - 1]}`)
})

test('途中の装填、持ちかえると装填はやり直し', () => {
  const me = man(3)
  play(me, 20, n => n === 0 ? BUTTON.fire : 0)
  play(me, 30, () => BUTTON.reload)
  assert.ok(me.hands.reload && me.hands.belt[2]!.load === 15)
  me.hands.slot = 3
  act(me, { right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: 0, slot: 2, seen: 0 }, FLAT, 0, [])
  act(me, { right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: 0, slot: 9, seen: 0 }, FLAT, 0, [])
  assert.deepEqual([me.hands.slot, me.hands.reload, me.hands.belt[2]!.load], [2, 0, 15])
  act(me, { right: 0, ahead: 0, yaw: 0, pitch: 0, buttons: 0, slot: 3, seen: 0 }, FLAT, 0, [])
  play(me, 100, n => n > 20 && n < 23 ? BUTTON.reload : 0)
  assert.equal(me.hands.belt[2]!.load, 16)
})

test('弓は引いて放す。引きが足りなければ飛ばず、長く引くほど速い', () => {
  const pull = (count: number) => play(man(1), count + 5, n => n < count ? BUTTON.fire : 0)[0]?.shot.power
  assert.equal(pull(4), undefined)
  assert.ok(pull(12)! < .6)
  assert.equal(pull(60), 1)
})

test('倒れた人は撃てない。同じ番号なら同じ散り方', () => {
  const me = man(2)
  me.hp = 0
  assert.equal(play(me, 30, n => n % 2 * BUTTON.fire).length, 0)
  const { shot } = play(man(2), 3, () => BUTTON.fire)[0]!
  assert.equal(bullets(shot).length, 10)
  assert.deepEqual(bullets(shot), bullets({ ...shot }))
  for (const b of bullets(shot)) assert.ok(Math.hypot(b.vx, b.vy) / -b.vz <= Math.tan(3.7 * Math.PI / 180))
})

test('弾は落ちる。刻みの長さが違っても同じ所を通る', () => {
  const from = { weapon: 2, seed: 1, x: 0, y: 2, z: 0, yaw: 0, pitch: 0, spread: 0, power: 1 }
  const go = (dt: number) => { const b = bullets(from)[0]!; for (let t = 0; t < .3 - 1e-9; t += dt) fly(b, dt); return b }
  const a = go(1 / 30), b = go(1 / 60)
  assert.ok(Math.abs(a.z + 114) < .01 && Math.abs(a.y - 2 + 9.81 * .09 / 2) < .01, `${a.y} ${a.z}`)
  assert.ok(Math.abs(a.y - b.y) < 1e-6)
})

test('線と箱の当たりは、細かく刻んで調べた結果と合う', () => {
  const random = seeded(3), boxes = new Boxes(), all: Box[] = []
  for (let n = 0; n < 60; n++) {
    const low = [random() * 40 - 20, random() * 5, random() * 40 - 20] as [number, number, number]
    all.push({ low, high: low.map(v => v + .3 + random() * 4) as [number, number, number] })
    boxes.add(all[n]!)
  }
  let hits = 0
  for (let n = 0; n < 400; n++) {
    const p = () => ({ x: random() * 50 - 25, y: random() * 8, z: random() * 50 - 25 }), a = p(), b = p(), t = boxes.ray(a, b)
    let slow = Infinity
    for (let k = 0; k <= 4000 && slow > 1; k++) { const { x, y, z } = along(a, b, k / 4000); if (all.some(({ low, high }) => [x, y, z].every((v, i) => v >= low[i]! && v <= high[i]!))) slow = k / 4000 }
    if (slow <= 1) { hits++; assert.ok(Math.abs(t - slow) < .002 || t < slow, `${t} ${slow}`) }
    if (t <= 1) { const q = along(a, b, t); assert.ok(all.some(({ low, high }) => [q.x, q.y, q.z].every((v, i) => v >= low[i]! - 1e-6 && v <= high[i]! + 1e-6))) }
  }
  assert.ok(hits > 100)
  const hill = { height: (x: number) => x > 10 ? 5 : 0, boxes: new Boxes() }
  assert.ok(Math.abs(wall({ x: 0, y: 1, z: 0 }, { x: 20, y: 1, z: 0 }, hill) - .5) < .001)
  assert.equal(wall({ x: 0, y: 6, z: 0 }, { x: 20, y: 6, z: 0 }, hill), Infinity)
})

test('頭、胴、足を見分け、しゃがむと上を抜ける', () => {
  const at = (y: number, crouch = false, x = 0) => struck({ x, y, z: 5 }, { x, y, z: -5 }, { x: 0, y: 0, z: 0, crouch })?.zone
  assert.deepEqual([at(1.7), at(1.2), at(.4), at(2), at(1.7, true), at(.9, true), at(1.2, false, .5)], [2, 1, 0, undefined, undefined, 2, undefined])
  const down = struck({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, crouch: false })
  assert.ok(down && down.zone === 2 && Math.abs(down.t - (1 - body.stand.height / 5)) < .01)
})

test('倒すまでの数: 小銃は頭2発、体4発。散弾は近いと一撃、遠いと弱い', () => {
  const hit = (weapon: number, zone: number, flown: number) => wound({ weapon, flown, power: 1 } as Bullet, zone)
  assert.deepEqual([Math.ceil(100 / hit(2, 2, 10)), Math.ceil(100 / hit(2, 1, 10)), Math.ceil(100 / hit(2, 0, 10))], [2, 4, 5])
  assert.ok(hit(1, 1, 5) * 10 >= 100 && hit(1, 1, 40) * 10 < 40)
})
