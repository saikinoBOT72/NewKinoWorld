// 持ち物の画面。引きずるか、選んでから行き先を押す。決めるのはサーバーで、ここは頼むだけ。
import { grabTime } from '#shared/grab.ts'
import { ALL, BAG, BELT, GRID, across, halfTo, type Slot } from '#shared/items.ts'
import { Cell } from './cell.ts'
import { press } from './menu.ts'

const FAR = 8      // これより動かしたら、引きずる (画素)
const find = <T extends Element>(q: string) => document.querySelector<T>(q)!

export class Bag {
  #cells: Cell[]      // 手元、かばん、箱。箱の分は、開けたときに足す
  #slots: Slot[] = []
  #grabs: number[] = []
  #shut = false      // 箱から出せない
  #picked = -1
  #drag: { id: number; from: number; x: number; y: number; ghost: HTMLElement | null } | null = null
  #move: (from: number, to: number, count: number) => void
  #lay: (from: number, count: number) => void
  #art: string[]
  #hand = find<HTMLButtonElement>('#bag .hand')
  #half = find<HTMLButtonElement>('#bag .half')
  #away = find<HTMLButtonElement>('#bag .drop')

  // belt = 手元のマス (hud.ts と同じ物)、lay = 落とす
  constructor(art: string[], belt: Cell[], move: (from: number, to: number, count: number) => void, lay: (from: number, count: number) => void) {
    this.#art = art
    this.#move = move
    this.#lay = lay
    const mine = Array.from({ length: BAG }, (_, n) => new Cell(art, BELT + n))
    this.#cells = [...belt, ...mine]
    find('#bag .grid').append(...mine.slice(0, GRID).map(c => c.box))
    find('#bag .side').prepend(...mine.slice(GRID).map(c => c.box))      // 着るマス
    this.#cells.forEach((c, n) => this.#hear(c, n))
    addEventListener('pointermove', e => this.#pull(e))
    addEventListener('pointerup', e => this.#drop(e))
    addEventListener('pointercancel', e => { if (e.pointerId === this.#drag?.id) this.#let() })
    press(this.#hand, () => this.#send(this.#picked, across(this.#slots, this.#picked)))
    press(this.#half, () => this.#send(this.#picked, halfTo(this.#slots, this.#picked), (this.#slots[this.#picked]?.count ?? 0) >> 1))
    press(this.#away, () => this.#throw(this.#picked))
  }

  #hear({ box }: Cell, n: number) {
    box.addEventListener('pointerdown', e => {
      if (document.body.dataset.scene !== 'bag' || e.button || this.#drag || this.#shut && n >= ALL && this.#picked < 0) return
      this.#drag = { id: e.pointerId, from: n, x: e.clientX, y: e.clientY, ghost: null }
    })
  }

  // 開いている間、毎コマ呼ぶ。may = 箱から出してよい、grabs = 箱から出している途中のマス、left = その先頭が出るまでのミリ秒
  update(slots: Slot[], grabs: number[], left: number, may: boolean) {
    this.#grabs = grabs
    this.#shut = !may
    document.body.toggleAttribute('data-shut', !may)
    const mine = slots.slice(0, ALL)
    this.#slots = slots
    for (let n = this.#cells.length; n < slots.length; n++) {
      const c = new Cell(this.#art, n)
      this.#cells.push(c)
      this.#hear(c, n)
      find('#bag .store').append(c.box)
    }
    for (let n = ALL; n < this.#cells.length; n++) this.#cells[n]!.box.hidden = n >= slots.length
    document.body.toggleAttribute('data-store', slots.length > ALL)
    this.#cells.forEach((c, n) => c.show(slots[n] ?? null, mine))
    this.#cells.forEach((c, n) => c.wait(n === grabs[0] ? 1 - left / 1000 / grabTime(slots[n]?.item ?? 0) : grabs.includes(n) ? 0 : -1))
    if (!slots[this.#picked]) this.#picked = -1
    if (this.#drag && !slots[this.#drag.from] && this.#drag.ghost) this.#let()
    this.#cells.forEach(({ box }, n) => box.classList.toggle('picked', n === this.#picked))
    this.#hand.disabled = across(slots, this.#picked) < 0
    this.#half.disabled = halfTo(slots, this.#picked) < 0
    this.#away.disabled = !slots[this.#picked]
  }

  close() {
    this.#let()
    this.#picked = -1
    document.body.removeAttribute('data-store')
    for (const { box } of this.#cells) box.classList.remove('picked')
  }

  #send(from: number, to: number, count = this.#slots[from]?.count ?? 0) {
    if (from < 0 || to < 0 || from === to || !count) return
    this.#move(from, to, count)
    this.#picked = -1
  }

  #throw(from: number) {
    const s = this.#slots[from]
    if (s) this.#lay(from, s.count)
    this.#picked = -1
  }

  // 選んでいれば行き先、いなければ選ぶ。出している途中の物は、やめる
  #tap(n: number) {
    if (this.#picked === n) this.#picked = -1
    else if (this.#picked >= 0) this.#send(this.#picked, n)
    else if (this.#grabs.includes(n)) this.#move(n, n, 0)
    else if (this.#slots[n]) this.#picked = n
  }

  #pull(e: PointerEvent) {
    const d = this.#drag
    if (!d || e.pointerId !== d.id || !this.#slots[d.from] || this.#shut && d.from >= ALL) return
    const { box } = this.#cells[d.from]!
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < FAR) return
      d.ghost = box.cloneNode(true) as HTMLElement
      d.ghost.className = 'cell ghost'
      find('#bag').append(d.ghost)
      box.classList.add('away')
    }
    d.ghost.style.left = `${e.clientX}px`
    d.ghost.style.top = `${e.clientY}px`
  }
  #drop(e: PointerEvent) {
    const d = this.#drag
    if (!d || e.pointerId !== d.id) return
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]')
    this.#let()
    if (d.ghost) { if (over) this.#send(d.from, Number(over.dataset.slot)); else if (outside(e)) this.#throw(d.from) } else this.#tap(d.from)
  }
  #let() {
    if (!this.#drag) return
    this.#drag.ghost?.remove()
    this.#cells[this.#drag.from]!.box.classList.remove('away')
    this.#drag = null
  }
}

// マスの集まりから、はっきり離れた所。すき間で放しても落とさない
const outside = ({ clientX: x, clientY: y }: PointerEvent) => ['#bag .mine', '#bag .store', '#craft', '#slots'].every(q => {
  const r = find(q).getBoundingClientRect(), m = find('#slots .cell').getBoundingClientRect().width / 2
  return !r.width || x < r.left - m || x > r.right + m || y < r.top - m || y > r.bottom + m
})
