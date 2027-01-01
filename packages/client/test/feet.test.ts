// 足音: 歩いた分だけ鳴り、しゃがむと遠くへ届かず、地面と床と水で変わり、跳べば着地、はしごで段の音がする。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { BUTTON, TICK, type Step } from '#shared/protocol.ts'
import { readLand } from '#shared/land.ts'
import { move, newBody } from '#shared/move.ts'
import { placeOf } from '#shared/wild.ts'
import { Feet, soundOf } from '../src/feet.ts'

const land = readLand(new Uint8Array(gunzipSync(readFileSync('assets/island.bin')))), place = placeOf(land)
// x z から seconds 秒、buttons を押して前へ進んだときに鳴った音
function walk(x: number, z: number, seconds: number, { buttons = 0, yaw = 0, ahead = 1, press = (_: number): number => 0, y = NaN } = {}) {
  const heard: { name: string; reach: number; gain: number }[] = [], feet = new Feet({ play: (name, o) => { heard.push({ name, ...o }) } }, place, land), b = newBody(x, z, place)
  if (y === y) b.y = y
  for (let n = 0; n < seconds * TICK; n++) { move(b, { yaw, pitch: 0, right: 0, ahead, buttons: buttons | press(n) } as Step, place); feet.own(b) }
  return { heard, b }
}
// まわりに何も無い、平らな所
const spot = (() => { for (let n = 0; n < 4e4; n++) { const x = (n * 37) % 800 - 400, z = (n * 91) % 800 - 400, h = land.height(x, z); if (h > 3 && !place.boxes.near(x, z - 8, 12, -99, 99).length && [4, 8, 12, 16].every(d => Math.abs(land.height(x, z - d) - h) < 1.2)) return [x, z] as const } throw new Error('無い') })()

test('歩く、走る、しゃがむ、後ずさり', () => {
  const [stand, go, run, low, back] = [walk(...spot, 3, { ahead: 0 }), walk(...spot, 3), walk(...spot, 3, { buttons: BUTTON.run }), walk(...spot, 3, { buttons: BUTTON.crouch }), walk(...spot, 3, { ahead: -1 })].map(r => r.heard) as [W, W, W, W, W]
  assert.equal(stand.length, 0)
  for (const [name, all] of Object.entries({ go, run, low, back })) assert.ok(all.length >= 5 && all.length <= 13, `${name} ${all.length}`)
  const end = (all: W) => all.at(-1)!
  assert.ok(end(run).gain > end(go).gain * 1.5 && end(go).gain > end(low).gain * 2 && end(low).reach < .3 && end(run).reach > .95, JSON.stringify([end(run), end(go), end(low)]))
})
type W = { name: string; reach: number; gain: number }[]

test('跳ぶと着地の音が1回', () => {
  const all = walk(...spot, 2, { ahead: 0, press: n => n === 20 ? BUTTON.jump : 0 }).heard.map(h => h.name)
  assert.equal(all.length, 2)
  assert.equal(all[1], 'land')
})

test('地面と、床と、水で変わる', () => {
  const feet = new Feet({ play() {} }, place, land), names = new Set<string>()
  for (let n = 0; n < 9000; n++) { const wide = land.half * 2 - 20, x = (n * 37.3) % wide - wide / 2, z = (n * 91.7) % wide - wide / 2; names.add(feet.floor({ x, y: land.height(x, z), z })) }
  assert.deepEqual([...names].sort(), ['dirt', 'grass', 'gravel', 'sand', 'stone', 'wade'])
  assert.deepEqual([soundOf('building_store', .26), soundOf('building_store', 2), soundOf('building_jetty_tip', 1), soundOf('nature_boulder_large_tower', 2), soundOf('prop_wrecked_truck', .9)], ['stone', 'plate', 'plank', 'stone', 'plate'])
  const store = place.things.find(t => t.model === 'building_store')!, floor = store.boxes.find(b => b.high[1] - store.y < .3 && b.high[0] - b.low[0] > 5)!, jetty = place.things.find(t => t.model === 'building_jetty_middle')!.boxes.reduce((a, b) => a.high[1] > b.high[1] ? a : b)
  for (const [b, name] of [[floor, 'stone'], [jetty, 'plank']] as const) assert.equal(feet.floor({ x: (b.low[0] + b.high[0]) / 2, y: b.high[1], z: (b.low[2] + b.high[2]) / 2 }), name)
})

test('やぐらのはしごを登ると、段ごとに鳴る', () => {
  const r = place.things.find(t => t.model === 'building_watchtower_stand')!.boxes.find(b => b.climb)!, [nx, nz] = r.climb!, x = (r.low[0] + r.high[0]) / 2 - nx * .6, z = (r.low[2] + r.high[2]) / 2 - nz * .6
  const { heard, b } = walk(x, z, 2, { yaw: Math.atan2(-nx, -nz), y: land.height(x, z) })
  assert.ok(b.y - r.low[1] > 2 && heard.length >= 4 && heard.filter(h => h.name === 'plank').length >= 4, `${b.y - r.low[1]} ${JSON.stringify(heard)}`)
})
