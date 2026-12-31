// 画面の線と数。手元のマス、体力と食べ物と水、当たりの合図、撃たれた向き、見ている物の名前とHP。ほかの言葉は出さない (docs/4_UI.md)。
import body from '#content/body.json' with { type: 'json' }
import { BELT, SALT, isLaid, type Slot } from '#shared/items.ts'
import { toolOf } from '#shared/hands.ts'
import { lampOf } from '#shared/lamp.ts'
import type { Me } from '#shared/protocol.ts'
import { useOf, useTime } from '#shared/use.ts'
import { Cell } from './cell.ts'
import { Label } from './label.ts'
import { itemName } from './names.ts'

const DENY = 500      // 開けられない印を出す時間 (ミリ秒)
const GOT = 2000      // 拾った物を出す時間 (ミリ秒)
const LOW = 25, HURT = 1200, FAR = .36      // 赤く点滅する体力と食べ物と水、撃たれた弧の残る時間 (ミリ秒)、弧の半径 (画面の短い方に対して)
const find = <T extends Element>(q: string) => document.querySelector<T>(q)!

export class Hud {
  belt: Cell[]
  #mark = find<SVGSVGElement>('#mark')
  #hit = find<SVGPathElement>('#mark .hit')
  #lines = (['life', 'food', 'water'] as const).map(name => ({ box: find<HTMLElement>(`#vitals .${name}`), had: '' }))
  #hand = find<HTMLButtonElement>('#pad .use')
  #pad = find<HTMLElement>('#pad')
  #gots: { item: number; count: number; until: number; box: HTMLElement }[] = []
  #art: string[]
  #name = find<HTMLElement>('#name')
  #life = find<HTMLElement>('#hp')
  #label = new Label()
  #slot = 0      // 前に手にしていたマス
  #denied = 0
  #hurts: { yaw: number; until: number; arc: SVGPathElement }[] = []

  // art = 物ごとの絵、pick = マスを押した
  constructor(art: string[], pick: (slot: number) => void) {
    this.#art = art
    this.belt = Array.from({ length: BELT }, (_, n) => {
      const cell = new Cell(art, n)
      cell.box.addEventListener('pointerdown', () => pick(n + 1))
      return cell
    })
    find('#slots').append(...this.belt.map(c => c.box))
  }

  update({ hands, hp, food, water, bleed }: Me, mine: Slot[], yaw: number, now: number) {
    this.#line(0, hp, body.health, Math.min(hp, bleed))
    this.#line(1, food, body.food.full)
    this.#line(2, water, body.water.full)
    this.#pad.classList.toggle('tool', toolOf(hands)?.build === false)      // 右の大きい印の絵を替える
    this.#pad.classList.toggle('rod', !!toolOf(hands)?.rod)
    const lamp = lampOf(hands)
    this.#pad.classList.toggle('lamp', !!lamp)
    this.#pad.classList.toggle('torch', !!lamp && !lamp.beam)      // 点け消しできないので、印を出さない
    this.#pad.classList.toggle('build', !!toolOf(hands)?.build)
    const item = hands.belt[hands.slot - 1]?.item ?? -1
    this.#pad.classList.toggle('site', !!toolOf(hands)?.build || item >= 0 && isLaid(item))
    const use = useOf(hands), draws = { eat: use?.food, heal: use?.stop, drink: use?.water && !use.food, pour: item === SALT }
    this.#pad.classList.toggle('using', !!use)
    for (const [name, on] of Object.entries(draws)) this.#pad.classList.toggle(name, !!on)
    this.belt.forEach((c, n) => {
      c.wait(use && hands.draw && n + 1 === hands.slot ? hands.draw / useTime(use) : -1)      // 使っている途中
      c.box.classList.toggle('on', n + 1 === hands.slot)
      c.show(hands.belt[n] ?? null, mine)
    })
    if (hands.slot !== this.#slot) { if (this.#slot) this.#label.show(this.belt[hands.slot - 1]!.box); this.#slot = hands.slot }      // 持ちかえた
    this.#label.update(now)
    this.#gots = this.#gots.filter(g => g.until > now || void g.box.remove())
    this.#hurts = this.#hurts.filter(h => {
      const left = (h.until - now) / HURT
      if (left <= 0) { h.arc.remove(); return false }
      h.arc.style.opacity = String(Math.min(1, left * 2))
      h.arc.setAttribute('transform', `rotate(${(yaw - h.yaw) * 180 / Math.PI})`)
      return true
    })
  }

  // lost = 血で、これから減る分。線の右の端を赤くする
  #line(n: number, value: number, full: number, lost = 0) {
    const l = this.#lines[n]!, now = `${value} ${lost}`
    if (now === l.had) return
    l.had = now
    l.box.classList.toggle('low', value <= LOW)
    l.box.classList.toggle('bleed', lost > 0)
    l.box.querySelector('i')!.style.scale = `${value / full} 1`
    Object.assign(l.box.querySelector('u')!.style, { left: `${(value - lost) / full * 100}%`, width: `${lost / full * 100}%` })
    l.box.querySelector('b')!.textContent = String(value)
  }

  // 鍵が無くて開かないか、手の物が壊れている。印が赤く揺れる
  deny() {
    this.#denied = performance.now() + DENY
    for (const e of [this.#mark, this.#hand]) e.animate([{ translate: '-6px' }, { translate: '6px' }], { duration: 100, iterations: 4, direction: 'alternate' })
  }

  // 魚がかかった。右の大きい印が白くなる
  bite(on: boolean) { this.#pad.classList.toggle('bite', on) }

  // 拾える物を見ている。can = 入る。入らなければ赤い。name = 見ている物の名前、ring = 手の印は出さずに、輪だけ出す
  reach(on: boolean, can: boolean, name: string, ring = on) {
    if (this.#name.textContent !== name) this.#name.textContent = name
    this.#mark.classList.toggle('ring', ring)
    this.#hand.hidden = !on
    for (const e of [this.#mark, this.#hand]) e.classList.toggle('no', on && !can || performance.now() < this.#denied)
  }

  // ハンマーで見ている物の、HPの残り。full が無ければ出さない
  life(hp = 0, full = 0) {
    this.#life.hidden = !full
    const text = full ? `${hp}/${full}` : '', b = this.#life.querySelector('b')!
    if (b.textContent === text) return
    b.textContent = text
    this.#life.querySelector('i')!.style.scale = `${full ? hp / full : 0} 1`
  }

  // 拾った物の絵と数。続けて拾った同じ物は足す
  got(item: number, count: number, now: number) {
    let g = this.#gots.find(g => g.item === item)
    if (!g) {
      const box = document.createElement('div'), img = new Image(), name = document.createElement('span')
      name.textContent = itemName(item)
      img.alt = ''
      img.src = this.#art[item] ?? ''
      box.append(img, name, document.createElement('b'))
      find('#got').append(box)
      this.#gots.push(g = { item, count: 0, until: 0, box })
    }
    g.count += count
    g.until = now + GOT
    g.box.querySelector('b')!.textContent = g.count ? String(g.count) : ''      // 0は、覚えた物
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
