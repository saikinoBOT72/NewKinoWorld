// 箱の中身を持つ。開けている人にだけ知らせ、離れたら閉じる。
import { make, type Slot } from '#shared/items.ts'
import type { Link } from '#shared/link.ts'
import { eyeOf } from '#shared/loose.ts'
import type { Place } from '#shared/move.ts'
import { packStore, type Look } from '#shared/protocol.ts'
import { openable, roomOf, type Store } from '#shared/store.ts'

const LATE = .8      // 遅れに備えて広げる手の長さ (m)

interface Kept { at: Store; slots: Slot[]; changed: number }
export interface Opened { box: Kept; told: number }      // told = 知らせてある中身の版

export class Stores {
  #all: Map<number, Kept>
  #place: Place

  constructor(place: Place, stores: Store[]) {
    this.#place = place
    this.#all = new Map(stores.map(at => { const stock = Object.entries(at.stock ?? {}); return [at.id, { at, slots: Array.from({ length: roomOf(at.model) }, (_, n) => stock[n] ? make(...stock[n]) : null), changed: 0 }] }))
  }

  get all() { return [...this.#all.values()] }

  open(me: Look, id: number): Opened | null {
    const box = this.#all.get(id)
    return box && this.#near(me, box) ? { box, told: -1 } : null
  }
  // 中身が変わっていれば送る。もう届かなければ閉じて null
  tell(me: Look & { hp: number }, o: Opened, link: Link): Opened | null {
    if (me.hp <= 0 || !this.#near(me, o.box)) { link.send(packStore(o.box.at.id, [])); return null }
    if (o.told !== o.box.changed) { link.send(packStore(o.box.at.id, o.box.slots)); o.told = o.box.changed }
    return o
  }
  #near(me: Look, { at }: Kept) { return openable(eyeOf(me), at, this.#place, LATE) }
}
