// 手で置いた物: 店は歩いて通り抜けられ、壁は弾を止め、どの箱もどこかに立って開けられる。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import body from '#content/body.json' with { type: 'json' }
import { gunzipSync } from 'node:zlib'
import { readLand } from '#shared/land.ts'
import { castAt } from '#shared/fish.ts'
import { eyeOf } from '#shared/loose.ts'
import { move, newBody } from '#shared/move.ts'
import { TICK } from '#shared/protocol.ts'
import { wall } from '#shared/shot.ts'
import { faced } from '#shared/store.ts'
import { placeOf } from '#shared/wild.ts'

const place = placeOf(readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url)))))
const store = place.things.find(t => t.model === 'building_store')!
// 店の中の位置 (右、奥。正面の入口から見て) を、島の位置に
const at = (right: number, back: number) => { const c = [1, 0, -1, 0][store.turn]!, s = [0, 1, 0, -1][store.turn]!; return { x: store.x + right * c - back * s, z: store.z - right * s - back * c } }

test('食料品店: 塀の門を通って正面から入り、奥の部屋を通って裏へ、塀の切れ目から外へ抜けられる。床は地面より上', () => {
  const start = at(-3.45, -16), b = newBody(start.x, start.z, place)
  for (const [right, back] of [[-3.45, -6], [-3.45, -2], [-2.4, 1.3], [2.5, 1.3], [2.5, 2.45], [-2.55, 2.45], [-2.55, 11]] as const) {
    const to = at(right, back)
    for (let n = 0; n < TICK * 5 && Math.hypot(to.x - b.x, to.z - b.z) > .15; n++) move(b, { right: 0, ahead: 1, yaw: Math.atan2(b.x - to.x, b.z - to.z), pitch: 0, buttons: 0 }, place)
    assert.ok(Math.hypot(to.x - b.x, to.z - b.z) <= .15, `${right}, ${back} で止まる`)
    if (Math.abs(back) < 3) assert.ok(b.y > place.height(b.x, b.z) + .1)
  }
  const y = store.y + 1.4, a = at(0, 0), side = at(8, 0)
  assert.ok(wall({ ...a, y }, { ...side, y }, place) < 1)
})

test('どの箱も、そばに立って見れば開けられる', () => {
  for (const s of place.stores) {
    const { low, high } = s.outer, wide = Math.max(high[0] - low[0], high[2] - low[2]) / 2, away = wide > 1 ? wide + .8 : 1.3      // 車は、外側に立つ
    const ok = Array.from({ length: 16 }, (_, n) => n * Math.PI / 8).some(yaw => {
      const b = newBody(s.x, s.z, place)
      Object.assign(b, { x: s.x + Math.sin(yaw) * away, z: s.z + Math.cos(yaw) * away })
      b.y = Math.max(place.height(b.x, b.z), place.boxes.floor(b.x, b.z, .4, place.height(b.x, b.z) + .7))      // 寝泊まり車の床は62cm
      if (place.boxes.near(b.x, b.z, .4, b.y + .3, b.y + body.stand.height).length) return false
      const eye = eyeOf(b), down = Math.atan2(eye.y - s.y - .5, away)
      return faced(eye, { yaw, pitch: -down }, place.stores, place) === s
    })
    assert.ok(ok, `${s.model} ${s.x} ${s.z}`)
  }
})

test('目覚める浜: 砂から桟橋へ歩いて上がり、先まで行け、海へ糸を投げられる', () => {
  const tip = place.things.find(t => t.model === 'building_jetty_tip')!, b = newBody(tip.x - 18, tip.z, place), east = { yaw: -Math.PI / 2, pitch: 0 }
  for (let n = 0; n < TICK * 10 && b.x < tip.x + 1; n++) move(b, { right: 0, ahead: 1, ...east, buttons: 0 }, place)
  assert.ok(b.x >= tip.x + 1 && Math.abs(b.y - tip.y - 1.25) < .01, `${b.x} ${b.y}`)
  assert.ok(castAt({ ...b, crouch: false }, east, place))
})

test('廃トラックは、後ろに立って荷を見れば開けられる', () => {
  const s = place.stores.find(s => s.model === 'prop_wrecked_truck')!, b = newBody(s.x, s.outer.low[2] - .8, place)
  assert.equal(faced(eyeOf(b), { yaw: Math.PI, pitch: -.1 }, place.stores, place), s)
})

test('野営跡: テントと寝泊まり車へ、たき火の側から歩いて入り、中の物を開けられる', () => {
  for (const [model, loot, way] of [['building_tent_cloth', 'building_tent_crate', [[.1, 3.2], [.1, 1], [.1, -.4]]], ['prop_wrecked_camper_shell', 'prop_wrecked_camper_kitchen', [[2.4, -.1], [.8, -.1], [-.4, -.1]]]] as const) {
    const t = place.things.find(t => t.model === model)!, s = place.stores.find(s => s.model === loot)!, [first, ...rest] = way.map(([x, z]) => ({ x: t.x + z, z: t.z - x })), b = newBody(first!.x, first!.z, place)
    for (const to of rest) {
      for (let n = 0; n < TICK * 4 && Math.hypot(to.x - b.x, to.z - b.z) > .15; n++) move(b, { right: 0, ahead: 1, yaw: Math.atan2(b.x - to.x, b.z - to.z), pitch: 0, buttons: 0 }, place)
      assert.ok(Math.hypot(to.x - b.x, to.z - b.z) <= .15, `${model} ${to.x - t.x}, ${to.z - t.z} で止まる`)
    }
    const eye = eyeOf(b), { low, high } = s.outer, x = (low[0] + high[0]) / 2, z = (low[2] + high[2]) / 2
    assert.equal(faced(eye, { yaw: Math.atan2(b.x - x, b.z - z), pitch: -Math.atan2(eye.y - high[1] + .2, Math.hypot(b.x - x, b.z - z)) }, place.stores, place), s, loot)
  }
})
