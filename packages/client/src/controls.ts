// 入力。キー、マウス、指 (pad.ts) を「動作の名前」に直し、1刻みぶんの操作にまとめる。
import { BUTTON, TICK, type Input } from '#shared/protocol.ts'
import { LOADOUT } from '#shared/hands.ts'
import { Pad } from './pad.ts'

type Action = 'ahead' | 'back' | 'left' | 'right' | 'run' | 'jump' | 'crouch' | 'reload' | 'fire' | 'aim'
const KEYS: Record<string, Action> = {
  KeyW: 'ahead', KeyS: 'back', KeyA: 'left', KeyD: 'right', ArrowUp: 'ahead', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump', KeyC: 'crouch', KeyR: 'reload',
  Mouse0: 'fire', Mouse2: 'aim',
}
const MOUSE = .0022, LIMIT = Math.PI / 2 - .01
const WHEEL = 90            // ホイールで続けて持ちかえない時間 (ミリ秒)
const EARLY = Math.round(TICK * .15)      // 着地の少し前に押しても、着いたときに跳べる

export class Controls {
  yaw = 0
  pitch = 0
  #held = new Set<string>()
  slot = 1             // 手元のマス
  slow = 1             // 狙っている間は、見回す速さを落とす
  aiming = false       // 指の、狙う印。押すたびに切りかわる
  #jump = 0
  #reload = 0
  #fired = false       // 1刻みより短く押しても撃てる
  #wheel = 0
  #crouch = false      // 押すたびに切りかわる
  #pad: Pad

  constructor(area: HTMLElement) {
    this.#pad = new Pad(area, { turn: (x, y) => this.#turn(x, y), jump: () => this.#do('jump'), crouch: () => this.#do('crouch'), reload: () => this.#do('reload'), aim: () => this.#aim(!this.aiming), fire: () => { this.#fired = true } })
    addEventListener('keydown', e => {
      const a = KEYS[e.code], n = Number(e.code.match(/^Digit(\d)$/)?.[1])
      if (n && !e.repeat) this.pick(n)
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
    area.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && document.pointerLockElement !== area) area.requestPointerLock()?.catch?.(() => {}) })
    area.addEventListener('contextmenu', e => e.preventDefault())
    addEventListener('pointermove', e => { if (document.pointerLockElement === area && e.pointerType === 'mouse') this.#turn(e.movementX * MOUSE, e.movementY * MOUSE) })
    // マウスの印は、固定している間だけ効く
    addEventListener('mousedown', e => {
      if (document.pointerLockElement !== area) return
      this.#held.add('Mouse' + e.button)
      if (e.button === 0) this.#fired = true
    })
    addEventListener('mouseup', e => this.#held.delete('Mouse' + e.button))
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== area) drop() })
    addEventListener('wheel', e => {
      if (!e.deltaY || e.timeStamp - this.#wheel < WHEEL) return
      this.#wheel = e.timeStamp
      this.pick((this.slot - 1 + Math.sign(e.deltaY) + LOADOUT.length) % LOADOUT.length + 1)
    }, { passive: true })
  }

  pick(slot: number) {
    if (slot < 1 || slot > LOADOUT.length || slot === this.slot) return
    this.slot = slot
    this.#aim(false)
  }
  #aim(on: boolean) {
    this.aiming = on
    document.querySelector('#pad .aim')!.classList.toggle('on', on)
  }

  #do(a: Action) {
    if (a === 'jump') this.#jump = EARLY
    if (a === 'reload') this.#reload = EARLY
    if (a === 'crouch') {
      this.#crouch = !this.#crouch
      document.querySelector('#pad .crouch')!.classList.toggle('on', this.#crouch)
    }
  }
  #turn(x: number, y: number) {
    this.yaw -= x * this.slow
    this.pitch = Math.max(-LIMIT, Math.min(LIMIT, this.pitch - y * this.slow))
  }

  // 反動で動かす
  kick(right: number, up: number) {
    this.yaw -= right
    this.pitch = Math.max(-LIMIT, Math.min(LIMIT, this.pitch + up))
  }

  // 1刻みに1回呼ぶ
  read(): Omit<Input, 'seen'> {
    const on = (a: Action) => [...this.#held].some(k => KEYS[k] === a) ? 1 : 0
    const part = (v: number) => Math.max(-1, Math.min(1, v))
    const run = this.#pad.running(1 / TICK) || on('run'), jump = this.#jump > 0
    const fire = this.#fired || on('fire') || this.#pad.firing, aim = this.aiming || on('aim'), reload = this.#reload > 0
    if (jump) this.#jump--
    if (reload) this.#reload--
    this.#fired = false
    return {
      right: part(on('right') - on('left') + this.#pad.right), ahead: part(on('ahead') - on('back') + this.#pad.ahead), yaw: this.yaw, pitch: this.pitch,
      buttons: (run ? BUTTON.run : 0) | (jump ? BUTTON.jump : 0) | (this.#crouch ? BUTTON.crouch : 0) | (fire ? BUTTON.fire : 0) | (aim ? BUTTON.aim : 0) | (reload ? BUTTON.reload : 0),
      slot: this.slot,
    }
  }
}
