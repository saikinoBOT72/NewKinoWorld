// 倒れたあとの地図。線は lines.ts。倒れた所、浜、自分の寝袋を印で出す。起きる所を選び、起きる印を押す。寝袋の待ちは秒で出す。
import { FIRST, type Station } from '#shared/station.ts'
import type { Store } from '#shared/store.ts'
import type { Paint } from './lines.ts'
import { press } from './menu.ts'
import { actionOf, settings } from './settings.ts'

const LEAST = 420, EDGE = 1.35      // 映す広さの下限 (m)、印のまわりの余り
const BEACH = '<svg viewBox="0 0 24 24"><path d="M2 14q2.500-3 5 0t5 0 5 0 5 0M2 19.500q2.500-3 5 0t5 0 5 0 5 0M12 9a4 4 0 0 1 8 0M16 1.500v1.500M10 9h-1.500M23 9h-.5M11 4l1 1M21 4l-1 1"/></svg>'
export const BED = '<svg viewBox="0 0 24 24"><path d="M2 5v14M2 16h20v3M22 16v-3q0-3-3-3h-9v6M6 9.500a1.800 1.800 0 1 0 .1 0"/></svg>'
const HERE = '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>'

interface Spot { x: number; z: number }
interface Bed { id: number; ready: number }

export class Chart {
  chosen = 0      // 起きる所。寝袋の番号で、0なら浜
  rose = 0        // 最後に起きると決めた所
  #box = document.getElementById('chart')!
  #canvas = this.#box.querySelector('canvas')!
  #marks = this.#box.querySelector<HTMLElement>('.marks')!
  #paint: Paint
  #place: { stores: Store[] }
  #beach: Spot
  #body: Spot = { x: 0, z: 0 }
  #buttons = new Map<number, HTMLButtonElement>()
  #drawn = ''

  // beach = 目覚める浜、wake = そこで起きる
  constructor(paint: Paint, place: { stores: Store[] }, beach: Spot, wake: (id: number) => void) {
    const rise = () => wake(this.rose = this.chosen)
    this.#paint = paint
    this.#place = place
    this.#beach = beach
    press(this.#box.querySelector<HTMLElement>('.rise')!, rise)
    addEventListener('keydown', e => {
      if (document.body.dataset.scene !== 'map' || e.repeat || e.code !== 'Enter' && !['use', 'jump'].includes(actionOf(settings, e.code) ?? '')) return
      e.preventDefault()
      rise()
    })
  }

  // 倒れた。すぐ起きられる、いちばん近い寝袋を選んでおく
  open(body: Spot, beds: Bed[], now: number) {
    this.#body = { x: body.x, z: body.z }
    const far = (b: Bed) => { const s = this.#at(b.id); return s ? Math.hypot(s.x - body.x, s.z - body.z) : Infinity }
    this.chosen = beds.filter(b => b.ready <= now && far(b) < Infinity).sort((a, b) => far(a) - far(b))[0]?.id ?? 0
    this.#drawn = ''
  }

  update(beds: Bed[], now: number) {
    const all = beds.filter(b => this.#at(b.id)), { clientWidth: w, clientHeight: h } = this.#box
    if (this.chosen && !all.some(b => b.id === this.chosen)) this.chosen = 0
    const key = `${w} ${h} ${all.map(b => b.id).join()}`
    if (key !== this.#drawn && w) { this.#drawn = key; this.#draw(all, w, h) }
    for (const [id, b] of this.#buttons) {
      const left = Math.ceil(((all.find(o => o.id === id)?.ready ?? 0) - now) / 1000), text = left > 0 ? String(left) : ''
      b.disabled = left > 0
      if (b.disabled && this.chosen === id) this.chosen = 0
      if (b.lastElementChild!.textContent !== text) b.lastElementChild!.textContent = text
    }
    for (const [id, b] of this.#buttons) b.setAttribute('aria-pressed', String(id === this.chosen))
  }

  #at(id: number) { return id < FIRST ? undefined : this.#place.stores.find(s => s.id === id) as Station | undefined }

  #draw(beds: Bed[], w: number, h: number) {
    const spots = [{ id: 0, ...this.#beach }, ...beds.map(({ id }) => { const { x, z } = this.#at(id)!; return { id, x, z } })], all = [...spots, this.#body]
    const range = (k: 'x' | 'z') => { const v = all.map(s => s[k]), low = Math.min(...v), high = Math.max(...v); return { mid: (low + high) / 2, wide: Math.max(LEAST, (high - low) * EDGE) } }
    const x = range('x'), z = range('z'), view = { x: x.mid, z: z.mid, scale: Math.min(w / x.wide, h / z.wide) }
    this.#paint(this.#canvas, view, w, h)
    const size = parseFloat(getComputedStyle(this.#marks).fontSize) * 3 + 4, spot = (s: Spot) => ({ x: w / 2 + (s.x - view.x) * view.scale, y: h / 2 + (s.z - view.z) * view.scale })
    const to = apart(spots.map(spot), size, w, h, this.#box.querySelector<HTMLElement>('.rise')!)
    this.#buttons.clear()
    this.#marks.replaceChildren()
    const here = document.createElement('i'), dead = spot(this.#body)
    here.innerHTML = HERE
    Object.assign(here.style, { left: `${dead.x}px`, top: `${dead.y}px` })
    this.#marks.append(here)
    spots.forEach(({ id }, n) => {
      const b = document.createElement('button')
      b.innerHTML = `${id ? BED : BEACH}<b></b>`
      b.setAttribute('aria-label', id ? '寝袋' : '浜')
      Object.assign(b.style, { left: `${to[n]!.x}px`, top: `${to[n]!.y}px` })
      press(b, () => { if (!b.disabled) this.chosen = id })
      this.#marks.append(b)
      this.#buttons.set(id, b)
    })
  }
}

// 印が重ならないように離し、板の中に収める。起きる印の所も空ける
function apart(at: { x: number; y: number }[], size: number, w: number, h: number, rise: HTMLElement) {
  const all = at.map(p => ({ ...p })), half = size / 2, inside = () => { for (const p of all) {
    p.x = Math.max(half, Math.min(w - half, p.x))
    p.y = Math.max(half, Math.min(h - half, p.y))
    if (p.x > rise.offsetLeft - half && p.y > rise.offsetTop - half) p.x = rise.offsetLeft - half
  } }
  inside()
  for (let n = 0; n < 60; n++) {
    let moved = false
    all.forEach((a, i) => all.slice(i + 1).forEach((b, k) => {
      const dx = b.x - a.x, dy = b.y - a.y, x = size - Math.abs(dx), y = size - Math.abs(dy), side = dx < 0 || !dx && k % 2 ? -1 : 1
      if (x <= .5 || y <= .5) return
      if (x < y) { a.x -= side * x / 2; b.x += side * x / 2 } else { const s = dy < 0 ? -1 : 1; a.y -= s * y / 2; b.y += s * y / 2 }
      moved = true
    }))
    inside()
    if (!moved) break
  }
  return all
}
