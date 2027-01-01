// 足音。自分とほかの人の足が着くたびに、足もとの地面や床の音を鳴らす。着地とはしごも。歩き方は gait.ts、音の表は content/sounds.json。
import table from '#content/sounds.json' with { type: 'json' }
import type { Box, Point } from '#shared/boxes.ts'
import { beat, newGait, stride } from '#shared/gait.ts'
import type { Grove } from '#shared/gather.ts'
import type { Land } from '#shared/land.ts'
import type { Body, Gait, Person } from '#shared/protocol.ts'
import type { Thing } from '#shared/settle.ts'
import { waterAt } from '#shared/water.ts'
import { lushAt, soilAt } from './soil.ts'

interface Speaker { play(name: string, where: { at?: Point; gain: number; reach: number }): void }      // mixer.ts
export type Ground = Grove & { things: Thing[]; stores: Thing[] }
type Walk = Point & Omit<Gait, 'swing'>
interface Trace { at: Walk; top: number; up: boolean; hung: number }      // top = 浮いてからいちばん高い所、up = 浮いている、hung = はしごで、前の音から動いた高さ

const WIDE = .4, SOLE = .06, WET = .08, ROAD = 3.2, LUSH = .43      // 足もとの床を探す太さ、床とのずれ、水に入ったとみなす深さ、道の半分の幅、草が生え始める多さ
const MOVING = .4, LOFT = .4, JUMPED = 4, RUNG = .45, REACH = .35      // 歩きとみなす速さ (m/秒)、跳んだとみなす浮きぐあい、飛んだ (起きた) とみなす1コマの動き、はしごの1段、はしごを探す遠さ (m)
const RUN = 5.5, OWN = .5      // 走る速さ。自分の足音は小さくし、ほかの人のを聞こえやすく
const MADE = ['plank', 'plank', 'stone', 'plate', 'plate']      // 建てた部品の段階 (pieces.json の grades) の順
const FLOORS = Object.entries(table.floors).flatMap(([sound, names]) => names.split(' ').map(n => [n, sound] as const)), HIGH = .5      // HIGH = lower の建物で、床でなく落ちた屋根とみなす高さ (m)
const LOWER = table.lower.split(' ')

// その物の上を歩く音
export function soundOf(model: string, up: number) {
  if (LOWER.some(n => model.startsWith(n))) return up < HIGH ? 'stone' : 'plate'
  return FLOORS.find(([n]) => model.startsWith(n))?.[1] ?? 'plank'
}

export class Feet {
  #mixer: Speaker
  #place: Ground
  #land: Land
  #own = newGait()
  #all = new Map<number, Trace>()
  #known = new WeakMap<Box, string>()

  constructor(mixer: Speaker, place: Ground, land: Land) { this.#mixer = mixer; this.#place = place; this.#land = land }

  // 自分。1刻みに1回
  own(me: Body) { stride(this.#own, me); this.#walk(0, { ...this.#own, x: me.x, y: me.y, z: me.z }, true) }
  // ほかの人。1コマに1回
  people(all: Person[]) {
    for (const p of all) this.#walk(p.id, p, false)
    if (this.#all.size > all.length + 1) for (const id of this.#all.keys()) if (id && !all.some(p => p.id === id)) this.#all.delete(id)
  }

  #walk(id: number, { x, y, z, step, pace, way, low, air }: Walk, own: boolean) {
    const at = { x, y, z, step, pace, way, low, air }, t = this.#all.get(id), was = t?.at
    if (!t || !was || Math.hypot(x - was.x, y - was.y, z - was.z) > JUMPED) { this.#all.set(id, { at, top: y, up: false, hung: 0 }); return }
    t.at = at
    const far = Math.min(1, pace / RUN), quiet = 1 - .6 * low, sound = (gain: number, name = this.floor(at), fall = 0) => this.#mixer.play(name, { gain: gain * (own ? OWN : 1), reach: Math.min(1, .25 + .75 * far + .25 * fall) * (1 - .5 * low), ...!own && { at: { x, y: y + .1, z } } })
    if (air > LOFT && air >= was.air) {
      if (!t.up) { t.up = true; t.top = y; t.hung = 0 }
      t.top = Math.max(t.top, y)
      const rung = this.#place.boxes.near(x, z, WIDE + REACH, y, y + 1).find(b => b.climb)
      if (!rung) return
      t.top = y      // はしごで降りた分は、落ちた高さに入れない
      if ((t.hung += Math.abs(y - was.y)) > RUNG) { t.hung = 0; sound(.3 * quiet, this.#on(rung)) }
      return
    }
    if (t.up) {
      const drop = t.top - y
      t.up = false
      sound(Math.min(1.2, .4 + .5 * drop) * quiet, undefined, drop)
      if (drop > .5) sound(Math.min(1, .35 * drop), 'land', drop)
      return
    }
    // 左は step が0、右は .5 で着く。後ずさりでは、逆に回って離れる所で着く
    const turn = ((step - was.step) % 1 + 1.5) % 1 - .5, shift = turn < 0 ? beat(at).share : 0, from = (was.step - shift + 1) * 2
    if (pace > MOVING && Math.floor(from) !== Math.floor(from + turn * 2)) sound((.12 + .88 * far ** 1.4) * quiet)
  }

  // 足もとの音の名前
  floor({ x, y, z }: Point) {
    const { boxes, height } = this.#place
    if (waterAt(x, z) - y > WET) return 'wade'
    if (y > height(x, z) + .02) {
      const box = boxes.near(x, z, WIDE, y - SOLE, y + SOLE).filter(b => b.high[1] <= y + SOLE).reduce<Box | null>((a, b) => a && a.high[1] >= b.high[1] ? a : b, null)
      if (box) return this.#on(box)
    }
    const { kind, road } = soilAt(this.#land, x, z)
    return kind === 2 ? 'stone' : kind === 1 ? 'sand' : road < ROAD ? 'gravel' : lushAt(x, z) > LUSH ? 'grass' : 'dirt'
  }

  // 弾の当たった所の、物の音の名前
  touched(at: Point) {
    const { x, y, z } = at, box = this.#place.boxes.near(x, z, SOLE, y - SOLE, y + SOLE)[0]
    return box ? this.#on(box) : this.floor(at)
  }

  #on(box: Box) {
    if (box.of) return MADE[box.of.grade]!
    let name = this.#known.get(box)
    if (!name) {
      const { things, stores, nodes } = this.#place, mine = (t: Thing) => t.boxes.includes(box), t = stores.find(mine) ?? things.find(mine) ?? nodes.flatMap(n => n.stages).find(mine)
      this.#known.set(box, name = t ? soundOf(t.model, box.high[1] - t.y) : 'plank')
    }
    return name
  }
}
