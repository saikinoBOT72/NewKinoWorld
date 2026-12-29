// 木と岩の残り。道具が当たるたびに減らし、無くなったら消し、しばらくすると元に戻す。次に光る所も決め、続けて当てるほど多く採れる。
import table from '#content/gather.json' with { type: 'json' }
import { reached, setStage, type Grove, type Node } from '#shared/gather.ts'
import type { Tool } from '#shared/hands.ts'
import { make, type Stack } from '#shared/items.ts'
import type { Point } from '#shared/boxes.ts'
import { eyeOf } from '#shared/loose.ts'
import { TICK, type Change, type Look } from '#shared/protocol.ts'
import type { Random } from './loot.ts'

const { back: BACK, near: NEAR, good: GOOD } = table
const TRIES = 16, WIDE = .8, CLOSE = .2, FAR = .5      // 次の所を探す回数、見る向きを振る幅 (ラジアン)、今の所からの近さと遠さ (m)

interface Left { node: Node; left: number; back: number; yaw: number }      // back = 元に戻る刻み。0なら待っていない
export interface Spot { node: Node; at: Point; run: number }      // run = 続けて当てた回数

export class Harvest {
  #all: Left[]
  #place: Grove
  #random: Random
  #news: Change[] = []

  constructor(place: Grove, random: Random) {
    this.#place = place
    this.#random = random
    this.#all = place.nodes.map(node => ({ node, left: node.kind.holds, back: 0, yaw: 0 }))
  }

  // 目の前を叩く。何も無ければ null。spot = 前に知らせた、光る所
  hit(man: Look, tool: Tool, spot: Spot | null, tick: number): { got: Stack; good: boolean; spot: Spot | null } | null {
    const eye = eyeOf(man), found = reached(eye, man, this.#place)
    if (!found) return null
    const { node, at } = found, { kind, stages } = node, mine = this.#all[node.id]!
    const run = spot?.node === node && far(spot.at, at) <= GOOD.wide ? spot.run + 1 : 0, times = GOOD.times[Math.min(run, GOOD.times.length) - 1] ?? 1
    const count = Math.min(mine.left, Math.max(1, Math.round((kind.by === 'wood' ? tool.wood : tool.rock) * kind.rate * times)))
    mine.left -= count
    mine.yaw = man.yaw
    mine.back = tick + Math.round(BACK[0]! + this.#random() * (BACK[1]! - BACK[0]!)) * TICK
    this.#show(mine, mine.left ? Math.floor((1 - mine.left / kind.holds) * stages.length) : stages.length)
    return { got: make(kind.item, count), good: run > 0, spot: mine.left ? this.#next(node, eye, man, at, run) : null }
  }

  // 時間がたち、近くに人がいない物を、元に戻す。1秒に1回見る
  step(tick: number, people: { x: number; z: number }[]) {
    if (tick % TICK) return
    for (const l of this.#all) {
      if (!l.back || tick < l.back || people.some(p => Math.hypot(p.x - l.node.stages[0]!.x, p.z - l.node.stages[0]!.z) < NEAR)) continue
      l.left = l.node.kind.holds
      l.back = 0
      this.#show(l, 0)
    }
  }

  // 前に聞いてから変わった分
  news() { return this.#news.splice(0) }
  // 今、始めの形でない物の全部
  get changed(): Change[] { return this.#all.filter(l => l.node.stage).map(({ node: { id, stage }, yaw }) => ({ id, stage, yaw })) }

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
