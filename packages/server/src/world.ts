// 世界の進行。正しい状態はここだけが持つ。届いた物は信じず、必ず確かめる。
import { Frame } from '#shared/frame.ts'
import { baitOf } from '#shared/fish.ts'
import type { Node } from '#shared/gather.ts'
import { act, flicks, heldOf, lands, swap, toolOf, type Tool } from '#shared/hands.ts'
import { ALL, AMMO_OF, BELT, ITEMS, SPARE, fits, have, isLock, pull, put, shift, take, type Slot, type Stack } from '#shared/items.ts'
import { lampOf, litOf } from '#shared/lamp.ts'
import type { Link } from '#shared/link.ts'
import pieces from '#content/pieces.json' with { type: 'json' }
import { isDoor, type Cell } from '#shared/piece.ts'
import { mostIn } from '#shared/station.ts'
import type { Spot as Corner } from '#shared/station.ts'
import { move, type Place } from '#shared/move.ts'
import type { Store } from '#shared/store.ts'
import { ASK, BOLT, BUTTON, KIND, REFUSE, SEND, SIGHT, TICK, VERSION, kindOf, packAsk, packBag, packBeds, packBuilt, packCasts, packEmpty, packGot, packHurt, packMine, packNodes, packRaised, packRefuse, packShot, packSpot, packState, packStore, packWelcome, packWires, packWorks, readBuild, readCraft, readDrop, readEnlist, readHello, readInk, readInputs, readLearn, readLock, readMend, readMove, readOpen, readRaise, readRework, readSite, readStop, readTake, readTie, type Input } from '#shared/protocol.ts'
import { useOf } from '#shared/use.ts'
import { OLD, wear } from '#shared/wear.ts'
import { craft, learn, mend, type Done } from './bench.ts'
import { Builds, type Wreck } from './builds.ts'
import { Fishing } from './fishing.ts'
import { Floor, type Seen } from './floor.ts'
import { FLOOR, land } from './grabs.ts'
import { Harvest, type Spot } from './harvest.ts'
import { Houses } from './houses.ts'
import { judge } from './judge.ts'
import type { Rows } from './keep.ts'
import { age, packMan, rejoin, restOf, rise, takeMan, wake, type KeptMan, type Man } from './men.ts'
import type { Read } from './signs.ts'
import { Shots } from './shots.ts'
import { Stores, type Opened } from './stores.ts'
import { live } from './vital.ts'
import { Works } from './works.ts'

export const MAX_PEOPLE = 64
const AHEAD = 8              // 通信の乱れで、まとめて進めてよい刻み
const WAITING = 30           // ためておける操作
const TALK = 90              // 続けて受け取れる通信の数。1刻みに2つずつ戻る
const HELLO = 10 * TICK      // あいさつを待つ時間
const QUIET = 10             // 操作がこれだけ届かなければ、手を放したものとして進める
const DOWN = 3 * TICK        // 倒れてから、目覚められるまで

interface Guest {
  link: Link
  since: number
  talk: number
  me: Man | null
  key: string        // 端末の鍵。空なら、出たあと覚えておかない
  seen: Seen         // 知らせてある、落ちている物
  read: Read         // 知らせてある、看板の絵
  open: Opened | null      // 開けている箱
  spot: Spot | null      // 知らせてある、光る所
  rise: number      // 倒れた人が起きたい寝袋。0は浜、-1はまだ選んでいない
  lists: number      // 知らせてある、管理箱の登録の版
  waiting: { seq: number; input: Input }[]
  heard: number      // 受け取った最後の操作
  ack: number        // 進めた最後の操作
  least: number      // この1秒で、いちばん少なかった待ちの数
  quiet: number      // 操作が届かない刻み
  credit: number     // 進めてよい刻みの残り。速く送っても速く動けない
}

export class World {
  tick = 0
  #guests = new Set<Guest>()
  #men: { key: string; me: Man }[] = []      // 前に入った人の全部。並びの順が、ずっと変わらない番号
  #lastId = 0
  #strays = 0      // 端末の鍵が無い人の数
  #place: Place
  #shots: Shots
  #floor: Floor
  #stores: Stores
  #builds: Builds
  #houses: Houses
  #harvest: Harvest
  #fishing: Fishing
  #spawn: [number, number]

  constructor(place: Place & { stores?: Store[]; nodes?: Node[]; frame?: Frame }, spawn: [number, number], random = Math.random) { this.#place = place; this.#spawn = spawn; this.#shots = new Shots(place); this.#floor = new Floor(place); this.#stores = new Stores(place, place.stores ?? [], random); this.#builds = new Builds(place, this.#stores, random); this.#houses = new Houses(place.frame ?? new Frame(place), (who, at) => this.#builds.allows(who, at)); this.#harvest = new Harvest({ ...place, nodes: place.nodes ?? [] }, random); this.#fishing = new Fishing(place, random) }

  get loose() { return this.#floor.all }
  get stores() { return this.#stores.all }
  get builds() { return this.#builds.all }
  get pieces() { return this.#houses.all }
  get people() { return [...this.#guests].flatMap(g => g.me ?? []) }

  join(link: Link) {
    const guest: Guest = { link, since: this.tick, talk: TALK, me: null, key: '', seen: new Map(), read: new Map(), open: null, spot: null, rise: -1, lists: -1, waiting: [], heard: 0, ack: 0, least: Infinity, quiet: 0, credit: 0 }
    this.#guests.add(guest)
    link.onClose = () => this.#guests.delete(guest)
    link.onData = data => {
      if (!this.#guests.has(guest) || guest.talk < 1) return
      guest.talk--
      try { this.#hear(guest, data) } catch (e) {
        if (!(e instanceof RangeError)) throw e
        this.#drop(guest)      // こわれたデータ
      }
    }
  }

  step() {
    this.tick++
    for (const g of this.#guests) {
      g.talk = Math.min(g.talk + 2, TALK)
      if (!g.me) { if (this.tick - g.since > HELLO) this.#drop(g); continue }
      if (g.me.hp <= 0) { if (!g.me.down++) this.#fall(g.me); if (g.me.down >= DOWN && g.rise >= 0) this.#rise(g, g.me) }
      live(g.me)
      g.credit = Math.min(g.credit + 1, AHEAD)
      while (g.credit > 0 && g.waiting.length) {
        const { seq, input } = g.waiting.shift()!, { reload } = g.me.hands
        const shot = act(g.me, input, this.#place, seq, g.me.bag)
        if (reload && !g.me.hands.reload) g.me.told = false      // 装填で、かばんの弾が減った
        if (shot) {
          this.#shots.fire(g.me.id, shot, this.tick, input.seen)
          this.#nearby(g.me, packShot(this.tick, g.me.id, shot))
        }
        const tool = lands(g.me)
        if (tool) this.#chop(g, g.me, tool)
        if (flicks(g.me)) this.#reel(g.me, g.link)
        g.me.aim = (input.buttons & BUTTON.aim) !== 0
        g.ack = seq
        g.quiet = 0
        g.credit--
      }
      // ずっと待ちが残るなら、その分だけ捨てる。遅れたままにしない
      g.least = Math.min(g.least, g.waiting.length)
      if (this.tick % TICK === 0) { g.waiting.splice(0, g.least); g.least = Infinity }
      if (++g.quiet > QUIET && g.credit > 0 && g.me.hp > 0) {
        move(g.me, { right: 0, ahead: 0, yaw: g.me.yaw, pitch: g.me.pitch, buttons: g.me.crouch ? BUTTON.crouch : 0 }, this.#place)
        g.credit--
      }
      const done = g.me.hp > 0 ? g.me.works.step() : null
      if (done) this.#give(g.me, done, g.link)
      this.#grab(g, g.me)
    }
    const { strikes, knocks, stuck } = this.#shots.step(this.tick, this.people.filter(p => p.hp > 0))
    judge(strikes, this.#guests)
    for (const k of knocks) if (!this.#houses.knock(k)) this.#wreck(this.#builds.knock(k))
    for (const s of stuck) this.#floor.stick(AMMO_OF[s.weapon]!, s, s.way, this.tick)
    this.#floor.step(this.tick)
    if (this.tick % (OLD * TICK) === 0) new Set([...this.people, ...this.#men.map(m => m.me)]).forEach(age)      // いない人の分も
    for (const man of this.#fishing.step(this.tick, this.people.filter(p => p.hp > 0))) this.#bait(man)
    if (this.#fishing.news()) for (const { me, link } of this.#guests) if (me) link.send(packCasts(this.#fishing.all))
    for (const id of this.#builds.step(this.tick, this.people.filter(p => p.hp > 0), s => this.#houses.pull(s, this.people.filter(p => p.hp > 0)))) this.#shut(id)
    this.#houses.rot(this.tick, p => this.#builds.cares(p), p => this.#builds.keeps(p))
    this.#stores.step(this.tick, this.people)
    this.#harvest.step(this.tick, this.people)
    const news = this.#harvest.news()
    if (news.length) for (const { me, link } of this.#guests) if (me) link.send(packNodes(false, news))
    const gone = this.#stores.news(); if (gone.length) for (const { me, link } of this.#guests) if (me) link.send(packEmpty(false, gone))
    const raised = this.#houses.news(), fell = raised.some(r => r.gone)
    if (fell) this.#builds.settle()
    const built = this.#builds.news(), ties = this.#builds.wires.news(), told = [...raised.length ? [packRaised(false, raised)] : [], ...built.length ? [packBuilt(false, built)] : [], ...ties.length ? [packWires(false, ties)] : []]
    for (const data of told) for (const { me, link } of this.#guests) if (me) link.send(data)
    if (news.length || gone.length || built.length || fell || raised.some(r => isDoor(r.kind))) this.#floor.loosen(this.tick)
    if (Math.floor(this.tick * SEND / TICK) !== Math.floor((this.tick - 1) * SEND / TICK)) this.#tell()
  }

  #hear(g: Guest, data: Uint8Array) {
    if (kindOf(data) === KIND.hello) {
      if (g.me) return
      const { version, key } = readHello(data), twin = key && [...this.#guests].find(o => o.key === key)
      if (version !== VERSION) return this.#refuse(g, REFUSE.version)
      if (twin) this.#refuse(twin, REFUSE.taken)      // 同じ人が別の画面で入った。前の画面を閉じる
      if (this.people.length >= MAX_PEOPLE) return this.#refuse(g, REFUSE.full)
      g.key = key
      g.me = this.#enter(key)
      g.link.send(packWelcome(g.me.id))
      g.link.send(packNodes(true, this.#harvest.changed)); g.link.send(packEmpty(true, this.#stores.gone))
      g.link.send(packBuilt(true, this.#builds.all))
      g.link.send(packRaised(true, this.#houses.all)); g.link.send(packCasts(this.#fishing.all)); g.link.send(packWires(true, this.#builds.wires.all.map(([a, b]) => ({ a, b, gone: false }))))
    } else if (kindOf(data) === KIND.input && g.me) {
      const { seq, inputs } = readInputs(data)
      inputs.forEach((input, n) => {
        const at = seq - inputs.length + 1 + n
        if (at <= g.heard) return
        g.heard = at
        g.waiting.push({ seq: at, input })
      })
      if (g.waiting.length > WAITING) g.waiting.splice(0, g.waiting.length - WAITING)
    } else if (kindOf(data) === KIND.move && g.me) this.#move(g, g.me, readMove(data))
    else if (kindOf(data) === KIND.drop && g.me) this.#lay(g, g.me, readDrop(data))
    else if (kindOf(data) === KIND.take && g.me) this.#take(g.me, readTake(data).id, g.link)
    else if (kindOf(data) === KIND.pick && g.me) this.#pick(g.me, readSite(data).id, g.link)
    else if (kindOf(data) === KIND.craft && g.me) this.#work(g.me, g.me.hp > 0 ? craft(g.me, this.#builds, readCraft(data)) : null, g.link)
    else if (kindOf(data) === KIND.learn && g.me) this.#work(g.me, g.me.hp > 0 ? learn(g.me, this.#builds, readLearn(data).recipe) : null, g.link)
    else if (kindOf(data) === KIND.mend && g.me) this.#work(g.me, g.me.hp > 0 ? mend(g.me, this.#builds, readMend(data).from) : null, g.link)
    else if (kindOf(data) === KIND.stop && g.me) for (const s of g.me.hp > 0 ? g.me.works.stop(readStop(data).id) : []) this.#give(g.me, s, g.link)
    else if (kindOf(data) === KIND.build && g.me) this.#build(g, g.me, readBuild(data))
    else if (kindOf(data) === KIND.raise && g.me) this.#raise(g.me, readRaise(data))
    else if (kindOf(data) === KIND.rework && g.me) this.#rework(g.me, readRework(data))
    else if (kindOf(data) === KIND.swing && g.me) { const { id } = readSite(data); if (g.me.hp > 0) this.#ask(g.link, id, this.#houses.swing(id, g.me, this.people.filter(p => p.hp > 0))) }
    else if (kindOf(data) === KIND.lock && g.me) this.#bolt(g, g.me, readLock(data))
    else if (kindOf(data) === KIND.enlist && g.me) { const { id, clear } = readEnlist(data); if (g.me.hp > 0) { this.#builds.enlist(id, clear, g.me); if (clear) this.#shut(id, m => this.#builds.opens(id, m.who)) } }
    else if ((kindOf(data) === KIND.light || kindOf(data) === KIND.flask) && g.me) { if (g.me.hp > 0) this.#builds[kindOf(data) === KIND.light ? 'light' : 'flask'](readSite(data).id, g.me) }
    else if (kindOf(data) === KIND.tend && g.me) { if (g.me.hp > 0) for (const s of this.#builds.tend(readSite(data).id, g.me)) this.#give(g.me, s, g.link) }
    else if (kindOf(data) === KIND.tie && g.me) { const { from, to } = readTie(data); if (g.me.hp > 0) this.#builds.tie(from, to, g.me) }
    else if (kindOf(data) === KIND.raze && g.me) this.#raze(g, g.me, readSite(data).id)
    else if (kindOf(data) === KIND.ink && g.me) { const { id, ink } = readInk(data); if (g.me.hp > 0) this.#builds.draw(id, ink, g.me) }
    else if (kindOf(data) === KIND.wake && g.me) { if (g.me.hp <= 0) g.rise = readSite(data).id }
    else if (kindOf(data) === KIND.open && g.me) { const { id } = readOpen(data); g.open = g.me.hp > 0 && this.#builds.opens(id, g.me.who) ? this.#stores.open(g.me, id) : null }
  }

  // マスの中身を動かす。持っている物に触ったら、持ちかえと同じ
  #move({ open }: Guest, man: Man, { from, to, count }: { from: number; to: number; count: number }) {
    const slots = [...man.hands.belt, ...man.bag, ...open?.box.slots ?? []], held = man.hands.slot - 1, a = slots[from], b = slots[to], trade = from < ALL && to >= ALL && a && b && (a.item !== b.item || ITEMS[a.item]!.stack === 1)
    if (open && a && from !== to && to >= ALL) count = Math.min(count, mostIn(open.box.at, to - ALL, a.item) - (b?.item === a.item ? b.count : 0))
    if (open && (from >= ALL || trade) && !this.#builds.takes(open.box.at.id, man.who)) return
    if (open && from >= ALL && from === to) return open.grabs.stop(from)
    if (open && from >= ALL && to < ALL) return open.grabs.add(slots, from, to, count)
    if (open && trade) { if (count >= a.count) open.grabs.add(slots, to, from, b.count); return }      // 入れかえも、箱から出すのと同じ
    if (man.hp > 0 && shift(slots, from, to, count)) this.#keep(man, slots, from === held || to === held, open)
  }
  // 時間がたった物を、箱から出す
  #grab({ open }: Guest, man: Man) {
    const g = open && man.hp > 0 ? open.grabs.step(open.box.slots) : null
    if (!open || !g) return
    const slots = [...man.hands.belt, ...man.bag, ...open.box.slots]
    if (g.to === FLOOR) { const s = pull(slots, g.from, g.count); if (s) { this.#keep(man, slots, false, open); this.#floor.drop(man, s, this.tick) } return }
    const to = land(slots, g)
    if (to >= 0) this.#keep(man, slots, to === man.hands.slot - 1, open)
  }
  #lay({ open }: Guest, man: Man, { from, count }: { from: number; count: number }) {
    if (from >= ALL) return open && this.#builds.takes(open.box.at.id, man.who) ? open.grabs.add([...man.hands.belt, ...man.bag, ...open.box.slots], from, FLOOR, count) : undefined
    const slots = [...man.hands.belt, ...man.bag, ...open?.box.slots ?? []], s = man.hp > 0 ? pull(slots, from, count) : null
    if (!s) return
    this.#keep(man, slots, from === man.hands.slot - 1, open)
    this.#floor.drop(man, s, this.tick)
  }
  // 入る分だけ拾い、残りは落ちたまま
  #take(man: Man, id: number, link: Link) {
    const l = man.hp > 0 ? this.#floor.near(man, id) : null
    if (!l) return
    const left = this.#stow(man, l, link)
    if (left < l.count) this.#floor.leave(id, left)
  }
  // 道具が当たった。採れた物を渡し、次に光る所を知らせる。道具は1回分傷む
  #chop(g: Guest, man: Man, tool: Tool) {
    const hit = this.#harvest.hit(man, tool, g.spot, this.tick)
    if (!hit) {
      const wreck = this.#houses.hit(man, tool) || this.#builds.hit(man, tool)
      if (wreck) wear(man.hands.belt[man.hands.slot - 1])
      return this.#wreck(wreck)
    }
    wear(man.hands.belt[man.hands.slot - 1])
    g.spot = hit.spot
    g.link.send(packSpot(hit.good, hit.spot?.at ?? null))
    if (hit.got) this.#give(man, hit.got, g.link)
    for (const s of hit.spill?.slots ?? []) if (s) this.#floor.spill(hit.spill!.at, s, this.tick)
  }
  // 釣りざおを振った。釣れたら、えさが1つ減り、さおが1回分傷む
  #reel(man: Man, link: Link) {
    const fish = this.#fishing.swing(man)
    if (!fish) return
    wear(man.hands.belt[man.hands.slot - 1])
    this.#bait(man)
    this.#give(man, fish, link)
  }
  #bait(man: Man) { const slots = [...man.hands.belt, ...man.bag]; take(slots, baitOf(slots), 1); this.#keep(man, slots, false) }
  #pick(man: Man, id: number, link: Link) {
    const got = man.hp > 0 ? this.#harvest.pick(man, id, item => fits([...man.hands.belt, ...man.bag], item), this.tick) : null
    if (got) this.#give(man, got, link)
  }
  // 作業台、研究台、修理台で、作り始めた、調べ始めた、直した
  #work(man: Man, done: Done | null, link: Link) {
    if (!done) return
    this.#keep(man, done.slots, !!done.swapped)
    if (done.give) this.#give(man, done.give, link)
  }
  // 手元の施設を、目の前に置く
  #build({ open }: Guest, man: Man, { from, ...spot }: Corner & { from: number }) {
    const slots = [...man.hands.belt, ...man.bag, ...open?.box.slots ?? []], s = from < BELT ? slots[from] : null
    if (!s || man.hp <= 0 || !this.#builds.add(s.item, spot, man, this.people.filter(p => p.hp > 0))) return
    pull(slots, from, 1)
    this.#keep(man, slots, from === man.hands.slot - 1, open)
  }
  // 部品を建てる。手に持った物を置いたら、手が空く
  #raise(man: Man, { kind, ...at }: Cell & { kind: number }) {
    const slots = [...man.hands.belt, ...man.bag]
    if (man.hp > 0 && this.#houses.add(kind, at, man, this.people.filter(p => p.hp > 0), slots)) this.#keep(man, slots, !slots[man.hands.slot - 1])
  }
  // 部品を上げる、直す、回す、壊す。ハンマーを持っている間だけ
  #rework(man: Man, { id, job }: { id: number; job: number }) {
    const slots = [...man.hands.belt, ...man.bag]
    if (man.hp > 0 && toolOf(man.hands)?.build && this.#houses.rework(id, job, man, this.people.filter(p => p.hp > 0), slots)) this.#keep(man, slots, false)
  }
  // 扉の錠。付けると手元から1つ減り、外すと戻る。番号をまちがえると、しびれる。合鍵は材料が要る
  #bolt({ open, link }: Guest, man: Man, { id, act, value }: { id: number; act: number; value: number }) {
    const slots = [...man.hands.belt, ...man.bag, ...open?.box.slots ?? []], fix = act === BOLT.fix, lock = value < BELT ? slots[value]?.item ?? -1 : -1
    if (man.hp <= 0 || fix && !isLock(lock) || act === BOLT.key && have(slots.slice(0, ALL), SPARE.item) < SPARE.count) return
    const { ask, give } = this.#houses.bolt(id, act, fix ? lock : value, man, this.people.filter(p => p.hp > 0)) ?? {}
    if (ask === undefined) return
    this.#ask(link, id, ask)
    if (fix) { pull(slots, value, 1); this.#keep(man, slots, value === man.hands.slot - 1, open) }
    if (act === BOLT.key) { const mine = slots.slice(0, ALL); take(mine, SPARE.item, SPARE.count); this.#keep(man, mine, false) }
    if (give) this.#give(man, give, link)
    if (ask === ASK.wrong) { man.hp = Math.max(0, man.hp - pieces.lock.shock); link.send(packHurt(man.yaw, pieces.lock.shock)) }
  }
  #ask(link: Link, id: number, ask: number | null) { if (ask !== null) link.send(packAsk(id, ask)) }
  // 管理箱か寝袋が壊れて、中身が散らばる
  #wreck(w: Wreck | boolean) { if (typeof w === 'object') { this.#shut(w.id); for (const s of w.slots) if (s) this.#floor.spill(w.at, s, this.tick) } }
  // 無くなったか、開けてよくなくなった施設の、画面を閉じる
  #shut(id: number, may = (_: Man) => false) { for (const o of this.#guests) if (o.open?.box.at.id === id && !may(o.me!)) { o.open = null; o.link.send(packStore(id, [])) } }
  // ハンマーを持って、空の施設を外し、手元に戻す。できなければ、赤い印
  #raze(g: Guest, man: Man, id: number) {
    const item = man.hp > 0 && toolOf(man.hands)?.build ? this.#builds.raze(id, man) : -1
    if (item < 0) return this.#ask(g.link, id, ASK.need)
    this.#shut(id)
    this.#give(man, { item, count: 1, load: 0 }, g.link)
  }
  // 倒れた。持ち物と、作りかけの材料は、その場の袋に残る。袋に入らない分は、足元に落とす
  #fall(man: Man) {
    const slots = [...man.hands.belt, ...man.bag]
    for (const { id } of [...man.works.all]) for (const s of man.works.stop(id)) this.#scatter(man, s, put(slots, s))
    this.#keep(man, Array<Slot>(ALL).fill(null), true)
    if (slots.some(s => s)) this.#builds.leave(slots, man, this.tick)
  }
  // 選んだ所で目覚める。寝袋が無くなったか、まだ待つなら、選び直すのを待つ
  #rise(g: Guest, man: Man) {
    const bed = g.rise ? this.#builds.beds(man.who).find(b => b.id === g.rise) : null
    g.rise = -1
    if (bed === undefined || bed && restOf(man, bed, this.tick)) return
    Object.assign(man, wake(man.id, this.#spawn, this.#place))
    if (bed) { rise(man, bed, this.tick, this.#place); g.lists = -1 }
  }
  // 持ちきれない分は、足元に落とす
  #give(man: Man, s: Stack, link: Link) { this.#scatter(man, s, this.#stow(man, s, link)) }
  #scatter(man: Man, s: Stack, left: number) {
    while (left > 0) { const count = Math.min(left, ITEMS[s.item]!.stack); this.#floor.drop(man, { ...s, count }, this.tick); left -= count }
  }
  // 入るだけ入れて知らせ、残りの数を返す
  #stow(man: Man, s: Stack, link: Link): number {
    const slots = [...man.hands.belt, ...man.bag], held = man.hands.slot - 1, empty = !slots[held], left = put(slots, s)
    if (left === s.count) return left
    this.#keep(man, slots, empty && !!slots[held])
    link.send(packGot(s.item, s.count - left))
    return left
  }
  #keep(man: Man, slots: Slot[], swapped: boolean, open: Opened | null = null) {
    man.hands.belt = slots.slice(0, BELT)
    man.bag = slots.slice(BELT, ALL)
    if (open) { open.box.slots = slots.slice(ALL); open.box.changed++ }
    man.told = false
    if (swapped) swap(man.hands)
  }

  #tell() {
    const people = this.people.filter(p => p.hp > 0).map(p => ({ ...p, weapon: heldOf(p.hands), aim: lampOf(p.hands) ? litOf(p.hands) : toolOf(p.hands) || useOf(p.hands) ? p.hands.draw > 0 : p.aim }))
    for (const g of this.#guests) {
      const { me, ack, link, seen } = g
      if (!me) continue
      if (!me.told) { link.send(packBag(me.bag)); me.told = true }      // 手元の知らせのすぐ前に送り、画面で一緒に変わるようにする
      if (!me.works.told) { link.send(packWorks(me.works.wait, me.works.all, me.works.known)); me.works.told = true }
      if (g.lists !== this.#builds.lists) { link.send(packMine(this.#builds.mine(me.who))); link.send(packBeds(this.#builds.beds(me.who).map(b => ({ id: b.id, left: restOf(me, b, this.tick) })))); g.lists = this.#builds.lists }
      if (g.open) g.open = this.#stores.tell(me, g.open, link)
      this.#floor.tell(me, seen, link); this.#builds.signs.tell(me, g.read, link)
      link.send(packState({ tick: this.tick, ack, me, people: people.filter(p => p.id !== me.id && Math.hypot(p.x - me.x, p.z - me.z) <= SIGHT) }))
    }
  }

  #nearby(man: Man, data: Uint8Array) {
    for (const { me, link } of this.#guests) if (me && me !== man && Math.hypot(me.x - man.x, me.z - man.z) <= SIGHT) link.send(data)
  }

  // 前にいた人は、続きから
  #enter(key: string): Man {
    const old = key && this.#men.find(m => m.key === key), id = this.#newId()
    if (old) { rejoin(old.me, id, this.#place); return old.me }
    const me: Man = { ...wake(id, this.#spawn, this.#place), works: new Works(), naps: [], who: key ? this.#men.length : -++this.#strays }
    if (key) this.#men.push({ key, me })
    return me
  }

  // 全部を同じ刻みで写す。人の手から箱へ移った物が、両方に残ることも、消えることもない
  save(): Rows {
    const rows: Rows = new Map(Object.entries({ tick: this.tick, floor: this.#floor.save(), harvest: this.#harvest.save(), builds: this.#builds.save(), wires: this.#builds.wires.all, pieces: this.#houses.save(), stores: this.#stores.save() }).map(([name, v]) => [name, JSON.stringify(v)]))
    this.#men.forEach(({ key, me }, n) => rows.set(`man ${n}`, JSON.stringify({ key, ...packMan(me) })))
    return rows
  }
  // 誰も入っていないときに呼ぶ
  load(rows: Rows) {
    const read = (name: string) => JSON.parse(rows.get(name)!)
    this.tick = read('tick')
    this.#houses.load(read('pieces'))
    this.#builds.load(read('builds'), rows.has('wires') ? read('wires') : [])
    this.#stores.load(read('stores'))
    this.#harvest.load(read('harvest'))
    this.#floor.load(read('floor'))
    for (let n = 0; rows.has(`man ${n}`); n++) { const { key, ...man } = read(`man ${n}`) as KeptMan & { key: string }; this.#men.push({ key, me: { ...takeMan(man), who: n } }) }
  }

  #refuse(g: Guest, reason: number) { g.link.send(packRefuse(reason)); this.#drop(g) }
  #drop(g: Guest) { this.#guests.delete(g); g.link.close() }

  #newId() {
    const used = new Set(this.people.map(p => p.id))
    do this.#lastId = this.#lastId % 65535 + 1; while (used.has(this.#lastId))
    return this.#lastId
  }
}
