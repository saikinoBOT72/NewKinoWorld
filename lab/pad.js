// 仮の操作の受け口。指 (左下の輪、右半分をなぞる、跳ぶ、しゃがむ) と、キーとマウスを同じ値にする。
const ICON = { jump: 'M12 19V4M5 11l7-7 7 7M5 22h14', duck: 'M12 5v15M5 13l7 7 7-7M5 2h14' }
const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }
const REACH = 54, RUN_AFTER = .35, EDGE = 14      // 輪の半径、外まで倒してから走るまでの秒、受けない端の幅

export class Pad {
  move = [0, 0]; turn = [0, 0]; run = false; duck = false; jump = false; on = false
  #stick = null; #look = null; #far = 0; #keys = new Set()

  // view = 島を描く所、box = 指の印を入れる所
  constructor(view, box) {
    this.view = view
    this.box = box
    box.innerHTML = '<div class="ring"><i></i></div>' + ['duck', 'jump'].map(n => `<button class="${n}" aria-label="${n}"><svg viewBox="0 0 24 24"><path d="${ICON[n]}"/></svg></button>`).join('')
    this.ring = box.querySelector('.ring')
    this.knob = box.querySelector('i')
    view.addEventListener('pointerdown', e => this.#down(e))
    addEventListener('pointermove', e => this.#drag(e))
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => this.#up(e))
    // iPhoneの虫めがねと、右クリックのメニューを出さない
    for (const el of [view, box]) {
      el.addEventListener('touchstart', e => { if (this.on) e.preventDefault() }, { passive: false })
      el.addEventListener('contextmenu', e => e.preventDefault())
    }
    // 押したまま滑らせても見回せる
    box.querySelector('.jump').addEventListener('pointerdown', e => { this.jump = true; this.#startLook(e) })
    box.querySelector('.duck').addEventListener('pointerdown', e => { this.#setDuck(!this.duck); this.#startLook(e) })
    addEventListener('keydown', e => {
      if (!this.on || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code in KEYS || e.code === 'Space') e.preventDefault()
      if (e.repeat) return
      this.#keys.add(e.code)
      if (e.code === 'Space') this.jump = true
      if (e.code === 'KeyC') this.#setDuck(!this.duck)
    })
    addEventListener('keyup', e => this.#keys.delete(e.code))
    addEventListener('blur', () => this.#clear())
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.#clear() })
  }

  set(on) {
    this.on = on
    this.box.hidden = !on
    document.body.classList.toggle('walk', on)
    this.#clear()
    this.#setDuck(false)
    if (!on && document.pointerLockElement) document.exitPointerLock()
  }

  // 1コマに1回。輪とキーから、進む向きと走るかを決める
  read(dt) {
    let [x, y] = this.#stick ? this.#stick.dir : [0, 0]
    for (const k of this.#keys) if (KEYS[k]) { x += KEYS[k][0]; y += KEYS[k][1] }
    const size = Math.hypot(x, y)
    if (size > 1) { x /= size; y /= size }
    this.move = [x, y]
    this.#far = this.#stick && Math.hypot(...this.#stick.dir) > .97 ? this.#far + dt : 0
    this.run = this.#far > RUN_AFTER || this.#keys.has('ShiftLeft') || this.#keys.has('ShiftRight')
    this.ring.classList.toggle('run', this.#far > RUN_AFTER)
    const out = { move: this.move, run: this.run, duck: this.duck, jump: this.jump, turn: this.turn }
    this.jump = false
    this.turn = [0, 0]
    return out
  }

  #setDuck(on) { this.duck = on; this.box.querySelector('.duck').classList.toggle('on', on) }
  #clear() {
    this.#stick = this.#look = null
    this.#keys.clear()
    this.turn = [0, 0]
    this.jump = false
    this.ring.style.translate = this.knob.style.translate = ''
  }
  #startLook(e) { this.#look ??= { id: e.pointerId, x: e.clientX, y: e.clientY, k: e.pointerType === 'mouse' ? .0022 : .0055 } }
  #down(e) {
    if (!this.on) return
    if (e.pointerType === 'mouse') {
      // 固定できない所では、押したまま動かして見回す
      try { this.view.requestPointerLock()?.catch?.(() => {}) } catch { /* 固定できない */ }
      return this.#startLook(e)
    }
    if (e.clientX < EDGE || e.clientX > innerWidth - EDGE) return
    if (e.clientX > innerWidth / 2) return this.#startLook(e)
    if (this.#stick) return
    // 輪は、押した所へ来る
    const r = this.ring.getBoundingClientRect()
    this.ring.style.translate = `${e.clientX - r.x - r.width / 2}px ${e.clientY - r.y - r.height / 2}px`
    this.#stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dir: [0, 0] }
  }
  #drag(e) {
    if (!this.on) return
    if (document.pointerLockElement) { this.turn[0] += e.movementX * .0022; this.turn[1] += e.movementY * .0022; return }
    const s = this.#stick, l = this.#look
    if (s?.id === e.pointerId) {
      const x = (e.clientX - s.x) / REACH, y = (e.clientY - s.y) / REACH, far = Math.max(1, Math.hypot(x, y)), size = Math.min(1, Math.hypot(x, y))
      s.dir = size < .12 ? [0, 0] : [x / far, y / far]
      this.knob.style.translate = `${x / far * REACH}px ${y / far * REACH}px`
    } else if (l?.id === e.pointerId) {
      this.turn[0] += (e.clientX - l.x) * l.k
      this.turn[1] += (e.clientY - l.y) * l.k
      l.x = e.clientX; l.y = e.clientY
    }
  }
  #up(e) {
    if (this.#stick?.id === e.pointerId) { this.#stick = null; this.ring.style.translate = this.knob.style.translate = '' }
    if (this.#look?.id === e.pointerId) this.#look = null
  }
}
