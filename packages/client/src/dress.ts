// 始めの画面で、頭と服を選ぶ所。選んだ組を端末に残す。人は、画面の右に重ねて描く。なぞると回る。
import { PerspectiveCamera, Scene, type Object3D } from 'three'
import { newGait } from '#shared/gait.ts'
import { LOOKS, type Outfit } from '#shared/outfit.ts'
import { pose } from '#shared/pose.ts'
import { Figure } from './body.ts'
import { skylight, sunlight } from './day.ts'
import { load, store } from './local.ts'
import { press } from './menu.ts'

const KEY = 'look', TALL = 2.5, FAR = 9, MID = .95      // 枠の高さに入る長さ、カメラまで、目の高さ (m)
const STILL = pose({ ...newGait(), pitch: 0, aim: false, weapon: -1 })
const any = () => Math.floor(Math.random() * LOOKS), fine = (v: unknown): v is number => Number.isInteger(v) && Number(v) >= 0 && Number(v) < LOOKS

export class Dress {
  look: Outfit
  scene = new Scene()
  camera = new PerspectiveCamera(Math.atan(TALL / 2 / FAR) * 360 / Math.PI, 1, 1, 20)
  box = document.querySelector<HTMLElement>('#dress')!
  #figure: Figure

  constructor(body: Object3D) {
    const kept = load(KEY) as Partial<Outfit> | null, same = any()
    this.look = { hat: fine(kept?.hat) ? kept.hat : same, wear: fine(kept?.wear) ? kept.wear : same }
    this.#figure = new Figure(body)
    this.#figure.set(STILL)
    this.#figure.root.rotation.y = Math.PI + .4
    this.scene.add(this.#figure.root, sunlight(), skylight(2.6))
    this.camera.position.set(0, MID, FAR)
    for (const part of ['hat', 'wear'] as const) this.box.querySelectorAll<HTMLElement>(`.${part} button`).forEach((b, n) => press(b, () => {
      this.look = { ...this.look, [part]: (this.look[part] + (n ? 1 : LOOKS - 1)) % LOOKS }
      store(KEY, this.look)
      this.#figure.dress(this.look)
    }))
    this.#figure.dress(this.look)
    let held = -1, x = 0
    this.box.addEventListener('pointerdown', e => { if (e.target === this.box) { held = e.pointerId; x = e.clientX; this.box.setPointerCapture(held) } })
    this.box.addEventListener('pointermove', e => { if (e.pointerId === held) { this.#figure.root.rotation.y += (e.clientX - x) * .012; x = e.clientX } })
    for (const end of ['pointerup', 'pointercancel'] as const) this.box.addEventListener(end, () => { held = -1 })
  }
}
