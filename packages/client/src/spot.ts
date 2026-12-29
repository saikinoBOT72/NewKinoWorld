// 次に狙うと多く採れる所の光。木や岩の上で、星の形に脈打つ。
import { AdditiveBlending, CanvasTexture, Sprite, SpriteMaterial, type Vector3 } from 'three'
import type { Point } from '#shared/boxes.ts'

const SIZE = .42, LAST = 8, FAR = 4, BEAT = 5, POP = .18      // 大きさ (m)、消えるまでの秒、これより離れたら消す (m)、脈の速さ、現れるときに広がる秒

export class Spot {
  sprite: Sprite
  #age = Infinity

  constructor() {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, S = 128, H = S / 2
    c.width = c.height = S
    const glow = (r: number, stops: [number, string][]) => { const f = g.createRadialGradient(0, 0, 0, 0, 0, r); for (const [at, color] of stops) f.addColorStop(at, color); g.fillStyle = f }
    g.translate(H, H)
    glow(H, [[0, '#ffe9a8'], [.18, '#ffc95a90'], [.5, '#ff9a2a30'], [1, '#ff9a2a00']])
    g.fillRect(-H, -H, S, S)
    glow(H, [[0, '#fff'], [.6, '#fff4d0'], [1, '#fff4d000']])
    for (const [x, y] of [[H, 4], [4, H]] as const) {      // 十字の光
      g.beginPath()
      g.moveTo(-x, 0); g.lineTo(0, y); g.lineTo(x, 0); g.lineTo(0, -y)
      g.fill()
    }
    g.beginPath(); g.arc(0, 0, 8, 0, Math.PI * 2); g.fill()
    this.sprite = new Sprite(new SpriteMaterial({ map: new CanvasTexture(c), blending: AdditiveBlending, depthTest: false, depthWrite: false, fog: false, toneMapped: false }))
    this.sprite.visible = false
  }

  show(at: Point | null) {
    this.#age = at ? 0 : Infinity
    if (at) this.sprite.position.set(at.x, at.y, at.z)
  }
  update(eye: Vector3, on: boolean, dt: number) {
    const t = this.#age += dt
    this.sprite.visible = on && t < LAST && eye.distanceTo(this.sprite.position) < FAR
    this.sprite.scale.setScalar(SIZE * Math.min(1, .3 + t / POP) * (.85 + .15 * Math.sin(t * BEAT)))
  }
}
