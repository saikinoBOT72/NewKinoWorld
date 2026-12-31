// 電線の束でつなぐ手順。1つ目の施設を選び、2つ目を選ぶと、つなぐか外す。1つ目をもう一度選ぶと、やめる。
import type { Point } from '#shared/boxes.ts'
import { allowed } from '#shared/guard.ts'
import { ahead, eyeOf } from '#shared/loose.ts'
import type { Me } from '#shared/protocol.ts'
import type { Station } from '#shared/station.ts'
import type { Store } from '#shared/store.ts'
import { LONG, hasWire, isPlug, plugOf, span, ties } from '#shared/wire.ts'
import type { Hint } from './cables.ts'
import type { Session } from './session.ts'

const AHEAD = .9, DROP = .25      // 手に持つ線のはし。目の前と下へ (m)

export class Wiring {
  #from = 0      // 選んだ1つ目

  // 施設を選んだ。できなければ false
  press(s: Station, all: Store[], session: Session): boolean {
    const a = this.#first(all)
    if (!allowed(s, all, session.mine)) return false
    if (!a) { this.#from = s.id; return true }
    if (a !== s && !ties(a, s, session.wires)) return false
    if (a !== s) session.tie(a.id, s.id)
    this.#from = 0
    return true
  }
  // 途中の線。man = 今見ている向きの自分、store = 見ている施設。束をしまうと、やめる
  look(man: Me | null, store: Store | null, all: Store[], session: Session): Hint | null {
    if (!man || !hasWire(man.hands)) { this.#from = 0; return null }
    const a = this.#first(all)
    if (!a) return null
    const from = plugOf(a), eye = eyeOf(man), d = ahead(man), hand: Point = { x: eye.x + d.x * AHEAD, y: eye.y + d.y * AHEAD - DROP, z: eye.z + d.z * AHEAD }
    return isPlug(store) && store !== a ? { from, to: plugOf(store), ok: ties(a, store, session.wires) } : { from, to: hand, ok: span(from, hand) <= LONG }
  }
  #first(all: Store[]) { return all.filter(isPlug).find(s => s.id === this.#from) }
}
