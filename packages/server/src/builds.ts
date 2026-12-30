// 人が置いた施設。置く、片付ける、火を付ける、床が無くなると落ちる。管理箱は、登録した人を覚え、叩くと壊れる。変わった分だけを、みんなに知らせる。中身は stores.ts が持つ。
import kit from '#content/tools.json' with { type: 'json' }
import { damage } from '#shared/damage.ts'
import { allowed, isGuard, settled, struck } from '#shared/guard.ts'
import type { Tool } from '#shared/hands.ts'
import { STATION_OF, type Slot } from '#shared/items.ts'
import type { Point } from '#shared/boxes.ts'
import { ahead, eyeOf } from '#shared/loose.ts'
import type { Place } from '#shared/move.ts'
import type { Built, Look } from '#shared/protocol.ts'
import { FIRST, KINDS, benchBy, kindOf, landing, plan, stationOf, type Spot, type Station } from '#shared/station.ts'
import { strike, wall } from '#shared/shot.ts'
import { openable, roomOf } from '#shared/store.ts'
import { newFire, step, type Fire } from './burn.ts'
import type { Knock } from './shots.ts'
import type { Stores } from './stores.ts'

const LATE = .8, MOST = 1000      // 遅れに備えて広げる手の長さ (m)、島に置ける数

type Who = Look & { who: number }
interface One { station: Station; fire: Fire; hp: number; known: Set<number> }      // hp と known (登録した人の、ずっと変わらない番号) は、管理箱だけ

export class Builds {
  lists = 0      // 登録の版。変わるたびに増える
  #all = new Map<number, One>()
  #news = new Map<number, Built>()
  #last = FIRST - 1
  #place: Place
  #stores: Stores

  constructor(place: Place, stores: Stores) { this.#place = place; this.#stores = stores }

  get all(): Built[] { return [...this.#all.values()].map(o => told(o.station)) }
  bench(me: Look) { return benchBy(me, [...this.#all.values()].map(o => o.station), LATE) }

  // 置けたら true。物は、呼んだ側が引く
  add(item: number, spot: Spot, me: Who, people: Point[]): boolean {
    const kind = STATION_OF[item] ?? -1
    if (kind < 0 || this.#all.size >= MOST) return false
    const { station, ok } = plan(kind, spot, me, people, this.#place, LATE)
    if (!ok || !settled(station, this.#stations, this.#place)) return false
    do this.#last = this.#last >= 65535 ? FIRST : this.#last + 1; while (this.#all.has(this.#last))
    station.id = this.#last
    this.#stand(station, newFire(), [me.who])
    this.lists++
    this.#tell(station)
    return true
  }
  #stand(station: Station, fire: Fire, known: number[], hp = kindOf(station).guard?.hp ?? 0) {
    this.#all.set(station.id, { station, fire, hp, known: new Set(known) })
    station.boxes.forEach(b => this.#place.boxes.add(b))
    if (roomOf(station.model)) this.#stores.add(station)
  }

  get #stations() { return [...this.#all.values()].map(o => o.station) }

  // 登録してある管理箱の番号
  mine(who: number) { return [...this.#all.values()].filter(o => isGuard(o.station) && o.known.has(who)).map(o => o.station.id) }
  // そこを建ててよい人か
  allows(who: number, at: { x: number; z: number }) { return allowed(at, this.#stations, new Set(this.mine(who))) }
  // 登録する。登録してある人は、全員の登録を消せる
  enlist(id: number, clear: boolean, me: Who) {
    const known = isGuard(this.#near(id, me)) && this.#all.get(id)!.known
    if (!known || known.has(me.who) !== clear) return
    if (clear) known.clear(); else known.add(me.who)
    this.lists++
  }
  // 道具で叩いた。弾が当たった。壊れたら、その番号
  hit(man: Look, tool: Tool): number {
    const eye = eyeOf(man), d = ahead(man), to = { x: eye.x + d.x * kit.reach, y: eye.y + d.y * kit.reach, z: eye.z + d.z * kit.reach }
    return this.#hurt(eye, to, wall(eye, to, this.#place), by => damage(tool, by))
  }
  knock({ bullet, from, to, t }: Knock): number { return this.#hurt(from, to, t, by => strike(bullet, by)) }
  #hurt(from: Point, to: Point, t: number, loss: (by: string) => number): number {
    const found = struck(from, to, t, this.#stations), o = found && this.#all.get(found.guard.id)
    if (!o || (o.hp -= loss(kindOf(o.station).guard!.by)) > 0) return -1
    this.#remove(o.station)
    return o.station.id
  }

  // 端末の鍵が無い人は、出たら忘れる
  save() { return [...this.#all.values()].map(({ station, fire, hp, known }) => { const { id, kind, at, y, lit } = station; return { id, kind: KINDS[kind]!.id, ...at, y, lit, fire, ...isGuard(station) && { hp, known: [...known].filter(w => w >= 0) } } }) }
  load(all: (Omit<ReturnType<Builds['save']>[number], 'hp' | 'known'> & { hp?: number; known?: number[] })[]) {
    for (const { kind: name, fire, hp, known = [], ...rest } of all) {
      const kind = KINDS.findIndex(k => k.id === name)
      if (kind < 0) continue
      this.#stand(stationOf({ ...rest, kind }), fire, known, hp)
      this.#last = Math.max(this.#last, rest.id)
    }
    this.settle()
  }

  // 下の床が無くなった物を、低い物から順に落とす。中身と火はそのまま
  settle() {
    for (const o of [...this.#all.values()].sort((a, b) => a.station.y - b.station.y)) {
      const { boxes } = this.#place, was = o.station
      was.boxes.forEach(b => boxes.drop(b))
      const y = landing(was, this.#place)
      if (y !== null) { Object.assign(was, stationOf({ ...was, ...was.at, y })); this.#tell(was) }
      was.boxes.forEach(b => boxes.add(b))
    }
  }

  // 空なら片付けて、物の番号を返す。片付けられなければ-1。管理箱は、登録した人だけ
  raze(id: number, me: Who): number {
    const station = this.#near(id, me)
    if (!station || this.#stores.slotsOf(id)?.some(s => s) || isGuard(station) && !this.#all.get(id)!.known.has(me.who)) return -1
    this.#remove(station)
    return STATION_OF.indexOf(station.kind)
  }
  #remove(station: Station) {
    const { id } = station
    this.#all.delete(id)
    station.boxes.forEach(b => this.#place.boxes.drop(b))
    this.#stores.remove(id)
    this.#news.set(id, { ...told(station), gone: true })
    this.lists++
    this.settle()
  }

  // 付いていれば消し、消えていれば付ける。燃やす物が無ければ、次の刻みで消える
  light(id: number, me: Look) {
    const station = this.#near(id, me)
    if (!station || kindOf(station).melt === undefined) return
    station.lit = !station.lit
    this.#tell(station)
  }

  step() {
    for (const { station, fire } of this.#all.values()) {
      if (!station.lit) continue
      const slots: Slot[] = this.#stores.slotsOf(station.id)!, { lit, changed } = step(fire, slots, kindOf(station).melt!)
      if (changed) this.#stores.touch(station.id)
      if (!lit) { station.lit = false; this.#tell(station) }
    }
  }

  news(): Built[] { const all = [...this.#news.values()]; this.#news.clear(); return all }

  #near(id: number, me: Look) {
    const o = this.#all.get(id)
    return o && openable(eyeOf(me), o.station, this.#place, LATE) ? o.station : null
  }
  #tell(s: Station) { this.#news.set(s.id, told(s)) }
}
const told = ({ id, kind, at, y, lit }: Station): Built => ({ id, kind, ...at, y, lit, gone: false })
