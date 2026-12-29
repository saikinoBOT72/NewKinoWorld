// 指の操作。左下の輪、右半分をなぞる、右の印。印の絵と置き場所は index.html。
const REACH = 54, RUN_AFTER = .35, EDGE = 14, FINGER = .0055      // 輪の半径 (px)、外まで倒してから走るまでの秒、受けない端の幅、見回す速さ

export class Pad {
  right = 0
  ahead = 0
  #far = 0
  #trigger = -1      // 撃つ印を押している指
  #stick: { id: number; x: number; y: number } | null = null
  #look: { id: number; x: number; y: number } | null = null
  #ring = document.querySelector<HTMLElement>('#pad .ring')!
  #knob = document.querySelector<HTMLElement>('#pad i')!

  constructor(area: HTMLElement, on: { turn(x: number, y: number): void; jump(): void; crouch(): void; reload(): void; aim(): void; fire(): void }) {
    area.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') this.#down(e) })
    // 印は、押したまま滑らせても見回せる
    for (const name of ['jump', 'crouch', 'reload', 'aim', 'fire'] as const)
      document.querySelector<HTMLElement>(`#pad .${name}`)!.addEventListener('pointerdown', e => {
        on[name]()
        if (name === 'fire') { this.#trigger = e.pointerId; this.#look = null }      // 狙いは、撃つ指を優先する
        this.#startLook(e)
      })
    addEventListener('pointermove', e => {
      const s = this.#stick, l = this.#look
      if (s?.id === e.pointerId) {
        const x = (e.clientX - s.x) / REACH, y = (e.clientY - s.y) / REACH, size = Math.hypot(x, y), far = Math.max(1, size)
        this.right = size < .12 ? 0 : x / far
        this.ahead = size < .12 ? 0 : -y / far
        this.#knob.style.translate = `${x / far * REACH}px ${y / far * REACH}px`
      } else if (l?.id === e.pointerId) {
        on.turn((e.clientX - l.x) * FINGER, (e.clientY - l.y) * FINGER)
        l.x = e.clientX
        l.y = e.clientY
      }
    })
    const lift = (e: PointerEvent) => {
      if (this.#stick?.id === e.pointerId) this.#dropStick()
      if (this.#look?.id === e.pointerId) this.#look = null
      if (this.#trigger === e.pointerId) this.#trigger = -1
    }
    addEventListener('pointerup', lift)
    addEventListener('pointercancel', lift)
    // iPhoneの虫めがねを出さない
    for (const el of [area, document.querySelector<HTMLElement>('#pad')!]) el.addEventListener('touchstart', e => e.preventDefault(), { passive: false })
  }

  get firing() { return this.#trigger >= 0 }

  // 外まで倒し続けると走る
  running(dt: number) {
    this.#far = Math.hypot(this.right, this.ahead) > .97 ? this.#far + dt : 0
    const run = this.#far > RUN_AFTER
    this.#ring.classList.toggle('on', run)
    return run
  }

  clear() {
    this.#dropStick()
    this.#trigger = -1
  }
  #dropStick() {
    this.#stick = null
    this.right = this.ahead = 0
    this.#ring.style.translate = this.#knob.style.translate = ''
  }

  #startLook(e: PointerEvent) { this.#look ??= { id: e.pointerId, x: e.clientX, y: e.clientY } }
  #down(e: PointerEvent) {
    if (e.clientX < EDGE || e.clientX > innerWidth - EDGE) return
    if (e.clientX > innerWidth / 2) return this.#startLook(e)
    if (this.#stick) return
    // 輪は、押した所へ来る
    const r = this.#ring.getBoundingClientRect()
    this.#ring.style.translate = `${e.clientX - r.x - r.width / 2}px ${e.clientY - r.y - r.height / 2}px`
    this.#stick = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
}
