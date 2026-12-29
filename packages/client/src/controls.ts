// 入力。キー、マウス、指 (pad.ts) を「動作の名前」に直し、1刻みぶんの操作にまとめる。
import { BUTTON, TICK, type Input } from '#shared/protocol.ts'
import { Pad } from './pad.ts'

type Action = 'ahead' | 'back' | 'left' | 'right' | 'run' | 'jump' | 'crouch'
const KEYS: Record<string, Action> = {
  KeyW: 'ahead', KeyS: 'back', KeyA: 'left', KeyD: 'right', ArrowUp: 'ahead', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump', KeyC: 'crouch',
}
const MOUSE = .0022, LIMIT = Math.PI / 2 - .01
const EARLY = Math.round(TICK * .15)      // 着地の少し前に押しても、着いたときに跳べる

export class Controls {
  yaw = 0
  pitch = 0
  #held = new Set<string>()
  #jump = 0
  #crouch = false      // 押すたびに切りかわる
  #pad: Pad

  constructor(area: HTMLElement) {
    this.#pad = new Pad(area, { turn: (x, y) => this.#turn(x, y), jump: () => this.#do('jump'), crouch: () => this.#do('crouch') })
    addEventListener('keydown', e => {
      const a = KEYS[e.code]
      if (!a || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault()
      if (e.repeat) return
      this.#held.add(e.code)
      this.#do(a)
    })
    addEventListener('keyup', e => this.#held.delete(e.code))
    const drop = () => { this.#held.clear(); this.#pad.clear() }
    addEventListener('blur', drop)
    document.addEventListener('visibilitychange', () => { if (document.hidden) drop() })
    area.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') area.requestPointerLock()?.catch?.(() => {}) })
    area.addEventListener('contextmenu', e => e.preventDefault())
    addEventListener('pointermove', e => { if (document.pointerLockElement === area && e.pointerType === 'mouse') this.#turn(e.movementX * MOUSE, e.movementY * MOUSE) })
  }

  #do(a: Action) {
    if (a === 'jump') this.#jump = EARLY
    if (a === 'crouch') {
      this.#crouch = !this.#crouch
      document.querySelector('#pad .crouch')!.classList.toggle('on', this.#crouch)
    }
  }
  #turn(x: number, y: number) {
    this.yaw -= x
    this.pitch = Math.max(-LIMIT, Math.min(LIMIT, this.pitch - y))
  }

  // 1刻みに1回呼ぶ
  read(): Input {
    const on = (a: Action) => [...this.#held].some(k => KEYS[k] === a) ? 1 : 0
    const part = (v: number) => Math.max(-1, Math.min(1, v))
    const run = this.#pad.running(1 / TICK) || on('run'), jump = this.#jump > 0
    if (jump) this.#jump--
    return {
      right: part(on('right') - on('left') + this.#pad.right), ahead: part(on('ahead') - on('back') + this.#pad.ahead), yaw: this.yaw, pitch: this.pitch,
      buttons: (run ? BUTTON.run : 0) | (jump ? BUTTON.jump : 0) | (this.#crouch ? BUTTON.crouch : 0),
    }
  }
}
