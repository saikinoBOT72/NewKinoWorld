// ほかの人の見せ方。少し前の2つの状態の間を、なめらかにつなぐ。
import { TICK, type Person } from '#shared/protocol.ts'

const BEAT = 1000 / TICK, BEHIND = 100, KEEP = 12      // 何ミリ秒前を見せるか、覚えておく状態の数

export class Others {
  #past: { tick: number; people: Person[] }[] = []
  #shift = Infinity      // こちらの時計 - サーバーの刻みの時刻。いちばん早く届いたときに合わせる

  hear(tick: number, people: Person[], now: number) {
    const shift = now - tick * BEAT
    // 時計のずれには、少しずつ付いていく。大きく遅れたら合わせ直す
    this.#shift = Math.abs(shift - this.#shift) > 500 ? shift : Math.min(shift, this.#shift + .1)
    this.#past.push({ tick, people })
    if (this.#past.length > KEEP) this.#past.shift()
  }

  // 今見せている刻み
  seen(now: number) { return Math.min((now - this.#shift - BEHIND) / BEAT, this.#past.at(-1)?.tick ?? 0) }

  at(now: number): Person[] {
    const tick = (now - this.#shift - BEHIND) / BEAT, n = this.#past.findIndex(s => s.tick > tick)
    if (n < 1) return (n ? this.#past.at(-1) : this.#past[0])?.people ?? []
    const a = this.#past[n - 1]!, b = this.#past[n]!, t = (tick - a.tick) / (b.tick - a.tick), mix = (p: number, q: number) => p + (q - p) * t
    return b.people.map(q => {
      const p = a.people.find(o => o.id === q.id)
      if (!p) return q
      const turn = Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw))
      return { ...q, x: mix(p.x, q.x), y: mix(p.y, q.y), z: mix(p.z, q.z), yaw: p.yaw + turn * t, pitch: mix(p.pitch, q.pitch), step: (p.step + (((q.step - p.step) % 1 + 1.5) % 1 - .5) * t + 1) % 1, pace: mix(p.pace, q.pace), way: mix(p.way, q.way), low: mix(p.low, q.low), air: mix(p.air, q.air), swing: q.swing > p.swing ? mix(p.swing, q.swing) : q.swing }
    })
  }
}
