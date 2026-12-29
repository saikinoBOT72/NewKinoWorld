// 島の輪かくと地域。海岸線からの距離、砂浜かがけか、地域の割合を返す。
import { clamp, mix, noise, smooth } from './noise.mjs'

const TURN = Math.PI * 2, CELL = 8

export function makeShape({ coast, regions, zones, blend, seed }, half) {
  const shake = (x, z, seed) => noise(x / 90, z / 90, seed) * 20 + noise(x / 36, z / 36, seed + 5) * 8
  const main = closed(coast.line)
  const islets = coast.islets.map(({ at, r, long, turn }) => Array.from({ length: Math.ceil(TURN * r / 5) }, (_, n, count = Math.ceil(TURN * r / 5)) => {
    const a = n / count * TURN, b = turn * TURN / 360, u = Math.cos(a) * r * long, v = Math.sin(a) * r
    return [at[0] + u * Math.cos(b) - v * Math.sin(b), at[1] + u * Math.sin(b) + v * Math.cos(b), 1]
  }))
  const blobs = [main, ...islets].map(line => line.map(([x, z, b]) => [x + shake(x, z, seed), z + shake(x, z, seed + 1), b]))
    .map(line => ({ line, box: [0, 1].flatMap(k => [Math.min(...line.map(p => p[k])), Math.max(...line.map(p => p[k]))]) }))

  const n = 2 * half / CELL + 1, dist = new Float32Array(n * n), beach = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * CELL - half, z = j * CELL - half
    let best = -1e9, soft = 0
    for (const { line, box } of blobs) {
      if (-Math.max(box[0] - x, x - box[1], box[2] - z, z - box[3]) < best) continue      // どうやっても近くならない
      const [d, b] = toLine(line, x, z)
      if (d > best) { best = d; soft = b }
    }
    dist[j * n + i] = best
    beach[j * n + i] = clamp(soft)
  }
  for (let t = 0; t < 3; t++) { blur(beach, n, 1, 6); blur(beach, n, n, 6) }      // 切り替わりが段差にならないように

  const names = Object.keys(regions), bend = (x, z) => [x + noise(x / 70, z / 70, seed + 9) * 22, z + noise(x / 70, z / 70, seed + 10) * 22]
  return {
    names,
    coast: (x, z) => sample(dist, n, half, x, z),
    beach: (x, z) => sample(beach, n, half, x, z),
    // 端の世界4つの割合。残りが荒廃した世界
    weights(x, z) {
      const [u, v] = bend(x, z)
      return names.map(k => smooth(-blend, blend, toLine(regions[k], u, v)[0]))
    },
    // 区画の番号
    zone(x, z) {
      const [u, v] = bend(x, z)
      return zones.list.findIndex(o => o.r ? Math.hypot(x - o.at[0], z - o.at[1]) < o.r : o.line || o.region ? toLine(o.line ?? regions[o.region], u, v)[0] > 0 : true)
    },
  }
}

// 横 (step = 1) か縦 (step = n) に、r マスぶんならす
function blur(map, n, step, r) {
  const line = new Float32Array(n)
  for (let j = 0; j < n; j++) {
    const first = j * (step === 1 ? n : 1)
    for (let i = 0; i < n; i++) line[i] = map[first + i * step]
    for (let i = 0; i < n; i++) {
      let sum = 0
      for (let o = -r; o <= r; o++) sum += line[clamp(i + o, 0, n - 1)]
      map[first + i * step] = sum / (2 * r + 1)
    }
  }
}

// 点を順に通る、なめらかな輪。5mおき
function closed(p) {
  const out = [], n = p.length
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(o => p[(i + o + n) % n]), count = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 5)
    for (let k = 0; k < count; k++) {
      const t = k / count, q = v => b[v] + .5 * t * (c[v] - a[v] + t * (2 * a[v] - 5 * b[v] + 4 * c[v] - d[v] + t * (3 * (b[v] - c[v]) + d[v] - a[v])))
      out.push([q(0), q(1), mix(b[2], c[2], t)])
    }
  }
  return out
}

// 線で囲んだ形への距離 (中が正) と、いちばん近い所の3つめの値
function toLine(line, x, z) {
  let best = Infinity, value = 0, inside = false
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, az] = line[j], [bx, bz] = line[i], ex = bx - ax, ez = bz - az
    const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))
    const d = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2
    if (d < best) { best = d; value = line[i][2] }
    if (az > z !== bz > z && x < ex * (z - az) / ez + ax) inside = !inside
  }
  return [Math.sqrt(best) * (inside ? 1 : -1), value]
}
function sample(map, n, half, x, z) {
  const u = clamp((x + half) / CELL, 0, n - 1.001), v = clamp((z + half) / CELL, 0, n - 1.001), i = Math.floor(u), j = Math.floor(v), k = j * n + i
  return mix(mix(map[k], map[k + 1], u - i), mix(map[k + n], map[k + n + 1], u - i), v - j)
}
