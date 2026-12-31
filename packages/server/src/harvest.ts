// 木と岩の残りと、手で摘む物と、割ると中身が散らばるドラム缶。道具が当たるたびにHPを減らし、減った分だけ渡す。無くなったら消し、しばらくすると元に戻す。次に光る所も決め、続けて当てるほど早く壊れる。
import table from '#content/gather.json' with { type: 'json' }
import { damage } from '#shared/damage.ts'
import { reached, ripeOf, setStage, type Grove, type Node } from '#shared/gather.ts'
import type { Tool } from '#shared/hands.ts'
import { make, type Slot, type Stack } from '#shared/items.ts'
import type { Point } from '#shared/boxes.ts'
import { LATE, eyeOf, reachable } from '#shared/loose.ts'
import { TICK, type Change, type Look } from '#shared/protocol.ts'
import { spotOf } from './keep.ts'
import { NEAR as AWAY, backIn, fill, type Random } from './loot.ts'

const { back: BACK, soon: SOON, near: NEAR, good: GOOD } = table
const TRIES = 16, WIDE = .8, CLOSE = .2, FAR = .5, ROOM = 6, MID = .4      // 次の所を探す回数、見る向きを振る幅 (ラジアン)、今の所からの近さと遠さ (m)、ドラム缶に入る種類の数、中身が散らばる高さ (m)

interface Left { node: Node; hp: number; back: number; yaw: number }      // back = 元に戻る刻み。0なら待っていない
export interface Spot { node: Node; at: Point; run: number }      // run = 続けて当てた回数

export class Harvest {
  #all: Left[]
  #place: Grove
  #random: Random
  #news: Change[] = []

  constructor(place: Grove, random: Random) {
    this.#place = place
    this.#random = random
    this.#all = place.nodes.map(node => ({ node, hp: node.kind.hp, back: 0, yaw: 0 }))
  }

  // 目の前を叩く。何も無ければ null。spot = 前に知らせた、光る所
  hit(man: Look, tool: Tool, spot: Spot | null, tick: number): { got: Stack | null; good: boolean; spot: Spot | null; spill?: { at: Point; slots: Slot[] } } | null {
    const eye = eyeOf(man), found = reached(eye, man, this.#place)
    if (!found) return null
    const { node, at } = found, { kind, stages } = node, mine = this.#all[node.id]!
    const run = spot?.node === node && far(spot.at, at) <= GOOD.wide ? spot.run + 1 : 0, times = GOOD.times[Math.min(run, GOOD.times.length) - 1] ?? 1
    const hp = Math.max(0, mine.hp - damage(tool, kind.by, times)), given = (left: number) => Math.round((kind.hp - left) * (kind.per ?? 0)), count = given(hp) - given(mine.hp)      // 端数は次に回し、合計を変えない
    mine.hp = hp
    mine.yaw = man.yaw
    mine.back = this.#later(node, tick)
    this.#show(mine, hp ? Math.floor((1 - hp / kind.hp) * stages.length) : stages.length)
    if (kind.loot) { const { x, y, z } = stages[0]!; return { got: null, good: false, spot: null, ...!hp && { spill: { at: { x, y: y + MID, z }, slots: fill(kind.loot, ROOM, this.#random) } } } }
    return { got: make(kind.item!, count), good: run > 0, spot: hp ? this.#next(node, eye, man, at, run) : null }
  }

  // 手で摘む。room = その物が入るか
  pick(man: Look, id: number, room: (item: number) => boolean, tick: number): Stack | null {
    const l = this.#all[id], r = l && ripeOf(l.node)
    if (!l || !r || !room(r.item) || !reachable(eyeOf(man), r, this.#place, LATE)) return null
    l.back = this.#later(l.node, tick)
    this.#show(l, 1)
    return make(l.node.kind.item!, l.node.kind.hp * l.node.kind.per!)
  }
  #later({ kind }: Node, tick: number) { const [low, high] = (kind.by === 'hand' ? SOON : BACK) as [number, number]; return tick + (kind.loot ? backIn(this.#random) : Math.round(low + this.#random() * (high - low))) * TICK }

  // 時間がたち、近くに人も家も無い物を、元に戻す。1秒に1回見る
  step(tick: number, people: { x: number; z: number }[]) {
    if (tick % TICK) return
    for (const l of this.#all) {
      if (!l.back || tick < l.back || people.some(p => Math.hypot(p.x - l.node.stages[0]!.x, p.z - l.node.stages[0]!.z) < (l.node.kind.loot ? AWAY : NEAR)) || l.node.stages[0]!.boxes.some(b => this.#place.boxes.meets(b, o => !!o.of))) continue
      l.hp = l.node.kind.hp
      l.back = 0
      this.#show(l, 0)
    }
  }

  // 前に聞いてから変わった分
  news() { return this.#news.splice(0) }
  // 今、始めの形でない物の全部
  get changed(): Change[] { return this.#all.filter(l => l.node.stage).map(({ node: { id, stage }, yaw }) => ({ id, stage, yaw })) }

  save() { return this.#all.filter(l => l.back || l.node.stage).map(({ node, hp, back, yaw }) => ({ at: spotOf(node.stages[0]!), stage: node.stage, hp, back, yaw })) }
  // 島から無くなった木と岩は、とばす
  load(all: ReturnType<Harvest['save']>) {
    const by = new Map(this.#all.map(l => [spotOf(l.node.stages[0]!), l]))
    for (const { at, stage, hp, back, yaw } of all) {
      const l = by.get(at)
      if (!l) continue
      Object.assign(l, { hp: Math.min(hp, l.node.kind.hp), back, yaw })
      setStage(l.node, Math.min(stage, l.node.stages.length), this.#place.boxes)
    }
    // 後から島に足した木が、前からある家に重なれば、家が無くなるまで出さない
    for (const l of this.#all) if (!l.node.stage && l.node.stages[0]!.boxes.some(b => this.#place.boxes.meets(b, o => !!o.of))) { l.back ||= 1; setStage(l.node, l.node.stages.length, this.#place.boxes) }
  }

  #show(l: Left, stage: number) {
    if (l.node.stage === stage) return
    setStage(l.node, stage, this.#place.boxes)
    this.#news.push({ id: l.node.id, stage, yaw: l.yaw })
  }
  // 今の所のそばで、同じ場所から届く所
  #next(node: Node, eye: Point, { yaw, pitch }: Look, was: Point, run: number): Spot | null {
    for (let n = 0; n < TRIES; n++) {
      const f = reached(eye, { yaw: yaw + (this.#random() - .5) * WIDE, pitch: pitch + (this.#random() - .5) * WIDE }, this.#place)
      if (f?.node === node && far(f.at, was) >= CLOSE && far(f.at, was) <= FAR) return { ...f, run }
    }
    return null
  }
}
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
