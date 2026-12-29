// 乱れの元。整数の計算だけで作り、どの機械でも同じ値にする。
const FADE = t => t * t * t * (t * (t * 6 - 15) + 10)
const GRAD = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7071, .7071], [-.7071, .7071], [.7071, -.7071], [-.7071, -.7071]]

export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

export function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177) | 0
  h = Math.imul(h ^ h >>> 13, 1274126177)
  return (h ^ h >>> 16) >>> 0
}

// おおよそ -1〜1
export function noise(x, y, seed) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j
  const at = (a, b) => { const g = GRAD[hash(i + a, j + b, seed) & 7]; return g[0] * (u - a) + g[1] * (v - b) }
  return 1.5 * mix(mix(at(0, 0), at(1, 0), FADE(u)), mix(at(0, 1), at(1, 1), FADE(u)), FADE(v))
}
export function layers(x, y, seed, count = 4) {
  let sum = 0, size = 1, all = 0
  for (let n = 0; n < count; n++) { sum += size * noise(x, y, seed + n); all += size; size *= .5; x *= 2.03; y *= 2.03 }
  return sum / all
}
// 尾根のとがった山。0〜1
export function ridges(x, y, seed, count = 5) {
  let sum = 0, size = 1, all = 0, keep = 1
  for (let n = 0; n < count; n++) {
    const r = (1 - Math.abs(noise(x, y, seed + n))) ** 2
    sum += r * size * keep; all += size; keep = clamp(r * 1.6); size *= .5; x *= 2.1; y *= 2.1
  }
  return sum / all
}
