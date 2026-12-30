// 1軒の家を、離れて見る1つの塊にする。外のいろいろな向きから粗い絵を描き、写らない面 (外から見えない面) を捨てる。裏側 (lumper.ts) で動く。
export interface Form { pos: Float32Array; normal: Int8Array; uv: Float32Array; index: ArrayLike<number> }      // normal は4つ組
export const ROW = 6      // 部品1つの並び: 形の番号、向きの cos と sin、x、y、z

// 近めと遠くの、絵の1画素 (m) と、残す面が全部の絵に写る画素の数。窓の奥の少しだけ見える面は、反対の壁の裏で足りる
const FINE = [[.05, 3], [.08, 10]] as const
// 見る向き [まわり, 高さ]。横、斜め上、斜め下、真上
const WAYS = [[0, Math.PI / 2], ...[[16, .06], [16, .5], [8, -.35]].flatMap(([n, up]) => Array.from({ length: n! }, (_, a) => [(a + .37) * Math.PI * 2 / n!, up!]))] as [number, number][]

// level = 0 近め、1 遠く
export function lump(forms: Form[], rows: Float32Array, level: number): Form {
  const [dot, least] = FINE[level]!
  // 全部の部品を、世界の場所に置く
  const parts: Form[] = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let r = 0; r < rows.length; r += ROW) {
    const [form, c, s, x, y, z] = rows.subarray(r, r + ROW) as unknown as [number, number, number, number, number, number], { pos: p, normal: n, uv, index } = forms[form]!
    const pos = new Float32Array(p.length), normal = new Int8Array(n.length)
    for (let i = 0; i < p.length; i += 3) {
      pos[i] = c * p[i]! + s * p[i + 2]! + x; pos[i + 1] = p[i + 1]! + y; pos[i + 2] = c * p[i + 2]! - s * p[i]! + z
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, pos[i + k]!); hi[k] = Math.max(hi[k]!, pos[i + k]!) }
    }
    for (let i = 0; i < n.length; i += 4) { normal[i] = Math.round(c * n[i]! + s * n[i + 2]!); normal[i + 1] = n[i + 1]!; normal[i + 2] = Math.round(c * n[i + 2]! - s * n[i]!) }
    parts.push({ pos, normal, uv, index })
  }

  // 写った画素を、面ごとに数える
  const seen = parts.map(f => new Uint32Array(f.index.length / 3)), start = seen.map((_, n) => seen.slice(0, n).reduce((sum, a) => sum + a.length, 0)), all = new Uint32Array(seen.reduce((sum, a) => sum + a.length, 0))
  for (const way of WAYS) look(parts, start, lo, hi, way, all, dot)

  const pos: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
  parts.forEach((f, n) => {
    const made = new Map<number, number>()
    for (let i = 0; i < f.index.length; i += 3) if (all[start[n]! + i / 3]! >= least) {
      for (let k = 0; k < 3; k++) {
        const v = f.index[i + k]!
        if (!made.has(v)) { made.set(v, pos.length / 3); for (let m = 0; m < 3; m++) pos.push(f.pos[v * 3 + m]!); for (let m = 0; m < 4; m++) normal.push(f.normal[v * 4 + m]!); uv.push(f.uv[v * 2]!, f.uv[v * 2 + 1]!) }
        index.push(made.get(v)!)
      }
    }
  })
  return { pos: new Float32Array(pos), normal: new Int8Array(normal), uv: new Float32Array(uv), index: new Uint32Array(index) }
}

// 遠くの1つの向きから見た絵。いちばん手前の面の番号を画素ごとに残し、count に足す
function look(parts: Form[], start: number[], lo: number[], hi: number[], [round, up]: [number, number], count: Uint32Array, dot: number) {
  const c = Math.cos(round), s = Math.sin(round), C = Math.cos(up), S = Math.sin(up), out = [c * C, S, s * C], over = [-s, 0, c], high = [-c * S, C, -s * S]      // 目の方、右、上
  const ends = (a: number[]) => [0, 1, 2].reduce(([l, h], k) => [l! + Math.min(a[k]! * lo[k]!, a[k]! * hi[k]!), h! + Math.max(a[k]! * lo[k]!, a[k]! * hi[k]!)], [0, 0]) as [number, number]
  const [x0, x1] = ends(over), [y0, y1] = ends(high), W = Math.ceil((x1 - x0) / dot) + 1, H = Math.ceil((y1 - y0) / dot) + 1, depth = new Float32Array(W * H).fill(-Infinity), face = new Int32Array(W * H).fill(-1)
  parts.forEach(({ pos, index }, n) => {
    const at = new Float32Array(pos.length)
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i]!, y = pos[i + 1]!, z = pos[i + 2]!
      at[i] = (x * over[0]! + z * over[2]! - x0) / dot - .5; at[i + 1] = (x * high[0]! + y * high[1]! + z * high[2]! - y0) / dot - .5; at[i + 2] = x * out[0]! + y * out[1]! + z * out[2]!
    }
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i]! * 3, b = index[i + 1]! * 3, d = index[i + 2]! * 3, ax = at[a]!, ay = at[a + 1]!, az = at[a + 2]!, bx = at[b]! - ax, by = at[b + 1]! - ay, dx = at[d]! - ax, dy = at[d + 1]! - ay, size = bx * dy - dx * by
      if (Math.abs(size) < 1e-6) continue
      const right = Math.min(W - 1, ax + Math.max(0, bx, dx)), top = Math.min(H - 1, ay + Math.max(0, by, dy)), left = Math.max(0, Math.ceil(ax + Math.min(0, bx, dx))), bz = at[b + 2]! - az, dz = at[d + 2]! - az
      for (let y = Math.max(0, Math.ceil(ay + Math.min(0, by, dy))); y <= top; y++) for (let x = left; x <= right; x++) {
        const u = ((x - ax) * dy - dx * (y - ay)) / size, v = (bx * (y - ay) - (x - ax) * by) / size
        if (u < 0 || v < 0 || u + v > 1) continue
        const z = az + bz * u + dz * v, k = y * W + x
        if (z > depth[k]!) { depth[k] = z; face[k] = start[n]! + i / 3 }
      }
    }
  })
  for (const f of face) if (f >= 0) count[f]!++
}
