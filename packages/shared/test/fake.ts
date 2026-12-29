// 試験用の時計と乱数。毎回同じ結果になる。
import type { Clock } from '#shared/clock.ts'

export class FakeClock implements Clock {
  #now = 0
  #jobs: { at: number; run: () => void }[] = []
  now() { return this.#now }
  later(run: () => void, wait: number) {
    const at = this.#now + Math.max(0, wait), n = this.#jobs.findIndex(j => j.at > at)
    this.#jobs.splice(n < 0 ? this.#jobs.length : n, 0, { at, run })
  }
  advance(ms: number) {
    const end = this.#now + ms
    while (this.#jobs.length && this.#jobs[0]!.at <= end) {
      const job = this.#jobs.shift()!
      this.#now = job.at
      job.run()
    }
    this.#now = end
  }
}

export function seeded(seed: number) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}
