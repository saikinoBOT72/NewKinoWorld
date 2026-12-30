// 作っている途中の物の絵。先頭は残りの秒と線。画面を開いている間は、押すとやめる。
import { RECIPES, taskOf, type Work } from '#shared/craft.ts'
import { press } from './menu.ts'
import { itemName } from './names.ts'

const CROSS = '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>'

export class Queue {
  #art: string[]
  #stop: (id: number) => void
  #home = document.querySelector<HTMLElement>('#queue')!
  #all = new Map<number, { e: HTMLButtonElement; count: HTMLElement; time: HTMLElement; line: HTMLElement }>()

  constructor(art: string[], stop: (id: number) => void) { this.#art = art; this.#stop = stop }

  // ready = 先頭ができる時刻 (ミリ秒)
  update(works: Work[], ready: number, now: number) {
    for (const [id, { e }] of this.#all) if (!works.some(w => w.id === id)) { e.remove(); this.#all.delete(id) }
    works.forEach((w, n) => {
      const { count, time, line } = this.#all.get(w.id) ?? this.#add(w), r = taskOf(w)!, left = Math.max(0, ready - now) / 1000
      const texts = [w.left > 1 ? String(w.left) : '', n ? '' : String(Math.ceil(left))]
      ;[count, time].forEach((e, k) => { if (e.textContent !== texts[k]) e.textContent = texts[k]! })
      line.style.scale = `${n ? 0 : Math.max(0, 1 - left / r.time)} 1`
    })
  }

  #add(w: Work) {
    const e = document.createElement('button'), img = new Image(), count = document.createElement('b'), time = document.createElement('span'), line = document.createElement('i')
    img.alt = ''
    img.src = this.#art[RECIPES[w.recipe]!.item] ?? ''
    e.setAttribute('aria-label', 'やめる')
    e.dataset.name = itemName(RECIPES[w.recipe]!.item)
    e.innerHTML = CROSS
    e.prepend(img, time, count, line)
    press(e, () => this.#stop(w.id))
    this.#home.append(e)
    const o = { e, count, time, line }
    this.#all.set(w.id, o)
    return o
  }
}
