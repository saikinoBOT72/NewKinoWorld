// 1人ぶんの、作っている途中の物と、覚えた作り方。調べるのも、同じ列に並ぶ。材料は先に受け取り、1回できるたびに渡す。やめたら、残りの材料を返す。
import { LINE, MOST, RECIPES, knows, pay, taskOf, type Work } from '#shared/craft.ts'
import { ticks } from '#shared/hands.ts'
import { ITEMS, make, wornBy, type Slot, type Stack, type Wear } from '#shared/items.ts'

export class Works {
  all: (Work & Wear)[] = []      // 調べている物の傷みは、やめて返すときのために覚えておく
  known = new Set<number>()      // 研究台で覚えた、作り方の番号
  wait = 0            // 先頭ができるまでの刻み
  told = true         // 今の様子を知らせてある
  #last = 0

  // 始めたら true。マスから材料を引く。learn = 調べる。もう知っているか、調べている途中なら始めない
  add(slots: Slot[], recipe: number, n: number, learn = false): boolean {
    if (knows(this.known, recipe) === learn || learn && this.all.some(w => w.learn && w.recipe === recipe)) return false
    const r = taskOf({ recipe, learn }), end = this.all.at(-1), more = !learn && !end?.learn && end?.recipe === recipe && end.left + n <= MOST, thing = learn ? slots.findLast(s => s?.item === r?.item) : null
    if (!r || n > MOST || !more && this.all.length >= LINE || !pay(slots, r, n)) return false
    if (more) end.left += n
    else {
      this.all.push({ id: this.#last = this.#last % 255 + 1, recipe, left: n, learn, ...thing && wornBy(thing) })
      if (this.all.length === 1) this.wait = ticks(r.time)
    }
    this.told = false
    return true
  }

  // 返す材料
  stop(id: number): Stack[] {
    const n = this.all.findIndex(w => w.id === id), w = this.all[n]
    if (!w) return []
    this.all.splice(n, 1)
    if (!n) this.#next()
    this.told = false
    return taskOf(w)!.needs.map(({ item, count }) => ({ item, count: count * w.left, load: 0, ...item === RECIPES[w.recipe]!.item && wornBy(w) }))
  }

  // 1刻み進める。できた物を返す。調べ終わったら、覚える
  step(): Stack | null {
    const w = this.all[0]
    if (!w || --this.wait > 0) return null
    const { item, count } = RECIPES[w.recipe]!
    if (!--w.left) this.all.shift()
    this.#next()
    this.told = false
    if (w.learn) { this.known.add(w.recipe); return null }
    return { ...make(ITEMS[item]!.id, count), load: 0 }
  }

  save() { return { wait: this.wait, all: this.all.map(w => ({ item: ITEMS[RECIPES[w.recipe]!.item]!.id, left: w.left, ...w.learn && { learn: true }, ...wornBy(w) })), known: [...this.known].map(n => ITEMS[RECIPES[n]!.item]!.id) } }
  // 作り方が無くなった物は、とばす
  load({ wait, all, known = [] }: Omit<ReturnType<Works['save']>, 'known'> & { known?: string[] }) {
    const numberOf = (id: string) => RECIPES.findIndex(r => ITEMS[r.item]!.id === id)
    this.known = new Set(known.map(numberOf).filter(n => RECIPES[n]?.learn))
    this.all = all.flatMap(({ item, left, learn = false, ...worn }) => { const recipe = numberOf(item); return taskOf({ recipe, learn }) ? { id: ++this.#last, recipe, left, learn, ...worn } : [] })
    this.wait = wait
    this.told = false
  }
  #next() { const w = this.all[0]; this.wait = w ? ticks(taskOf(w)!.time) : 0 }
}
