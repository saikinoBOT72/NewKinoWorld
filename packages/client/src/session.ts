// サーバーとのやりとり。操作を番号つきで送り、いちばん新しい状態を持つ。画面には頼らない。
import type { Clock } from '#shared/clock.ts'
import type { Link } from '#shared/link.ts'
import { KIND, REPEAT, kindOf, packHello, packInputs, readRefuse, readState, readWelcome, type Input, type State } from '#shared/protocol.ts'

export class Session {
  status: 'joining' | 'on' | 'lost' = 'joining'
  refused = 0
  id = 0
  state: State = { tick: 0, ack: 0, people: [] }
  rtt = 0      // 操作を送ってから、進んだと知るまで (ミリ秒)
  #seq = 0
  #sent: { seq: number; at: number; input: Input }[] = []      // まだ進んだと聞いていない操作
  #link: Link
  #clock: Clock

  constructor(link: Link, clock: Clock) {
    this.#link = link
    this.#clock = clock
    link.onClose = () => { this.status = 'lost' }
    link.onData = data => this.#hear(data)
    link.send(packHello())
  }

  get me() { return this.state.people.find(p => p.id === this.id) }

  // 1刻みに1回呼ぶ
  act(input: Input) {
    if (this.status !== 'on') return
    this.#sent.push({ seq: ++this.#seq, at: this.#clock.now(), input })
    if (this.#sent.length > 300) this.#sent.shift()
    this.#link.send(packInputs(this.#seq, this.#sent.slice(-REPEAT).map(s => s.input)))
  }

  #hear(data: Uint8Array) {
    const kind = kindOf(data)
    if (kind === KIND.welcome) { this.id = readWelcome(data).id; this.status = 'on' }
    if (kind === KIND.refuse) this.refused = readRefuse(data).reason
    if (kind !== KIND.state) return
    const state = readState(data)
    if (state.tick <= this.state.tick) return      // 追い越された古い状態
    this.state = state
    const done = this.#sent.find(s => s.seq === state.ack)
    if (done) this.rtt += (this.#clock.now() - done.at - this.rtt) * (this.rtt ? .1 : 1)
    this.#sent = this.#sent.filter(s => s.seq > state.ack)
  }
}
