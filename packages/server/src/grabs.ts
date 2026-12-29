// 開けている箱から、順に出している途中の物。1つずつ時間をかけ、たったら渡す。箱を閉じると、全部やめる。
import { grabTime } from '#shared/grab.ts'
import { ticks } from '#shared/hands.ts'
import { ALL, across, shift, type Slot } from '#shared/items.ts'

export const FLOOR = -1      // 行き先。マスでなく、足元に落とす
// item と found = 頼んだときに、出すマスと行き先にあった物。found は空なら-1
export interface Grab { from: number; to: number; count: number; item: number; found: number }
const itemAt = (slots: Slot[], n: number) => slots[n]?.item ?? -1

export class Grabs {
  all: Grab[] = []
  wait = 0             // 先頭が出るまでの刻み
  told = false         // 今の様子を知らせてある

  // slots は手元、かばん、箱の順。同じマスをもう1回頼んだら、行き先だけ替える
  add(slots: Slot[], from: number, to: number, count: number) {
    const item = itemAt(slots, from), had = this.all.findIndex(g => g.from === from)
    if (item < 0 || count < 1) return
    const g = { from, to, count, item, found: itemAt(slots, to) }
    if (had >= 0) { this.all[had] = g; return }
    this.all.push(g)
    if (this.all.length === 1) this.wait = ticks(grabTime(item))
    this.told = false
  }

  stop(from: number) {
    const n = this.all.findIndex(g => g.from === from)
    if (n < 0) return
    this.all.splice(n, 1)
    if (!n) this.#next()
    this.told = false
  }

  // 1刻み進める。出せる物を返す。先にほかの人が取った物は、とばす。box = 箱のマス
  step(box: Slot[]): Grab | null {
    while (this.all[0] && itemAt(box, this.all[0].from - ALL) !== this.all[0].item) this.stop(this.all[0].from)
    const g = this.all[0]
    if (!g || --this.wait > 0) return null
    this.stop(g.from)
    return g
  }
  #next() { const g = this.all[0]; this.wait = g ? ticks(grabTime(g.item)) : 0 }
}

// 行き先が、待っている間に変わったか埋まったら、ほかの空きへ入れる。入ったマスを返す。無ければ-1
export function land(slots: Slot[], { from, to, count, found }: Grab): number {
  if (itemAt(slots, to) === found && shift(slots, from, to, count)) return to
  const other = across(slots, from)
  return other >= 0 && shift(slots, from, other, count) ? other : -1
}
