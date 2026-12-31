// 箱の中身を持つ。開けている人にだけ知らせ、離れたら閉じる。漁る箱は、空になると消え (車は消えない)、開けてしばらくすると中身ごと元に戻る。
import { make, type Slot } from '#shared/items.ts'
import type { Link } from '#shared/link.ts'
import { eyeOf } from '#shared/loose.ts'
import type { Place } from '#shared/move.ts'
import { TICK, packGrabs, packStore, type Empty, type Look } from '#shared/protocol.ts'
import { FIRST, isStation, kindOf } from '#shared/station.ts'
import { openable, roomFor, setOff, type Store } from '#shared/store.ts'
import { OLD } from '#shared/wear.ts'
import { Grabs } from './grabs.ts'
import { packSlots, spotOf, takeSlots } from './keep.ts'
import { KINDS, NEAR, backIn, fill, type Random } from './loot.ts'
import { spoil } from './spoil.ts'

const LATE = .8      // 遅れに備えて広げる手の長さ (m)

interface Kept { at: Store; slots: Slot[]; changed: number; back: number }      // back = 元に戻る刻み。0なら待っていない
export interface Opened { box: Kept; told: number; grabs: Grabs }      // told = 知らせてある中身の版

export class Stores {
  #all: Map<number, Kept>
  #place: Place
  #random: Random
  #tick = 0
  #news: Empty[] = []

  constructor(place: Place, stores: Store[], random: Random) {
    this.#place = place
    this.#random = random
    this.#all = new Map(stores.map(at => [at.id, { at, slots: this.#fresh(at), changed: 0, back: 0 }]))
  }

  get all() { return [...this.#all.values()] }
  // 人が置いた施設の分 (builds.ts)
  add(at: Store) { this.#all.set(at.id, { at, slots: this.#fresh(at), changed: 0, back: 0 }) }
  remove(id: number) { this.#all.delete(id) }
  slotsOf(id: number) { return this.#all.get(id)?.slots }
  touch(id: number) { this.#all.get(id)!.changed++ }

  open(me: Look, id: number): Opened | null {
    const box = this.#all.get(id)
    if (!box || !this.#near(me, box)) return null
    if (wild(box) && !box.back) box.back = this.#tick + backIn(this.#random) * TICK
    return { box, told: -1, grabs: new Grabs() }
  }
  // 空になった漁る箱を消し、時間がたち、近くに人も家も無ければ、元に戻す。1秒に1回見る
  step(tick: number, people: { x: number; z: number }[]) {
    this.#tick = tick
    if (tick % TICK) return
    if (tick % (OLD * TICK) === 0) for (const box of this.#all.values()) if (tick / (OLD * TICK) % slow(box) === 0 && spoil(box.slots)) box.changed++
    for (const box of this.#all.values()) {
      if (fades(box) && !box.at.off && bare(box)) { box.back = tick + backIn(this.#random) * TICK; this.#hide(box, true) }
      if (!box.back || tick < box.back || people.some(p => Math.hypot(p.x - box.at.x, p.z - box.at.z) < NEAR) || box.at.off && this.#filled(box.at)) continue
      box.slots = this.#fresh(box.at)
      box.changed++
      box.back = 0
      this.#hide(box, false)
    }
  }
  // 前に聞いてから、消えたか戻った箱
  news() { return this.#news.splice(0) }
  // 今、消えている箱の全部
  get gone(): Empty[] { return this.all.filter(b => b.at.off).map(b => ({ id: b.at.id, off: true })) }
  #hide({ at }: Kept, off: boolean) { if (setOff(at, off, this.#place.boxes)) this.#news.push({ id: at.id, off }) }
  // 消えた跡に、家か施設が建っている
  #filled({ boxes }: Store) { return boxes.some(b => this.#place.boxes.meets(b, o => !!o.of) || this.all.some(({ at }) => at.id >= FIRST && at.boxes.some(o => [0, 1, 2].every(k => o.low[k]! < b.high[k]! && o.high[k]! > b.low[k]!)))) }
  // 中身が変わっていれば送る。もう届かなければ閉じて null
  tell(me: Look & { hp: number }, o: Opened, link: Link): Opened | null {
    if (me.hp <= 0 || !this.#near(me, o.box)) { link.send(packStore(o.box.at.id, [])); return null }
    if (o.told !== o.box.changed) { link.send(packStore(o.box.at.id, o.box.slots)); o.told = o.box.changed }
    if (!o.grabs.told) { link.send(packGrabs(o.grabs.wait, o.grabs.all.map(g => g.from))); o.grabs.told = true }
    return o
  }
  // 漁る箱の中身も残す。入り直しても、選び直さない
  save() { return this.all.map(({ at, slots, back }) => ({ at: nameOf(at), slots: packSlots(slots), back })) }
  // 施設 (builds.ts) を戻したあとに呼ぶ
  load(all: ReturnType<Stores['save']>) {
    const by = new Map(this.all.map(box => [nameOf(box.at), box]))
    for (const { at, slots, back } of all) { const box = by.get(at); if (!box) continue; Object.assign(box, { slots: takeSlots(slots, roomFor(box.at)), back }); if (fades(box) && back && bare(box)) setOff(box.at, true, this.#place.boxes) }
  }
  #fresh(at: Store): Slot[] {
    const { stock = {} } = at
    if (typeof stock === 'string') return fill(stock, roomFor(at), this.#random)
    const all = Object.entries(stock)
    return Array.from({ length: roomFor(at) }, (_, n) => all[n] ? make(...all[n]) : null)
  }
  #near(me: Look, { at }: Kept) { return openable(eyeOf(me), at, this.#place, LATE) }
}
// 中の食べ物が、何倍もつか。かごの魚とえさは傷まない
const slow = ({ at }: Kept) => { const { cold = 1, trap } = isStation(at) ? kindOf(at) : {}; return trap ? Infinity : cold }
const wild = ({ at }: Kept) => typeof at.stock === 'string', bare = ({ slots }: Kept) => !slots.some(s => s)
const fades = (box: Kept) => wild(box) && !KINDS[box.at.stock as string]!.stay      // 空になると消える
const nameOf = (at: Store) => at.id < FIRST ? spotOf(at) : String(at.id)
