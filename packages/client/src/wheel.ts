// 建てる部品を選ぶ、丸いメニュー。PCは右クリックを押している間、マウスを向けた方。スマホは押した所。
import { PIECES } from '#shared/piece.ts'

const INNER = 43, MIDDLE = 71, ICON = 31, STEP = Math.PI * 2 / PIECES.length      // 半径100の円の中での、内側の縁、絵の真ん中、絵の大きさ
const FULL = .16, LEAST = .05      // マウスを向けた長さの上限と、選び直す長さ (見回す角度で、ラジアン)
type Solid = [number, number, number, number, number, number, number?]

// 絵。箱を奥から順に重ねる。[西、下、北、東、上、南、北の端を持ち上げる高さ]
const ART: Record<string, Solid[]> = {
  base: [[-2.6, 0, -2.6, -1.8, 1.6, -1.8], [1.8, 0, -2.6, 2.6, 1.6, -1.8], [-2.6, 0, 1.8, -1.8, 1.6, 2.6], [1.8, 0, 1.8, 2.6, 1.6, 2.6], [-2.6, 1.6, -2.6, 2.6, 2.8, 2.6]],
  wall: [[-3, 0, -.5, -2.2, 6, .5], ...[.3, 1.7, 3.1, 4.500].map((y): Solid => [-2.2, y, -.2, 2.2, y + 1.3, .2]), [2.2, 0, -.5, 3, 6, .5]],
  doorway: [[-3, 0, -.5, -1.8, 4.8, .5], [1.8, 0, -.5, 3, 4.8, .5], [-3, 4.8, -.5, 3, 6, .5]],
  window: [[-3, 0, -.5, 3, 2, .5], [-3, 2, -.5, -1.4, 4.4, .5], [1.4, 2, -.5, 3, 4.4, .5], [-3, 4.4, -.5, 3, 6, .5]],
  floor: [-2.6, -1.3, 0, 1.3].map(z => [-2.6, 0, z, 2.6, .5, z + 1.3]),
  stairs: [4, 3, 2, 1, 0].map(n => [-1.6, 0, 1.6 - n * 1.05, 1.6, (n + 1) * 1.05, 2.65 - n * 1.05]),
  roof: [-2.6, -.87, .86].map(x => [x, 0, -2.6, x + 1.73, .5, 2.6, 3]),
}
const flat = (x: number, y: number, z: number) => [(x - z) * .8, (x + z) * .36 - y * .95] as const
// 見える3つの面。上、東、南
const faces = ([a, b, c, d, e, f, up = 0]: Solid) => [
  [flat(a, e + up, c), flat(d, e + up, c), flat(d, e, f), flat(a, e, f)],
  [flat(d, b + up, c), flat(d, e + up, c), flat(d, e, f), flat(d, b, f)],
  [flat(a, b, f), flat(d, b, f), flat(d, e, f), flat(a, e, f)],
]
function draw(solids: Solid[], [cx, cy]: number[]) {
  const all = solids.map(faces), dots = all.flat(2), xs = dots.map(d => d[0]), ys = dots.map(d => d[1])
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2, k = ICON / Math.max(Math.max(...xs) - x, Math.max(...ys) - y) / 2
  return all.map(f => `<path class="art" d="${f.map(p => `M${p.map(([u, v]) => `${(cx! + (u - x) * k).toFixed(1)} ${(cy! + (v - y) * k).toFixed(1)}`).join('L')}Z`).join('')}"/>`).join('')
}
const spot = (r: number, n: number) => [Math.sin(n * STEP) * r, -Math.cos(n * STEP) * r]      // 真上から右回り
const arc = (r: number, from: number, to: number, back = false) => `${spot(r, back ? to : from).join(' ')}A${r} ${r} 0 0 ${+!back} ${spot(r, back ? from : to).join(' ')}`

export class Wheel {
  open = false
  #x = 0      // マウスを向けた方
  #y = 0
  #box = document.querySelector<HTMLElement>('#wheel')!
  #parts: Element[]
  #cost: Element
  #have: Element
  #had = ''
  #pick: (kind: number) => void

  // wood = 木の絵、pick = 選んだ、shut = 指で閉じた
  constructor(wood: string, on: { pick(kind: number): void; shut(): void }) {
    this.#pick = on.pick
    this.#box.querySelector('svg')!.innerHTML = PIECES.map((p, n) => `<g><path d="M${arc(100, n - .5, n + .5)}L${arc(INNER, n - .5, n + .5, true)}Z"/><path class="edge" d="M${arc(98, n - .5, n + .5)}"/>${draw(ART[p.id]!, spot(MIDDLE, n))}</g>`).join('')
      + `<circle r="${INNER - 2}"/><image href="${wood}" x="-15" y="-34" width="30" height="30"/><text y="15"></text><text class="have" y="28"></text>`
    this.#parts = [...this.#box.querySelectorAll('g')]
    ;[this.#cost, this.#have] = this.#box.querySelectorAll('text') as unknown as [Element, Element]
    let held = -1
    this.#box.addEventListener('pointerdown', e => { held = e.pointerId; const n = this.#under(e); if (n >= 0) on.pick(n) })
    this.#box.addEventListener('pointerup', e => { if (e.pointerId === held) on.shut(); held = -1 })
  }
  // 指の下の部品。外と真ん中は-1
  #under({ clientX, clientY }: PointerEvent) {
    const r = this.#box.querySelector('svg')!.getBoundingClientRect(), x = clientX - r.x - r.width / 2, y = clientY - r.y - r.height / 2, far = Math.hypot(x, y) / r.width * 200
    return far < INNER || far > 100 ? -1 : sector(x, y)
  }

  show(open: boolean, kind: number, have: number) {
    if (open !== this.open) {
      this.open = open
      this.#x = this.#y = 0
      document.body.toggleAttribute('data-wheel', open)
    }
    const now = `${kind} ${have}`
    if (!open || now === this.#had) return
    this.#had = now
    const { wood } = PIECES[kind]!
    this.#parts.forEach((p, n) => p.classList.toggle('on', n === kind))
    this.#cost.textContent = String(wood)
    this.#cost.classList.toggle('no', have < wood)
    this.#have.textContent = String(have)
  }

  // 見回す動きを、開いている間だけもらう
  steer(x: number, y: number): boolean {
    if (!this.open) return false
    const far = Math.hypot(this.#x += x, this.#y += y), k = Math.min(1, FULL / far)
    this.#x *= k
    this.#y *= k
    if (far > LEAST) this.#pick(sector(this.#x, this.#y))
    return true
  }
}
const sector = (x: number, y: number) => (Math.round(Math.atan2(x, -y) / STEP) + PIECES.length) % PIECES.length
