// 画面の線と数。手元のマス、体力、当たりの合図、撃たれた向き。言葉は出さない (docs/4_UI.md)。
import body from '#content/body.json' with { type: 'json' }
import { LOADOUT, WEAPONS } from '#shared/hands.ts'
import type { Me } from '#shared/protocol.ts'

const ALL = 6, LOW = 25, HURT = 1200, FAR = .36      // 手元のマスの数、赤く点滅する体力、撃たれた弧の残る時間 (ミリ秒)、弧の半径 (画面の短い方に対して)
const find = <T extends Element>(q: string) => document.querySelector<T>(q)!

export class Hud {
  #slots: { box: HTMLElement; count: HTMLElement }[]
  #mark = find<SVGSVGElement>('#mark')
  #hit = find<SVGPathElement>('#mark .hit')
  #life = find<HTMLElement>('#vitals div')
  #hp = -1
  #hurts: { yaw: number; until: number; arc: SVGPathElement }[] = []

  // icons = 武器ごとの絵、pick = マスを押した
  constructor(icons: HTMLCanvasElement[], pick: (slot: number) => void) {
    this.#slots = Array.from({ length: ALL }, (_, n) => {
      const box = document.createElement('div'), count = document.createElement('b')
      if (LOADOUT[n] !== undefined) {
        const img = new Image()
        img.src = icons[LOADOUT[n]]!.toDataURL()
        img.alt = ''
        box.append(img)
      }
      box.append(count)
      box.addEventListener('pointerdown', () => pick(n + 1))
      return { box, count }
    })
    find('#slots').append(...this.#slots.map(s => s.box))
  }

  update({ hands, hp }: Me, yaw: number, now: number) {
    if (hp !== this.#hp) {
      this.#hp = hp
      this.#life.classList.toggle('low', hp <= LOW)
      this.#life.querySelector('i')!.style.scale = `${hp / body.health} 1`
      this.#life.querySelector('b')!.textContent = String(hp)
    }
    this.#slots.forEach(({ box, count }, n) => {
      box.classList.toggle('on', n + 1 === hands.slot)
      const w = LOADOUT[n], text = w === undefined || WEAPONS[w]!.draw ? '' : String(hands.ammo[n])
      if (count.textContent !== text) count.textContent = text
    })
    this.#hurts = this.#hurts.filter(h => {
      const left = (h.until - now) / HURT
      if (left <= 0) { h.arc.remove(); return false }
      h.arc.style.opacity = String(Math.min(1, left * 2))
      h.arc.setAttribute('transform', `rotate(${(yaw - h.yaw) * 180 / Math.PI})`)
      return true
    })
  }

  // 胴は細い×、頭は大きく太い×、倒すと広がって消える
  hit(zone: number, dead: boolean) {
    const size = zone === 2 ? 1.35 : 1
    this.#hit.style.strokeWidth = zone === 2 ? '3' : '2'
    this.#hit.animate([{ opacity: 1, transform: `scale(${size * .8})` }, { opacity: 1, transform: `scale(${size})`, offset: .3 }, { opacity: 0, transform: `scale(${dead ? size * 2.2 : size})` }], { duration: dead ? 600 : 260 })
  }

  hurt(yaw: number, now: number) {
    const same = this.#hurts.find(h => Math.abs(Math.sin((h.yaw - yaw) / 2)) < .1)
    if (same) { same.until = now + HURT; same.yaw = yaw; return }
    const arc = document.createElementNS('http://www.w3.org/2000/svg', 'path'), r = Math.min(innerWidth, innerHeight) * FAR, x = r * Math.sin(.35), y = -r * Math.cos(.35)
    arc.setAttribute('class', 'hurt')
    arc.setAttribute('d', `M${-x} ${y}A${r} ${r} 0 0 1 ${x} ${y}`)
    this.#mark.append(arc)
    this.#hurts.push({ yaw, until: now + HURT, arc })
  }
}
