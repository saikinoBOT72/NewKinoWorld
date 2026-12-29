// 島の下地を作る。content/island.json → assets/island.bin (高さ、地面の種類、地域の割合)。
//   npm run island     毎回同じ結果になる。検査に落ちたら書かない
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { checkIsland } from './island/check.mjs'
import { makeLand } from './island/land.mjs'
import { clamp, mix, noise } from './island/noise.mjs'
import { makeRoads } from './island/road.mjs'
import { makeShape } from './island/shape.mjs'

const STEP = 2, HALF = 1536, N = 2 * HALF / STEP + 1, UNIT = 1 / 64, COARSE = 4      // 高さの刻みは約1.6cm。地域は8mおき
const at = (map, x, z) => {
  const u = clamp((x + HALF) / STEP, 0, N - 1.001), v = clamp((z + HALF) / STEP, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), k = j * N + i
  return mix(mix(map[k], map[k + 1], u - i), mix(map[k + N], map[k + N + 1], u - i), v - j)
}
const grid = { N, STEP, HALF, at }
const plan = JSON.parse(readFileSync('content/island.json', 'utf8'))
delete plan.places.about
const { models } = JSON.parse(readFileSync('assets/models.json', 'utf8'))
for (const p of Object.values(plan.places)) if (p.model) p.tall = models[p.model].box[4]

const shape = makeShape(plan, HALF), h = makeLand(plan, shape, grid), roads = makeRoads(plan, h, grid)
for (let k = 0; k < N * N; k++) h[k] = Math.round(h[k] / UNIT) * UNIT

// 地面の種類: 0 土、1 砂、2 岩、3 道、4 施設の敷地
const kind = new Uint8Array(N * N)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const k = j * N + i, x = i * STEP - HALF, z = j * STEP - HALF, l = Math.max(i - 1, 0), r = Math.min(i + 1, N - 1), u = Math.max(j - 1, 0), d = Math.min(j + 1, N - 1)
  const slope = Math.hypot(h[j * N + r] - h[j * N + l], h[d * N + i] - h[u * N + i]) / (2 * STEP), rag = noise(x / 14, z / 14, plan.seed + 60)
  kind[k] = roads.pad[k] ? 4 : roads.road(k) ? 3 : slope > .72 + rag * .12 ? 2 : h[k] < 2.1 + rag * .7 && shape.coast(x, z) < 75 ? 1 : 0
}
// 地域の割合 (0〜255)。地域ごとに1枚
const M = (N - 1) / COARSE + 1, area = new Uint8Array(M * M * shape.names.length)
for (let j = 0; j < M; j++) for (let i = 0; i < M; i++)
  shape.weights(i * COARSE * STEP - HALF, j * COARSE * STEP - HALF).forEach((w, n) => { area[(n * M + j) * M + i] = Math.round(w * 255) })
const weight = (k, n) => area[(n * M + Math.round(Math.floor(k / N) / COARSE)) * M + Math.round(k % N / COARSE)]

const { bad, say } = checkIsland(plan, { h, kind, weight, roads }, grid)
console.log(say.map(s => '○ ' + s).join('\n'))
if (bad.length) { console.error(bad.map(s => '× ' + s).join('\n')); process.exitCode = 1 }
if (!bad.length || process.argv.includes('--force')) save()

// 高さは、まわりから予想した値との差にすると小さくなる
function save() {
  const low = new Uint8Array(N * N), high = new Uint8Array(N * N)
  const v = Int32Array.from(h, y => Math.round(y / UNIT))
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, a = i ? v[k - 1] : 0, b = j ? v[k - N] : 0, c = i && j ? v[k - N - 1] : 0
    const d = v[k] - (a + b - c), e = d << 1 ^ d >> 31
    low[k] = e & 255; high[k] = e >> 8
  }
  const file = gzipSync(Buffer.concat([low, high, kind, area]), { level: 9 })
  writeFileSync('assets/island.bin', file)
  const places = Object.fromEntries(Object.entries(roads.spots).filter(([id]) => plan.places[id]).map(([id, s]) => [id, { name: plan.places[id].name, model: plan.places[id].model, at: [s.at[0], s.y, s.at[1]] }]))
  writeFileSync('assets/island.json', JSON.stringify({ about: 'npm run island が作る。gzip: 高さの下位、上位 (左+上-左上との差)、種類、地域', points: N, step: STEP, unit: UNIT, areaPoints: M, areas: shape.names, places }, null, 1) + '\n')
  console.log(`assets/island.bin ${(file.length / 1024).toFixed(0)}KB`)
}
