// 作る板。持ち物の右に出る。上で種類と物、下で個数を選んで頼む。足りない材料と、近くに無い作業台と、まだ覚えていない物の研究台は赤。研究台を開くと、まだ覚えていない物だけが並び、調べる板になる。決めるのはサーバー。
import { MOST, RECIPES, knows, taskOf, times, type Work } from '#shared/craft.ts'
import { ITEMS, have, type Slot } from '#shared/items.ts'
import { KINDS } from '#shared/station.ts'
import { press } from './menu.ts'

const CELLS = 18, ROWS = 3      // マスの数、材料の行
const BENCHES = Object.fromEntries(KINDS.filter(k => k.bench).map(k => [k.bench!, ITEMS.findIndex(i => i.id === k.id)]))      // 段階ごとの作業台の物
const DESK = ITEMS.findIndex(i => i.id === KINDS.find(k => k.study)!.id)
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
  #kinds = [...document.querySelectorAll<HTMLElement>('#craft [data-kind]')]
  #kind = this.#kinds[0]!.dataset.kind!
  #cells = Array.from({ length: CELLS }, () => box('cell'))
  #rows = Array.from({ length: ROWS }, () => { const r = box('need'), has = document.createElement('span'); r.e.append(has); return { ...r, has } })
  #bench = box('need bench')
  #near = 0      // 近くの作業台の段階
  #study = false      // 研究台を開いている
  #known = new Set<number>()
  #works: Work[] = []
  #count = find('#craft .count')
  #go = find<HTMLButtonElement>('#craft .go')
  #less = find<HTMLButtonElement>('#craft .less')
  #more = find<HTMLButtonElement>('#craft .more')
  #picked = RECIPES.findIndex(r => r.kind === this.#kind)
  #n = 1
  #most = 0      // 今の材料で作れる回数

  constructor(art: string[], make: (recipe: number, times: number) => void, learn: (recipe: number) => void) {
    this.#art = art
    find('#craft .grid').append(...this.#cells.map(c => c.e))
    find('#craft .needs').append(...this.#rows.map(r => r.e), this.#bench.e)
    for (const b of this.#kinds) press(b, () => { this.#kind = b.dataset.kind!; this.#pick(this.#list[0]!) })
    this.#cells.forEach((c, n) => press(c.e, () => { const r = this.#list[n]; if (r !== undefined) this.#pick(r) }))
    press(this.#less, () => { if (this.#n > 1) this.#n-- })
    press(this.#more, () => { if (this.#n < MOST) this.#n++ })
    press(this.#count, () => { this.#n = this.#n === this.#most ? 1 : Math.max(1, this.#most) })      // 作れるだけ、もう1回で1つ
    press(this.#go, () => { if (this.#n > this.#most || !this.#ready(this.#picked)) return; if (this.#study) learn(this.#picked); else make(this.#picked, this.#n); this.#n = 1 })
  }

  // 並べる作り方。調べるときは、覚えた物と、調べている途中の物を除く
  get #list() { return RECIPES.flatMap((r, n) => (this.#study ? !knows(this.#known, n) && !this.#works.some(w => w.learn && w.recipe === n) : r.kind === this.#kind) ? n : []) }
  #task(recipe: number) { return taskOf({ recipe, learn: this.#study }) }
  #ready(recipe: number) { return this.#study || knows(this.#known, recipe) && (RECIPES[recipe]?.bench ?? 0) <= this.#near }
  #pick(recipe: number) { this.#picked = recipe; this.#n = 1 }

  // 開いている間、毎コマ呼ぶ。near = 近くの作業台の段階、study = 研究台を開いている
  update(slots: Slot[], near: number, { known, works }: { known: Set<number>; works: Work[] }, study: boolean) {
    const turned = study !== this.#study
    this.#near = near
    this.#known = known
    this.#works = works
    this.#study = study
    const list = this.#list
    if (turned || !list.includes(this.#picked)) this.#pick(list.find(k => study && times(slots, this.#task(k)!)) ?? list[0] ?? -1)      // 調べるときは、調べられる物から
    const r = this.#task(this.#picked), n = this.#n, locked = !study && !knows(known, this.#picked), bench = locked ? DESK : study ? -1 : BENCHES[r?.bench ?? 0] ?? -1
    this.#most = r ? Math.min(study ? 1 : MOST, times(slots, r)) : 0
    for (const b of this.#kinds) b.setAttribute('aria-pressed', String(b.dataset.kind === this.#kind))
    this.#cells.forEach(({ e, img, count }, k) => {
      const one = this.#task(list[k] ?? -1)
      picture(img, one ? this.#art[one.item]! : '')
      const made = (one?.count ?? 0) * (list[k] === this.#picked ? n : 1)      // できる数
      write(count, made > 1 ? String(made) : '')
      e.classList.toggle('picked', !!one && list[k] === this.#picked)
      e.classList.toggle('lack', !!one && (times(slots, one) < 1 || !this.#ready(list[k]!)))
    })
    this.#rows.forEach(({ e, img, count, has }, k) => {
      const need = r?.needs[k]
      e.hidden = !need
      if (!need) return
      const mine = have(slots, need.item)
      picture(img, this.#art[need.item]!)
      write(count, String(need.count * n))
      write(has, String(mine))
      e.classList.toggle('no', mine < need.count * n)
    })
    this.#bench.e.hidden = bench < 0
    if (bench >= 0) picture(this.#bench.img, this.#art[bench] ?? '')
    this.#bench.e.classList.toggle('no', !this.#ready(this.#picked))
    write(this.#count, String(n))
    this.#less.disabled = n <= 1
    this.#more.disabled = n >= MOST
    this.#go.disabled = n > this.#most || !this.#ready(this.#picked)
  }
}
