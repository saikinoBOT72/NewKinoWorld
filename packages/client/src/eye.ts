// 自分の目の位置。刻みの間をつなぎ、段差、しゃがみ、やり直しをなめらかに見せる。
import body from '#content/body.json' with { type: 'json' }
import type { Body } from '#shared/protocol.ts'
import type { Session } from './session.ts'

const STEEP = Math.tan(body.steep * Math.PI / 180), JUMPED = 3, LYING = .3      // これより大きいやり直し (m) は、そのまま飛ぶ。倒れたときの目の高さ

export class Eye {
  x = 0; y = 0; z = 0
  #from: Body | null = null
  #slip = { x: 0, y: 0, z: 0 }
  #sink = 0
  #tall = body.stand.eye

  // 1刻み進める直前と直後に呼ぶ
  before(me: Body | null) { this.#from = me && { ...me } }
  after(me: Body | null) {
    const a = this.#from
    if (!a || !me || !a.ground || !me.ground) return
    // 坂より急に高さが変わったら段差
    const rise = me.y - a.y
    if (Math.abs(rise) > Math.hypot(me.x - a.x, me.z - a.z) * STEEP + .02) { this.#sink += rise; a.y = me.y }
  }

  // part = 次の刻みまで、どこまで来たか (0〜1)
  update({ me, jolt }: Session, part: number, dt: number) {
    if (!me) return
    const a = this.#from ??= { ...me }, far = Math.hypot(jolt.x, jolt.y, jolt.z) > JUMPED, fade = Math.exp(-dt * 10)
    for (const k of ['x', 'y', 'z'] as const) {
      a[k] -= jolt[k]
      this.#slip[k] = far ? 0 : (this.#slip[k] + jolt[k]) * fade
      jolt[k] = 0
      this[k] = a[k] + (me[k] - a[k]) * part + this.#slip[k]
    }
    this.#sink *= Math.exp(-dt * 12)
    this.#tall += ((me.hp <= 0 ? LYING : (me.crouch ? body.crouch : body.stand).eye) - this.#tall) * (1 - Math.exp(-dt * 14))
    this.y += this.#tall - this.#sink
  }
}
