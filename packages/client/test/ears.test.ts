// 音: 遠いほど小さく、壁の向こうと屋内が分かり、海の向きが合う。音の表とファイルがそろう。
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import stations from '#content/stations.json' with { type: 'json' }
import table from '#content/sounds.json' with { type: 'json' }
import { Boxes, type Box } from '#shared/boxes.ts'
import { COMPASS, hidden, loudness, seaward, shelter } from '../src/ears.ts'

const box = (low: Box['low'], high: Box['high']): Box => ({ low, high }), room = (...all: Box[]) => { const boxes = new Boxes(); all.forEach(b => boxes.add(b)); return { boxes } }

test('遠いほど小さく、聞こえなくなる距離で0', () => {
  const all = [0, 3, 6, 20, 50, 79, 80, 200].map(d => loudness(d, 6, 80))
  assert.deepEqual([all[0], all[2], all.at(-2), all.at(-1)], [1, 1, 0, 0])
  all.slice(3).forEach((v, n) => assert.ok(v <= all[n + 2]!))
})

test('壁の向こうは隠れ、音を出す物の箱では隠れない', () => {
  const eye = { x: 0, y: 1.6, z: 0 }, at = { x: 10, y: 1, z: 0 }, own = box([9, 0, -1], [11, 2, 1]), wall = box([5, 0, -3], [5.2, 3, 3])
  assert.deepEqual([hidden(eye, at, room(own), own), hidden(eye, at, room(own)), hidden(eye, at, room(own, wall), own), hidden(eye, at, room())], [false, true, true, false])
})

test('屋内は、屋根と壁があるほどこもる', () => {
  const eye = { x: 0, y: 1.6, z: 0 }, roof = box([-3, 3, -3], [3, 3.2, 3]), walls = [box([-3, 0, -3], [3, 3, -2.8]), box([-3, 0, 2.8], [3, 3, 3]), box([-3, 0, -3], [-2.8, 3, 3]), box([2.8, 0, -3], [3, 3, 3])]
  const [open, porch, home] = [room(), room(roof), room(roof, ...walls)].map(p => shelter(eye, p).closed) as [number, number, number]
  assert.equal(open, 0)
  assert.ok(porch > 0 && porch < .5 && home > .95, `${porch} ${home}`)
  assert.equal(shelter(eye, room(...walls)).closed, 0)
  assert.equal(shelter(eye, room(roof)).under, roof)
})

test('海は、ある向きだけに、岸までの遠さで見つかる', () => {
  const height = (x: number) => x > 21 ? -1 : 2, all = Array.from({ length: COMPASS }, (_, n) => seaward({ x: 0, z: 1500 }, n, { height }))
  assert.ok(Math.abs(all[COMPASS / 4]! - 21) < 1.5, String(all))
  assert.equal(all[COMPASS * 3 / 4], Infinity)
})

test('表の名前ごとに音のファイルと出どころがあり、施設の名前も合う', () => {
  const files = new Set(readdirSync('assets/sounds').map(f => f.replace(/-\d+\.mp3$/, ''))), source = readFileSync('packages/client/src/nature.ts', 'utf8') + readFileSync('packages/client/src/cues.ts', 'utf8') + readFileSync('packages/client/src/feet.ts', 'utf8') + readFileSync('packages/client/src/bangs.ts', 'utf8')
  for (const name of Object.keys(table.list)) assert.ok(files.has(name), name)
  for (const name of files) assert.ok(name in table.from, name)
  for (const name of Object.keys(table.floors)) assert.ok(files.has(name), name)
  for (const [id, { ring }] of Object.entries(table.hums)) assert.ok(files.has(ring) && stations.list.some(k => k.id === id), id)
  for (const [, name] of source.matchAll(/(?:play|ring)\('(\w+)'/g)) assert.ok(files.has(name!), name)
})
