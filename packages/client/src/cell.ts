// 1つのマス。物の絵と数。手元 (hud.ts) と持ち物 (bag.ts) が使う。
import { WEAPONS } from '#shared/hands.ts'
import { AMMO_OF, WEAPON_OF, have, type Slot } from '#shared/items.ts'

export class Cell {
  box = document.createElement('div')
  item = -1
  #art: string[]      // 物の番号ごとの絵
  #img = new Image()
  #count = document.createElement('b')
  #wait: HTMLElement | null = null

  constructor(art: string[], n: number) {
    this.#art = art
    this.#img.alt = ''
    this.#img.hidden = true
    this.box.className = 'cell'
    this.box.dataset.slot = String(n)
    this.box.append(this.#img, this.#count)
  }

  // 箱から出している途中。part = 進み (0〜1)、出していなければ-1
  wait(part: number) {
    this.box.classList.toggle('wait', part >= 0)
    if (part < 0 && !this.#wait) return
    if (!this.#wait) this.box.append(this.#wait = document.createElement('i'))
    this.#wait.style.scale = `1 ${Math.max(0, Math.min(1, part))}`
  }

  // mine = 自分の持ち物。残りの弾を数える
  show(s: Slot, mine: Slot[]) {
    const item = s?.item ?? -1, text = countOf(s, mine)
    if (item !== this.item) {
      this.item = item
      const src = this.#art[item]
      this.#img.hidden = !src
      if (src) this.#img.src = src
    }
    if (this.#count.textContent === text) return
    this.#count.textContent = text
    this.#count.className = text === '0' || text === '0/0' ? 'no' : ''
  }
}

// 銃は、入っている弾/残りの弾、弓は矢の数、ほかは2つ以上のときだけ数
function countOf(s: Slot, mine: Slot[]) {
  if (!s) return ''
  const id = WEAPON_OF[s.item]!, w = WEAPONS[id], more = w ? have(mine, AMMO_OF[id]!) : 0
  return w ? w.draw ? String(s.load + more) : `${s.load}/${more}` : s.count > 1 ? String(s.count) : ''
}
