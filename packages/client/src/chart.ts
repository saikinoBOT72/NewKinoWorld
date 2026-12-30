// 倒れたあとの地図。海岸と高さを白い線で描き、倒れた所、浜、自分の寝袋を印で出す。起きる所を選び、起きる印を押す。寝袋の待ちは秒で出す。
import { FIRST, type Station } from '#shared/station.ts'
import type { Land } from '#shared/land.ts'
import type { Place } from '#shared/move.ts'
import type { Store } from '#shared/store.ts'
import type { Thing } from '#shared/settle.ts'
import { press } from './menu.ts'
import { actionOf, settings } from './settings.ts'

const CELL = 5, STEP = 12, LEAST = 420, EDGE = 1.35      // 線を調べる細かさ (画素)、高さの線の間かく、映す広さの下限 (m)、印のまわりの余り
const ROAD = 3, HOUSE = 6      // 道の地面の種類、建物の印の下限 (画素)
const BEACH = '<svg viewBox="0 0 24 24"><path d="M2 14q2.500-3 5 0t5 0 5 0 5 0M2 19.500q2.500-3 5 0t5 0 5 0 5 0M12 9a4 4 0 0 1 8 0M16 1.500v1.500M10 9h-1.500M23 9h-.5M11 4l1 1M21 4l-1 1"/></svg>'
const BED = '<svg viewBox="0 0 24 24"><path d="M2 5v14M2 16h20v3M22 16v-3q0-3-3-3h-9v6M6 9.500a1.800 1.800 0 1 0 .1 0"/></svg>'
const HERE = '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>'

interface Spot { x: number; z: number }
interface Bed { id: number; ready: number }
interface View { x: number; z: number; scale: number }      // 真ん中の場所と、1mの画素

export class Chart {
  chosen = 0      // 起きる所。寝袋の番号で、0なら浜
  rose = 0        // 最後に起きると決めた所
  #box = document.getElementById('chart')!
  #canvas = this.#box.querySelector('canvas')!
  #marks = this.#box.querySelector<HTMLElement>('.marks')!
  #land: Land
  #place: Place & { stores: Store[]; things: Thing[] }
  #beach: Spot
  #body: Spot = { x: 0, z: 0 }
  #buttons = new Map<number, HTMLButtonElement>()
  #drawn = ''

  // beach = 目覚める浜、wake = そこで起きる
  constructor(land: Land, place: Place & { stores: Store[]; things: Thing[] }, beach: Spot, wake: (id: number) => void) {
    const rise = () => wake(this.rose = this.chosen)
    this.#land = land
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
    this.#paint(view, w, h)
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

  // 線の地図。海岸は太く、12mごとの高さは薄く
  #paint({ x, z, scale }: View, w: number, h: number) {
    const c = this.#canvas, g = c.getContext('2d')!, dense = Math.min(2, devicePixelRatio), land = this.#land
    c.width = w * dense
    c.height = h * dense
    g.scale(dense, dense)
    const wx = (px: number) => x + (px - w / 2) / scale, wz = (py: number) => z + (py - h / 2) / scale, px = (v: number) => w / 2 + (v - x) * scale, py = (v: number) => h / 2 + (v - z) * scale
    const across = Math.ceil(w / CELL) + 1, down = Math.ceil(h / CELL) + 1, high = Float32Array.from({ length: across * down }, (_, k) => { const a = wx(k % across * CELL), b = wz(Math.floor(k / across) * CELL); return Math.max(Math.abs(a), Math.abs(b)) < land.half ? land.height(a, b) : -9 })
    const coast = new Path2D(), hills = new Path2D()
    for (let j = 0; j < down - 1; j++) for (let i = 0; i < across - 1; i++) {
      const k = j * across + i, v = [high[k]!, high[k + 1]!, high[k + across + 1]!, high[k + across]!], low = Math.min(...v), top = Math.max(...v)
      for (let level = Math.max(0, Math.ceil(low / STEP) * STEP); level < top; level += STEP) if (level > low || !level && low < 0) cut(level ? hills : coast, v, level, i * CELL, j * CELL)
    }
    // 道
    const first = (v: number) => Math.max(0, Math.floor((v + land.half) / land.step)), last = (v: number) => Math.min(land.points - 1, Math.ceil((v + land.half) / land.step)), dot = Math.max(1.200, land.step * scale)
    g.fillStyle = '#ffffff73'
    for (let j = first(wz(0)); j <= last(wz(h)); j++) for (let i = first(wx(0)); i <= last(wx(w)); i++) if (land.kind[j * land.points + i] === ROAD) g.fillRect(px(i * land.step - land.half) - dot / 2, py(j * land.step - land.half) - dot / 2, dot, dot)
    g.strokeStyle = '#ffffff5c'
    g.lineWidth = 1
    g.stroke(hills)
    g.strokeStyle = '#fff'
    g.lineWidth = 2
    g.stroke(coast)
    g.lineWidth = 1.500
    for (const { model, boxes } of this.#place.things) {
      if (model !== 'building_store') continue
      const [l, t] = [0, 2].map(n => Math.min(...boxes.map(b => b.low[n]!))), [r, b] = [0, 2].map(n => Math.max(...boxes.map(b => b.high[n]!))), wide = Math.max(HOUSE, (r! - l!) * scale), deep = Math.max(HOUSE, (b! - t!) * scale)
      g.strokeRect(px((l! + r!) / 2) - wide / 2, py((t! + b!) / 2) - deep / 2, wide, deep)
    }
  }
}

// 四角の角の高さ (左上から右回り) から、level の線を1〜2本引く
function cut(path: Path2D, v: number[], level: number, x: number, y: number) {
  const ends: number[][] = [], corner = [[0, 0], [1, 0], [1, 1], [0, 1]]
  for (let n = 0; n < 4; n++) {
    const a = v[n]!, b = v[(n + 1) % 4]!, p = corner[n]!, q = corner[(n + 1) % 4]!
    if (a < level === b < level) continue
    const t = (level - a) / (b - a)
    ends.push([x + (p[0]! + (q[0]! - p[0]!) * t) * CELL, y + (p[1]! + (q[1]! - p[1]!) * t) * CELL])
  }
  for (let n = 0; n + 1 < ends.length; n += 2) { path.moveTo(ends[n]![0]!, ends[n]![1]!); path.lineTo(ends[n + 1]![0]!, ends[n + 1]![1]!) }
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
