// 看板に絵をかく画面。左に板、右に3つの色と、消す、全部消す。線を引き終えるたびに送る。
import { COLORS, HIGH, INK, WIDE, stroke } from '#shared/ink.ts'
import { press } from './menu.ts'
import { bake } from './signs.ts'

const FINE = 6, PEN = 1.25, RUB = 3      // 1升の画素、ペンと消す線の太さの半分 (升)
const PENS = '<svg viewBox="0 0 24 24"><path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4"/></svg>'
const RUBBER = '<svg viewBox="0 0 24 24"><path d="M3 15L13 5l7 7-8 8H8zM8 10l7 7M12 20h9"/></svg>'
const WIPE = '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/></svg>'

export class Sketch {
  id = 0      // 開けている看板
  #box = document.getElementById('sketch')!
  #canvas = this.#box.querySelector('canvas')!
  #ink = new Uint8Array(INK)
  #grid: [number, number] = [WIDE, HIGH]      // 絵の升の数
  #color = 1
  #from: { id: number; x: number; y: number } | null = null      // 引いている指と、線の先
  #late = false      // 次のコマで描き直す

  constructor(send: (id: number, ink: Uint8Array) => void) {
    const c = this.#canvas, tools = this.#box.querySelector('.tools')!, done = () => send(this.id, this.#ink.slice())
    const add = (name: string, inside: string, run: () => void) => {
      const b = document.createElement('button')
      b.innerHTML = inside
      b.setAttribute('aria-label', name)
      press(b, run)
      tools.append(b)
      return b
    }
    const pens = [...COLORS.map((rgb, n) => { const b = add(['炭', '赤', '青'][n]!, PENS, () => pick(n + 1)); b.style.setProperty('--ink', `rgb(${rgb})`); return b }), add('消す', RUBBER, () => pick(0))]
    const pick = (color: number) => { this.#color = color; pens.forEach((b, n) => b.setAttribute('aria-pressed', String((n + 1) % pens.length === color))) }
    pick(1)
    add('全部消す', WIPE, () => { this.#ink.fill(0); this.#show(); done() }).className = 'wipe'

    const line = (e: PointerEvent) => {
      const r = c.getBoundingClientRect(), to = { id: e.pointerId, x: (e.clientX - r.left) / r.width * this.#grid[0], y: (e.clientY - r.top) / r.height * this.#grid[1] }
      stroke(this.#ink, this.#from ?? to, to, this.#color ? PEN : RUB, this.#color, ...this.#grid)
      this.#from = to
    }
    c.addEventListener('pointerdown', e => { if (e.button || this.#from) return; c.setPointerCapture(e.pointerId); line(e); this.#show() })
    c.addEventListener('pointermove', e => {
      if (e.pointerId !== this.#from?.id) return
      const all = e.getCoalescedEvents?.() ?? []
      for (const p of all.length ? all : [e]) line(p)
      this.#show()
    })
    for (const name of ['pointerup', 'pointercancel'] as const) c.addEventListener(name, e => { if (e.pointerId === this.#from?.id) { this.#from = null; done() } })
  }

  open(id: number, grid: [number, number], ink?: Uint8Array) {
    this.id = id
    this.#grid = grid
    this.#canvas.width = grid[0] * FINE
    this.#canvas.height = grid[1] * FINE
    this.#box.style.setProperty('--shape', `${grid[0] / grid[1]}`)
    this.#ink = ink?.slice() ?? new Uint8Array(INK)
    this.#from = null
    this.#show()
  }

  #show() {
    if (this.#late) return
    this.#late = true
    requestAnimationFrame(() => { this.#late = false; this.#canvas.getContext('2d')!.putImageData(new ImageData(bake(this.#ink, FINE, this.#grid), this.#grid[0] * FINE), 0, 0) })
  }
}
