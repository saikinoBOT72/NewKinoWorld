// ハンマーで置いた施設を見て「使う」と開く丸いメニュー。上が開ける、下が外す。キーは押している間だけ開き、放すと決まり、選ばずに放すと開ける。指は押した所で決まる。施設を外すのは、ここだけ。
import { isGuard, takes } from '#shared/guard.ts'
import { toolOf } from '#shared/hands.ts'
import { FULL } from '#shared/piece.ts'
import type { Me } from '#shared/protocol.ts'
import { FALLEN, isBed, isBulb, isHome, isOpener, isPanel, isStation, isTread, toughOf, type Station } from '#shared/station.ts'
import type { Store } from '#shared/store.ts'
import { SITE_FACES } from './faces.ts'
import type { Session } from './session.ts'
import { Wheel } from './wheel.ts'

// 開けても、使っても、何も起きない施設
export const idle = (s: Store) => isHome(s) || isBulb(s) || isOpener(s) || isPanel(s) || isTread(s)
const OPEN = 0, AWAY = 1

export class Handle {
  wheel: Wheel
  picked = -1
  #open: { id: number; key: boolean } | null = null      // key = キーで開けた
  #off: boolean[] = []
  #stores: Store[]
  #session: Session | null = null
  #use: (s: Store) => void

  // stores = 箱と施設、use = 開ける
  constructor(stores: Store[], use: (s: Store) => void) {
    this.#stores = stores
    this.#use = use
    this.wheel = new Wheel('sites', SITE_FACES, 0, { pick: n => { this.picked = n }, shut: n => { this.picked = n; if (n >= 0) this.#done(); else this.#open = null } })
  }

  // ハンマーで見ていて、外せる種類なら、メニューを開いて true
  begin(s: Store, me: Me, key: boolean) {
    if (!toolOf(me.hands)?.build || !isStation(s) || s.kind === FALLEN) return false
    this.#open = { id: s.id, key }
    this.picked = -1
    return true
  }
  // man = 今見ている向きの自分。使えない画面なら null
  look(man: Me | null, session: Session, held: boolean) {
    this.#session = session
    const s = man && toolOf(man.hands)?.build ? this.#site : null
    if (!s) this.#open = null
    else if (this.#open!.key && !held) this.#done()
    if (!s || !this.#open) return this.wheel.show(null)
    this.#off = [idle(s), !mayFold(s, this.#stores, session)]
    this.wheel.show({ on: this.#off[this.picked] ? -1 : this.picked, off: this.#off, ...toughOf(s) && { life: s.left / FULL } })
  }
  get #site(): Station | null { const s = this.#open && this.#stores.find(s => s.id === this.#open!.id); return s && isStation(s) ? s : null }
  #done() {
    const s = this.#site, n = this.picked < 0 ? OPEN : this.picked
    this.#open = null
    if (!s || this.#off[n]) return
    if (n === AWAY) this.#session?.raze(s.id); else this.#use(s)
  }
}
// 外してよい人か。中身が空かは、サーバーが見る
const mayFold = (s: Station, all: Store[], { mine, beds }: Session) => takes(s, all, mine) && (!isGuard(s) || mine.has(s.id)) && (!isBed(s) || beds.some(b => b.id === s.id))
