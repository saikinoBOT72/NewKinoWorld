// 1つのマス。物の絵と数。手元 (hud.ts) と持ち物 (bag.ts) が使う。
import { WEAPONS } from '#shared/hands.ts'
import { WEAPON_OF, type Slot } from '#shared/items.ts'

export class Cell {
  box = document.createElement('div')
  item = -1
  #art: string[]      // 物の番号ごとの絵
  #img = new Image()
  #count = document.createElement('b')

  constructor(art: string[], n: number) {
    this.#art = art
    this.#img.alt = ''
    this.#img.hidden = true
    this.box.className = 'cell'
    this.box.dataset.slot = String(n)
    this.box.append(this.#img, this.#count)
  }

  show(s: Slot) {
    const item = s?.item ?? -1, text = countOf(s)
    if (item !== this.item) {
      this.item = item
      const src = this.#art[item]
      this.#img.hidden = !src
      if (src) this.#img.src = src
    }
    if (this.#count.textContent !== text) this.#count.textContent = text
  }
}

// 銃は入っている弾、ほかは2つ以上のときだけ数
function countOf(s: Slot) {
  if (!s) return ''
  const w = WEAPONS[WEAPON_OF[s.item]!]
  return w ? w.draw ? '' : String(s.load) : s.count > 1 ? String(s.count) : ''
}
