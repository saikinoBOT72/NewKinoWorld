// サーバーとのやりとり。操作を番号つきで送り、自分の動きだけ先に進める。ずれたら、サーバーの位置からやり直す。画面には頼らない。
import type { Clock } from '#shared/clock.ts'
import type { Link } from '#shared/link.ts'
import { move, type Place } from '#shared/move.ts'
import { KIND, REPEAT, kindOf, packHello, packInputs, readInputs, readRefuse, readState, readWelcome, type Body, type Input, type State } from '#shared/protocol.ts'
import { Others } from './others.ts'

export class Session {
  status: 'joining' | 'on' | 'lost' = 'joining'
  refused = 0
  id = 0
  me: Body | null = null      // 先読みした自分
  others = new Others()
  rtt = 0                     // 操作を送ってから、進んだと知るまで (ミリ秒)
  jolt = { x: 0, y: 0, z: 0 } // やり直しで動いた分 (前 - 後)。画面が受け取ってなめらかに消す
  worst = 0                   // いちばん大きいやり直し (m)
  #tick = 0
  #seq = 0
  #sent: { seq: number; at: number; input: Input }[] = []      // まだ進んだと聞いていない操作
  #link: Link
  #clock: Clock
  #place: Place

  constructor(link: Link, clock: Clock, place: Place) {
    this.#link = link
    this.#clock = clock
    this.#place = place
    link.onClose = () => { this.status = 'lost' }
    link.onData = data => this.#hear(data)
    link.send(packHello())
  }

  // 1刻みに1回呼ぶ
  act(wish: Input) {
    if (this.status !== 'on' || !this.me) return
    // サーバーに届くのと同じ粗さにしてから進める
    const input = readInputs(packInputs(0, [wish])).inputs[0]!
    this.#sent.push({ seq: ++this.#seq, at: this.#clock.now(), input })
    if (this.#sent.length > 300) this.#sent.shift()
    this.#link.send(packInputs(this.#seq, this.#sent.slice(-REPEAT).map(s => s.input)))
    move(this.me, input, this.#place)
  }

  #hear(data: Uint8Array) {
    const kind = kindOf(data)
    if (kind === KIND.welcome) { this.id = readWelcome(data).id; this.status = 'on' }
    if (kind === KIND.refuse) this.refused = readRefuse(data).reason
    if (kind !== KIND.state) return
    const state = readState(data)
    if (state.tick <= this.#tick) return      // 追い越された古い状態
    this.#tick = state.tick
    this.others.hear(state.tick, state.people, this.#clock.now())
    const done = this.#sent.find(s => s.seq === state.ack)
    if (done) this.rtt += (this.#clock.now() - done.at - this.rtt) * (this.rtt ? .1 : 1)
    this.#sent = this.#sent.filter(s => s.seq > state.ack)
    this.#redo(state)
  }

  #redo({ me }: State) {
    const was = this.me
    for (const { input } of this.#sent) move(me, input, this.#place)
    this.me = me
    if (!was) return
    const x = was.x - me.x, y = was.y - me.y, z = was.z - me.z
    this.jolt.x += x
    this.jolt.y += y
    this.jolt.z += z
    this.worst = Math.max(this.worst, Math.hypot(x, y, z))
  }
}
