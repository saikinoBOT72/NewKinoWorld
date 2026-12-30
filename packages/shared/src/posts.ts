// 自動で付く柱。角の柱と継ぎ目の芯は見た目だけ、坂の足は当たりもある。保存も通信もせず、建てた部品の並びから決まる。
import table from '#content/pieces.json' with { type: 'json' }
import type { Box } from './boxes.ts'
import type { Place } from './move.ts'
import { CELL, GRADES, PIECES, WIDE, spot, type Piece } from './piece.ts'

// name = モデル、x y z = 底の真ん中 (m)、box = 足の当たり。いちばん古い土台の一部とみなすので、撃てばその土台が減る
export interface Post { name: string; x: number; y: number; z: number; box?: Box }
type Point = { i: number; h: number; j: number; foot: boolean; by: Set<Piece> }

const { legs: LONG, posts: { thick: THICK } } = table

export class Posts {
  #points = new Map<number, Point>()
  #all = new Map<number, Post>()
  #place: Place
  constructor(place: Place) { this.#place = place }

  get all() { return this.#all }

  add(p: Piece) { for (const [key, i, j, foot] of ends(p)) { const at = this.#points.get(key) ?? { i, h: p.h, j, foot, by: new Set() }; this.#points.set(key, at); at.by.add(p); this.#set(key, at) } }
  drop(p: Piece) { for (const [key] of ends(p)) { const at = this.#points.get(key)!; at.by.delete(p); this.#set(key, at); if (!at.by.size) this.#points.delete(key) } }
  clear() {
    for (const { box } of this.#all.values()) if (box) this.#place.boxes.drop(box)
    this.#points.clear(); this.#all.clear()
  }

  #set(key: number, { i, h, j, foot, by }: Point) {
    const was = this.#all.get(key), all = [...by], kind = foot ? this.#leg(all, i, h, j) : joint(all, i, j), x = i * CELL, z = j * CELL, y = h * CELL
    if (was?.box) this.#place.boxes.drop(was.box)
    this.#all.delete(key)
    if (!kind) return
    const post: Post = { name: `building_post_${kind}_${GRADES[Math.max(...all.map(p => p.grade))]!.id}`, x, y: foot ? y - LONG : y, z }, half = THICK / 2
    if (foot) this.#place.boxes.add(post.box = { low: [x - half, y - LONG, z - half], high: [x + half, y, z + half], of: all.reduce((a, b) => b.id < a.id ? b : a) })
    this.#all.set(key, post)
  }
  // 足は、土台の角と、縁と中の3mおき。土にうまる所には付けない
  #leg(all: Piece[], i: number, h: number, j: number) {
    const [a, b] = all, even = (n: number) => Math.floor(n / WIDE) % 2 === 0, side = all.length === 2 && (a!.i === b!.i ? 'j' : a!.j === b!.j ? 'i' : '')
    const wanted = all.length % 2 || side === '' || (side === 'i' ? even(i) : side === 'j' ? even(j) : all.length === 4 && even(i) && even(j))
    return wanted && this.#place.height(i * CELL, j * CELL) < h * CELL ? 'leg' : null
  }
}

// 壁が直角に2枚だけなら角、まっすぐ続くなら継ぎ目
function joint(all: Piece[], i: number, j: number) {
  const has = (odd: number, near: boolean) => all.some(p => p.turn % 2 === odd && (odd ? p.j === j : p.i === i) === near), line = [0, 1].some(odd => has(odd, true) && has(odd, false))
  return line ? 'seam' : all.length === 2 ? 'corner' : null
}

// 部品が触れる点。土台は四すみ、壁は両はし
function ends(p: Piece): [key: number, i: number, j: number, foot: boolean][] {
  const { i, h, j, turn } = p, { shape, ground } = PIECES[p.kind]!, foot = shape === 'slab', long = shape === 'gate' ? WIDE * 2 : WIDE
  if (foot ? !ground : shape !== 'edge' && shape !== 'gate') return []
  const all = foot ? [[i, j], [i + WIDE, j], [i, j + WIDE], [i + WIDE, j + WIDE]] : turn % 2 ? [[i, j], [i, j + long]] : [[i, j], [i + long, j]]
  return all.map(([a, b]) => [spot(foot ? 'foot' : 'joint', a!, h, b!), a!, b!, foot])
}
