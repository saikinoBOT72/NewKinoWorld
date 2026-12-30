// 手に持った施設か、ハンマーで選んだ部品を、見ている所に合わせる。押すと置き、装填のキーで回す。
import type { BufferGeometry } from 'three'
import type { Point } from '#shared/boxes.ts'
import { toolOf } from '#shared/hands.ts'
import { ALL, STATION_OF, have } from '#shared/items.ts'
import type { Place } from '#shared/move.ts'
import { priceOf } from '#shared/piece.ts'
import { BUTTON, type Me } from '#shared/protocol.ts'
import { plan, spotFor } from '#shared/station.ts'
import type { Session } from './session.ts'

// 見本。shape = 形、at = 置く所、put = サーバーに頼む
export interface Planned { shape: BufferGeometry; at: Point & { turn: number; open?: number }; ok: boolean; put(): void }

export class Mason {
  kind = 0      // 選んだ部品
  planned: Planned | null = null
  #spin = 0
  #place: Place
  #sites: BufferGeometry[]
  #pieces: BufferGeometry[]

  // sites と pieces = 種類ごとの形
  constructor(place: Place, sites: BufferGeometry[], pieces: BufferGeometry[]) {
    this.#place = place
    this.#sites = sites
    this.#pieces = pieces
  }

  // man = 今見ている向きの自分。置けない画面なら null。wait = 部品を選んでいる途中
  look(man: Me | null, others: Point[], session: Session, wait: boolean) {
    this.planned = man && !wait ? toolOf(man.hands)?.build ? this.#piece(man, others, session) : this.#site(man, others, session) : null
  }
  #site(man: Me, others: Point[], session: Session): Planned | null {
    const { slot, belt } = man.hands, kind = STATION_OF[belt[slot - 1]?.item ?? -1] ?? -1
    if (kind < 0) return null
    const { station: at, ok } = plan(kind, spotFor(kind, man, this.#spin, this.#place), man, [man, ...others], this.#place)
    return { shape: this.#sites[kind]!, at, ok, put: () => session.build(slot - 1, at.at) }
  }
  #piece(man: Me, others: Point[], session: Session): Planned {
    const { kind } = this, { item, count } = priceOf(kind, 0), { piece, ok } = session.frame.aim(kind, man, this.#spin, [man, ...others]), { i, h, j, turn } = piece
    return { shape: this.#pieces[kind]!, at: piece, ok: ok && have(session.slots.slice(0, ALL), item) >= count, put: () => session.raise(kind, { i, h, j, turn }) }
  }

  // pushed = 今の刻みで押し始めた印
  press(pushed: number) {
    if (!this.planned) return
    if (pushed & BUTTON.reload) this.#spin++
    if (pushed & BUTTON.fire && this.planned.ok) this.planned.put()
  }
}
