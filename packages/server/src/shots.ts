// 飛んでいる弾。撃った人が見ていた時刻まで人の位置を戻し、当たりを決める。
import { along, bullets, fly, spent, struck, wall, wound, type Bullet } from '#shared/shot.ts'
import type { Point } from '#shared/boxes.ts'
import { WEAPONS } from '#shared/hands.ts'
import type { Way } from '#shared/loose.ts'
import type { Place } from '#shared/move.ts'
import { TICK, WRAP, type Shot } from '#shared/protocol.ts'

export interface Target { id: number; x: number; y: number; z: number; crouch: boolean }
export interface Strike { owner: number; weapon: number; target: number; zone: number; damage: number }
// 人でなく、物に当たった弾。from と to = 通った線、t = 当たった所
export interface Knock { bullet: Bullet; from: Point; to: Point; t: number }
// 地面か物に刺さった矢
export interface Stuck extends Point { weapon: number; way: Way }

const MOST_BACK = Math.round(.25 * TICK), JUMPED = 3      // 戻してよい刻み、これより離れた2つの間はつながない (m)

export class Shots {
  #flying: (Bullet & { owner: number; back: number })[] = []
  #past: { tick: number; people: Target[] }[] = []
  #place: Place

  constructor(place: Place) { this.#place = place }

  // tick = 今の刻み、seen = 撃った人が見ていた刻み (一回りした数)
  fire(owner: number, shot: Shot, tick: number, seen: number) {
    const late = ((tick - seen) % WRAP + WRAP) % WRAP, back = late > WRAP / 2 ? 0 : Math.min(MOST_BACK, late)
    for (const b of bullets(shot)) this.#flying.push({ ...b, owner, back })
  }

  step(tick: number, people: Target[]): { strikes: Strike[]; knocks: Knock[]; stuck: Stuck[] } {
    this.#past.push({ tick, people: people.map(({ id, x, y, z, crouch }) => ({ id, x, y, z, crouch })) })
    if (this.#past.length > MOST_BACK + 2) this.#past.shift()
    const strikes: Strike[] = [], knocks: Knock[] = [], stuck: Stuck[] = [], seen = new Map<number, Target[]>()
    this.#flying = this.#flying.filter(b => {
      let then = seen.get(b.back)
      if (!then) seen.set(b.back, then = this.#at(tick - b.back))
      const from = fly(b, 1 / TICK), stop = wall(from, b, this.#place)
      let first: { t: number; zone: number } | null = null, target = 0
      for (const p of then) {
        if (p.id === b.owner) continue
        const s = struck(from, b, p)
        if (s && s.t < stop && (!first || s.t < first.t)) { first = s; target = p.id }
      }
      if (first) {
        const { x, y, z } = along(from, b, first.t)
        b.flown -= Math.hypot(b.x - x, b.y - y, b.z - z)
        strikes.push({ owner: b.owner, weapon: b.weapon, target, zone: first.zone, damage: wound(b, first.zone) })
      } else if (stop <= 1) {
        knocks.push({ bullet: b, from, to: { x: b.x, y: b.y, z: b.z }, t: stop })
        if (WEAPONS[b.weapon]!.draw) stuck.push({ ...along(from, b, stop), weapon: b.weapon, way: { yaw: Math.atan2(-b.vx, -b.vz), pitch: Math.atan2(b.vy, Math.hypot(b.vx, b.vz)) } })
      }
      return !first && stop > 1 && !spent(b)
    })
    return { strikes, knocks, stuck }
  }

  // その刻みの、みんなの位置。間はつなぐ
  #at(tick: number): Target[] {
    const n = this.#past.findIndex(s => s.tick >= tick), b = this.#past[n]!, a = this.#past[n - 1]
    if (!a) return b.people
    const t = tick - a.tick
    return b.people.map(q => {
      const p = a.people.find(o => o.id === q.id)
      return p && Math.hypot(p.x - q.x, p.z - q.z) < JUMPED ? { ...q, ...along(p, q, t) } : q
    })
  }
}
