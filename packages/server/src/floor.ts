// 落ちている物を持ち、近くの人にだけ知らせる。物を増やさないよう、渡した分は必ずここから引く。
import type { Point } from '#shared/boxes.ts'
import { ITEMS, blend, wornBy, type Slot, type Stack, type Wear } from '#shared/items.ts'
import type { Link } from '#shared/link.ts'
import { LATE, dropSpot, eyeOf, holds, reachable, strewn, under, type Loose, type Way } from '#shared/loose.ts'
import type { Place } from '#shared/move.ts'
import { packSlots, takeSlots, type Packed } from './keep.ts'
import { spoil } from './spoil.ts'
import { OLD } from '#shared/wear.ts'
import { TICK, packGone, packLoose, type Look } from '#shared/protocol.ts'

const LAST = 600 * TICK, MOST = 1000      // 消えるまでの刻み、同時に置ける数 (あふれたら古い順に消す)
const SEE = 60, FORGET = 75, NEAR = 1, DROP = .05, FRESH = 5      // 知らせる距離、忘れる距離、まとめる距離、床が無いとみなす落差 (m)、今落としたとみなす刻み
const PACK = 50      // 1回に送る数

type Lying = Loose & Wear & { load: number; born: number }
export type Seen = Map<number, number>      // 知らせてある物の、番号と数

export class Floor {
  #all = new Map<number, Lying>()      // 古い順
  #last = 0
  #place: Place

  constructor(place: Place) { this.#place = place }

  get all() { return [...this.#all.values()] }

  // 目の前に落とす。すぐそばの同じ物とは、1つにまとまる
  drop(me: Look, s: Stack, tick: number) { this.#lay(dropSpot(me, this.#last + 1, this.#place), s, tick) }
  // 壊れた箱の中身が、その場に散らばる
  spill(at: Point, s: Stack, tick: number) { this.#lay(strewn(at, this.#last + 1, this.#place), s, tick) }
  // 矢が刺さった。1本ずつ残る
  stick(item: number, { x, y, z }: Point, stuck: Way, tick: number) { this.#add({ item, count: 1, load: 0 }, { x: Math.fround(x), y: Math.fround(y), z: Math.fround(z) }, stuck, tick) }
  // 刺さっていた物が無くなった矢と、床が無くなった物は、下に落ちる
  loosen(tick: number) {
    for (const l of [...this.#all.values()]) { const low = under(l, this.#place); if (l.stuck ? holds(l, l.stuck, this.#place) : low.y >= l.y - DROP) continue; this.#all.delete(l.id); this.#lay(low, { item: l.item, count: l.count, load: l.load, ...wornBy(l) }, tick) }
  }

  #lay(spot: Point, s: Stack, tick: number) {
    let one = s
    for (const l of this.#all.values()) if (!l.stuck && l.item === s.item && l.count + one.count <= ITEMS[s.item]!.stack && Math.hypot(l.x - spot.x, l.y - spot.y, l.z - spot.z) < NEAR) { one = blend(one, l, l.count); this.#all.delete(l.id) }
    this.#add(one, spot, null, tick)
  }
  #add(s: Stack, spot: Point, stuck: Way | null, tick: number) {
    const id = ++this.#last
    this.#all.set(id, { id, ...s, ...spot, stuck, fresh: true, born: tick })
    if (this.#all.size > MOST) this.#all.delete(this.#all.keys().next().value!)
  }

  // 手の届く物
  near(me: Look, id: number) {
    const l = this.#all.get(id)
    return l && reachable(eyeOf(me), l, this.#place, LATE) ? l : null
  }
  // 拾った残り。0なら消える
  leave(id: number, count: number) {
    const l = this.#all.get(id)
    if (l && count) l.count = count; else this.#all.delete(id)
  }

  step(tick: number) {
    for (const l of this.#all.values()) {
      if (tick - l.born > FRESH) l.fresh = false
      if (tick - l.born > LAST) this.#all.delete(l.id)
      else if (tick % (OLD * TICK) === 0) this.#age(l)
    }
  }

  // 食べ物が1つ古くなり、傷みきると、その場で腐った食べ物に替わる
  #age(l: Lying) {
    const one: Slot[] = [{ item: l.item, count: l.count, load: l.load, ...wornBy(l) }]
    if (!spoil(one)) return
    if (one[0]!.item === l.item) l.used = one[0]!.used!
    else { this.#all.delete(l.id); this.#lay({ x: l.x, y: l.y, z: l.z }, one[0]!, l.born) }
  }

  save() { return this.all.map(({ x, y, z, stuck, born, ...s }) => ({ s: packSlots([s])[0]!, x, y, z, stuck, born })) }
  load(all: { s: Packed; x: number; y: number; z: number; stuck: Way | null; born: number }[]) {
    for (const { s, x, y, z, stuck, born } of all) { const [one] = takeSlots([s], 1); if (one) this.#add(one, { x, y, z }, stuck, born) }
  }

  // 近づいた物、数が変わった物、なくなった物だけを送る
  tell(me: Look, seen: Seen, link: Link) {
    const far = (l: Loose) => Math.hypot(l.x - me.x, l.z - me.z), gone: number[] = [], come: Loose[] = []
    for (const id of seen.keys()) { const l = this.#all.get(id); if (!l || far(l) > FORGET) { seen.delete(id); gone.push(id) } }
    for (const l of this.#all.values()) if (seen.get(l.id) !== l.count && far(l) <= (seen.has(l.id) ? FORGET : SEE)) { seen.set(l.id, l.count); come.push(l) }
    for (let n = 0; n < gone.length; n += PACK) link.send(packGone(gone.slice(n, n + PACK)))
    for (let n = 0; n < come.length; n += PACK) link.send(packLoose(come.slice(n, n + PACK)))
  }
}
