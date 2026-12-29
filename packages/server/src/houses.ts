// 人が建てた部品。置けるかを確かめ、変わった分だけを、みんなに知らせる。
import table from '#content/pieces.json' with { type: 'json' }
import type { Point } from '#shared/boxes.ts'
import type { Frame } from '#shared/frame.ts'
import { PIECES, type Cell, type Raised } from '#shared/piece.ts'
import type { Look, Rise } from '#shared/protocol.ts'

const LATE = .8      // 遅れに備えて広げる手の長さ (m)
type Packed = [number, string, string, number, number, number, number]

export class Houses {
  #frame: Frame
  #last = 0
  #news = new Map<number, Rise>()

  constructor(frame: Frame) { this.#frame = frame }

  get all(): Rise[] { return this.#frame.all.map(told) }

  // 枝で置く。置けたら true。材料は、呼んだ側が引く
  add(kind: number, at: Cell, me: Look, people: Point[]): boolean {
    if (this.#frame.size >= table.most || !this.#frame.free(kind, at, me, people, LATE)) return false
    do this.#last = this.#last % 65535 + 1; while (this.#frame.get(this.#last))
    const p = this.#frame.add({ ...at, id: this.#last, kind, grade: 0 })
    this.#news.set(p.id, told(p))
    return true
  }

  save(): Packed[] { return this.#frame.all.map(({ id, kind, grade, i, h, j, turn }) => [id, PIECES[kind]!.id, table.grades[grade]!, i, h, j, turn]) }
  load(all: Packed[]) {
    for (const [id, name, step, i, h, j, turn] of all) {
      const kind = PIECES.findIndex(p => p.id === name), grade = table.grades.indexOf(step)
      if (kind >= 0 && grade >= 0) this.#frame.add({ id, kind, grade, i, h, j, turn })
      this.#last = Math.max(this.#last, id)
    }
  }

  news(): Rise[] { const all = [...this.#news.values()]; this.#news.clear(); return all }
}
const told = ({ id, kind, grade, i, h, j, turn }: Raised): Rise => ({ id, kind, grade, i, h, j, turn, gone: false })
