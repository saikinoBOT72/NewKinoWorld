// ハンマーで建てた物を見て「使う」と開く丸いメニュー。段階を上げる、直す、回す、壊す。キーは押している間だけ開き、放すと決まる。扉は、選ばずに放すと開け閉めする。指は押した所で決まる。
import type { BufferGeometry } from 'three'
import { allowed } from '#shared/guard.ts'
import { toolOf } from '#shared/hands.ts'
import { ALL, have } from '#shared/items.ts'
import { GRADES, JOBS, center, isDoor, isLeaf, jobOf, leftOf, type Piece } from '#shared/piece.ts'
import type { Me } from '#shared/protocol.ts'
import type { Point } from '#shared/boxes.ts'
import type { Store } from '#shared/store.ts'
import { JOB_FACES } from './faces.ts'
import { mates, type Planned } from './mason.ts'
import type { Session } from './session.ts'
import { Wheel } from './wheel.ts'

export class Repair {
  wheel: Wheel
  target: Piece | null = null      // 見ている部品
  picked = -1
  #open: { id: number; key: boolean } | null = null      // key = キーで開けた
  #off: boolean[] = []
  #art: string[]
  #stores: Store[]
  #shape: (model: string) => BufferGeometry
  #session: Session | null = null

  // art = 物ごとの絵、shape = モデルの形、stores = 箱と施設
  constructor(art: string[], shape: (model: string) => BufferGeometry, stores: Store[]) {
    this.#art = art
    this.#stores = stores
    this.#shape = shape
    this.wheel = new Wheel('jobs', JOB_FACES, 1 - GRADES.length / 2, { pick: n => { this.picked = n }, shut: n => { this.picked = n; this.#done() } })
  }

  // man = 今見ている向きの自分。使えない画面なら null
  look(man: Me | null, others: Point[], session: Session, held: boolean) {
    this.#session = session
    const able = man && toolOf(man.hands)?.build
    this.target = able ? session.frame.seen(man)?.piece ?? null : null
    const p = able && this.#open ? session.frame.get(this.#open.id) : null
    if (!p) this.#open = null
    else if (this.#open!.key && !held) this.#done()
    if (!p || !this.#open) return this.wheel.show(null)
    const needs = JOBS.map((_, n) => jobOf(p, n)), may = allowed(center(p.kind, p), this.#stores, session.mine)
    this.#off = needs.map((need, n) => !may || !need || JOBS[n] === 'turn' && !session.frame.turned(p, [man!, ...others]))
    const need = this.#off[this.picked] ? null : needs[this.picked]
    this.wheel.show({ on: this.#off[this.picked] ? -1 : this.picked, off: this.#off, life: leftOf(p) / 255, ...need && { image: this.#art[need.item]!, cost: need.count, have: have(session.slots.slice(0, ALL), need.item) } })
  }
  begin(key: boolean) {
    if (!this.target) return
    this.#open = { id: this.target.id, key }
    this.picked = -1
  }
  #done() {
    const { id, key } = this.#open ?? {}, p = id && this.#session?.frame.get(id)
    if (p && this.picked < 0 && key && isDoor(p.kind)) this.#session?.swing(p.id)
    if (p && this.picked >= 0 && !this.#off[this.picked]) this.#session?.rework(p.id, this.picked)
    this.#open = null
  }

  // 開いている間、その部品を白く見せる
  get shown(): Planned | null {
    const p = this.#open && this.#session?.frame.get(this.#open.id)
    return p ? { shape: this.#shape(p.model), at: { ...p, open: isLeaf(p.kind) ? p.open : 0 }, more: mates(p, this.#shape), ok: true, put() {} } : null
  }
}
