// チートの画面側。設定に「チート」を足す。入れると、跳ぶ印を2回で飛び、地図を押すとワープし、持ち物の右に全部の物が並び、設定で時刻と天気を替えられる。物は表 (items.json) から並べるので、増やせば出る。
import { AMMO_OF, ITEMS, LAMP_OF, TOOL_OF, WEAPON_OF, isLaid } from '#shared/items.ts'
import type { Link } from '#shared/link.ts'
import type { Place } from '#shared/move.ts'
import { BUTTON, type Input } from '#shared/protocol.ts'
import type { Atlas } from '../client/src/atlas.ts'
import type { Mode } from '../client/src/connect.ts'
import { load, store } from '../client/src/local.ts'
import { press, type Menu } from '../client/src/menu.ts'
import type { Session } from '../client/src/session.ts'
import { actionOf, settings } from '../client/src/settings.ts'
import './client.css'
import { cheat } from './hook.ts'
import { DOWN, FLY, HALF, SKIES, TIMES, deep, fly, pack, shiftTo, under, type Ask } from './kit.ts'

const STORE = 'cheat', TWICE = 300, STILL = 8      // 2回押したとみなす間 (ミリ秒)、押したとみなす動き (画素)
// 分け方。上から順に、初めに当てはまった所へ入る
const KINDS: [string, (n: number) => boolean][] = [
  ['武器', n => WEAPON_OF[n]! >= 0 || AMMO_OF.includes(n)],
  ['道具', n => TOOL_OF[n]! >= 0 || LAMP_OF[n]! >= 0],
  ['施設', isLaid],
  ['服', n => !!ITEMS[n]!.wear],
  ['食料', n => { const { use, keep, holds } = ITEMS[n]!; return !!(use || keep || holds) }],
  ['素材', () => true],
]
const kindOf = (n: number) => KINDS.findIndex(k => k[1](n))
const COUNTS: [string, number][] = [['1', 1], ['10', 10], ['最大', 65535]]

function make<K extends keyof HTMLElementTagNameMap>(tag: K, name = '', text = '', ...inside: HTMLElement[]) {
  const e = document.createElement(tag)
  e.className = name
  e.textContent = text
  e.append(...inside)
  return e
}
// どれか1つを選ぶ印の列
function choose(words: string[], now: () => number, pick: (n: number) => void) {
  const all = words.map(w => make('button', '', w)), show = () => all.forEach((b, n) => b.setAttribute('aria-pressed', String(n === now())))
  all.forEach((b, n) => press(b, () => { pick(n); show() }))
  show()
  return { all, show }
}

export class Cheat {
  #on = load(STORE) === true
  #link: Link | null = null      // 1人用の間だけ
  #flying = false
  #sea = false      // 足の下が深い海。底へ落ちないように、飛ぶのをやめられない
  #down = new Set<string | number>()      // 下りる印を押している、キーか指
  #jumped = 0
  #warp = true      // 地図を押すとワープする。切ると、いつもの印
  #finger: { id: number; x: number; y: number } | null = null
  #tick = 0      // 見せている刻み
  #time = -1
  #sky = 0
  #airs: (() => void)[] = []      // 時刻と天気の印を、今に合わせる
  #place: Place
  #menu: Menu
  #atlas: Atlas

  constructor({ art, place, menu, atlas }: { art: string[]; place: Place; menu: Menu; atlas: Atlas }) {
    this.#place = place
    this.#menu = menu
    this.#atlas = atlas
    cheat.fly = fly
    const row = (name: string, { all, show }: ReturnType<typeof choose>, only = '') => { if (only) this.#airs.push(show); return make('div', only, name, make('span', '', '', ...all)) }
    menu.tab('チート',
      row('チート', choose(['なし', 'あり'], () => +this.#on, n => { this.#on = n > 0; store(STORE, this.#on); this.#show() })),
      row('時刻', choose(['もと', ...TIMES.map(t => t[0])], () => this.#time + 1, n => this.#air(n - 1, this.#sky)), 'air'),
      row('天気', choose(SKIES.map(s => s[0]), () => this.#sky, n => this.#air(this.#time, n)), 'air'))
    this.#keys()
    this.#map()
    this.#items(art)
  }

  // 遊び始めた
  begin(mode: Mode, link: Link) { this.#link = mode === 'alone' ? link : null; this.#show() }
  #show() {
    this.#flying = false
    this.#down.clear()
    document.body.toggleAttribute('data-cheat', this.#live)
    this.#air(-1, 0)
  }
  // 時刻と天気を替える。時刻は、そこからまた進む。サーバーにも同じ値を送り、畑や発電も合わせる
  #air(time: number, sky: number) {
    if (time !== this.#time || time < 0) cheat.shift = time < 0 ? 0 : shiftTo(TIMES[time]![1], this.#tick)
    this.#time = time
    this.#sky = sky
    cheat.sky = SKIES[sky]![1]
    for (const show of this.#airs) show()
    this.#link?.send(pack({ act: 'air', shift: cheat.shift ?? 0, sky }))
  }
  get #live() { return this.#on && !!this.#link }
  #ask(a: Ask) { if (this.#live) this.#link!.send(pack(a)) }

  // 1刻みの操作に、飛ぶ印を足す。下りて足が着いたら、やめる
  step(wish: Omit<Input, 'seen'>, { me, others }: Session) {
    this.#tick = others.seen(performance.now())
    if (!this.#flying || !me || me.hp <= 0) { this.#flying = false; return }
    const floor = under(me, this.#place)
    this.#sea = deep(floor)
    if (this.#down.size && me.y <= floor + .01 && !this.#sea) { this.#flying = false; return }
    wish.buttons = wish.buttons & ~BUTTON.crouch | FLY | (this.#down.size ? DOWN : 0)
  }

  // 跳ぶ印を続けて2回で、飛ぶかやめる。飛んでいる間、しゃがむ印は下りる印になる (controls.ts より先に受け取る)
  #keys() {
    const jump = (time: number) => { const twice = time - this.#jumped < TWICE; this.#jumped = twice ? 0 : time; if (twice && this.#live) this.#flying = !this.#flying || this.#sea }
    const sink = (e: Event, by: string | number) => { if (!this.#flying) return false; e.preventDefault(); e.stopImmediatePropagation(); this.#down.add(by); return true }
    const playing = () => this.#live && this.#menu.scene === 'play'
    addEventListener('keydown', e => {
      if (!playing() || e.repeat) return
      const a = actionOf(settings, e.code)
      if (a === 'jump') jump(e.timeStamp)
      if (a === 'crouch') sink(e, e.code)
    }, true)
    addEventListener('keyup', e => this.#down.delete(e.code), true)
    addEventListener('blur', () => this.#down.clear())
    addEventListener('pointerdown', e => {
      const button = playing() && e.target instanceof Element ? e.target.closest('#pad button') : null
      if (button?.matches('.jump')) jump(e.timeStamp)
      if (button?.matches('.crouch') && sink(e, e.pointerId)) button.classList.add('down')
    }, true)
    for (const end of ['pointerup', 'pointercancel'] as const) addEventListener(end, e => { if (this.#down.delete(e.pointerId)) document.querySelector('#pad .crouch')!.classList.remove('down') }, true)
  }

  // 地図。なぞる、寄るは、いつものまま (atlas.ts)。押して放したときだけ、先に受け取ってワープする
  #map() {
    const box = document.getElementById('atlas')!, button = make('button', 'warp', 'ワープ'), show = () => button.setAttribute('aria-pressed', String(this.#warp))
    show()
    press(button, () => { this.#warp = !this.#warp; show() })
    for (const name of ['pointerdown', 'pointerup'] as const) button.addEventListener(name, e => e.stopPropagation())
    box.append(button)
    const moved = (e: PointerEvent) => !!this.#finger && Math.hypot(e.clientX - this.#finger.x, e.clientY - this.#finger.y) >= STILL
    addEventListener('pointerdown', e => { this.#finger = this.#live && this.#warp && !e.button && e.isPrimary && e.target instanceof Element && e.target !== button && box.contains(e.target) ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null }, true)
    addEventListener('pointermove', e => { if (moved(e)) this.#finger = null }, true)
    addEventListener('pointerup', e => {
      if (this.#finger?.id !== e.pointerId) return
      this.#finger = null
      const r = box.getBoundingClientRect(), { view } = this.#atlas, to = (v: number, far: number) => v + far / view.scale
      const x = to(view.x, e.clientX - r.left - r.width / 2), z = to(view.z, e.clientY - r.top - r.height / 2)
      if (Math.max(Math.abs(x), Math.abs(z)) > HALF) return
      e.stopImmediatePropagation()
      this.#ask({ act: 'warp', x, z })
      if (deep(under({ x, y: Infinity, z }, this.#place))) this.#flying = true
      this.#menu.shut()
    }, true)
  }

  // 全部の物の板。作る板の上に重なり、上の右端の印で入れかわる。押すと1回分もらい、持ち物をここへ引きずると消える
  #items(art: string[]) {
    let kind = -1, count = 2, from: { id: number; y: number; top: number; moved: boolean } | null = null
    const craft = document.getElementById('craft')!, flip = () => craft.toggleAttribute('data-all')
    const cells = ITEMS.map(({ name }, n) => {
      const e = make('div', 'cell', art[n] ? '' : name), img = new Image()
      e.dataset.name = name
      if (art[n]) { img.src = art[n]; img.alt = ''; img.draggable = false; e.append(img) }
      press(e, () => { if (!from?.moved) this.#ask({ act: 'give', item: n, count: COUNTS[count]![1] }) })
      return e
    })
    const find = make('input'), list = make('div', 'all', '', ...cells), show = () => { const text = find.value.trim().toLowerCase(); cells.forEach((e, n) => { e.hidden = kind >= 0 && kindOf(n) !== kind || !!text && !`${ITEMS[n]!.name} ${ITEMS[n]!.id}`.toLowerCase().includes(text) }); list.scrollTop = 0 }
    Object.assign(find, { type: 'search', placeholder: '探す', autocomplete: 'off', enterKeyHint: 'done' })
    find.addEventListener('input', show)
    find.addEventListener('keydown', e => { if (e.code !== 'Escape') e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) find.blur() })      // 字を打っても、板を閉じない
    const back = make('button', '', '作る'), open = make('button', 'every', '全部')
    press(back, flip); press(open, flip)
    craft.querySelector('.kinds')!.append(open)
    craft.append(make('div', 'cheat', '', make('div', 'kinds', '', ...choose(['全部', ...KINDS.map(k => k[0])], () => kind + 1, n => { kind = n - 1; show() }).all, back), list, make('div', 'ends', '', find, ...choose(COUNTS.map(c => c[0]), () => count, n => { count = n }).all)))
    craft.toggleAttribute('data-all', true)
    // 指では、ブラウザのスクロールを止めてあるので (app.ts)、自分で動かす
    list.addEventListener('pointerdown', e => { from = { id: e.pointerId, y: e.clientY, top: list.scrollTop, moved: false } })
    addEventListener('pointermove', e => {
      if (from?.id !== e.pointerId || e.pointerType === 'mouse') return
      if (Math.abs(e.clientY - from.y) >= STILL) from.moved = true
      if (from.moved) list.scrollTop = from.top + from.y - e.clientY
    })
    for (const end of ['pointerup', 'pointercancel'] as const) addEventListener(end, e => { if (from?.id === e.pointerId) from = null })
    addEventListener('pointerup', e => {
      const away = document.querySelector<HTMLElement>('#bag .cell.away, #slots .cell.away')
      if (this.#live && away && document.querySelector('#bag .ghost') && document.elementFromPoint(e.clientX, e.clientY)?.closest('#craft .cheat')) this.#ask({ act: 'wipe', from: Number(away.dataset.slot) })
    }, true)
  }
}
