// 建てた部品の全部を、立体のマスで持つ。置けるか、どこを見ているか。サーバーと画面が同じこれを使う。
import table from '#content/pieces.json' with { type: 'json' }
import type { Box, Point } from './boxes.ts'
import { ahead, eyeOf } from './loose.ts'
import type { Place } from './move.ts'
import { CELL, PIECES, WIDE, aligned, inside, joins, middle, pieceOf, props, takes, type Cell, type Piece, type Raised } from './piece.ts'
import { along, wall } from './shot.ts'
import { crosses } from './station.ts'

type Man = Point & { yaw: number; pitch: number; crouch: boolean }
const { reach: REACH, legs: LEGS } = table, SEA = .1, SKIN = .04, SNAP = 1.6, SAME = .001      // 土台を置ける地面の低さ、触れてもよい幅、隣の土台に吸い付く近さ、計算の細かさ (m)

export class Frame {
  #place: Place
  #all = new Map<number, Piece>()
  #taken = new Map<number, Piece>()      // ふさいでいる場所から
  constructor(place: Place) { this.#place = place }

  get all() { return [...this.#all.values()] }
  get size() { return this.#all.size }
  get(id: number) { return this.#all.get(id) }

  add(r: Raised): Piece {
    const p = pieceOf(r)
    this.#all.set(p.id, p)
    for (const k of takes(p.kind, p)) this.#taken.set(k, p)
    p.boxes.forEach(b => this.#place.boxes.add(b))
    return p
  }
  drop(id: number): Piece | null {
    const p = this.#all.get(id)
    if (!p) return null
    this.#all.delete(id)
    for (const k of takes(p.kind, p)) this.#taken.delete(k)
    p.boxes.forEach(b => this.#place.boxes.drop(b))
    return p
  }
  clear() { for (const id of [...this.#all.keys()]) this.drop(id) }

  // その場所に立っている部品。階段と屋根が、ふさいでいるだけの所は無い
  at(key: number) { const p = this.#taken.get(key); return p && takes(p.kind, p)[0] === key ? p : undefined }

  // 置けるか。people = 重なってはいけない人、more = 通信の遅れに備えて広げる分
  free(kind: number, at: Cell, me: Man, people: Point[], more = 0): Piece | null {
    if (!PIECES[kind] || !inside(at)) return null
    if (takes(kind, at).some(k => this.#taken.has(k)) || !props(kind, at).every(some => some.some(k => this.at(k))) || !this.#lands(kind, at)) return null
    const p = pieceOf({ ...at, id: 0, kind, grade: 0 }), { boxes } = this.#place
    const fits = gap(eyeOf(me), p) <= REACH + more && p.boxes.every(b => !boxes.meets(shrink(b), o => !o.of || !aligned(o.of, p)) && !people.some(m => crosses(b, m)))
    return fits ? p : null
  }
  // 板の上に地面が出ず、土台は足が届く
  #lands(kind: number, { i, h, j }: Cell) {
    const { shape, ground } = PIECES[kind]!
    if (shape !== 'slab') return true
    const { low, high } = this.#under(i, j)
    return high <= (h + 1) * CELL + SAME && (!ground || low >= SEA && h * CELL - low <= LEGS)
  }
  #under(i: number, j: number) {
    let low = Infinity, high = -Infinity
    for (const x of [0, WIDE / 2, WIDE]) for (const z of [0, WIDE / 2, WIDE]) { const y = this.#place.height((i + x) * CELL, (j + z) * CELL); low = Math.min(low, y); high = Math.max(high, y) }
    return { low, high }
  }

  // 見ている所に、いちばん近い置き場所。置ける所を先に選び、無ければ ok でない所を返す。spin = 90度回した数
  aim(kind: number, me: Man, spin: number, people: Point[]): { piece: Piece; ok: boolean } {
    const eye = eyeOf(me), d = ahead(me), to = { x: eye.x + d.x * REACH, y: eye.y + d.y * REACH, z: eye.z + d.z * REACH }, p = along(eye, to, Math.min(1, wall(eye, to, this.#place)))
    const turn = Math.round(me.yaw / (Math.PI / 2)) + spin & 3, { shape, ground } = PIECES[kind]!
    const near = new Set(this.#place.boxes.near(eye.x, eye.z, REACH + WIDE * CELL, -Infinity, Infinity).flatMap(b => b.of ?? []))
    // 板と屋根は、その高さを見ている線が通る所で比べる。天井や、床の縁の先を選べる
    const off = ({ x, z, low, high }: ReturnType<typeof middle>) => {
      const t = shape === 'slab' || shape === 'roof' ? (low - eye.y) / (p.y - eye.y) : 1, q = t > 0 && t < 1 ? along(eye, p, t) : p
      return Math.hypot(q.x - x, q.z - z, q.y - Math.max(low, Math.min(high, q.y)))
    }
    const found = new Map<number, { at: Cell; off: number }>()
    for (const from of near) for (const at of joins(kind, from, turn)) {
      const k = takes(kind, at)[0]!, m = middle(kind, at)
      if (!found.has(k)) found.set(k, { at: shape === 'edge' ? faced(at, m, me, spin) : at, off: off(m) })
    }
    const all = [...found.values()].filter(f => !ground || f.off <= SNAP).sort((a, b) => a.off - b.off)
    for (const { at } of all) { const piece = this.free(kind, at, me, people); if (piece) return { piece, ok: true } }
    const at = !ground && all[0]?.at || this.#open(kind, p, turn), piece = this.free(kind, at, me, people)
    return { piece: piece ?? pieceOf({ ...at, id: 0, kind, grade: 0 }), ok: !!piece }
  }
  // 何にもつなげない所。いちばん高い地面が、板の上に出ない高さ
  #open(kind: number, p: Point, turn: number): Cell {
    const { x, z } = middle(kind, { i: 0, h: 0, j: 0, turn }), i = Math.round((p.x - x) / CELL), j = Math.round((p.z - z) / CELL)
    return { i, j, turn, h: Math.ceil((this.#under(i, j).high - SAME) / CELL) - 1 + +(PIECES[kind]!.shape !== 'slab') }
  }
}

// 壁の表は、置く人の反対側。回すと、裏返る
function faced(at: Cell, { x, z }: { x: number; z: number }, me: Point, spin: number): Cell {
  const away = at.turn % 2 ? me.x < x : me.z < z
  return { ...at, turn: at.turn % 2 + (away === spin % 2 > 0 ? 2 : 0) }
}
const shrink = ({ low, high }: Box): Box => ({ low: [low[0] + SKIN, low[1] + SKIN, low[2] + SKIN], high: [high[0] - SKIN, high[1] - SKIN, high[2] - SKIN] })
// 目から、部品のいちばん近い所まで (m)
function gap({ x, y, z }: Point, { boxes }: Piece) {
  const off = (v: number, low: number, high: number) => v - Math.max(low, Math.min(high, v))
  return Math.min(...boxes.map(({ low, high }) => Math.hypot(off(x, low[0], high[0]), off(y, low[1], high[1]), off(z, low[2], high[2]))))
}
