// 人が置いた施設。置く、片付ける、火を付ける、床が無くなると落ちる。変わった分だけを、みんなに知らせる。中身は stores.ts が持つ。
import { STATION_OF, type Slot } from '#shared/items.ts'
import type { Point } from '#shared/boxes.ts'
import { eyeOf } from '#shared/loose.ts'
import type { Place } from '#shared/move.ts'
import type { Built, Look } from '#shared/protocol.ts'
import { FIRST, KINDS, benchBy, kindOf, landing, plan, stationOf, type Spot, type Station } from '#shared/station.ts'
import { openable, roomOf } from '#shared/store.ts'
import { newFire, step, type Fire } from './burn.ts'
import type { Stores } from './stores.ts'

const LATE = .8, MOST = 1000      // 遅れに備えて広げる手の長さ (m)、島に置ける数

export class Builds {
  #all = new Map<number, { station: Station; fire: Fire }>()
  #news = new Map<number, Built>()
  #last = FIRST - 1
  #place: Place
  #stores: Stores

  constructor(place: Place, stores: Stores) { this.#place = place; this.#stores = stores }

  get all(): Built[] { return [...this.#all.values()].map(o => told(o.station)) }
  bench(me: Look) { return benchBy(me, [...this.#all.values()].map(o => o.station), LATE) }

  // 置けたら true。物は、呼んだ側が引く
  add(item: number, spot: Spot, me: Look, people: Point[]): boolean {
    const kind = STATION_OF[item] ?? -1
    if (kind < 0 || this.#all.size >= MOST) return false
    const { station, ok } = plan(kind, spot, me, people, this.#place, LATE)
    if (!ok) return false
    do this.#last = this.#last >= 65535 ? FIRST : this.#last + 1; while (this.#all.has(this.#last))
    station.id = this.#last
    this.#stand(station, newFire())
    this.#tell(station)
    return true
  }
  #stand(station: Station, fire: Fire) {
    this.#all.set(station.id, { station, fire })
    station.boxes.forEach(b => this.#place.boxes.add(b))
    if (roomOf(station.model)) this.#stores.add(station)
  }

  save() { return [...this.#all.values()].map(({ station: { id, kind, at, y, lit }, fire }) => ({ id, kind: KINDS[kind]!.id, ...at, y, lit, fire })) }
  load(all: ReturnType<Builds['save']>) {
    for (const { kind: name, fire, ...rest } of all) {
      const kind = KINDS.findIndex(k => k.id === name)
      if (kind < 0) continue
      this.#stand(stationOf({ ...rest, kind }), fire)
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

  // 空なら片付けて、物の番号を返す。片付けられなければ-1
  raze(id: number, me: Look): number {
    const station = this.#near(id, me)
    if (!station || this.#stores.slotsOf(id)?.some(s => s)) return -1
    this.#all.delete(id)
    station.boxes.forEach(b => this.#place.boxes.drop(b))
    this.#stores.remove(id)
    this.#news.set(id, { ...told(station), gone: true })
    this.settle()
    return STATION_OF.indexOf(station.kind)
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
