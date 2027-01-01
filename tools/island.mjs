// 島を作る。content/island.json → assets/island.bin (高さ、地面の種類、地域の割合、区画、道からのずれ) と wild.json (木と岩)。
//   npm run island     毎回同じ結果になる。検査に落ちたら書かない
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { checkIsland } from './island/check.mjs'
import { harborKind } from './island/harbor.mjs'
import { makeLand } from './island/land.mjs'
import { clamp, mix, noise } from './island/noise.mjs'
import { makeRoads } from './island/road.mjs'
import { makeShape } from './island/shape.mjs'
import { makeWild } from './island/wild.mjs'
import { readLand } from '#shared/land.ts'

const STEP = 2, HALF = 1536, N = 2 * HALF / STEP + 1, UNIT = 1 / 64, COARSE = 4      // 高さの刻みは約1.6cm。地域は8mおき
const at = (map, x, z) => {
  const u = clamp((x + HALF) / STEP, 0, N - 1.001), v = clamp((z + HALF) / STEP, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), k = j * N + i
  return mix(mix(map[k], map[k + 1], u - i), mix(map[k + N], map[k + N + 1], u - i), v - j)
}
const grid = { N, STEP, HALF, at }
const plan = JSON.parse(readFileSync('content/island.json', 'utf8'))

const shape = makeShape(plan, HALF), h = makeLand(plan, shape, grid), roads = makeRoads(plan, h, grid)
for (let k = 0; k < N * N; k++) h[k] = Math.round(h[k] / UNIT) * UNIT

// 地面の種類: 0 土、1 砂、2 岩、3 道
const kind = new Uint8Array(N * N)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const k = j * N + i, x = i * STEP - HALF, z = j * STEP - HALF, l = Math.max(i - 1, 0), r = Math.min(i + 1, N - 1), u = Math.max(j - 1, 0), d = Math.min(j + 1, N - 1)
  const slope = Math.hypot(h[j * N + r] - h[j * N + l], h[d * N + i] - h[u * N + i]) / (2 * STEP), rag = noise(x / 14, z / 14, plan.seed + 60)
  kind[k] = roads.on(k) ? 3 : harborKind(plan.harbor, x, z) ?? (slope > .72 + rag * .12 ? 2 : h[k] < 2.1 + rag * .7 && shape.coast(x, z) < 75 ? 1 : 0)
}
// 地域の割合 (0〜255)。地域ごとに1枚
const M = (N - 1) / COARSE + 1, area = new Uint8Array(M * M * shape.names.length), zone = new Uint8Array(M * M)
for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
  const x = i * COARSE * STEP - HALF, z = j * COARSE * STEP - HALF
  shape.weights(x, z).forEach((w, n) => { area[(n * M + j) * M + i] = Math.round(w * 255) })
  zone[j * M + i] = shape.zone(x, z)
}
const cell = k => Math.round(Math.floor(k / N) / COARSE) * M + Math.round(k % N / COARSE)
const weight = (k, n) => area[n * M * M + cell(k)], zoneAt = k => zone[cell(k)]

const { bad, say, zones } = checkIsland(plan, { h, kind, weight, zoneAt, roads }, grid), raw = pack()
const wild = makeWild(plan, { kind, height: readLand(raw).height, road: (x, z) => roads.far(Math.round((z + HALF) / STEP) * N + Math.round((x + HALF) / STEP)) }, grid)
bad.push(...wild.bad); say.push(...wild.say)
console.log(say.map(s => '○ ' + s).join('\n'))
if (bad.length) { console.error(bad.map(s => '× ' + s).join('\n')); process.exitCode = 1 }
if (!bad.length || process.argv.includes('--force')) save()

// 高さは、まわりから予想した値との差にすると小さくなる
function pack() {
  const low = new Uint8Array(N * N), high = new Uint8Array(N * N)
  const v = Int32Array.from(h, y => Math.round(y / UNIT))
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, a = i ? v[k - 1] : 0, b = j ? v[k - N] : 0, c = i && j ? v[k - N - 1] : 0
    const d = v[k] - (a + b - c), e = d << 1 ^ d >> 31
    low[k] = e & 255; high[k] = e >> 8
  }
  return Buffer.concat([low, high, kind, area, zone, roads.side])
}

function save() {
  const file = gzipSync(raw, { level: 9 })
  writeFileSync('assets/island.bin', file)
  writeFileSync('assets/island.json', JSON.stringify({ about: 'npm run island が作る。gzip: 高さの下位、上位 (左+上-左上との差)、種類、地域、区画、道からのずれ', points: N, step: STEP, unit: UNIT, areaPoints: M, areas: shape.names, zones }, null, 1) + '\n')
  const things = Object.entries(wild.things).map(([id, at]) => `    ${JSON.stringify(id)}: ${JSON.stringify(at)}`).join(',\n')
  writeFileSync('assets/wild.json', `{\n  "about": "npm run island が作る。物の角のマス [東, 南] と向き (0〜3) の3つずつ",\n  "things": {\n${things}\n  }\n}\n`)
  console.log(`assets/island.bin ${(file.length / 1024).toFixed(0)}KB`)
}
