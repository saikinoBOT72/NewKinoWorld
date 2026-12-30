// 生きている間の地図。線は lines.ts。自分と向き、寝袋、自分の印を出す。なぞると動き、ホイールか2本指で寄る。押した所に印が付き、印を押すと消える。
import type { Look } from '#shared/protocol.ts'
import type { Store } from '#shared/store.ts'
import { BED } from './chart.ts'
import type { Paint, View } from './lines.ts'
import { Marks } from './marks.ts'

const WIDE = 700, ALL = 2600, NEAR = 4, WHEEL = .0015      // 始めに映す幅、いちばん引いた幅 (m)、いちばん寄ったときの1mの画素、ホイールの速さ
const STILL = 8, FINGER = 22      // 押したとみなす動き、印を押せる幅の半分 (画素)
const MARK = '<svg viewBox="0 0 24 24"><path d="M12 23q-7-8-7-14a7 7 0 0 1 14 0q0 6-7 14zM12 6.500a2.500 2.500 0 1 0 .1 0"/></svg>'
const ME = '<svg viewBox="0 0 24 24"><path d="M12 2l7.500 19-7.500-5-7.500 5z"/></svg>'

interface Pin { name: 'bed' | 'mark' | 'me'; x: number; z: number }
interface Point { x: number; y: number }

export class Atlas {
  marks = new Marks()
  view: View = { x: 0, z: 0, scale: 0 }
  #box = document.getElementById('atlas')!
  #canvas = this.#box.querySelector('canvas')!
  #pins = this.#box.querySelector<HTMLElement>('.pins')!
  #paint: Paint
  #place: { stores: Store[] }
  #half: number
  #drawn = ''
  #fingers = new Map<number, Point>()
  #from: Point | null = null      // 押し始めた所。動かしたら無い

  // half = 世界の幅の半分 (m)
  constructor(paint: Paint, place: { stores: Store[] }, half: number) {
    this.#paint = paint
    this.#place = place
    this.#half = half
    const box = this.#box, at = (e: MouseEvent) => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    box.addEventListener('pointerdown', e => {
      if (e.button) return
      box.setPointerCapture(e.pointerId)
      this.#from = this.#fingers.size ? null : at(e)
      this.#fingers.set(e.pointerId, at(e))
    })
    box.addEventListener('pointermove', e => {
      if (!this.#fingers.has(e.pointerId)) return
      const p = at(e), was = spread([...this.#fingers.values()])
      if (this.#from && Math.hypot(p.x - this.#from.x, p.y - this.#from.y) < STILL) return
      this.#from = null
      this.#fingers.set(e.pointerId, p)
      const now = spread([...this.#fingers.values()])
      this.#slide(was, now, was.wide && now.wide ? now.wide / was.wide : 1)
    })
    box.addEventListener('pointerup', e => {
      if (!this.#fingers.delete(e.pointerId) || !this.#from) return
      this.#tap(this.#from)
      this.#from = null
    })
    box.addEventListener('pointercancel', e => { this.#fingers.delete(e.pointerId); this.#from = null })
    box.addEventListener('wheel', e => this.#slide(at(e), at(e), Math.exp(-e.deltaY * (e.deltaMode ? 30 : 1) * WHEEL)), { passive: true })
  }

  // 自分を真ん中にして開く。寄り方は前のまま
  open({ x, z }: Look, mode: string) {
    this.marks.from(mode)
    this.#fingers.clear()
    this.#from = null
    Object.assign(this.view, { x, z })
  }

  // 開いている間、毎コマ呼ぶ
  update({ x, z }: Look, yaw: number, beds: { id: number }[]) {
    const { clientWidth: w, clientHeight: h } = this.#box, { view } = this
    if (!w) return
    view.scale ||= Math.min(w, h) / WIDE
    this.#keep()
    const drawn = `${w} ${h} ${view.x} ${view.z} ${view.scale}`
    if (drawn !== this.#drawn) { this.#drawn = drawn; this.#paint(this.#canvas, view, w, h) }
    const pins: Pin[] = [...this.#place.stores.filter(s => beds.some(b => b.id === s.id)).map(s => ({ name: 'bed' as const, x: s.x, z: s.z })), ...this.marks.list.map(([x, z]) => ({ name: 'mark' as const, x, z })), { name: 'me', x, z }]
    while (this.#pins.childElementCount > pins.length) this.#pins.lastElementChild!.remove()
    pins.forEach((p, n) => {
      const e = this.#pins.children[n] as HTMLElement | undefined ?? this.#pins.appendChild(document.createElement('i')), to = this.#to(p)
      if (e.className !== p.name) { e.className = p.name; e.innerHTML = { bed: BED, mark: MARK, me: ME }[p.name] }
      e.style.transform = `translate(${to.x}px, ${to.y}px)${p.name === 'me' ? ` rotate(${-yaw}rad)` : ''}`
    })
  }

  #to({ x, z }: { x: number; z: number }): Point { const { view, view: { scale } } = this; return { x: this.#box.clientWidth / 2 + (x - view.x) * scale, y: this.#box.clientHeight / 2 + (z - view.z) * scale } }
  #world({ x, y }: Point) { const { view, view: { scale } } = this; return { x: view.x + (x - this.#box.clientWidth / 2) / scale, z: view.z + (y - this.#box.clientHeight / 2) / scale } }
  #keep() {
    const { view } = this, room = (v: number) => Math.max(-this.#half, Math.min(this.#half, v))
    view.scale = Math.max(Math.min(this.#box.clientWidth, this.#box.clientHeight) / ALL, Math.min(NEAR, view.scale))
    view.x = room(view.x)
    view.z = room(view.z)
  }
  // was の下にあった所を、more 倍に寄って now の下へ動かす
  #slide(was: Point, now: Point, more: number) {
    const under = this.#world(was)
    this.view.scale *= more
    this.#keep()
    const next = this.#world(now)
    this.view.x += under.x - next.x
    this.view.z += under.z - next.z
  }
  // 近い印があれば消し、無ければ付ける。印の絵は、付けた所の上に出る
  #tap(p: Point) {
    const { list } = this.marks, tall = this.#pins.querySelector<HTMLElement>('.mark')?.offsetHeight ?? 0
    const far = list.map(([x, z]) => { const to = this.#to({ x, z }), dx = Math.abs(to.x - p.x), up = to.y - p.y; return dx < FINGER && up > -FINGER / 2 && up < Math.max(tall, FINGER * 1.500) ? Math.hypot(dx, up - tall / 2) : Infinity }), least = Math.min(...far)
    if (least < Infinity) return this.marks.drop(far.indexOf(least))
    const { x, z } = this.#world(p)
    if (Math.max(Math.abs(x), Math.abs(z)) < this.#half) this.marks.add(x, z)
  }
}

// 指の真ん中と、2本の間の広さ
function spread(all: Point[]) {
  const [a, b] = all
  return b ? { x: (a!.x + b.x) / 2, y: (a!.y + b.y) / 2, wide: Math.hypot(a!.x - b.x, a!.y - b.y) } : { ...a!, wide: 0 }
}
