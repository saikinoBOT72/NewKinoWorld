// 指の操作。輪、輪と反対の半分をなぞる、印。印の絵は index.html、始めの置き場所は style.css、動かすのは arrange.ts。
const REACH = .42, RUN_AFTER = .35, EDGE = 14, FINGER = .0055      // 輪の幅のうち、指で動かせる長さ、外まで倒してから走るまでの秒、受けない端の幅、見回す速さ

// free = 印でない所を触った指
interface Look { id: number; x: number; y: number; moved: boolean; free: boolean; fire: boolean }

export class Pad {
  right = 0
  ahead = 0
  #far = 0
  #held = new Map<number, HTMLElement>()      // 指が押している印
  #stick: { id: number; x: number; y: number } | null = null
  #looks: Look[] = []      // 見回せる指。触った順
  #right = false      // 輪が右半分にある
  #ring = document.querySelector<HTMLElement>('#pad .ring')!
  #knob = document.querySelector<HTMLElement>('#pad i')!

  constructor(area: HTMLElement, on: { turn(x: number, y: number): void; jump(): void; crouch(): void; reload(): void; wide(): void; aim(): void; use(): void; fire(): void }) {
    area.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') this.#down(e) })
    // 印は、押したまま滑らせても見回せる。別の指で画面をなぞれば、そちらで見回す
    for (const name of ['jump', 'crouch', 'reload', 'wide', 'aim', 'use', 'fire'] as const) {
      const button = document.querySelector<HTMLElement>(`#pad .${name}`)!
      button.addEventListener('pointerdown', e => {
        on[name]()
        this.#held.set(e.pointerId, button)
        button.classList.add('down')
        this.#startLook(e, false, name === 'fire')
      })
    }
    addEventListener('pointermove', e => {
      const s = this.#stick, l = this.#looks.find(l => l.id === e.pointerId), reach = REACH * this.#ring.offsetWidth
      if (s?.id === e.pointerId) {
        const x = (e.clientX - s.x) / reach, y = (e.clientY - s.y) / reach, size = Math.hypot(x, y), far = Math.max(1, size)
        this.right = size < .12 ? 0 : x / far
        this.ahead = size < .12 ? 0 : -y / far
        this.#knob.style.translate = `${x / far * reach}px ${y / far * reach}px`
      } else if (l) {
        // ブラウザは、触ってから少し動くまで知らせず、その分を最初の1回にまとめて送る。捨てないと、動き始めに視点が跳ぶ
        if (l.moved && l === this.#leader) on.turn((e.clientX - l.x) * FINGER, (e.clientY - l.y) * FINGER)
        l.moved = true
        l.x = e.clientX
        l.y = e.clientY
      }
    })
    const lift = (e: PointerEvent) => {
      if (this.#stick?.id === e.pointerId) this.#dropStick()
      this.#looks = this.#looks.filter(l => l.id !== e.pointerId)
      this.#held.get(e.pointerId)?.classList.remove('down')
      this.#held.delete(e.pointerId)
    }
    addEventListener('pointerup', lift)
    addEventListener('pointercancel', lift)
  }

  // 押し続けているか
  holds(name: 'fire' | 'jump') { return [...this.#held.values()].some(b => b.classList.contains(name)) }

  // 外まで倒し続けると走る
  running(dt: number) {
    this.#far = Math.hypot(this.right, this.ahead) > .97 ? this.#far + dt : 0
    const run = this.#far > RUN_AFTER
    this.#ring.classList.toggle('on', run)
    return run
  }

  clear() {
    this.#dropStick()
    for (const b of this.#held.values()) b.classList.remove('down')
    this.#held.clear()
    this.#looks = []
  }
  #dropStick() {
    this.#stick = null
    this.right = this.ahead = 0
    this.#ring.style.translate = this.#knob.style.translate = ''
  }

  // 視点を動かす指は1本だけ。画面をなぞる指、撃つ指、ほかの印の指の順
  get #leader() { return this.#looks.find(l => l.free) ?? this.#looks.find(l => l.fire) ?? this.#looks[0] }
  #startLook(e: PointerEvent, free: boolean, fire = false) { this.#looks = [...this.#looks.filter(l => l.id !== e.pointerId), { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, free, fire }] }
  #down(e: PointerEvent) {
    if (e.clientX < EDGE || e.clientX > innerWidth - EDGE) return
    const r = this.#ring.getBoundingClientRect()
    if (!this.#stick) this.#right = r.x + r.width / 2 > innerWidth / 2
    if (e.clientX > innerWidth / 2 !== this.#right) return this.#startLook(e, true)
    if (this.#stick) return
    // 輪は、押した所へ来る
    this.#ring.style.translate = `${e.clientX - r.x - r.width / 2}px ${e.clientY - r.y - r.height / 2}px`
    this.#stick = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
}
