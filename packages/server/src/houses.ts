// 人が建てた部品。置く、段階を上げる、直す、回す、壊す、扉を開け閉めする、扉に錠を付ける、HPが減る、朽ちる、支えを失って崩れる。変わった分だけを、みんなに知らせる。
import table from '#content/pieces.json' with { type: 'json' }
import kit from '#content/tools.json' with { type: 'json' }
import type { Point } from '#shared/boxes.ts'
import { damage } from '#shared/damage.ts'
import type { Frame } from '#shared/frame.ts'
import type { Tool } from '#shared/hands.ts'
import { ITEMS, KEY, KEY_LOCK, PIECE_OF, have, put, take, type Slot, type Stack } from '#shared/items.ts'
import { GRADES, JOBS, LOCK, PIECES, center, fullOf, gradeOf, jobOf, leftOf, lockItem, priceOf, type Cell, type Piece, type Raised } from '#shared/piece.ts'
import { ASK, BOLT, TICK, type Look, type Rise } from '#shared/protocol.ts'
import { strike } from '#shared/shot.ts'
import type { Station } from '#shared/station.ts'
import { Locks, type Holder, type Packed as Bolt } from './locks.ts'
import type { Knock } from './shots.ts'

type Who = Look & Holder
const LATE = .8      // 遅れに備えて広げる手の長さ (m)
const ROUND = 600, HOUR = 3600, IDS = 65536      // 1枚ごとに、朽ちるかを見る間かく、1時間 (秒)、番号の数
type Packed = [number, string, string, number, number, number, number, number, number?, Bolt?]

export class Houses {
  #frame: Frame
  #last = 0
  #news = new Map<number, Rise>()
  #locks = new Locks()
  #may: (who: number, at: Point) => boolean

  // may = そこを建ててよい人か (管理箱)
  constructor(frame: Frame, may: (who: number, at: Point) => boolean = () => true) { this.#frame = frame; this.#may = may }

  get all(): Rise[] { return this.#frame.all.map(p => told(p)) }

  // 枝で置く。物として作る部品は、その物を1つ使う。置けたら true。マスから材料を引く
  add(kind: number, at: Cell, me: Who, people: Point[], slots: Slot[]): boolean {
    if (!PIECES[kind] || this.#frame.size >= table.most || !this.#may(me.who, center(kind, at))) return false
    const laid = PIECE_OF.indexOf(kind), grade = gradeOf(kind), { item, count } = laid < 0 ? priceOf(kind, grade) : { item: laid, count: 1 }
    if (have(slots, item) < count || !this.#frame.free(kind, at, me, people, LATE)) return false
    do this.#last = this.#last % 65535 + 1; while (this.#frame.get(this.#last))
    take(slots, item, count)
    this.#tell(this.#frame.add({ ...at, id: this.#last, kind, grade, hp: fullOf(kind, grade), open: 0, lock: LOCK.none }))
    return true
  }

  // 上げる、直す、回す、壊す。できたら true。マスから材料を引く
  rework(id: number, job: number, me: Who, people: Point[], slots: Slot[]): boolean {
    const p = this.#frame.get(id), need = p && jobOf(p, job), name = JOBS[job]
    if (!p || !need || !this.#frame.near(me, p, LATE) || have(slots, need.item) < need.count || !this.#may(me.who, center(p.kind, p))) return false
    const laid = PIECE_OF.indexOf(p.kind)
    if (name === 'raze' && laid >= 0 && put(slots, { item: laid, count: 1, load: 0 })) return false      // 持ちきれない
    if (name === 'raze') { this.#break(p); return true }
    const next = name === 'turn' ? this.#frame.turned(p, people) : { ...bare(p), ...name === 'mend' ? { hp: fullOf(p.kind, p.grade) } : { grade: job + 1, hp: fullOf(p.kind, job + 1) } }
    if (!next) return false
    take(slots, need.item, need.count)
    this.#swap(next)
    return true
  }
  #swap(next: Raised) { this.#frame.drop(next.id); this.#tell(this.#frame.add(bare(next))) }

  // 扉を開け閉めする。番号か鍵が要るなら、その返事 (ASK)
  swing(id: number, me: Who, people: Point[]): number | null {
    const p = this.#frame.get(id)
    if (p && !this.#locks.opens(id, me)) return this.#frame.touches(p, me, LATE) ? p.lock === LOCK.keyed ? ASK.need : ASK.enter : null
    const next = p && this.#frame.swung(p, me, people, LATE)
    if (next) this.#swap(next)
    return null
  }
  // 電気の扉開けが動かす。錠があっても動く。終わったら true で、人に当たるなら待つ
  pull(s: Station, people: Point[]): boolean {
    const next = this.#frame.pulled(s, people)
    if (next) this.#swap(next)
    return next !== null
  }
  // 錠を付ける (value = 錠の物の番号)、触る、番号を入れるか決める (value = 番号)、外す、合鍵を作る。ask = 返事 (ASK)、give = 渡す物。できなければ null
  bolt(id: number, act: number, value: number, me: Who, people: Point[]): { ask: number; give?: Stack } | null {
    const p = this.#frame.get(id), knows = this.#locks.opens(id, me), set = (lock: number, ask: number, give?: Stack) => { this.#swap({ ...p!, lock }); return { ask, give } }
    if (!p || !this.#frame.touches(p, me, LATE) || (act === BOLT.fix) === p.lock > 0) return null
    const keyed = act === BOLT.fix ? value === KEY_LOCK : p.lock === LOCK.keyed, one = (item: number, load = 0) => ({ item, count: 1, load })
    if (act === BOLT.fix) { this.#locks.fix(id, me.who, keyed); return keyed ? set(LOCK.keyed, ASK.keys) : set(LOCK.fresh, ASK.choose) }
    if (act === BOLT.touch) return { ask: keyed ? knows ? ASK.keys : ASK.need : knows ? ASK.choose : ASK.enter }
    if (act === BOLT.take) { if (!knows) return null; this.#locks.drop(id); return set(LOCK.none, ASK.done, one(lockItem(p.lock))) }
    if (act === BOLT.key) return keyed && knows ? { ask: ASK.done, give: one(KEY, this.#locks.keyOf(id)!) } : null
    if (act !== BOLT.code || keyed) return null
    if (knows) return this.#locks.choose(id, me.who, value) ? set(LOCK.shut, ASK.done) : null
    if (!this.#locks.enter(id, me.who, value)) return { ask: ASK.wrong }
    this.swing(id, me, people)
    return { ask: ASK.done }
  }

  // 道具で叩いた。何も無ければ false
  hit(man: Look, tool: Tool): boolean {
    const found = this.#frame.seen(man, kit.reach)
    if (found) this.#hurt(found.piece, damage(tool, GRADES[found.piece.grade]!.by))
    return !!found
  }
  // 弾が当たった。何も無ければ false
  knock({ bullet, from, to, t }: Knock): boolean {
    const found = this.#frame.struck(from, to, t)
    if (found) this.#hurt(found.piece, strike(bullet, GRADES[found.piece.grade]!.by))
    return !!found
  }
  // 維持費が払われていない部品は、少しずつ朽ちる。管理箱が守る所 (kept) では、HP1で止まる。重くならないよう、1秒ごとに番号で分けて見る
  rot(tick: number, cared: (p: Piece) => boolean, kept: (p: Piece) => boolean = () => false) {
    if (tick % TICK) return
    for (let id = tick / TICK % ROUND; id < IDS; id += ROUND) { const p = this.#frame.get(id); if (!p || cared(p)) continue; const loss = fullOf(p.kind, p.grade) * ROUND / (GRADES[p.grade]!.rot * HOUR); this.#hurt(p, kept(p) ? Math.max(0, Math.min(loss, p.hp - 1)) : loss) }
  }
  #hurt(p: Piece, loss: number) {
    const was = leftOf(p)
    p.hp -= loss
    if (p.hp <= 0) this.#break(p); else if (leftOf(p) !== was) this.#tell(p)
  }
  #break(p: Piece) { this.#remove(p); this.#fall() }
  // 支えが足りない物を、一度に崩す
  #fall() { for (const p of this.#frame.weak) this.#remove(p) }
  #remove(p: Piece) { this.#locks.drop(p.id); this.#frame.drop(p.id); this.#news.set(p.id, told(p, true)) }
  #tell(p: Piece) { this.#news.set(p.id, told(p)) }

  save(): Packed[] { return this.#frame.all.map(({ id, kind, grade, hp, open, i, h, j, turn }) => [id, PIECES[kind]!.id, GRADES[grade]!.id, i, h, j, turn, hp, open, this.#locks.save(id)]) }
  load(all: Packed[]) {
    for (const [id, name, step, i, h, j, turn, hp, open = 0, bolt] of all) {
      const kind = PIECES.findIndex(p => p.id === name), grade = GRADES.findIndex(g => g.id === step)
      if (kind >= 0 && grade >= 0 && bolt) this.#locks.load(id, bolt)
      if (kind >= 0 && grade >= 0) this.#frame.add({ id, kind, grade, hp: Math.min(hp, fullOf(kind, grade)), open, lock: !bolt ? LOCK.none : bolt[0] === ITEMS[KEY_LOCK]!.id ? LOCK.keyed : bolt[1] === null ? LOCK.fresh : LOCK.shut, i, h, j, turn })
      this.#last = Math.max(this.#last, id)
    }
    this.#fall()
  }

  news(): Rise[] { const all = [...this.#news.values()]; this.#news.clear(); return all }
}
const bare = ({ id, kind, grade, hp, open, lock, i, h, j, turn }: Raised): Raised => ({ id, kind, grade, hp, open, lock, i, h, j, turn })
const told = (p: Raised, gone = false): Rise => ({ ...bare(p), gone })
