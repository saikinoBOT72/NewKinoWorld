// 島の地面。assets/island.bin (ほどいた後) を読み、どこの高さでも答える。サーバーと画面が同じ物を使う。
import info from '#assets/island.json' with { type: 'json' }

const { points: N, step, unit, areaPoints: M } = info, HALF = (N - 1) * step / 2, ALL = N * N

export interface Land {
  points: number; step: number; half: number; areaPoints: number
  heights: Float32Array      // points × points。西から東へ、北から南へ
  kind: Uint8Array           // 0 土、1 砂、2 岩、3 道
  area: Uint8Array           // 地域の割合 (0〜255)。areaPoints × areaPoints を、自然、ミリタリー、汚染地帯、離島の順に4枚
  road: Uint8Array           // 道の真ん中からのずれ。東の分、南の分の順に2枚。1/16m刻みで128が0、遠ければ255
  height(x: number, z: number): number
}

export function readLand(raw: Uint8Array): Land {
  if (raw.length !== 5 * ALL + 5 * M * M) throw new Error(`島のデータの長さが違う: ${raw.length}`)
  const v = new Int32Array(ALL), h = new Float32Array(ALL)
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const e = raw[k]! | raw[ALL + k]! << 8
    v[k] = (e >>> 1 ^ -(e & 1)) + (i ? v[k - 1]! : 0) + (j ? v[k - N]! : 0) - (i && j ? v[k - N - 1]! : 0)
    h[k] = v[k]! * unit
  }
  const inside = (v: number) => Math.max(0, Math.min(N - 1.001, (v + HALF) / step))
  return {
    points: N, step, half: HALF, areaPoints: M, heights: h,
    kind: raw.subarray(2 * ALL, 3 * ALL), area: raw.subarray(3 * ALL, 3 * ALL + 4 * M * M), road: raw.subarray(3 * ALL + 5 * M * M),
    // 描く三角形と同じ切り方
    height(x, z) {
      const u = inside(x), w = inside(z), i = Math.floor(u), j = Math.floor(w), k = j * N + i, a = u - i, b = w - j
      const right = h[k + 1]!, down = h[k + N]!
      if (a + b < 1) return h[k]! + (right - h[k]!) * a + (down - h[k]!) * b
      const far = h[k + N + 1]!
      return far + (down - far) * (1 - a) + (right - far) * (1 - b)
    },
  }
}
