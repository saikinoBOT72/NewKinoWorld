// 丸いメニュー。PCは開いている間、マウスを向けた方。スマホは押した所。何を選ぶかは、呼ぶ側が決める。
import type { Face } from './faces.ts'

const INNER = 43, MIDDLE = 71, LIFE = 37      // 半径100の円の中での、内側の縁、絵の真ん中、HPの輪
const FULL = .16, LEAST = .05      // マウスを向けた長さの上限と、選び直す長さ (見回す角度で、ラジアン)
const spot = (r: number, a: number) => [Math.sin(a) * r, -Math.cos(a) * r]      // 真上から右回り
const arc = (r: number, from: number, to: number, back = false) => `${spot(r, back ? to : from).join(' ')}A${r} ${r} 0 0 ${+!back} ${spot(r, back ? from : to).join(' ')}`

// on = 選んでいる番号 (無ければ-1)、off = 今は選べない、cost = 要る数、image = その材料の絵、have = 持つ数、life = HPの割合 (無ければ出さない)
export interface Now { on: number; off?: boolean[]; image?: string; cost?: number; have?: number; life?: number }

export class Wheel {
  open = false
  #x = 0      // マウスを向けた方
  #y = 0
  #box: HTMLElement
  #parts: Element[]
  #image: Element
  #cost: Element
  #have: Element
  #life: Element
  #had = ''
  #step: number
  #from: number
  #pick: (n: number) => void

  // id = 箱の名前、from = 先頭を真上からずらす数、pick = 選んだ、shut = 指で閉じた (n = 放した所の番号。ちがう所なら-1)
  constructor(id: string, faces: Face[], from: number, on: { pick(n: number): void; shut(n: number): void }) {
    const step = this.#step = Math.PI * 2 / faces.length, middle = (n: number) => (n + from) * step
    this.#from = from
    this.#pick = on.pick
    this.#box = document.getElementById(id)!
    this.#box.querySelector('svg')!.innerHTML = faces.map((face, n) => { const a = middle(n) - step / 2, b = a + step; return `<g><path d="M${arc(100, a, b)}L${arc(INNER, a, b, true)}Z"/><path class="edge" d="M${arc(98, a, b)}"/>${face(spot(MIDDLE, middle(n)))}</g>` }).join('')
      + `<circle r="${INNER - 2}"/><circle class="life" r="${LIFE}" pathLength="1" transform="rotate(-90)"/><image x="-15" y="-34" width="30" height="30"/><text y="15"></text><text class="have" y="28"></text>`
    this.#parts = [...this.#box.querySelectorAll('g')]
    this.#image = this.#box.querySelector('image')!
    this.#life = this.#box.querySelector('.life')!
    ;[this.#cost, this.#have] = this.#box.querySelectorAll('text') as unknown as [Element, Element]
    let held = -1, was = -1
    this.#box.addEventListener('pointerdown', e => { held = e.pointerId; was = this.#under(e); if (was >= 0) on.pick(was) })
    this.#box.addEventListener('pointerup', e => { if (e.pointerId === held) on.shut(this.#under(e) === was ? was : -1); held = -1 })
  }
  // 指の下の番号。外と真ん中は-1
  #under({ clientX, clientY }: PointerEvent) {
    const r = this.#box.querySelector('svg')!.getBoundingClientRect(), x = clientX - r.x - r.width / 2, y = clientY - r.y - r.height / 2, far = Math.hypot(x, y) / r.width * 200
    return far < INNER || far > 100 ? -1 : this.#sector(x, y)
  }
  #sector(x: number, y: number) { const all = this.#parts.length; return ((Math.round(Math.atan2(x, -y) / this.#step - this.#from) % all) + all) % all }

  // now が null なら閉じる
  show(now: Now | null) {
    if (!!now !== this.open) {
      this.open = !!now
      this.#x = this.#y = 0
      this.#box.classList.toggle('open', this.open)
      document.body.toggleAttribute('data-wheel', !!document.querySelector('.wheel.open'))
    }
    const text = JSON.stringify(now)
    if (!now || text === this.#had) return
    this.#had = text
    const { on, off = [], image = '', cost = 0, have = 0, life } = now
    this.#parts.forEach((p, n) => { p.classList.toggle('on', n === on); p.classList.toggle('off', !!off[n]) })
    this.#image.setAttribute('href', image)
    this.#image.classList.toggle('none', !cost)
    this.#cost.textContent = cost ? String(cost) : ''
    this.#cost.classList.toggle('no', have < cost)
    this.#have.textContent = cost ? String(have) : ''
    this.#life.setAttribute('stroke-dasharray', `${life ?? 0} 2`)
    this.#life.classList.toggle('none', life === undefined)
  }

  // 見回す動きを、開いている間だけもらう
  steer(x: number, y: number): boolean {
    if (!this.open) return false
    const far = Math.hypot(this.#x += x, this.#y += y), k = Math.min(1, FULL / far)
    this.#x *= k
    this.#y *= k
    if (far > LEAST) this.#pick(this.#sector(this.#x, this.#y))
    return true
  }
}
