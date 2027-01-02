// 本番の島に置いた木と岩: 浮かない、マスにそろう、岩に上がれる、幹で止まる、弾が当たる。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import models from '#assets/models.json' with { type: 'json' }
import { LANDS } from '#shared/bounds.ts'
import { readLand } from '#shared/land.ts'
import { move, newBody, trapped } from '#shared/move.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { CELL, PIECES, WIDE } from '#shared/piece.ts'
import { wall } from '#shared/shot.ts'
import { placeOf } from '#shared/wild.ts'
import { waterAt } from '#shared/water.ts'
import { seeded } from './fake.ts'

const place = placeOf(readLand(gunzipSync(readFileSync(new URL('../../../assets/island.bin', import.meta.url)))))
const TREE = /^nature_(conifer|bare|dead)/      // 立っている木

test('木と岩は、地面と水面から浮かず、箱が形とだいたい重なる', () => {
  for (const t of place.things) {
    const [x0, , z0, x1, y1, z1] = models.models[t.model as 'nature_stump_conifer_cut'].box as [number, number, number, number, number, number], odd = t.turn % 2
    const low = [0, 1, 2].map(k => Math.min(...t.boxes.map(b => b.low[k]!))), high = [0, 1, 2].map(k => Math.max(...t.boxes.map(b => b.high[k]!)))
    // 足元の箱だけを見る。クレーンの腕は海の上へ張り出す
    assert.ok(low[1]! <= Math.min(...t.boxes.filter(b => b.low[1] < low[1]! + .5).map(b => { const x = (b.low[0] + b.high[0]) / 2, z = (b.low[2] + b.high[2]) / 2; return Math.max(place.height(x, z), waterAt(x, z), place.boxes.floor(x, z, .1, t.y + .001)) })) + .001, `${t.model} が浮く`)
    assert.ok(Number.isInteger(t.x * 4) && Number.isInteger(t.z * 4))
    assert.ok(high[1]! - t.y < y1 + .26 && high[0]! - low[0]! < (odd ? z1 - z0 : x1 - x0) + .3)
  }
})

test('大きい岩は、歩きと跳びで上に立てる。幹は通れず、弾も止まる', () => {
  const go = (x: number, z: number, yaw: number, jump: boolean) => {
    const b = newBody(x, z, place)
    let top = -Infinity
    for (let n = 0; n < TICK * 3; n++) { move(b, { right: 0, ahead: 1, yaw, pitch: 0, buttons: jump && n % 10 === 0 ? BUTTON.jump : 0 }, place); top = Math.max(top, b.y) }
    return { b, top }
  }
  const rocks = place.things.filter(t => t.model.startsWith('nature_boulder_large')), up = rocks.filter(t => [0, 1, 2, 3].some(n => {
    const yaw = n * Math.PI / 2, { top } = go(t.x + Math.sin(yaw) * 2.6, t.z + Math.cos(yaw) * 2.6, yaw, true)
    return top > t.y + 1.2
  }))
  assert.ok(up.length > rocks.length * .8, `${up.length} / ${rocks.length}`)
  for (const t of place.things.filter(t => TREE.test(t.model)).filter((_, n) => n % 6 === 0)) {
    const { low, high } = t.boxes[0]!, x = (low[0] + high[0]) / 2, z = (low[2] + high[2]) / 2
    const y = t.y + .9, hit = wall({ x, y, z: z + .8 }, { x, y, z: z - .8 }, place)
    assert.ok(hit < 1)
    const b = newBody(x, z + 1, place)
    for (let n = 0; n < TICK; n++) { move(b, { right: 0, ahead: 1, yaw: 0, pitch: 0, buttons: 0 }, place); assert.equal(trapped(b, place).length, 0) }
  }
})

test('岩にもぐりこんでも、はまらない。どこかの向きへは必ず出られる', () => {
  const random = seeded(5)
  for (const t of place.things.filter(t => !TREE.test(t.model))) {
    const b = newBody(t.x + 1.5, t.z + 1.5, place), step = (yaw: number) => move(b, { right: 0, ahead: 1, yaw, pitch: 0, buttons: 0 }, place)
    for (let n = 0; n < 4; n++) { const yaw = Math.atan2(b.x - t.x, b.z - t.z) + random() - .5; for (let k = 0; k < TICK; k++) step(yaw) }
    const was = { ...b }, free = [0, 1, 2, 3, 4, 5, 6, 7].some(n => {
      Object.assign(b, was)
      for (let k = 0; k < TICK; k++) step(n * Math.PI / 4)
      return Math.hypot(b.x - was.x, b.z - was.z) > 1
    })
    assert.ok(free, `${t.model} ${t.x} ${t.z}`)
  }
})

test('家は、作り込んだ土地のどこにも建てられ、境目をまたいでも建てられるが、外には建てられない', () => {
  const kind = PIECES.findIndex(p => p.shape === 'slab' && p.ground)
  const share = (x0: number, z0: number, wide: number, deep: number) => {
    let ok = 0, all = 0
    for (let z = z0; z < z0 + deep; z += 24) for (let x = x0; x < x0 + wide; x += 24) {
      if (place.height(x, z) < 1) continue
      const i = Math.floor(x / CELL), j = Math.floor(z / CELL), h = Math.ceil(Math.max(...[0, WIDE].flatMap(a => [0, WIDE].map(b => place.height((i + a) * CELL, (j + b) * CELL)))) / CELL)
      all++
      if ([0, 1].some(up => place.frame.free(kind, { i, h: h + up, j, turn: 0 }, { x, y: h * CELL, z, yaw: 0, pitch: 0, crouch: false }, []))) ok++
    }
    return ok / all
  }
  for (const { x, z, size } of LANDS) assert.ok(share(x + 2, z + 2, size - 4, size - 4) > .6, `${x} ${z}: ${share(x + 2, z + 2, size - 4, size - 4)}`)
  const [first, east, north] = LANDS as [typeof LANDS[0], typeof LANDS[0], typeof LANDS[0]]
  assert.ok(share(first.x + 2, east.z - 1, 380, 1) > .6)
  assert.ok(share(east.x - 1, north.z + 2, 1, 380) > .6)
  assert.equal(share(north.x - 60, north.z, 48, 300), 0)
  assert.equal(share(east.x, east.z + east.size + 8, 380, 48), 0)
})
