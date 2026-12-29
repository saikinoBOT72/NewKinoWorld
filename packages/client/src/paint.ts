// 島の地面の色。種類 (土、砂、岩、道) と、地域の混ざりぐあいから1枚の絵を作る。
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import type { Land } from '#shared/land.ts'

const rgb = (c: number) => [c >> 16, c >> 8 & 255, c & 255]
// 荒廃した世界、自然、ミリタリー、汚染地帯、離島
const SETS = [
  [0x7f7257, 0x55683a, 0x7c7d5c, 0x6b6a35, 0x8e9a55],      // 土
  [0xc4ab7c, 0xb5a583, 0xbba982, 0x9a8c55, 0xe0cda0],      // 砂
  [0x7d6f5c, 0x77756c, 0x7f796c, 0x6a6450, 0x8d8372],      // 岩
].map(set => set.map(rgb))
const ROAD = rgb(0x5f5548), ROAD_KIND = 3

export function paint({ points: N, areaPoints: M, heights, kind, area }: Land, sharp: number) {
  const data = new Uint8Array(N * N * 4), c = [0, 0, 0]
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const set = kind[k] === ROAD_KIND ? null : SETS[kind[k]!]!, base = set?.[0] ?? ROAD
    for (let q = 0; q < 3; q++) c[q] = base[q]!
    if (set) {
      const u = Math.min(i / 4, M - 1.001), w = Math.min(j / 4, M - 1.001), m = Math.floor(w) * M + Math.floor(u), a = u % 1, b = w % 1
      for (let n = 0; n < 4; n++) {
        const o = n * M * M + m, t = ((area[o]! * (1 - a) + area[o + 1]! * a) * (1 - b) + (area[o + M]! * (1 - a) + area[o + M + 1]! * a) * b) / 255
        if (t) for (let q = 0; q < 3; q++) c[q]! += (set[n + 1]![q]! - base[q]!) * t
      }
    }
    // 点ごとの明るさのむら。海の底は暗く
    const s = Math.imul(k ^ k >>> 9, 0x9e3779b1) >>> 24, h = heights[k]!, shade = (.93 + s / 255 * .14) * (h < 0 ? Math.max(.35, 1 + h / 22) : 1)
    for (let q = 0; q < 3; q++) data[k * 4 + q] = Math.min(255, c[q]! * shade)
    data[k * 4 + 3] = 255
  }
  const t = new DataTexture(data, N, N)
  return Object.assign(t, { colorSpace: SRGBColorSpace, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: sharp, needsUpdate: true })
}
