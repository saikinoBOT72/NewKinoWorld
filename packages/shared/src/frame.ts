// 建てた部品の全部を、立体のマスで持つ。置けるか、支えは足りるか、どこを見ているか。サーバーと画面が同じこれを使う。
import table from '#content/pieces.json' with { type: 'json' }
import { blocks } from './block.ts'
import { crosses, type Box, type Point } from './boxes.ts'
import { swung } from './door.ts'
import { curtain } from './gate.ts'
import { lidBox } from './hatch.ts'
import { REACH as HAND, ahead, eyeOf } from './loose.ts'
import type { Place } from './move.ts'
import { CELL, GRADES, PIECES, TALL, WIDE, aligned, bears, boltOf, center, inside, isDoor, isFence, isLeaf, joins, leafOf, middle, pieceOf, props, rests, stands, takes, type Cell, type Piece, type Raised } from './piece.ts'
import { doorOf } from './opener.ts'
import { Posts } from './posts.ts'
import { along, wall } from './shot.ts'
import type { Station } from './station.ts'

type Man = Point & { yaw: number; pitch: number; crouch: boolean }
const { reach: REACH, legs: LEGS, hold: { least: LEAST } } = table, MOST = 100, SEA = .1, SKIN = .04, SNAP = 1.6, SAME = .001, FINGER = .15, PUSH = .3, SIDE = .3      // 地面の上の強さ、土台を置ける地面の低さ、触れてもよい幅、隣の土台に吸い付く近さ、計算の細かさ、錠を見ているとみなす幅、まとめ置きを奥へ寄せる分、外壁の厚みの半分 (m)

const FRESH = { id: 0, grade: 0, hp: GRADES[0]!.hp, open: 0, lock: 0 }

export class Frame {
  #place: Place
  #all = new Map<number, Piece>()
  #taken = new Map<number, Piece>()      // ふさいでいる場所から
  #weak = new Set<Piece>()      // 支えが足りない物
  posts: Posts
  constructor(place: Place) { this.#place = place; this.posts = new Posts(place) }

  get all() { return [...this.#all.values()] }
  get size() { return this.#all.size }
  get weak() { return [...this.#weak] }
  get(id: number) { return this.#all.get(id) }

  add(r: Raised): Piece {
    const p = pieceOf(r)
    this.#all.set(p.id, p)
    this.#seat(p)
    p.boxes.forEach(b => this.#place.boxes.add(b))
    this.posts.add(p)
    return p
  }
  drop(id: number): Piece | null {
    const p = this.#all.get(id)
    if (!p) return null
    this.#all.delete(id)
    this.#lift(p)
    p.boxes.forEach(b => this.#place.boxes.drop(b))
    this.posts.drop(p)
    return p
  }
  clear() {
    this.posts.clear()
    for (const p of this.#all.values()) p.boxes.forEach(b => this.#place.boxes.drop(b))
    for (const list of [this.#all, this.#taken, this.#weak]) list.clear()
  }

  // 強さ。but = 無いものとして数える物
  #firm(kind: number, at: Cell, but?: Set<Piece>) {
    const by = (k: number) => { const p = this.at(k); return p && !but?.has(p) && bears(p, kind, at) ? p.firm : 0 }
    return Math.min(MOST, ...props(kind, at).map(some => Math.max(0, ...some.map(([k, loss]) => by(k) - loss))))
  }
  #set(p: Piece, firm: number) { p.firm = firm; if (firm < LEAST) this.#weak.add(p); else this.#weak.delete(p) }
  #above(p: Piece) { return rests(p.kind, p).flatMap(k => this.at(k) ?? []) }
  // 強くなった分を、上と横へ伝える
  #rise(list: Piece[]) {
    for (const p of list) { const firm = this.#firm(p.kind, p); if (firm > p.firm) { this.#set(p, firm); list.push(...this.#above(p)) } }
  }
  #seat(p: Piece) {
    for (const k of takes(p.kind, p)) this.#taken.set(k, p)
    this.#set(p, 0)
    this.#rise([p])
  }
  // 頼っていた物を全部0に戻してから、残った支えで数え直す。横どうしで支え合って浮くことは無い
  #lift(p: Piece) {
    for (const k of takes(p.kind, p)) this.#taken.delete(k)
    this.#weak.delete(p)
    const lost = new Set<Piece>(), list = this.#above(p)
    for (const q of list) if (!lost.has(q) && this.#firm(q.kind, q, lost) < q.firm) { lost.add(q); list.push(...this.#above(q)) }
    for (const q of lost) this.#set(q, 0)
    this.#rise([...lost])
  }

  // その場所に立っている部品。階段と屋根が、ふさいでいるだけの所は無い
  at(key: number) { const p = this.#taken.get(key); return p && stands(p.kind, p).includes(key) ? p : undefined }

  // 置けるか。people = 重なってはいけない人、more = 通信の遅れに備えて広げる分
  free(kind: number, at: Cell, me: Man, people: Point[], more = 0): Piece | null {
    if (!PIECES[kind] || !inside(at)) return null
    if (takes(kind, at).some(k => this.#taken.has(k)) || this.#firm(kind, at) < LEAST || !this.#lands(kind, at)) return null
    const p = pieceOf({ ...at, ...FRESH, kind }), { boxes, settled } = this.#place
    if (settled && !p.boxes.every(({ low, high }) => settled(low[0], low[2]) && settled(high[0], high[2]))) return null
    const fits = gap(eyeOf(me), p) <= REACH + more && p.boxes.every(b => !boxes.meets(shrink(b), o => !o.of || !aligned(o.of, p)) && !people.some(m => crosses(b, m)))
    return fits ? p : null
  }
  // 板の上と、はしごの下の部屋に地面が出ず、土台は足が届く
  #lands(kind: number, at: Cell) {
    const { i, h, j } = at, { shape, ground, lid, slope } = PIECES[kind]!
    if (shape === 'fence') { const { low, high } = this.#along(kind, at); return h === this.#root(kind, at) && low >= SEA && high - h * CELL <= slope! }
    if (shape !== 'slab') return true
    const { low, high } = this.#under(i, j)
    return high <= (h + (lid ? 1 - TALL : 1)) * CELL + SAME && (!ground || low >= SEA && h * CELL - low <= LEGS)
  }
  // 外壁の下の地面と、すき間のできない高さ。いちばん低い所に合わせ、高い所は土にうめる
  #along(kind: number, { i, j, turn }: Cell) {
    const ys = Array.from({ length: PIECES[kind]!.long! + 1 }, (_, n) => [-SIDE, SIDE].map(s => turn % 2 ? this.#place.height(i * CELL + s, (j + n) * CELL) : this.#place.height((i + n) * CELL, j * CELL + s))).flat()
    return { low: Math.min(...ys), high: Math.max(...ys) }
  }
  #root(kind: number, at: Cell) { return Math.floor((this.#along(kind, at).low + SAME) / CELL) }
  #under(i: number, j: number) {
    let low = Infinity, high = -Infinity
    for (const x of [0, WIDE / 2, WIDE]) for (const z of [0, WIDE / 2, WIDE]) { const y = this.#place.height((i + x) * CELL, (j + z) * CELL); low = Math.min(low, y); high = Math.max(high, y) }
    return { low, high }
  }

  // 見ている部品と、その点。reach = 届く距離。手前に別の物があれば null
  seen(me: Man, reach = REACH): { piece: Piece; at: Point } | null {
    const eye = eyeOf(me), d = ahead(me), to = { x: eye.x + d.x * reach, y: eye.y + d.y * reach, z: eye.z + d.z * reach }
    return this.struck(eye, to, wall(eye, to, this.#place))
  }
  // 線 a→b が t で当たった部品
  struck(a: Point, b: Point, t: number): { piece: Piece; at: Point } | null {
    if (t > 1) return null
    const at = along(a, b, t), piece = this.#place.boxes.under(a, b, at)?.of
    return piece && this.#place.boxes.ray(a, b) <= t ? { piece, at } : null
  }
  near(me: Man, p: Piece, more = 0) { return gap(eyeOf(me), p) <= REACH + more }

  // 見ている、手の届く扉
  door(me: Man): Piece | null { const p = this.seen(me, HAND)?.piece; return p && isDoor(p.kind) ? p : null }
  // その扉の、錠を見ているか
  bolted(me: Man, p: Piece) {
    const eye = eyeOf(me), d = ahead(me), to = boltOf(p), x = to.x - eye.x, y = to.y - eye.y, z = to.z - eye.z, far = x * d.x + y * d.y + z * d.z
    return p.lock > 0 && far > 0 && Math.hypot(x - d.x * far, y - d.y * far, z - d.z * far) < FINGER
  }
  // 扉に手が届き、間に壁が無いか
  touches(p: Piece, me: Man, more = 0): boolean {
    if (!isDoor(p.kind) || gap(eyeOf(me), p) > HAND + more) return false
    const eye = eyeOf(me), spots = p.boxes.flatMap(({ low, high }) => {
      const near = (v: number, n: number) => Math.max(low[n]! + SKIN, Math.min(high[n]! - SKIN, v)), mid = (n: number) => (low[n]! + high[n]!) / 2
      return [{ x: near(eye.x, 0), y: near(eye.y, 1), z: near(eye.z, 2) }, { x: mid(0), y: near(eye.y, 1), z: mid(2) }]
    })
    return spots.some(to => this.struck(eye, to, wall(eye, to, this.#place))?.piece === p)
  }
  // 開け閉めした形。手が届かないか、人に当たるなら null
  swung(p: Piece, me: Man, people: Point[], more = 0): Piece | null {
    if (!this.touches(p, me, more)) return null
    const { lift, lid } = PIECES[p.kind]!
    if (lid) { const box = lidBox(lid, p, p.turn, !p.open); return people.some(m => crosses(box, m)) || this.#place.boxes.meets(box, o => !o.of) ? null : pieceOf({ ...p, open: +!p.open }) }
    if (lift) return p.open && people.some(m => crosses(curtain(lift, p, p.turn), m)) ? null : pieceOf({ ...p, open: +!p.open })
    const open = swung(center(p.kind, p), p.turn, p.open, me, people, this.#place.boxes, leafOf(p.kind))
    return open === null ? null : pieceOf({ ...p, open })
  }

  // 電気の扉開けが動かした形。扉が無いか、もうその形なら undefined、人に当たるなら null
  pulled(s: Station, people: Point[]): Piece | null | undefined {
    const p = doorOf(s, this.#place)
    if (!p || p.open > 0 === s.lit) return undefined
    const open = swung(center(p.kind, p), p.turn, p.open, s, people, this.#place.boxes, leafOf(p.kind))
    return open === null ? null : pieceOf({ ...p, open })
  }

  // 回した形。壁は裏返り、扉はちょうつがいの側が替わり、階段は前後が入れかわる。人に重なるか、何かが崩れるなら null
  turned(p: Piece, people: Point[]): Piece | null {
    const { shape, lid, wings } = PIECES[p.kind]!
    for (let n = 1; n < 4; n++) {
      if (n % 2 && ['edge', 'door', 'gate', 'pair', 'stairs', 'fence'].includes(shape)) continue
      const next = pieceOf({ ...p, turn: p.turn + n & 3 })
      if ((shape !== 'roof' || this.#stays(p, next)) && (shape === 'slab' && !lid || shape === 'edge' || shape === 'gate' || shape === 'fence' && !wings || !next.boxes.some(b => people.some(m => crosses(b, m)) || lid && this.#place.boxes.meets(shrink(b), o => !o.of)))) return next
    }
    return null
  }

  // was を next に替えても、何も崩れないか。試して、元に戻す
  #stays(was: Piece, next: Piece) {
    const { size } = this.#weak
    this.#lift(was); this.#seat(next)
    const ok = this.#weak.size <= size
    this.#lift(next); this.#seat(was)
    return ok
  }

  // 見ている所に、いちばん近い置き場所。置ける所を先に選び、無ければ ok でない所を返す。spin = 90度回した数。to = そこを通る、見ている線の点、open = 何にもつなげていない
  aim(kind: number, me: Man, spin: number, people: Point[]): { piece: Piece; ok: boolean; to: Point; open: boolean } {
    const eye = eyeOf(me), d = ahead(me), to = { x: eye.x + d.x * REACH, y: eye.y + d.y * REACH, z: eye.z + d.z * REACH }, p = along(eye, to, Math.min(1, wall(eye, to, this.#place)))
    const turn = Math.round(me.yaw / (Math.PI / 2)) + spin & 3, { shape } = PIECES[kind]!, fence = isFence(kind), ground = PIECES[kind]!.ground || fence
    const near = new Set(this.#place.boxes.near(eye.x, eye.z, REACH + WIDE * CELL, -Infinity, Infinity).flatMap(b => b.of ?? []))
    // 扉は、見ている線がいちばん近づく所、板と屋根は、その高さを見ている線が通る所で比べる。天井や、床の縁の先を選べる
    const passes = ({ x, z, low, high }: ReturnType<typeof middle>) => {
      const { x: u, y: v, z: w } = d, t = isLeaf(kind) ? ((x - eye.x) * u + ((low + high) / 2 - eye.y) * v + (z - eye.z) * w) / Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) : shape === 'slab' || shape === 'roof' ? (low - eye.y) / (p.y - eye.y) : 1
      return t > 0 && t < 1 ? along(eye, p, t) : p
    }
    const off = (m: ReturnType<typeof middle>) => { const q = passes(m); return Math.hypot(q.x - m.x, q.z - m.z, q.y - Math.max(m.low, Math.min(m.high, q.y))) }
    const found = new Map<number, { at: Cell; off: number }>()
    for (const from of near) for (const to of joins(kind, from, turn)) {
      const at = fence ? { ...to, h: this.#root(kind, to) } : to, k = takes(kind, at)[0]!, m = middle(kind, at)
      if (!found.has(k)) found.set(k, { at: shape === 'edge' || shape === 'gate' || fence || isLeaf(kind) ? faced(at, m, me, spin) : at, off: off(m) })
    }
    const all = [...found.values()].filter(f => !ground || f.off <= SNAP).sort((a, b) => a.off - b.off)
    for (const { at } of all) { const piece = this.free(kind, at, me, people); if (piece) return { piece, ok: true, to: passes(middle(kind, at)), open: false } }
    const at = !ground && all[0]?.at || this.#open(kind, p, turn), piece = this.free(kind, at, me, people)
    return { piece: piece ?? pieceOf({ ...at, ...FRESH, kind }), ok: !!piece, to: p, open: ground }
  }
  // aim の1枚から広げて、まとめて置ける物。置ける数がいちばん多い組で、同じなら見ている方。支えになる順に並ぶ。most = 材料の足りる数、may = 建ててよい所か
  block(kind: number, me: Man, spin: number, people: Point[], most: number, may: (p: Piece) => boolean): { pieces: Piece[]; ok: boolean } {
    const { piece, ok, to, open } = this.aim(kind, me, spin, people), d = ahead(me)
    if (!ok || most < 1 || !may(piece)) return { pieces: [piece], ok: false }
    let best = [piece], near = 0
    for (const cells of most > 1 ? blocks(kind, piece) : []) {
      const h = open ? Math.max(...cells.map(c => this.#level(c.i, c.j))) : null      // 坂では、いちばん高い1枚に合わせる
      const all = this.#together(kind, cells.map(({ i, h: own, j, turn }) => ({ i, h: h ?? own, j, turn })), me, people, may).slice(0, most)
      if (all[0]?.i !== piece.i || all[0].j !== piece.j || all.length < best.length || all.length === 1) continue
      const mid = (n: 'x' | 'y' | 'z') => all.reduce((sum, p) => sum + center(kind, p)[n], 0) / all.length
      const off = Math.hypot(mid('x') - to.x - d.x * PUSH, mid('y') - to.y, mid('z') - to.z - d.z * PUSH)
      if (all.length > best.length || off < near) { best = all; near = off }
    }
    return { pieces: best, ok: true }
  }
  // 置ける物から順に試し、もう置けなくなったら元に戻す
  #together(kind: number, cells: Cell[], me: Man, people: Point[], may: (p: Piece) => boolean): Piece[] {
    const done: Piece[] = []
    for (let left = cells, was = -1; was < done.length;) {
      was = done.length
      left = left.filter(at => { const p = this.free(kind, at, me, people); if (!p || !may(p)) return true; this.#seat(p); done.push(p); return false })
    }
    for (const p of [...done].reverse()) this.#lift(p)
    return done
  }
  // いちばん高い地面が、板の上に出ない高さ
  #level(i: number, j: number) { return Math.ceil((this.#under(i, j).high - SAME) / CELL) - 1 }
  // 何にもつなげない所。外壁の表は、置く人の反対側
  #open(kind: number, p: Point, turn: number): Cell {
    const { x, z } = middle(kind, { i: 0, h: 0, j: 0, turn }), i = Math.round((p.x - x) / CELL), j = Math.round((p.z - z) / CELL)
    if (isFence(kind)) { const at = { i, h: 0, j, turn: turn + 2 & 3 }; return { ...at, h: this.#root(kind, at) } }
    return { i, j, turn, h: this.#level(i, j) + +(PIECES[kind]!.shape !== 'slab') }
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
