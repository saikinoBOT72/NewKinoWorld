// 手に持った施設か錠か、ハンマーで選んだ部品を、見ている所に合わせる。押すと置き、装填のキーで回すか、看板の大きさを替える。
import type { BufferGeometry } from 'three'
import type { Point } from '#shared/boxes.ts'
import { toolOf } from '#shared/hands.ts'
import { allowed, settled } from '#shared/guard.ts'
import { flat } from '#shared/hatch.ts'
import { ALL, KEY_LOCK, PIECE_OF, STATION_OF, have, isLock } from '#shared/items.ts'
import { hang, mateOf } from '#shared/door.ts'
import type { Place } from '#shared/move.ts'
import type { Store } from '#shared/store.ts'
import { LOCK, PIECES, boltOf, center, isLeaf, leafOf, priceOf, type Piece } from '#shared/piece.ts'
import { BUTTON, type Me } from '#shared/protocol.ts'
import { plan, sizesOf, spotFor } from '#shared/station.ts'
import type { Session } from './session.ts'

type At = Point & { turn: number; open?: number; tilt?: number; shape?: BufferGeometry }
// 見本。shape = 形、at = 置く所 (tilt = 上への傾き)、more = いっしょに置く所 (ちがう形なら shape)、put = サーバーに頼む
export interface Planned { shape: BufferGeometry; at: At; more?: At[]; ok: boolean; put(): void }

// 2枚扉の右の扉と、門の2枚
export const mates = (p: Piece, shape: (model: string) => BufferGeometry): At[] => {
  const { mate, wings } = PIECES[p.kind]!, left = wings && { ...p, ...hang(p, p.turn, p.open, leafOf(p.kind)) }
  if (left) return [left, { ...left, ...mateOf(left, wings!) }].map((at, n) => ({ ...at, shape: shape(wings!.leaves[n]!) }))
  return mate ? [{ ...p, ...mateOf(p), shape: shape(mate[p.grade]!) }] : []
}

export class Mason {
  kind = 0      // 選んだ部品
  wide = false      // まとめて置く
  planned: Planned | null = null
  #spin = 0
  #place: Place & { stores: Store[] }
  #sites: BufferGeometry[]
  #pieces: BufferGeometry[]
  #locks: BufferGeometry[]
  #shape: (model: string) => BufferGeometry

  // sites と pieces = 種類ごとの形、shape = モデルの形、locks = 番号の錠と鍵の錠の形
  constructor(place: Place & { stores: Store[] }, sites: BufferGeometry[], pieces: BufferGeometry[], locks: BufferGeometry[], shape: (model: string) => BufferGeometry) {
    this.#place = place
    this.#sites = sites
    this.#pieces = pieces
    this.#locks = locks
    this.#shape = shape
  }

  // man = 今見ている向きの自分。置けない画面なら null。wait = 部品を選んでいる途中
  look(man: Me | null, others: Point[], session: Session, wait: boolean) {
    this.planned = man && !wait ? toolOf(man.hands)?.build ? this.#piece(man, others, session) : this.#site(man, others, session) : null
  }
  #site(man: Me, others: Point[], session: Session): Planned | null {
    const { slot, belt } = man.hands, item = belt[slot - 1]?.item ?? -1, sizes = sizesOf(STATION_OF[item] ?? -1), size = this.#spin % (sizes.length || 1), kind = sizes[size] ?? -1
    if (isLock(item)) { const door = session.frame.door(man); return door && !door.lock ? { ...this.bolted(door, item === KEY_LOCK), put: () => session.fix(door.id, slot - 1) } : null }
    if (PIECE_OF[item]! >= 0) return this.#ware(PIECE_OF[item]!, man, others, session)
    if (kind < 0) return null
    const { station: at, ok } = plan(kind, spotFor(kind, man, this.#spin, this.#place), man, [man, ...others], this.#place)
    return { shape: this.#sites[kind]!, at, ok: ok && settled(at, this.#place.stores, this.#place), put: () => session.build(slot - 1, { ...at.at, size }) }
  }
  // 物として作った部品
  #ware(kind: number, man: Me, others: Point[], session: Session): Planned {
    const { piece, ok } = session.frame.aim(kind, man, this.#spin, [man, ...others])
    return { shape: this.#pieces[kind]!, at: piece, ok: ok && allowed(center(kind, piece), this.#place.stores, session.mine), put: () => session.raise(kind, piece) }
  }
  // 扉の錠の所
  bolted(door: Piece, keyed = door.lock === LOCK.keyed): Planned {
    const { lid, wings } = PIECES[door.kind]!
    return { shape: this.#locks[+keyed]!, at: { ...boltOf(door), turn: door.turn, open: isLeaf(door.kind) || wings ? door.open : 0, tilt: lid ? flat(+(door.open > 0)) : 0 }, ok: true, put() {} }
  }
  #piece(man: Me, others: Point[], session: Session): Planned {
    const { kind } = this, { item, count } = priceOf(kind, 0), most = Math.floor(have(session.slots.slice(0, ALL), item) / count)
    const { pieces, ok } = session.frame.block(kind, man, this.#spin, [man, ...others], this.wide ? most : Math.min(1, most), p => allowed(center(kind, p), this.#place.stores, session.mine)), [at, ...more] = pieces
    return { shape: this.#pieces[kind]!, at: at!, more: [...more, ...mates(at!, this.#shape)], ok, put: () => pieces.forEach(p => session.raise(kind, p)) }
  }

  // pushed = 今の刻みで押し始めた印
  press(pushed: number) {
    if (!this.planned) return
    if (pushed & BUTTON.reload) this.#spin++
    if (pushed & BUTTON.fire && this.planned.ok) this.planned.put()
  }
}
