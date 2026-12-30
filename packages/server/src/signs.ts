// 看板の絵を持ち、近くの人にだけ知らせる。遠い看板の分は、近づいたときに送る。
import type { Link } from '#shared/link.ts'
import { packInk, type Look } from '#shared/protocol.ts'
import type { Station } from '#shared/station.ts'

const SEE = 50      // 知らせる距離 (m)
export type Read = Map<number, Uint8Array>      // 知らせてある絵

export class Signs {
  #all = new Map<number, { at: Station; ink: Uint8Array }>()

  of(id: number) { return this.#all.get(id)?.ink }
  set(at: Station, ink: Uint8Array) { this.#all.set(at.id, { at, ink }) }
  drop(id: number) { this.#all.delete(id) }

  // 替わった絵を、1回に1枚だけ送る
  tell(me: Look, read: Read, link: Link) {
    for (const id of read.keys()) if (!this.#all.has(id)) read.delete(id)
    for (const [id, { at, ink }] of this.#all) {
      if (read.get(id) === ink || Math.hypot(at.x - me.x, at.z - me.z) > SEE) continue
      read.set(id, ink)
      return link.send(packInk(id, ink))
    }
  }
}
