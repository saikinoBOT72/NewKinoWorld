// FPSなどの数字。設定で出したときだけ、0.5秒ごとに書きかえる。
import { settings } from './settings.ts'

const EVERY = 500      // 書きかえる間 (ミリ秒)

export class Stats {
  #box = document.querySelector<HTMLElement>('#stats')!
  #from = 0
  #last = 0
  #count = 0
  #worst = 0

  // 1コマ描くたびに呼ぶ。more = くわしく出すときの行
  frame(now: number, on: boolean, more: () => string[]) {
    this.#box.hidden = !on || !settings.stats
    if (this.#box.hidden) { this.#from = 0; return }
    if (this.#from) { this.#count++; this.#worst = Math.max(this.#worst, now - this.#last) } else { this.#from = now; this.#count = this.#worst = 0; this.#box.textContent = '' }
    this.#last = now
    if (now - this.#from < EVERY) return
    const fps = `${Math.round(this.#count * 1000 / (now - this.#from))} FPS`
    this.#box.textContent = settings.stats === 1 ? fps : [`${fps}  最長 ${Math.round(this.#worst)}ms`, ...more()].join('\n')
    this.#from = now
    this.#count = this.#worst = 0
  }
}
