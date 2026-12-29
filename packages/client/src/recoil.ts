// 反動。撃つたびに決まった動き + 少しのばらつきで視点を押し、上へ動いた分の一部だけ戻す。
import { WEAPONS } from '#shared/hands.ts'
import type { Shot } from '#shared/protocol.ts'

const DEG = Math.PI / 180, PUSH = 28, BACK = 7, CALM = 450      // 押す速さ、戻す速さ、動きを始めからに戻す時間 (ミリ秒)

export class Recoil {
  #up = 0
  #side = 0
  #back = 0
  #count = 0
  #last = 0

  add(shot: Shot, now: number) {
    const { up, side, back } = WEAPONS[shot.weapon]!.recoil
    if (now - this.#last > CALM) this.#count = 0
    this.#last = now
    const rise = up * DEG * (.9 + Math.random() * .2)
    this.#up += rise
    this.#back += rise * back
    this.#side += (side[this.#count++ % side.length]! + (Math.random() - .5) * .15 * up) * DEG
  }

  // この1コマで動かす分 (右、上)
  step(dt: number): [number, number] {
    const push = 1 - Math.exp(-dt * PUSH), up = this.#up * push, side = this.#side * push
    this.#up -= up
    this.#side -= side
    // 押し終わるころから戻り始める
    const back = this.#up > .002 ? 0 : this.#back * (1 - Math.exp(-dt * BACK))
    this.#back -= back
    return [side, up - back]
  }
}
