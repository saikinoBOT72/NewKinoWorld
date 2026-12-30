// 入力。キー、マウス、指 (pad.ts) を「動作の名前」に直し、1刻みぶんの操作にまとめる。
import { BUTTON, TICK, type Input } from '#shared/protocol.ts'
import { BELT } from '#shared/items.ts'
import { Pad } from './pad.ts'
import { actionOf, settings, type Action } from './settings.ts'

const MOUSE = .0022, LIMIT = Math.PI / 2 - .01
const WHEEL = 90            // ホイールで続けて持ちかえない時間 (ミリ秒)
const EARLY = Math.round(TICK * .15)      // 着地の少し前に押しても、着いたときに跳べる

export class Controls {
  active = false       // 遊んでいる間だけ受ける
  yaw = 0
  pitch = 0
  #held = new Set<string>()
  slot = 1             // 手元のマス
  slow = 1             // 狙っている間は、見回す速さを落とす
  aiming = false       // 指の、狙う印。押すたびに切りかわる
  onBag = () => {}     // 持ち物を開く
  onMap = () => {}     // 地図を開く
  onUse = () => {}     // 拾う、開ける
  onWide = () => {}    // まとめて置くか、1枚ずつか
  onTurn = (_x: number, _y: number) => false      // 見回す動きを、ほかが使ったら true
  #jump = 0
  #reload = 0
  #fired = false       // 1刻みより短く押しても撃てる
  #wheel = 0
  #crouch = false      // 押すたびに切りかわる
  #pad: Pad
  #drop = () => { this.#held.clear(); this.#pad.clear() }

  constructor(area: HTMLElement) {
    this.#pad = new Pad(area, { turn: (x, y) => this.#turn(x, y), jump: () => this.#do('jump'), crouch: () => this.#do('crouch'), reload: () => this.#do('reload'), wide: () => this.#do('wide'), aim: () => this.aim(!this.aiming), use: () => this.#do('use'), fire: () => { this.#fired = true } })
    addEventListener('keydown', e => {
      if (!this.active) return
      const a = actionOf(settings, e.code), n = Number(e.code.match(/^Digit(\d)$/)?.[1])
      if (n && !e.repeat) this.pick(n)
      if (!a || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault()
      if (e.repeat) return
      if (a === 'bag' || a === 'map' || a === 'use') e.stopImmediatePropagation()      // 開いたのと同じ押しで閉じない (menu.ts)
      this.#held.add(e.code)
      this.#do(a)
    })
    addEventListener('keyup', e => this.#held.delete(e.code))
    addEventListener('blur', this.#drop)
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.#drop() })
    area.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && document.pointerLockElement !== area) area.requestPointerLock()?.catch?.(() => {}) })
    addEventListener('pointermove', e => { if (document.pointerLockElement === area && e.pointerType === 'mouse') this.#turn(e.movementX * MOUSE, e.movementY * MOUSE) })
    // マウスの印は、固定している間だけ効く
    addEventListener('mousedown', e => {
      if (document.pointerLockElement !== area) return
      const code = 'Mouse' + e.button, a = actionOf(settings, code)
      if (!a) return
      this.#held.add(code)
      this.#do(a)
    })
    addEventListener('mouseup', e => this.#held.delete('Mouse' + e.button))
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== area) this.#drop() })
    addEventListener('wheel', e => {
      if (!this.active || !e.deltaY || e.timeStamp - this.#wheel < WHEEL) return
      this.#wheel = e.timeStamp
      this.pick((this.slot - 1 + Math.sign(e.deltaY) + BELT) % BELT + 1)
    }, { passive: true })
  }

  // 新しく入った。向きだけもらって、あとは始めから
  begin(yaw: number) {
    this.stop()
    this.yaw = yaw
    this.pitch = 0
    this.slot = 1
    if (this.#crouch) this.#do('crouch')
  }
  // 設定を開いた。押している物を全部放す
  stop() {
    this.#drop()
    this.aim(false)
    this.#jump = this.#reload = 0
    this.#fired = false
  }

  pick(slot: number) {
    if (slot < 1 || slot > BELT || slot === this.slot) return
    this.slot = slot
    this.aim(false)
  }
  aim(on: boolean) {
    this.aiming = on
    document.querySelector('#pad .aim')!.classList.toggle('on', on)
  }

  #do(a: Action) {
    if (a === 'fire') this.#fired = true
    if (a === 'jump') this.#jump = EARLY
    if (a === 'bag') this.onBag()
    if (a === 'map') this.onMap()
    if (a === 'use') this.onUse()
    if (a === 'wide') this.onWide()
    if (a === 'reload') this.#reload = EARLY
    if (a === 'crouch') {
      this.#crouch = !this.#crouch
      document.querySelector('#pad .crouch')!.classList.toggle('on', this.#crouch)
    }
  }
  #turn(x: number, y: number) {
    if (this.onTurn(x, y)) return
    const fast = this.slow * settings.turn, down = settings.flip ? -1 : 1
    this.yaw -= x * fast
    this.pitch = Math.max(-LIMIT, Math.min(LIMIT, this.pitch - y * fast * down))
  }

  // 反動で動かす
  kick(right: number, up: number) {
    this.yaw -= right
    this.pitch = Math.max(-LIMIT, Math.min(LIMIT, this.pitch + up))
  }

  // キーかマウスの印を、押し続けているか
  holds(a: Action) { return [...this.#held].some(k => actionOf(settings, k) === a) }

  // 1刻みに1回呼ぶ
  read(): Omit<Input, 'seen'> {
    const on = (a: Action) => this.holds(a) ? 1 : 0
    const part = (v: number) => Math.max(-1, Math.min(1, v))
    const run = this.#pad.running(1 / TICK) || on('run'), jump = this.#jump > 0 || on('jump') > 0 || this.#pad.holds('jump')
    const fire = this.#fired || on('fire') || this.#pad.holds('fire'), aim = this.aiming || on('aim'), reload = this.#reload > 0
    if (this.#jump) this.#jump--
    if (reload) this.#reload--
    this.#fired = false
    return {
      right: part(on('right') - on('left') + this.#pad.right), ahead: part(on('ahead') - on('back') + this.#pad.ahead), yaw: this.yaw, pitch: this.pitch,
      buttons: (run ? BUTTON.run : 0) | (jump ? BUTTON.jump : 0) | (this.#crouch ? BUTTON.crouch : 0) | (fire ? BUTTON.fire : 0) | (aim ? BUTTON.aim : 0) | (reload ? BUTTON.reload : 0),
      slot: this.slot,
    }
  }
}
