// 人が置いた施設と、倒れた人の袋。置く、片付ける、火を付ける、床が無くなると落ちる。畑は育ち (plots.ts)、堆肥箱は腐り (rot.ts)、かごは魚がとれ (trap.ts)、鍋は煮える (stew.ts)。発電機と太陽の発電板と風車と電池 (cell.ts) と灯りは、線 (wires.ts) でつながる。管理箱は、登録した人を覚え、維持費を払い、叩くと壊れる。寝袋は、置いた人だけのもので、叩くと壊れる。変わった分だけを、みんなに知らせる。中身は stores.ts が持つ。
import kit from '#content/tools.json' with { type: 'json' }
import { damage } from '#shared/damage.ts'
import { allowed, isGuard, settled, struck, takes, within } from '#shared/guard.ts'
import type { Tool } from '#shared/hands.ts'
import { inkIn, inkOut } from '#shared/ink.ts'
import { STATION_OF, pull, type Slot, type Stack } from '#shared/items.ts'
import { FULL as WHOLE, GRADES, center, partOf, type Piece } from '#shared/piece.ts'
import type { Point } from '#shared/boxes.ts'
import { ahead, eyeOf } from '#shared/loose.ts'
import { backed } from '#shared/mount.ts'
import type { Place } from '#shared/move.ts'
import { TICK, type Built, type Look, type Me } from '#shared/protocol.ts'
import { FALLEN, FIRST, KINDS, benchBy, drawOf, fallen, isBed, kindOf, landing, plan, itemOf, sizesOf, stationOf, deskBy, isSign, isTub, isPlot, isTread, toughOf, FULL, type Kind, type Spot, type Station } from '#shared/station.ts'
import { strike, wall } from '#shared/shot.ts'
import { POUR, sky } from '#shared/sky.ts'
import { openable, roomFor } from '#shared/store.ts'
import { RICH, chore, packRow, type Row } from '#shared/plot.ts'
import { DAY, billOf, tended } from '#shared/upkeep.ts'
import { bright } from '#shared/day.ts'
import { blow } from '#shared/wind.ts'
import { draw, fill, pour, suits, waterBy } from '#shared/salt.ts'
import { room, scoop } from '#shared/use.ts'
import { hasWire, isPlug, ties, type Wire } from '#shared/wire.ts'
import { crush } from './crush.ts'
import { bake, newFire, step, type Fire } from './burn.ts'
import { charge, gauge } from './cell.ts'
import type { Random } from './loot.ts'
import { grow, keepRow, reap, takeRow, type Kept } from './plots.ts'
import { packPurse, pay, takePurse, type Purse } from './purse.ts'
import { power } from './power.ts'
import { rig } from './rig.ts'
import { bulk, rot } from './rot.ts'
import type { Knock } from './shots.ts'
import { Signs } from './signs.ts'
import { simmer, solid } from './stew.ts'
import type { Stores } from './stores.ts'
import { minutes, wind } from './timer.ts'
import { inside, soak } from './trap.ts'
import { tread } from './tread.ts'
import { Wires } from './wires.ts'

const LATE = .8, MOST = 1000, FALLS = 200, CARE = 60      // 遅れに備えて広げる手の長さ (m)、島に置ける数、残せる袋の数 (あふれたら古い順に消す)、維持費を引く間かく (秒)

type Who = Look & { who: number }
interface One { station: Station; fire: Fire; hp: number; known: Set<number>; purse: Purse; ends: number; wet: number; salt: number; row: Row }      // hp と known (登録した人か、寝袋の持ち主の、ずっと変わらない番号) は管理箱と寝袋、purse は管理箱だけ。ends = 袋が消える刻みで、ほかは0。wet = おけか釜か鍋か畑の真水、salt = 釜の海水、row = 畑の株
export interface Wreck { id: number; at: Point; slots: Slot[] }      // 壊れた管理箱か寝袋と、散らばる中身

export class Builds {
  signs = new Signs()
  wires = new Wires()
  lists = 0      // 登録の版。変わるたびに増える
  #all = new Map<number, One>()
  #news = new Map<number, Built>()
  #last = FIRST - 1
  #place: Place
  #stores: Stores
  #random: Random

  constructor(place: Place, stores: Stores, random: Random) { this.#place = place; this.#stores = stores; this.#random = random }

  get all(): Built[] { return [...this.#all.values()].map(o => told(o.station)) }
  bench(me: Look) { return benchBy(me, this.#stations, LATE) }
  desk(what: 'study' | 'mend', me: Look) { return deskBy(what, me, this.#stations, LATE) }

  // 置けたら true。物は、呼んだ側が引く
  add(item: number, spot: Spot, me: Who, people: Point[]): boolean {
    const kind = sizesOf(STATION_OF[item] ?? -1)[spot.size ?? 0] ?? -1
    if (kind < 0 || this.#all.size >= MOST) return false
    const { station, ok } = plan(kind, spot, me, people, this.#place, LATE)
    if (!ok || !settled(station, this.#stations, this.#place)) return false
    this.#join(station, [me.who])
    this.lists++
    return true
  }
  // 倒れた人の持ち物を、袋で足元に残す
  leave(slots: Slot[], me: Look, tick: number) {
    const station = fallen(me, this.#place)
    this.#join(station, [], tick + kindOf(station).last! * TICK)
    this.#stores.slotsOf(station.id)!.splice(0, slots.length, ...slots)
  }
  #join(station: Station, known: number[], ends = 0) {
    do this.#last = this.#last >= 65535 ? FIRST : this.#last + 1; while (this.#all.has(this.#last))
    station.id = this.#last
    this.#stand(station, newFire(), known, undefined, {}, ends)
    this.#tell(station)
  }
  #stand(station: Station, fire: Fire, known: number[], hp = toughOf(station)?.hp ?? 0, rest = {}, ends = 0, wet = 0, salt = 0, row: Row = []) {
    station.left = lifeOf(station, hp)
    this.#all.set(station.id, { station, fire, hp, known: new Set(known), purse: takePurse(rest), ends, wet, salt, row })
    this.#solid(station)
    if (roomFor(station)) this.#stores.add(station)
  }
  #solid({ soft, boxes }: Station) { if (!soft) boxes.forEach(b => this.#place.boxes.add(b)) }

  get #stations() { return [...this.#all.values()].map(o => o.station) }

  // 登録してある管理箱の番号
  mine(who: number) { return [...this.#all.values()].filter(o => isGuard(o.station) && o.known.has(who)).map(o => o.station.id) }
  // その人の寝袋
  beds(who: number) { return [...this.#all.values()].filter(o => isBed(o.station) && o.known.has(who)).map(o => o.station) }
  // そこを建ててよい人か
  allows(who: number, at: { x: number; z: number }) { return allowed(at, this.#stations, new Set(this.mine(who))) }
  // その箱を開けてよい人か
  opens(id: number, who: number) { const o = this.#all.get(id); return !o || !isGuard(o.station) || o.known.has(who) }
  // その箱から出してよい人か
  takes(id: number, who: number) { const o = this.#all.get(id); return !o || takes(o.station, this.#stations, new Set(this.mine(who))) }
  // 管理箱が守る部品か
  keeps(p: Piece) { const at = center(p.kind, p); return [...this.#all.values()].some(o => isGuard(o.station) && within(o.station, at)) }
  // 維持費が払われている部品か
  cares(p: Piece) { const at = center(p.kind, p); return [...this.#all.values()].some(o => isGuard(o.station) && within(o.station, at) && !o.purse.short.has(GRADES[p.grade]!.item)) }
  // 登録する。登録してある人は、全員の登録を消せる
  enlist(id: number, clear: boolean, me: Who) {
    const known = isGuard(this.#near(id, me)) && this.#all.get(id)!.known
    if (!known || known.has(me.who) !== clear) return
    if (clear) known.clear(); else known.add(me.who)
    this.lists++
  }
  // 看板に絵をかいた
  draw(id: number, ink: Uint8Array, me: Who) { const s = this.#near(id, me); if (isSign(s) && this.takes(id, me.who)) this.signs.set(s, ink) }
  // 道具で叩いた。弾が当たった。壊れたら、中身が散らばる。当たっただけなら true
  hit(man: Look, tool: Tool): Wreck | boolean {
    const eye = eyeOf(man), d = ahead(man), to = { x: eye.x + d.x * kit.reach, y: eye.y + d.y * kit.reach, z: eye.z + d.z * kit.reach }
    return this.#hurt(eye, to, wall(eye, to, this.#place), by => damage(tool, by))
  }
  knock({ bullet, from, to, t }: Knock): Wreck | boolean { return this.#hurt(from, to, t, by => strike(bullet, by)) }
  #hurt(from: Point, to: Point, t: number, loss: (by: string) => number): Wreck | boolean {
    const found = struck(from, to, t, this.#stations), o = found && this.#all.get(found.site.id)
    if (!o) return false
    if ((o.hp -= loss(toughOf(o.station)!.by)) > 0) { const left = lifeOf(o.station, o.hp); if (left !== o.station.left) { o.station.left = left; this.#tell(o.station) } return true }
    const { id, x, y, z } = o.station, slots = this.#stores.slotsOf(id) ?? []
    this.#remove(o.station)
    return { id, at: { x, y, z }, slots }
  }

  // 端末の鍵が無い人は、出たら忘れる
  save() { return [...this.#all.values()].map(({ station, fire, hp, known, purse, ends, wet, salt, row }) => { const { id, kind, at, y, lit } = station, ink = this.signs.of(id); return { id, kind: KINDS[kind]!.id, ...at, y, lit, fire, ...ends && { ends }, ...wet && { wet }, ...salt && { salt }, ...row.some(p => p) && { row: keepRow(row) }, ...station.rich && { rich: station.rich }, ...ink && { ink: inkOut(ink) }, ...toughOf(station) && { hp, known: [...known].filter(w => w >= 0) }, ...isGuard(station) && { rest: packPurse(purse) } } }) }
  load(all: (Omit<ReturnType<Builds['save']>[number], 'hp' | 'known' | 'rest' | 'ends' | 'ink' | 'wet' | 'salt' | 'row' | 'rich'> & { row?: Kept[]; rich?: number; wet?: number; salt?: number; ink?: string; hp?: number; ends?: number; known?: number[]; rest?: Record<string, number> })[], wires: Wire[] = []) {
    for (const { kind: name, fire, hp, known = [], rest, ends, ink, wet, salt, row: kept, ...at } of all) {
      const kind = KINDS.findIndex(k => k.id === name)
      if (kind < 0) continue
      const row = takeRow(kept), station = stationOf({ ...at, kind, level: levelOf(KINDS[kind]!, wet), brine: KINDS[kind]!.switch?.most ? minutes(fire) : levelOf(KINDS[kind]!, salt), sprouts: packRow(row), ...KINDS[kind]!.cell && gauge(fire, KINDS[kind]!.cell) })
      this.#stand(station, fire, known, hp, rest, ends, wet, salt, row)
      if (ink) this.signs.set(station, inkIn(ink))
      this.#last = Math.max(this.#last, at.id)
    }
    this.wires.load(wires, id => this.#all.has(id))
    this.settle()
  }

  // 下の床が無くなった物を、低い物から順に落とす。中身と火はそのまま。壁に付けた物は、壁が無くなると壊れる
  settle() {
    for (const { station } of this.#all.values()) if (kindOf(station).wall && !backed(station, this.#place)) this.#forget(station)
    for (const o of [...this.#all.values()].filter(o => !kindOf(o.station).wall).sort((a, b) => a.station.y - b.station.y)) {
      const { boxes } = this.#place, was = o.station
      was.boxes.forEach(b => boxes.drop(b))
      const y = landing(was, this.#place)
      if (y !== null) { Object.assign(was, stationOf({ ...was, ...was.at, y })); this.#tell(was) }
      this.#solid(was)
    }
  }

  // 空なら片付けて、物の番号を返す。片付けられなければ-1。管理箱と寝袋と郵便受けと看板は、登録した人だけ
  raze(id: number, me: Who): number {
    const station = this.#near(id, me)
    if (!station || station.kind === FALLEN || this.#stores.slotsOf(id)?.some(s => s) || (isGuard(station) || isBed(station)) && !this.#all.get(id)!.known.has(me.who) || !this.takes(id, me.who)) return -1
    this.#remove(station)
    return itemOf(station.kind)
  }
  #remove(station: Station) { this.#forget(station); this.settle() }
  #forget(station: Station) {
    const { id } = station
    this.#all.delete(id)
    station.boxes.forEach(b => this.#place.boxes.drop(b))
    this.#stores.remove(id)
    this.signs.drop(id)
    this.wires.drop(id)
    this.#news.set(id, { ...told(station), gone: true })
    this.lists++
  }

  // おけか釜か鍋か畑の真水と、釜の海水が増えたか減った。見た目の段か株が替わったときだけ知らせる
  #pour(o: One, more: number, salt = 0) {
    const s = o.station, kind = kindOf(s), { level, brine, sprouts } = s
    o.wet = Math.min(mostOf(kind), o.wet + more)
    o.salt += salt
    s.level = levelOf(kind, o.wet)
    if (!kind.pot) s.brine = levelOf(kind, o.salt)
    s.sprouts = packRow(o.row)
    if (s.level !== level || s.brine !== brine || s.sprouts !== sprouts) this.#tell(s)
  }
  // 手の水筒の海水を釜に注ぐか、釜の真水をくむか、真水を鍋に注ぐ。番号が0なら、見ている海、池、井戸からくむか飲む
  flask(id: number, me: Me) {
    if (!id) { const from = waterBy(eyeOf(me), me, this.#place, LATE); return from ? draw(from, me) : undefined }
    const s = this.#near(id, me)
    if (!s || !suits(s, me.hands)) return
    const o = this.#all.get(id)!
    if (kindOf(s).pot) return this.#pour(o, fill(me.hands, mostOf(kindOf(s)) - o.wet))
    const salt = pour(me.hands, mostOf(kindOf(s)) - o.salt), got = salt ? 0 : Math.min(Math.floor(o.wet), room(me, 0))
    scoop(me, got)
    this.#pour(o, -got, salt)
  }

  // 畑で、実った株を採るか、手の種か肥料をまくか、水筒の水を注ぐ。採れた物を返す
  tend(id: number, me: Me): Stack[] {
    const s = this.#near(id, me), todo = s && chore(s, me.hands, eyeOf(me), me)
    if (!s || !todo) return []
    const o = this.#all.get(id)!, { belt, slot } = me.hands
    if (todo.do === 'water') { const flask = belt[slot - 1]!, n = Math.min(flask.load, Math.ceil(mostOf(kindOf(s)) - o.wet)); flask.load -= n; this.#pour(o, n); return [] }
    o.row = kindOf(s).plot!.spots.map((_, n) => o.row[n] ?? null)
    if (todo.do !== 'pick') pull(belt, slot - 1, 1)
    if (todo.do === 'feed') { s.rich = RICH.picks; this.#tell(s); return [] }
    o.row[todo.n] = todo.do === 'sow' ? { crop: todo.crop, age: 0 } : null
    const { rich } = s
    if (todo.do === 'pick' && rich) s.rich--
    this.#pour(o, 0)
    return todo.do === 'pick' ? reap(todo.crop, rich > 0, this.#random) : []
  }

  // 炉の火か解体機か発電機かランタンかスイッチが、付いていれば消し、消えていれば付ける。おけなら、水筒にくむか飲む。燃やすか砕く物が無ければ、次の刻みで消える。時計のスイッチは、1分足す
  light(id: number, me: Me) {
    const station = this.#near(id, me), tub = station && kindOf(station).tub
    if (tub) {
      const o = this.#all.get(id)!, got = Math.min(Math.floor(o.wet), room(me, tub.sip))
      scoop(me, got)
      return this.#pour(o, -got)
    }
    if (!station || drawOf(station) || kindOf(station).melt === undefined && !kindOf(station).crush && !kindOf(station).power && !kindOf(station).lamp && (!kindOf(station).switch || isTread(station))) return
    const { most } = kindOf(station).switch ?? {}, { fire } = this.#all.get(id)!
    if (most) { wind(fire, most); return this.#clock(station, fire) }
    station.lit = !station.lit
    this.#tell(station)
  }
  // 時計の残りの分が替わった
  #clock(s: Station, fire: Fire) { s.brine = minutes(fire); s.lit = s.brine > 0; this.#tell(s) }

  // 線でつなぐか、外す。電線の束を持って、2つ目に手が届くとき。どちらも、そこを建ててよい人だけ
  tie(from: number, to: number, me: Me & Who) {
    const a = this.#all.get(from)?.station, b = this.#near(to, me)
    if (hasWire(me.hands) && isPlug(a) && isPlug(b) && ties(a, b, this.wires.all) && [a, b].every(s => this.allows(me.who, s))) this.wires.turn(from, to)
  }

  // 1刻み進める。people = 踏み板を踏める人、pull = 電気が来たか止まった扉開けが、扉を動かす (終わったら true)。空になったか、時間がたって消えた袋の番号を返す
  step(tick: number, people: Point[] = [], pull: (s: Station) => boolean = () => true): number[] {
    if (tick % TICK === 0) for (const { station, purse } of this.#all.values()) if (isGuard(station) && station.id % CARE === tick / TICK % CARE && pay(purse, billOf(tended(station, this.#place)), this.#stores.slotsOf(station.id)!, CARE / DAY)) this.#stores.touch(station.id)
    const { rain } = sky(tick), fall = (s: Station) => rain && this.#bare(s) ? rain : 0
    if (tick % TICK === 0) for (const o of this.#all.values()) if (isTub(o.station)) this.#pour(o, this.#gain(o.station, fall(o.station))); else if (isPlot(o.station)) this.#pour(o, POUR.soil / 3600 * fall(o.station) - grow(o.row, o.wet, kindOf(o.station).plot!.dry)); else if (kindOf(o.station).compost) this.#rot(o); else if (kindOf(o.station).trap) this.#soak(o); else if (kindOf(o.station).pot) this.#simmer(o)
    for (const { station, fire } of this.#all.values()) {
      if (kindOf(station).switch?.foot) { if (tread(station, fire, people)) this.#tell(station); continue }
      if (kindOf(station).sun ?? kindOf(station).wind) { if (tick % TICK === 0 || station.lit && !station.level) this.#shine(station, tick); continue }      // 読みこんだ直後は、すぐ数える
      if (kindOf(station).cell) { if (station.lit) this.#charge(station, fire); continue }
      if (kindOf(station).well && tick % TICK === 0) { const level = +this.#stores.slotsOf(station.id)!.some(s => s); if (level !== station.level) { station.level = level; this.#tell(station) } }
      if (!station.lit || kindOf(station).lamp) continue
      if (drawOf(station)) { if (kindOf(station).melt && bake(fire, this.#stores.slotsOf(station.id)!, kindOf(station))) this.#stores.touch(station.id); continue }      // 付けるのも消すのも、電気
      const gate = kindOf(station).switch
      if (gate) { if (gate.most && (fire.left--, minutes(fire) !== station.brine)) this.#clock(station, fire); continue }
      const slots: Slot[] = this.#stores.slotsOf(station.id)!, { lit, changed } = kindOf(station).crush ? crush(fire, slots, kindOf(station).crush!) : kindOf(station).well ? rig(fire, slots, kindOf(station).power!, kindOf(station).well!) : kindOf(station).power ? power(fire, slots, kindOf(station).power!) : step(fire, slots, kindOf(station))
      if (changed) this.#stores.touch(station.id)
      if (lit && tick % TICK === 0 && kindOf(station).still) this.#boil(station)
      if (!lit) { station.lit = false; this.#tell(station) }
    }
    for (const s of this.wires.feed(() => this.#stations)) { if (kindOf(s).switch) s.level = s.level ? 0 : 1; else s.lit = !s.lit; if (kindOf(s).opener) this.#all.get(s.id)!.fire.left = 1; this.#tell(s) }
    for (const { station, fire } of this.#all.values()) if (kindOf(station).opener && fire.left && pull(station)) fire.left = 0
    const falls = [...this.#all.values()].filter(o => o.ends), old = falls.filter(({ station, ends }, n) => tick >= ends || n < falls.length - FALLS || !this.#stores.slotsOf(station.id)!.some(s => s))
    for (const { station } of old) this.#remove(station)
    return old.map(o => o.station.id)
  }

  // おけに1秒でたまる水。雨なら速い。地下水のくみ上げは、電気が来ている間だけで、雨は入らない
  #gain(s: Station, rain: number) { const { hour, draw } = kindOf(s).tub!; return hour / 3600 * (draw ? +s.lit : 1 + (POUR.tub - 1) * rain) }
  // 太陽の発電板の日の強さか、風車の風の強さ。上か、羽根の回る所に何かあれば0。替わったら知らせる
  #shine(s: Station, tick: number) {
    const mill = kindOf(s).wind, now = mill ? blow(tick).force : bright(tick), level = now && this.#bare(s) && !(mill && this.#place.boxes.near(s.x, s.z, mill.wide, s.y + mill.low, s.outer.high[1]).some(b => !s.boxes.includes(b))) ? now : 0
    if (level !== s.level || s.lit !== level > 0) { s.level = level; s.lit = level > 0; this.#tell(s) }
  }
  // 電池を1刻み進める。残りが替わったら知らせる
  #charge(s: Station, fire: Fire) {
    const { cell } = kindOf(s)
    charge(fire, cell!, this.wires.flows.get(s.id))
    const now = gauge(fire, cell!)
    if (now.sprouts !== s.sprouts || now.level !== s.level) { Object.assign(s, now); this.#tell(s) }
  }
  // 上に屋根も物も無く、雨と日が当たるか
  #bare({ outer: { low, high } }: Station) { return this.#place.boxes.floor((low[0] + high[0]) / 2, (low[2] + high[2]) / 2, .02, Infinity) <= high[1] + .05 }
  // 堆肥箱を1秒進める。中身の高さが替わったら知らせる
  #rot({ station: s, fire }: One) {
    const c = kindOf(s).compost!, slots = this.#stores.slotsOf(s.id)!, { age, changed } = rot(fire.melt, slots, c), level = levelOf(kindOf(s), bulk(slots, c))
    fire.melt = age
    if (changed) this.#stores.touch(s.id)
    if (level !== s.level) { s.level = level; this.#tell(s) }
  }
  // 魚とりのかごを1秒進める。えさか魚の数が替わったら知らせる
  #soak({ station: s, fire }: One) {
    const t = kindOf(s).trap!, slots = this.#stores.slotsOf(s.id)!, { age, changed } = soak(fire.melt, slots, t, this.#random), { bait, fish } = inside(slots, t), level = Math.min(FULL, fish)
    fire.melt = age
    if (changed) this.#stores.touch(s.id)
    if (level !== s.level || bait !== s.brine) { Object.assign(s, { level, brine: bait }); this.#tell(s) }
  }
  // 鍋を1秒進める。燃えていなければ、煮えずに待つ。具の数が替わったら知らせる
  #simmer(o: One) {
    const { station: s, fire } = o, p = kindOf(s).pot!, slots = this.#stores.slotsOf(s.id)!
    if (s.lit) {
      const { age, used, changed } = simmer(fire.melt, slots, o.wet, p)
      fire.melt = age
      if (changed) { this.#stores.touch(s.id); this.#pour(o, -used) }
    }
    const brine = Math.min(FULL, solid(slots, p))
    if (brine !== s.brine) { s.brine = brine; this.#tell(s) }
  }
  // 釜の海水を、1秒ぶん真水にする
  #boil(s: Station) {
    const o = this.#all.get(s.id)!, { hour, most } = kindOf(s).still!, n = Math.min(hour / 3600, o.salt, most - o.wet)
    if (n > 0) this.#pour(o, n, -n)
  }

  news(): Built[] { const all = [...this.#news.values()]; this.#news.clear(); return all }

  #near(id: number, me: Look) {
    const o = this.#all.get(id)
    return o && openable(eyeOf(me), o.station, this.#place, LATE) ? o.station : null
  }
  #tell(s: Station) { if (kindOf(s).plug) this.wires.stir(); this.#news.set(s.id, told(s)) }
}
const mostOf = ({ tub, still, plot, compost, pot }: Kind) => (tub ?? still ?? plot ?? compost ?? pot)?.most ?? 0
const levelOf = (kind: Kind, wet = 0) => mostOf(kind) && wet >= 1 ? Math.min(FULL, Math.ceil(wet / mostOf(kind) * FULL)) : 0      // 1も無ければ空
const lifeOf = (s: Station, hp: number) => { const tough = toughOf(s); return tough ? partOf(hp, tough.hp) : WHOLE }      // 壊れない物は、いつも傷なし
const told = ({ id, kind, at, y, lit, level, brine, sprouts, rich, left }: Station): Built => ({ id, kind, ...at, y, lit, level, brine, sprouts, rich, left, gone: false })
