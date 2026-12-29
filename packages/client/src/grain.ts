// くり返して敷けるむらの絵1枚。地面、海、空、草の置き方が同じこれを使う。
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

const SIZE = 256, CELLS = 16, STONE = .7      // 絵の一辺、かけらの数 (一辺)、小石にならない割合

const hash = (x: number, y: number, seed: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177) | 0
  h = Math.imul(h ^ h >>> 13, 1274126177)
  return ((h ^ h >>> 16) >>> 0) / 2 ** 32
}
const wrap = (v: number, n: number) => (v % n + n) % n

// 赤と緑 = かけらごとの乱数、青 = なだらかなむら (真ん中が半分)、透明度 = 小石のふくらみ
export const DATA = make()
function make() {
  const data = new Uint8Array(SIZE * SIZE * 4), soft = new Float32Array(SIZE * SIZE)
  let low = Infinity, high = -Infinity
  for (let y = 0, k = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, k++) {
    let sum = 0
    for (let n = 0, count = 4, size = 1; n < 5; n++, count *= 2, size *= .55) {
      const u = x / SIZE * count, v = y / SIZE * count, i = Math.floor(u), j = Math.floor(v), a = (u - i) ** 2 * (3 - 2 * (u - i)), b = (v - j) ** 2 * (3 - 2 * (v - j))
      const at = (p: number, q: number) => hash(wrap(i + p, count), wrap(j + q, count), n)
      sum += size * ((at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b)
    }
    soft[k] = sum
    low = Math.min(low, sum); high = Math.max(high, sum)

    const u = x / SIZE * CELLS, v = y / SIZE * CELLS
    let best = 9, ci = 0, cj = 0      // 角ばったかけらにするため、距離は斜めの升で測る
    for (let j = Math.floor(v) - 1; j <= v + 1; j++) for (let i = Math.floor(u) - 1; i <= u + 1; i++) {
      const p = wrap(i, CELLS), q = wrap(j, CELLS), s = i + .1 + .8 * hash(p, q, 11) - u, t = j + .1 + .8 * hash(p, q, 12) - v, d = Math.max(Math.hypot(s, t), Math.abs(s * .9 + t * .62), Math.abs(s * .5 - t * 1.05))
      if (d < best) { best = d; ci = p; cj = q }
    }
    data[k * 4] = hash(ci, cj, 13) * 255
    data[k * 4 + 1] = hash(ci, cj, 14) * 255
    data[k * 4 + 3] = hash(ci, cj, 15) > STONE ? Math.max(0, 1 - best * (2.2 + 3.5 * hash(ci, cj, 16))) * 255 : 0
  }
  for (let k = 0; k < soft.length; k++) data[k * 4 + 2] = (soft[k]! - low) / (high - low) * 255
  return data
}
// 絵の青を、1枚を1とした位置で読む (GPUと同じ所の値)
export const soft = (u: number, v: number) => DATA[(wrap(Math.floor(v * SIZE), SIZE) * SIZE + wrap(Math.floor(u * SIZE), SIZE)) * 4 + 2]! / 255

export function makeGrain() {
  const t = new DataTexture(DATA, SIZE, SIZE)
  return Object.assign(t, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true })
}
