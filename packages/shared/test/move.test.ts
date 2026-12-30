// 動きの試験。平ら、坂、海、箱の段と壁、天井、本物の島。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import body from '#content/body.json' with { type: 'json' }
import { gunzipSync } from 'node:zlib'
import island from '#content/island.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { readLand } from '#shared/land.ts'
import { move, newBody, type Place } from '#shared/move.ts'
import { BUTTON, TICK, type Step } from '#shared/protocol.ts'
import { seeded } from './fake.ts'

const { run, jump, crouch } = BUTTON
const close = (a: number, b: number, by = .02) => assert.ok(Math.abs(a - b) <= by, `${a} と ${b}`)
// [x1, y1, z1, x2, y2, z2] の箱
const place = (height: Place['height'], ...boxes: number[][]): Place => {
  const all = new Boxes()
  for (const [a, b, c, d, e, f] of boxes) all.add({ low: [a!, b!, c!], high: [d!, e!, f!] })
  return { height, boxes: all }
}
const flat = () => 0
// 東 (+X) を向いて進む
const east = (buttons = 0): Step => ({ right: 0, ahead: 1, yaw: -Math.PI / 2, pitch: 0, buttons })
const go = (p: Place, seconds: number, input: Step, b = newBody(0, 0, p)) => { for (let n = 0; n < seconds * TICK; n++) move(b, input, p); return b }

test('歩く、走る、しゃがむの速さ。斜めでも速くならない', () => {
  const p = place(flat)
  close(go(p, 2, east()).vx, 3)
  close(go(p, 2, east(run)).vx, 5.5)
  close(go(p, 2, east(run | crouch)).vx, 1.6)
  const b = go(p, 2, { right: 1, ahead: 1, yaw: .7, pitch: 0, buttons: run })
  close(Math.hypot(b.vx, b.vz), 5.5)
  close(go(p, 1, { ...east(), ahead: 0 }, go(p, 1, east())).vx, 0)
})

test('跳ぶと1.1m。空中で2度は跳べない', () => {
  const p = place(flat), b = newBody(0, 0, p)
  let top = 0, air = 0
  move(b, east(jump), p)
  while (!b.ground) { air++; top = Math.max(top, b.y); move(b, east(air < 15 ? jump : 0), p) }
  close(top, 1.1, .03)
  close(air / TICK, .8, .05)
  assert.equal(b.y, 0)
})

test('坂: 45度は登れ、55度は登れず横へ滑る。跳び続けても登れない', () => {
  const slope = (deg: number) => place(x => Math.max(0, x - 2) * Math.tan(deg * Math.PI / 180))
  assert.ok(go(slope(45), 4, east()).y > 5)
  const steep = slope(55)
  assert.ok(go(steep, 4, east(run)).x < 2.3)
  const b = go(steep, 4, { ...east(run), yaw: -Math.PI / 4 })
  assert.ok(b.x < 2.3 && b.z < -10, `${b.x} ${b.z}`)
  assert.ok(go(steep, 20, east(run | jump)).y < 2.5)
  // 下りでは浮かない
  const down = place(x => -x), c = newBody(0, 0, down)
  for (let n = 0; n < TICK; n++) { move(c, east(run), down); assert.ok(c.ground) }
})

test('海は胸までで止まり、岸に沿って動ける', () => {
  const p = place(x => -.2 * x), b = go(p, 10, east(run))
  assert.ok(b.y >= -1.21 && b.y < -1, `${b.y}`)
  assert.ok(go(p, 3, { ...east(run), yaw: -Math.PI / 4 }, b).z < -5)
  assert.ok(go(p, 3, { ...east(run), yaw: Math.PI / 2 }, b).x < -5)
})

test('段差: 25cmの階段は歩いて上り下りでき、50cmもそのまま上がり、75cmは跳ばないと上がれない', () => {
  const stairs = place(flat, ...Array.from({ length: 12 }, (_, n) => [2 + n * .25, 0, -1, 9, (n + 1) * .25, 1]))
  const b = go(stairs, 2.4, east())
  close(b.y, 3)
  const back = newBody(0, 0, stairs)
  Object.assign(back, b)
  for (let n = 0; n < 3 * TICK; n++) { move(back, { ...east(), yaw: Math.PI / 2 }, stairs); assert.ok(back.ground) }
  assert.equal(back.y, 0)
  close(go(place(flat, [2, 0, -5, 9, .5, 5]), 2, east()).y, .5)
  const base = place(flat, [2, 0, -5, 9, .75, 5])
  close(go(base, 2, east()).x, 1.6)
  const up = go(base, 1.6, east(jump))
  assert.ok(up.x > 2 && up.y >= .75)
  // 1mの壁には跳んで乗れ、1.5mは無理
  assert.ok(go(place(flat, [2, 0, -5, 90, 1, 5]), 6, east(jump)).x > 3)
  close(go(place(flat, [2, 0, -5, 90, 1.5, 5]), 6, east(jump)).x, 1.6)
})

test('壁に沿って滑り、角と継ぎ目に引っかからず、隅で止まる', () => {
  const wall = place(flat, ...Array.from({ length: 20 }, (_, n) => [2, 0, -n * 1.5 - 1.5, 2.2, 3, -n * 1.5 + .001]))
  const b = go(wall, 4, { ...east(run), yaw: -Math.PI / 4 })
  close(b.x, 1.6)
  close(b.vz, -5.5 * Math.SQRT1_2, .05)
  const corner = go(place(flat, [2, 0, -9, 2.2, 3, 9], [-9, 0, -3.2, 9, 3, -3]), 4, { ...east(run), yaw: -Math.PI / 4 })
  close(corner.x, 1.6); close(corner.z, -2.6)
  // 幅1.08mの戸口を通れる
  assert.ok(go(place(flat, [2, 0, -9, 2.2, 3, -.54], [2, 0, .54, 2.2, 3, 9]), 2, east(run)).x > 5)
})

test('天井: 頭が当たって落ちる。低い所はしゃがんで入り、中では立てない', () => {
  const low = place(flat, [2, 1.2, -5, 6, 1.5, 5])
  close(go(low, 3, east()).x, 1.6)
  const inside = go(low, 2, east(crouch))
  assert.ok(inside.x > 2.5)
  move(inside, east(), low)
  assert.ok(inside.crouch)
  assert.equal(go(low, 3, east(), inside).crouch, false)
  const roof = place(flat, [-5, body.stand.height + .3, -5, 5, 2.4, 5]), b = newBody(0, 0, roof)
  b.y = 0
  let top = 0
  for (let n = 0; n < TICK; n++) { move(b, { ...east(n ? 0 : jump), ahead: 0 }, roof); top = Math.max(top, b.y) }
  assert.ok(top < .31 && top > .1 && b.y === 0, `${top}`)
})

test('本物の島: 浜から100人がでたらめに走っても、落ちず、海の底へ行かない', () => {
  const land = readLand(gunzipSync(readFileSync('assets/island.bin'))), p = place(land.height), random = seeded(3), [x, z] = island.start.spawns[0]!
  let far = 0
  for (let n = 0; n < 100; n++) {
    const b = newBody(x!, z!, p)
    let yaw = random() * 6.3
    for (let t = 0; t < 60 * TICK; t++) {
      move(b, { right: 0, ahead: 1, yaw: yaw += (random() - .5) * .3, pitch: 0, buttons: run | (random() < .02 ? jump : 0) }, p)
      const h = land.height(b.x, b.z)
      if (b.y < h - .001 || b.y > h + 8 || h < -1.3) assert.fail(`${b.x} ${b.y} ${b.z} 地面 ${h}`)
    }
    far = Math.max(far, Math.hypot(b.x - x!, b.z - z!))
  }
  assert.ok(far > 80, `${far}`)
})
