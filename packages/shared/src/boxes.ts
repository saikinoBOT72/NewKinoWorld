// 当たり判定の箱 (建物、岩、木)。どれもマスにそろった向き。まわりの箱を、体の筒の太さで探す。
import body from '#content/body.json' with { type: 'json' }
import type { Piece } from './piece.ts'

export interface Point { x: number; y: number; z: number }
export interface Box { low: [number, number, number]; high: [number, number, number]; of?: Piece; climb?: [number, number] }      // of = 建てた部品の箱、climb = はしごで、登る人が向かう方 (x z)

const CELL = 3, TOUCH = .005, SOLE = .04      // 探す升目の広さ、触れただけでは当たりにしない幅、上に立てば重ならない厚み
const key = (i: number, j: number) => (i + 32768) * 65536 + j + 32768

function cells({ low, high }: Box) {
  const all: number[] = []
  for (let i = Math.floor(low[0] / CELL); i <= high[0] / CELL; i++) for (let j = Math.floor(low[2] / CELL); j <= high[2] / CELL; j++) all.push(key(i, j))
  return all
}

// 線 a→b が箱に入る所 (0〜1)。当たらなければ Infinity
export function enter(a: Point, b: Point, { low, high }: Box) {
  let from = 0, to = 1
  for (const [p, d, l, h] of [[a.x, b.x - a.x, low[0], high[0]], [a.y, b.y - a.y, low[1], high[1]], [a.z, b.z - a.z, low[2], high[2]]] as const) {
    if (!d) { if (p < l || p > h) return Infinity; continue }
    const s = (l - p) / d, t = (h - p) / d
    from = Math.max(from, Math.min(s, t))
    to = Math.min(to, Math.max(s, t))
  }
  return from <= to ? from : Infinity
}

export class Boxes {
  #map = new Map<number, Box[]>()

  add(b: Box) { for (const k of cells(b)) { const list = this.#map.get(k); if (list) list.push(b); else this.#map.set(k, [b]) } }
  // 足したのと同じ箱を消す
  drop(b: Box) { for (const k of cells(b)) this.#map.set(k, this.#map.get(k)?.filter(o => o !== b) ?? []) }

  // 筒 (真ん中 x z、半径 r、高さ low〜high) に重なる箱
  near(x: number, z: number, r: number, low: number, high: number) {
    const found: Box[] = []
    if (!this.#map.size) return found
    for (let i = Math.floor((x - r) / CELL); i <= (x + r) / CELL; i++) for (let j = Math.floor((z - r) / CELL); j <= (z + r) / CELL; j++)
      for (const b of this.#map.get(key(i, j)) ?? []) {
        if (b.high[1] <= low + .001 || b.low[1] >= high - .001) continue
        const dx = x - Math.max(b.low[0], Math.min(b.high[0], x)), dz = z - Math.max(b.low[2], Math.min(b.high[2], z))
        if (dx * dx + dz * dz < (r - TOUCH) ** 2) found.push(b)
      }
    return found
  }

  // 重なる箱があるか。only = 調べる箱を選ぶ
  meets({ low, high }: Box, only: (o: Box) => boolean = () => true) {
    return cells({ low, high }).some(k => this.#map.get(k)?.some(b => low.every((v, n) => v < b.high[n]! && high[n]! > b.low[n]!) && only(b)))
  }

  // 線 a→b が最初に当たる所 (0〜1)。当たらなければ Infinity
  ray(a: Point, b: Point) {
    let best = Infinity
    if (!this.#map.size) return best
    const dx = b.x - a.x, dz = b.z - a.z, sx = Math.sign(dx), sz = Math.sign(dz)
    let i = Math.floor(a.x / CELL), j = Math.floor(a.z / CELL)
    let tx = sx ? ((i + (sx > 0 ? 1 : 0)) * CELL - a.x) / dx : Infinity, tz = sz ? ((j + (sz > 0 ? 1 : 0)) * CELL - a.z) / dz : Infinity
    for (;;) {
      for (const box of this.#map.get(key(i, j)) ?? []) best = Math.min(best, enter(a, b, box))
      const next = Math.min(tx, tz)
      if (best <= next || next > 1) return best
      if (tx < tz) { i += sx; tx += CELL / Math.abs(dx) } else { j += sz; tz += CELL / Math.abs(dz) }
    }
  }

  // その点にある箱のうち、線 a→b が最初に入る物。of = 建てた部品
  under(a: Point, b: Point, at: Point) {
    let best = Infinity, box: Box | null = null
    for (const o of this.near(at.x, at.z, TOUCH * 4, -Infinity, Infinity)) { const t = enter(a, b, o); if (t < best) { best = t; box = o } }
    return box
  }

  // 高さ top までに足をのせられる、いちばん高い面
  floor(x: number, z: number, r: number, top: number) {
    let y = -Infinity
    for (const b of this.near(x, z, r, -Infinity, Infinity)) if (b.high[1] <= top + .001) y = Math.max(y, b.high[1])
    return y
  }
}

// 箱が、立っている人に重なるか
export function crosses({ low, high }: Box, { x, y, z }: Point) {
  const dx = x - Math.max(low[0], Math.min(high[0], x)), dz = z - Math.max(low[2], Math.min(high[2], z))
  return Math.hypot(dx, dz) < body.radius && y < high[1] - SOLE && y + body.stand.height > low[1]
}
