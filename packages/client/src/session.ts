// サーバーとのやりとり。操作を番号つきで送り、自分の動きだけ先に進める。ずれたら、サーバーの位置からやり直す。画面には頼らない。
import type { Point } from '#shared/boxes.ts'
import type { Clock } from '#shared/clock.ts'
import type { Link } from '#shared/link.ts'
import { act } from '#shared/hands.ts'
import { Frame } from '#shared/frame.ts'
import { RECIPES, type Work } from '#shared/craft.ts'
import { setStage, type Node } from '#shared/gather.ts'
import type { Cast } from '#shared/fish.ts'
import type { Slot } from '#shared/items.ts'
import type { Loose } from '#shared/loose.ts'
import type { Place } from '#shared/move.ts'
import type { Outfit } from '#shared/outfit.ts'
import type { Cell, Piece } from '#shared/piece.ts'
import { FIRST, stationOf, type Spot } from '#shared/station.ts'
import { setOff, type Store } from '#shared/store.ts'
import { joins, type Wire } from '#shared/wire.ts'
import { BOLT, KIND, REPEAT, TICK, kindOf, packBuild, packCraft, packDrop, packEnlist, packFlask, packHello, packInk, packInputs, packLearn, packLight, packLock, packMend, packMove, packOpen, packPick, packRaise, packRaze, packRework, packStop, packSwing, packTake, packTend, packTie, packWake, readBag, readBeds, readBuilt, readCasts, readEmpty, readGone, readGot, readGrabs, readHit, readHurt, readInk, readInputs, readLoose, readMine, readNodes, readRaised, readRefuse, readShot, readSpot, readState, readStore, readAsk, readWelcome, readWires, readWorks, WRAP, type Input, type Me, type Shot, type State } from '#shared/protocol.ts'
import { Others } from './others.ts'

type Ground = Place & { nodes?: Node[]; stores?: Store[]; frame?: Frame }

export class Session {
  status: 'joining' | 'on' | 'lost' = 'joining'
  refused = 0
  id = 0
  me: Me | null = null      // 先読みした自分
  bag: Slot[] = []          // 先読みしたかばん (装填で弾が減る)
  store: Slot[] = []        // 開けている箱の中身。開けていなければ空
  grabs: number[] = []      // 箱から出している途中のマス。先頭から順
  grabbed = 0               // その先頭が出る時刻 (ミリ秒)
  works: Work[] = []        // 作っている途中の物
  known = new Set<number>()      // 研究台で覚えた作り方
  ready = 0                 // 先頭ができる時刻 (ミリ秒)
  loose = new Map<number, Loose>()      // 近くに落ちている物
  others = new Others()
  rtt = 0                     // 操作を送ってから、進んだと知るまで (ミリ秒)
  jolt = { x: 0, y: 0, z: 0 } // やり直しで動いた分 (前 - 後)。画面が受け取ってなめらかに消す
  worst = 0                   // いちばん大きいやり直し (m)
  hits: { zone: number; dead: boolean }[] = []       // 届いた合図。画面が受け取って消す
  hurts: { yaw: number; damage: number }[] = []
  gots: { item: number; count: number }[] = []
  spots: { good: boolean; at: Point | null }[] = []      // 道具が当たった。at = 次に光る所
  asks: { id: number; ask: number }[] = []      // 錠の返事
  changes: { node: Node; yaw: number }[] = []      // 目の前で減った、無くなった、戻った木と岩
  boxes: Store[] = []      // 目の前で消えたか、戻った漁る箱
  swings: Piece[] = []      // 目の前で開いたか、閉じた扉
  mine = new Set<number>()      // 登録してある管理箱
  beds: { id: number; ready: number }[] = []      // 自分の寝袋と、そこで起きられる時刻 (ミリ秒)
  inks = new Map<number, Uint8Array>()      // 看板の絵。変わるたびに、別の物になる
  casts: Cast[] = []        // 海に出ている釣りの浮き
  wires: Wire[] = []        // 施設をつなぐ線。変わるたびに、別の物になる
  built = {}                // 施設の様子の版。変わるたびに、別の物になる
  raised = {}               // 建てた部品の様子の版
  #shots: { tick: number; id: number; shot: Shot }[] = []
  #bag: Slot[] = []         // サーバーのかばん
  #want = 0                 // 開けたい箱
  #tick = 0
  #seq = 0
  #sent: { seq: number; at: number; input: Input }[] = []      // まだ進んだと聞いていない操作
  #link: Link
  #clock: Clock
  #place: Ground
  frame: Frame              // 建てた部品

  constructor(link: Link, clock: Clock, place: Ground, key = '', look?: Outfit) {
    this.#link = link
    this.#clock = clock
    this.#place = place
    this.frame = place.frame ?? new Frame(place)
    link.onClose = () => { this.status = 'lost' }
    link.onData = data => this.#hear(data)
    link.send(packHello(key, look))
  }

  // 全部のマス。手元、かばん、開けている箱の順
  get slots(): Slot[] { return [...this.me?.hands.belt ?? [], ...this.bag, ...this.store] }
  move(from: number, to: number, count: number) { this.#link.send(packMove(from, to, count)) }
  drop(from: number, count: number) { this.#link.send(packDrop(from, count)) }
  take(id: number) { this.#link.send(packTake(id)) }

  pick(id: number) { this.#link.send(packPick(id)) }

  craft(recipe: number, times: number) { this.#link.send(packCraft(recipe, times)) }
  learn(recipe: number) { this.#link.send(packLearn(recipe)) }
  mend(from: number) { this.#link.send(packMend(from)) }
  stop(id: number) { this.#link.send(packStop(id)) }

  open(id: number) { this.#want = id; this.#link.send(packOpen(id)) }
  shut() { if (this.#want) { this.open(0); this.store = []; this.grabs = [] } }

  // 手元の施設を置く、部品を建てる、建てた部品を上げる・直す・回す・壊す、扉を開け閉めする、火を付けるか消す、片付ける
  build(from: number, spot: Spot) { this.#link.send(packBuild(from, spot)) }
  raise(kind: number, at: Cell) { this.#link.send(packRaise(kind, at)) }
  rework(id: number, job: number) { this.#link.send(packRework(id, job)) }
  swing(id: number) { this.#link.send(packSwing(id)) }
  // 錠を付ける (slot = 手元のマス)、触る、番号を送る、外す、合鍵を作る
  fix(id: number, slot: number) { this.#link.send(packLock(id, BOLT.fix, slot)) }
  touch(id: number) { this.#link.send(packLock(id, BOLT.touch)) }
  code(id: number, code: number) { this.#link.send(packLock(id, BOLT.code, code)) }
  unfix(id: number) { this.#link.send(packLock(id, BOLT.take)) }
  spare(id: number) { this.#link.send(packLock(id, BOLT.key)) }
  // 管理箱に登録する、全員の登録を消す
  enlist(id: number, clear = false) { this.#link.send(packEnlist(id, clear)) }
  light(id: number) { this.#link.send(packLight(id)) }
  tie(from: number, to: number) { this.#link.send(packTie(from, to)) }      // 線でつなぐか、外す
  tend(id: number) { this.#link.send(packTend(id)) }
  flask(id: number) { this.#link.send(packFlask(id)) }      // 海なら0
  raze(id: number) { this.#link.send(packRaze(id)) }

  // 看板に絵をかく
  draw(id: number, ink: Uint8Array) { this.#link.send(packInk(id, ink)) }

  // 倒れたあと、寝袋か浜 (0) で起きる
  wake(id: number) { this.#link.send(packWake(id)) }

  leave() { this.#link.close() }

  // 1刻みに1回呼ぶ。撃ったら弾のもとを返す
  act(wish: Omit<Input, 'seen'>): Shot | null {
    if (this.status !== 'on' || !this.me) return null
    const seen = (this.others.seen(this.#clock.now()) % WRAP + WRAP) % WRAP
    // サーバーに届くのと同じ粗さにしてから進める
    const input = readInputs(packInputs(0, [{ ...wish, seen }])).inputs[0]!
    this.#sent.push({ seq: ++this.#seq, at: this.#clock.now(), input })
    if (this.#sent.length > 300) this.#sent.shift()
    this.#link.send(packInputs(this.#seq, this.#sent.slice(-REPEAT).map(s => s.input)))
    return act(this.me, input, this.#place, this.#seq, this.bag)
  }

  // ほかの人が撃った弾。その人の姿と同じだけ遅らせて出す
  shots(now: number) {
    const seen = this.others.seen(now), ready = this.#shots.filter(s => s.tick <= seen)
    this.#shots = this.#shots.filter(s => s.tick > seen)
    return ready
  }

  #hear(data: Uint8Array) {
    const kind = kindOf(data)
    if (kind === KIND.welcome) { this.id = readWelcome(data).id; this.status = 'on' }
    if (kind === KIND.refuse) this.refused = readRefuse(data).reason
    if (kind === KIND.hit) this.hits.push(readHit(data))
    if (kind === KIND.hurt) this.hurts.push(readHurt(data))
    if (kind === KIND.got) this.gots.push(readGot(data))
    if (kind === KIND.spot) this.spots.push(readSpot(data))
    if (kind === KIND.ask) this.asks.push(readAsk(data))
    if (kind === KIND.mine) this.mine = new Set(readMine(data))
    if (kind === KIND.beds) this.beds = readBeds(data).map(({ id, left }) => ({ id, ready: this.#clock.now() + left / TICK * 1000 }))
    if (kind === KIND.nodes) this.#change(readNodes(data))
    if (kind === KIND.empty) { const { all, list } = readEmpty(data); for (const s of this.#place.stores ?? []) { const was = list.find(e => e.id === s.id); if (s.id < FIRST && (was || all) && setOff(s, !!was?.off, this.#place.boxes) && !all) this.boxes.push(s) } }
    if (kind === KIND.casts) this.casts = readCasts(data)
    if (kind === KIND.ink) { const { id, ink } = readInk(data); this.inks = new Map(this.inks).set(id, ink) }
    if (kind === KIND.built) this.#build(readBuilt(data))
    if (kind === KIND.wires) { const { all, list } = readWires(data); this.wires = [...all ? [] : this.wires.filter(w => !list.some(t => joins(w, t.a, t.b))), ...list.flatMap(({ a, b, gone }): Wire[] => gone ? [] : [[a, b]])] }
    if (kind === KIND.raised) this.#raise(readRaised(data))
    if (kind === KIND.loose) for (const l of readLoose(data)) this.loose.set(l.id, l)
    if (kind === KIND.gone) for (const id of readGone(data)) this.loose.delete(id)
    if (kind === KIND.bag) this.#bag = readBag(data)      // すぐ後の状態と一緒に、画面に出す
    if (kind === KIND.works) { const { wait, all, known } = readWorks(data); for (const n of known) if (!this.known.has(n) && this.works.some(w => w.learn && w.recipe === n)) this.gots.push({ item: RECIPES[n]!.item, count: 0 }); this.known = known; this.works = all; this.ready = this.#clock.now() + wait / TICK * 1000 }
    if (kind === KIND.store) { const { id, slots } = readStore(data); if (id === this.#want) { this.store = slots; if (!slots.length) { this.#want = 0; this.grabs = [] } } }
    if (kind === KIND.grabs && this.#want) { const { wait, slots } = readGrabs(data); this.grabs = slots; this.grabbed = this.#clock.now() + wait / TICK * 1000 }
    if (kind === KIND.shot) this.#shots.push(readShot(data))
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

  // 木と岩を、サーバーと同じ形にする
  #change({ all, list }: ReturnType<typeof readNodes>) {
    const { nodes = [], boxes } = this.#place
    if (all) for (const n of nodes) if (!list.some(c => c.id === n.id)) setStage(n, 0, boxes)
    for (const { id, stage, yaw } of list) {
      const node = nodes[id]
      if (!node) continue
      setStage(node, stage, boxes)
      if (!all) this.changes.push({ node, yaw })
    }
  }

  // 施設を、サーバーと同じ所に置く。前の遊びの分は、入ったときに消す
  #build({ all, list }: ReturnType<typeof readBuilt>) {
    const { stores = [], boxes } = this.#place
    for (let n = stores.length - 1; n >= 0; n--) {
      const s = stores[n]!
      if (s.id < FIRST || !all && !list.some(b => b.id === s.id)) continue
      s.boxes.forEach(b => boxes.drop(b))
      stores.splice(n, 1)
    }
    for (const b of list) {
      if (b.gone) { this.inks.delete(b.id); continue }
      const s = stationOf(b)
      if (!s.soft) s.boxes.forEach(o => boxes.add(o))
      stores.push(s)
    }
    this.built = {}
  }

  // 部品を、サーバーと同じ所に建てる
  #raise({ all, list }: ReturnType<typeof readRaised>) {
    if (all) this.frame.clear()
    for (const { gone, ...p } of list) {
      const was = this.frame.get(p.id), same = was && !gone && was.grade === p.grade && was.turn === p.turn && was.open === p.open && was.lock === p.lock && was.kind === p.kind && was.i === p.i && was.h === p.h && was.j === p.j
      if (same) { was.hp = p.hp; continue }      // HPだけなら、描き直さない
      this.frame.drop(p.id)
      const now = gone ? null : this.frame.add(p)
      if (now && was && was.open !== p.open && !all) this.swings.push(now)
      this.raised = {}
    }
    if (all) this.raised = {}
  }

  #redo({ me }: State) {
    const was = this.me
    this.bag = [...this.#bag]
    for (const { input, seq } of this.#sent) act(me, input, this.#place, seq, this.bag)
    this.me = me
    if (!was) return
    const x = was.x - me.x, y = was.y - me.y, z = was.z - me.z
    this.jolt.x += x
    this.jolt.y += y
    this.jolt.z += z
    this.worst = Math.max(this.worst, Math.hypot(x, y, z))
  }
}
