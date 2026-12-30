// 管理箱を開けたときの、維持費。中身でもつ時間と、1日に引かれる材料。足りない物は赤い。
import { have, type Slot } from '#shared/items.ts'
import type { Place } from '#shared/move.ts'
import { GRADES } from '#shared/piece.ts'
import type { Store } from '#shared/store.ts'
import { billOf, lasts, tended, type Bill } from '#shared/upkeep.ts'

const HOUR = 3600, DAY = 24 * HOUR
const find = <T extends Element>(q: string) => document.querySelector<T>(q)!

export class Upkeep {
  #time = find<HTMLElement>('#bag .keep .time b')
  #costs: { item: number; box: HTMLElement; count: HTMLElement }[]
  #place: Place
  #bill: Bill = new Map()
  #at = 0
  #built = {}

  constructor(art: string[], place: Place) {
    this.#place = place
    this.#costs = [...new Set(GRADES.map(g => g.item))].map(item => {
      const box = document.createElement('div'), img = new Image(), count = document.createElement('b')
      box.className = 'cell'
      img.alt = ''
      img.src = art[item]!
      box.append(img, count)
      find('#bag .keep').append(box)
      return { item, box, count }
    })
  }

  // 開いている間、毎コマ呼ぶ。built = 建てた部品の様子の版
  update(at: Store, slots: Slot[], built: object) {
    if (at.id !== this.#at || built !== this.#built) { this.#at = at.id; this.#built = built; this.#bill = billOf(tended(at, this.#place)) }
    const left = lasts(this.#bill, slots)
    this.#write(this.#time, left === Infinity ? '' : left >= 2 * DAY ? `${Math.floor(left / DAY)}日` : left >= HOUR || !left ? `${Math.floor(left / HOUR)}時間` : `${Math.ceil(left / 60)}分`, !left)
    for (const { item, box, count } of this.#costs) {
      const need = this.#bill.get(item) ?? 0
      box.hidden = !need
      this.#write(count, `-${Math.ceil(need)}`, !have(slots, item))
    }
  }
  #write(e: HTMLElement, text: string, no: boolean) { if (e.textContent !== text) e.textContent = text; e.classList.toggle('no', no) }
}
