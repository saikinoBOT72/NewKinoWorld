// 入力。キー、マウス、指を「動作の名前」に直し、1刻みぶんの操作にまとめる。
import { BUTTON, type Input } from '#shared/protocol.ts'

type Action = 'ahead' | 'back' | 'left' | 'right' | 'run' | 'jump' | 'crouch'
const KEYS: Record<string, Action> = { KeyW: 'ahead', KeyS: 'back', KeyA: 'left', KeyD: 'right', ShiftLeft: 'run', Space: 'jump', KeyC: 'crouch' }
const MOUSE = .0022, FINGER = .006, REACH = 50      // 向きの速さ、輪の半径 (px)
const LIMIT = Math.PI / 2 - .01

export class Controls {
  yaw = 0
  pitch = 0
  #held = new Set<Action>()
  #stick: { id: number; x: number; y: number; right: number; ahead: number } | null = null
  #look: { id: number; x: number; y: number } | null = null

  constructor(area: HTMLElement) {
    addEventListener('keydown', e => { const a = KEYS[e.code]; if (a) { this.#held.add(a); e.preventDefault() } })
    addEventListener('keyup', e => { const a = KEYS[e.code]; if (a) this.#held.delete(a) })
    addEventListener('blur', () => this.#held.clear())
    area.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { area.requestPointerLock()?.catch?.(() => {}); return }
      if (e.clientX < innerWidth / 2) this.#stick ??= { id: e.pointerId, x: e.clientX, y: e.clientY, right: 0, ahead: 0 }
      else this.#look ??= { id: e.pointerId, x: e.clientX, y: e.clientY }
    })
    addEventListener('pointermove', e => {
      const s = this.#stick, l = this.#look
      if (e.pointerType === 'mouse') { if (document.pointerLockElement === area) this.#turn(e.movementX * MOUSE, e.movementY * MOUSE) }
      else if (s?.id === e.pointerId) { s.right = (e.clientX - s.x) / REACH; s.ahead = (s.y - e.clientY) / REACH }
      else if (l?.id === e.pointerId) { this.#turn((e.clientX - l.x) * FINGER, (e.clientY - l.y) * FINGER); l.x = e.clientX; l.y = e.clientY }
    })
    const lift = (e: PointerEvent) => {
      if (this.#stick?.id === e.pointerId) this.#stick = null
      if (this.#look?.id === e.pointerId) this.#look = null
    }
    addEventListener('pointerup', lift)
    addEventListener('pointercancel', lift)
  }

  #turn(x: number, y: number) {
    this.yaw -= x
    this.pitch = Math.max(-LIMIT, Math.min(LIMIT, this.pitch - y))
  }

  read(): Input {
    const on = (a: Action) => this.#held.has(a) ? 1 : 0
    let right = on('right') - on('left'), ahead = on('ahead') - on('back'), run = on('run')
    if (this.#stick) {
      const far = Math.hypot(this.#stick.right, this.#stick.ahead)
      right = this.#stick.right / Math.max(1, far)
      ahead = this.#stick.ahead / Math.max(1, far)
      if (far > 1.4) run = 1      // 外まで倒すと走る
    }
    return { right, ahead, yaw: this.yaw, pitch: this.pitch, buttons: run * BUTTON.run | on('jump') * BUTTON.jump | on('crouch') * BUTTON.crouch }
  }
}
