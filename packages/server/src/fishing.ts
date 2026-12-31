// 海に出ている釣り糸。いつ魚がかかり、何が釣れるか。動く、持ちかえる、倒れると、糸は戻る。
import table from '#content/fish.json' with { type: 'json' }
import { baitOf, castAt, hasRod, type Cast } from '#shared/fish.ts'
import { ticks } from '#shared/hands.ts'
import { make, type Stack } from '#shared/items.ts'
import type { Place } from '#shared/move.ts'
import type { Man } from './men.ts'

const [SOON, LATEST] = table.wait as [number, number], SLACK = .4      // 通信の遅れに備えて、引き上げられる時間を延ばす秒
const OPEN = ticks(table.bite + SLACK), SUM = table.list.reduce((n, f) => n + f.often, 0)

interface Line { x: number; z: number; from: { x: number; z: number }; slot: number; bite: number }      // from = 投げた所、bite = 魚がかかる刻み

export class Fishing {
  #all = new Map<Man, Line>()
  #place: Place
  #random: () => number
  #tick = 0
  #changed = false

  constructor(place: Place, random: () => number) { this.#place = place; this.#random = random }

  get all(): Cast[] { return [...this.#all].map(([{ id }, { x, z, bite }]) => ({ id, x, z, bite: this.#tick >= bite })) }
  // 前に聞いてから、変わったか
  news(): boolean { const was = this.#changed; this.#changed = false; return was }

  // さおを振った。糸が出ていれば引き上げ、かかっていれば魚を返す。出ていなければ投げる
  swing(man: Man): Stack | null {
    const line = this.#all.get(man)
    if (line) { this.#drop(man); return this.#tick >= line.bite ? this.#fish() : null }
    const at = baitOf([...man.hands.belt, ...man.bag]) < 0 ? null : castAt(man, man, this.#place)
    if (!at) return null
    this.#all.set(man, { ...at, from: { x: man.x, z: man.z }, slot: man.hands.slot, bite: this.#tick + ticks(SOON + (LATEST - SOON) * this.#random()) })
    this.#changed = true
    return null
  }

  // 1刻み進め、えさを取られた人を返す
  step(tick: number, people: Man[]): Man[] {
    this.#tick = tick
    const robbed: Man[] = []
    for (const [man, { from, slot, bite }] of [...this.#all]) {
      if (!people.includes(man) || man.hands.slot !== slot || !hasRod(man.hands) || Math.hypot(man.x - from.x, man.z - from.z) > table.stray) this.#drop(man)
      else if (tick === bite) { if (baitOf([...man.hands.belt, ...man.bag]) < 0) this.#drop(man); this.#changed = true }
      else if (tick > bite + OPEN) { this.#drop(man); robbed.push(man) }
    }
    return robbed
  }

  #drop(man: Man) { this.#all.delete(man); this.#changed = true }
  #fish(): Stack {
    let left = this.#random() * SUM
    return make((table.list.find(f => (left -= f.often) < 0) ?? table.list[0]!).item)
  }
}
