// 作る画面。左で種類、真ん中で物、右で個数を選んで頼む。足りない材料は赤。決めるのはサーバー。
import { MOST, RECIPES, times } from '#shared/craft.ts'
import { have, type Slot } from '#shared/items.ts'
import { press } from './menu.ts'

const CELLS = 24, ROWS = 3      // マスの数、材料の行
const find = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!
const write = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text }
function picture(e: HTMLImageElement, src: string) { e.hidden = !src; if (src && e.src !== src) e.src = src }
function box(name: string) {
  const e = document.createElement('div'), img = new Image(), count = document.createElement('b')
  img.alt = ''
  img.draggable = false
  e.className = name
  e.append(img, count)
  return { e, img, count }
}

export class Craft {
  #art: string[]
  #kinds = [...document.querySelectorAll<HTMLElement>('#craft .kinds button')]
  #kind = this.#kinds[0]!.dataset.kind!
  #cells = Array.from({ length: CELLS }, () => box('cell'))
  #rows = Array.from({ length: ROWS }, () => { const r = box('need'), has = document.createElement('span'); r.e.append(has); return { ...r, has } })
  #big = box('big')
  #count = find('#craft .count')
  #go = find<HTMLButtonElement>('#craft .go')
  #less = find<HTMLButtonElement>('#craft .less')
  #more = find<HTMLButtonElement>('#craft .more')
  #picked = RECIPES.findIndex(r => r.kind === this.#kind)
  #n = 1
  #most = 0      // 今の材料で作れる回数

  constructor(art: string[], make: (recipe: number, times: number) => void) {
    this.#art = art
    find('#craft .grid').append(...this.#cells.map(c => c.e))
    find('#craft .needs').append(this.#big.e, ...this.#rows.map(r => r.e))
    for (const b of this.#kinds) press(b, () => { this.#kind = b.dataset.kind!; this.#pick(this.#list[0]!) })
    this.#cells.forEach((c, n) => press(c.e, () => { const r = this.#list[n]; if (r !== undefined) this.#pick(r) }))
    press(this.#less, () => { if (this.#n > 1) this.#n-- })
    press(this.#more, () => { if (this.#n < MOST) this.#n++ })
    press(this.#count, () => { this.#n = this.#n === this.#most ? 1 : Math.max(1, this.#most) })      // 作れるだけ、もう1回で1つ
    press(this.#go, () => { if (this.#n <= this.#most) { make(this.#picked, this.#n); this.#n = 1 } })
  }

  get #list() { return RECIPES.flatMap((r, n) => r.kind === this.#kind ? n : []) }
  #pick(recipe: number) { this.#picked = recipe; this.#n = 1 }

  // 開いている間、毎コマ呼ぶ
  update(slots: Slot[]) {
    const list = this.#list, r = RECIPES[this.#picked]!, n = this.#n
    this.#most = Math.min(MOST, times(slots, r))
    for (const b of this.#kinds) b.setAttribute('aria-pressed', String(b.dataset.kind === this.#kind))
    this.#cells.forEach(({ e, img }, k) => {
      const one = RECIPES[list[k] ?? -1]
      picture(img, one ? this.#art[one.item]! : '')
      e.classList.toggle('picked', !!one && list[k] === this.#picked)
      e.classList.toggle('lack', !!one && times(slots, one) < 1)
    })
    picture(this.#big.img, this.#art[r.item]!)
    write(this.#big.count, r.count * n > 1 ? String(r.count * n) : '')
    this.#rows.forEach(({ e, img, count, has }, k) => {
      const need = r.needs[k]
      e.hidden = !need
      if (!need) return
      const mine = have(slots, need.item)
      picture(img, this.#art[need.item]!)
      write(count, String(need.count * n))
      write(has, String(mine))
      e.classList.toggle('no', mine < need.count * n)
    })
    write(this.#count, String(n))
    this.#less.disabled = n <= 1
    this.#more.disabled = n >= MOST
    this.#go.disabled = n > this.#most
  }
}
