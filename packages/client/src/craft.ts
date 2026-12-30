// 作る板。持ち物の右に出る。上で種類 (星は、よく作る物) と物、下で個数を選んで頼む。足りない材料と、近くに無い作業台と、まだ覚えていない物の研究台は赤。研究台を開くと、まだ覚えていない物だけが並び、調べる板になる。修理台を開くと、持っている傷んだ物が並び、直す板になる。決めるのはサーバー。
import table from '#content/recipes.json' with { type: 'json' }
import { MOST, RECIPES, knows, taskOf, times, type Work } from '#shared/craft.ts'
import { ITEMS, have, type Slot } from '#shared/items.ts'
import { KINDS } from '#shared/station.ts'
import { mendingOf } from '#shared/wear.ts'
import { Worn } from './cell.ts'
import { press } from './menu.ts'
import { itemName } from './names.ts'
import { made, often } from './often.ts'

export type Way = 'make' | 'learn' | 'mend'

const CELLS = table.cells, ROWS = 3      // マスの数、材料の行
const BENCHES = Object.fromEntries(KINDS.filter(k => k.bench).map(k => [k.bench!, ITEMS.findIndex(i => i.id === k.id)]))      // 段階ごとの作業台の物
const DESK = ITEMS.findIndex(i => i.id === KINDS.find(k => k.study)!.id)
const find = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!
const idOf = (recipe: number) => ITEMS[RECIPES[recipe]!.item]!.id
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
  #often: number[] = []      // よく作る物の作り方。並びは、開いている間は変えない
  #kind = 'tool'
  #cells = Array.from({ length: CELLS }, () => { const c = box('cell'), worn = new Worn(); c.e.append(worn.line); return { ...c, worn } })
  #rows = Array.from({ length: ROWS }, () => { const r = box('need'), has = document.createElement('span'); r.e.append(has); return { ...r, has } })
  #bench = box('need bench')
  #near = 0      // 近くの作業台の段階
  #way: Way = 'make'      // 作る、研究台で調べる、修理台で直す
  #slots: Slot[] = []
  #known = new Set<number>()
  #works: Work[] = []
  #count = find('#craft .count')
  #go = find<HTMLButtonElement>('#craft .go')
  #less = find<HTMLButtonElement>('#craft .less')
  #more = find<HTMLButtonElement>('#craft .more')
  // 選んでいる物。作り方の番号で、直すときはマスの番号
  #picked = RECIPES.findIndex(r => r.kind === this.#kind)
  #n = 1
  #most = 0      // 今の材料で作れる回数

  constructor(art: string[], make: (recipe: number, times: number) => void, learn: (recipe: number) => void, mend: (from: number) => void) {
    this.#art = art
    find('#craft .grid').append(...this.#cells.map(c => c.e))
    find('#craft .needs').append(...this.#rows.map(r => r.e), this.#bench.e)
    for (const b of this.#kinds) press(b, () => { if (b.getAttribute('aria-disabled') === 'true') return; this.#kind = b.dataset.kind!; this.#pick(this.#list[0]!) })
    this.#cells.forEach((c, n) => press(c.e, () => { const r = this.#list[n]; if (r !== undefined) this.#pick(r) }))
    press(this.#less, () => { if (this.#n > 1) this.#n-- })
    press(this.#more, () => { if (this.#n < MOST) this.#n++ })
    press(this.#count, () => { this.#n = this.#n === this.#most ? 1 : Math.max(1, this.#most) })      // 作れるだけ、もう1回で1つ
    press(this.#go, () => { if (this.#n > this.#most || !this.#ready(this.#picked)) return; if (this.#way === 'mend') mend(this.#picked); else if (this.#way === 'learn') learn(this.#picked); else { make(this.#picked, this.#n); made(idOf(this.#picked)) } this.#n = 1 })
    this.open()
    if (this.#often.length) { this.#kind = 'often'; this.#pick(this.#often[0]!) }
  }

  // 板を開くたびに呼ぶ
  open() {
    this.#often = often().map(id => RECIPES.findIndex((_, n) => idOf(n) === id)).filter(n => n >= 0)
    this.#kinds[0]!.setAttribute('aria-disabled', String(!this.#often.length))
  }

  // 並べる作り方。調べるときは、覚えた物と、調べている途中の物を除く。直すときは、傷んだ物のマス
  get #list() { return this.#way === 'make' && this.#kind === 'often' ? this.#often : this.#way === 'mend' ? this.#slots.flatMap((s, n) => mendingOf(s) ? n : []) : RECIPES.flatMap((r, n) => (this.#way === 'learn' ? !knows(this.#known, n) && !this.#works.some(w => w.learn && w.recipe === n) : r.kind === this.#kind) ? n : []) }
  #task(n: number) { return this.#way === 'mend' ? mendingOf(this.#slots[n]) : taskOf({ recipe: n, learn: this.#way === 'learn' }) }
  #ready(recipe: number) { return this.#way !== 'make' || knows(this.#known, recipe) && (RECIPES[recipe]?.bench ?? 0) <= this.#near }
  #pick(recipe: number) { this.#picked = recipe; this.#n = 1 }

  // 開いている間、毎コマ呼ぶ。near = 近くの作業台の段階
  update(slots: Slot[], near: number, { known, works }: { known: Set<number>; works: Work[] }, way: Way) {
    const turned = way !== this.#way, make = way === 'make'
    this.#near = near
    this.#known = known
    this.#works = works
    this.#way = way
    this.#slots = slots
    const list = this.#list
    if (turned || !list.includes(this.#picked)) this.#pick(list.find(k => !make && times(slots, this.#task(k)!)) ?? list[0] ?? -1)      // 調べるか直すときは、材料の足りる物から
    const r = this.#task(this.#picked), n = this.#n, locked = make && !knows(known, this.#picked), bench = locked ? DESK : !make ? -1 : BENCHES[r?.bench ?? 0] ?? -1
    this.#most = r ? Math.min(make ? MOST : 1, times(slots, r)) : 0
    for (const b of this.#kinds) b.setAttribute('aria-pressed', String(b.dataset.kind === this.#kind))
    this.#cells.forEach(({ e, img, count, worn }, k) => {
      worn.show(way === 'mend' ? slots[list[k] ?? -1] : null)
      const one = this.#task(list[k] ?? -1)
      picture(img, one ? this.#art[one.item]! : '')
      e.dataset.name = one ? itemName(one.item) : ''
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
      e.dataset.name = itemName(need.item)
      write(count, String(need.count * n))
      write(has, String(mine))
      e.classList.toggle('no', mine < need.count * n)
    })
    this.#bench.e.hidden = bench < 0
    if (bench >= 0) { picture(this.#bench.img, this.#art[bench] ?? ''); this.#bench.e.dataset.name = itemName(bench) }
    this.#bench.e.classList.toggle('no', !this.#ready(this.#picked))
    write(this.#count, String(n))
    this.#less.disabled = n <= 1
    this.#more.disabled = n >= MOST
    this.#go.disabled = n > this.#most || !this.#ready(this.#picked)
  }
}
