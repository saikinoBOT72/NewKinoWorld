// 1人ぶんの、作っている途中の物。材料は先に受け取り、1回できるたびに渡す。やめたら、残りの材料を返す。
import { LINE, MOST, RECIPES, pay, type Work } from '#shared/craft.ts'
import { ticks } from '#shared/hands.ts'
import { ITEMS, make, type Slot, type Stack } from '#shared/items.ts'

export class Works {
  all: Work[] = []
  wait = 0            // 先頭ができるまでの刻み
  told = true         // 今の様子を知らせてある
  #last = 0

  // 始めたら true。マスから材料を引く
  add(slots: Slot[], recipe: number, n: number): boolean {
    const r = RECIPES[recipe], end = this.all.at(-1), more = end?.recipe === recipe && end.left + n <= MOST
    if (!r || n > MOST || !more && this.all.length >= LINE || !pay(slots, r, n)) return false
    if (more) end.left += n
    else {
      this.all.push({ id: this.#last = this.#last % 255 + 1, recipe, left: n })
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
    return RECIPES[w.recipe]!.needs.map(({ item, count }) => ({ item, count: count * w.left, load: 0 }))
  }

  // 1刻み進める。できた物を返す
  step(): Stack | null {
    const w = this.all[0]
    if (!w || --this.wait > 0) return null
    const { item, count } = RECIPES[w.recipe]!
    if (!--w.left) this.all.shift()
    this.#next()
    this.told = false
    return { ...make(ITEMS[item]!.id, count), load: 0 }
  }

  save() { return { wait: this.wait, all: this.all.map(w => ({ item: ITEMS[RECIPES[w.recipe]!.item]!.id, left: w.left })) } }
  // 作り方が無くなった物は、とばす
  load({ wait, all }: ReturnType<Works['save']>) {
    this.all = all.flatMap(({ item, left }) => { const recipe = RECIPES.findIndex(r => ITEMS[r.item]!.id === item); return recipe < 0 ? [] : { id: ++this.#last, recipe, left } })
    this.wait = wait
    this.told = false
  }
  #next() { const w = this.all[0]; this.wait = w ? ticks(RECIPES[w.recipe]!.time) : 0 }
}
