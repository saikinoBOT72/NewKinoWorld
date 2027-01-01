// 始めの画面と設定、画面の行き来。字を使ってよいのはここだけ (docs/4_UI.md)。今どの画面かは body の data-scene に出す。
import type { Mode } from './connect.ts'
import { actionOf, bind, canBind, changed, CHOICE, RANGE, settings, type Action } from './settings.ts'

const ACTIONS: [Action, string][] = [['ahead', '前'], ['back', '後ろ'], ['left', '左'], ['right', '右'], ['run', '走る'], ['jump', '跳ぶ'], ['crouch', 'しゃがむ'], ['reload', '装填'], ['fire', '撃つ'], ['aim', '狙う'], ['use', '拾う、開ける'], ['bag', '持ち物'], ['map', '地図'], ['wide', 'まとめて置く']]
const NAMES: Record<string, string> = { Mouse0: '左クリック', Mouse1: '中クリック', Mouse2: '右クリック', ShiftLeft: 'Shift', ShiftRight: '右Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }
const nameOf = (code: string) => NAMES[code] ?? code.replace(/^Key/, '')
const PC = matchMedia('(pointer: fine)').matches
const ESC = 400      // Escでマウスの固定が外れた直後の、同じEscを数えない時間 (ミリ秒)

const find = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!
function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', ...inside: HTMLElement[]) {
  const e = document.createElement(tag)
  e.textContent = text
  e.append(...inside)
  return e
}
// 指ではclickが来ない (app.ts が止める) ので、離したときに数える。キーで押したときだけclickを使う
export function press(e: HTMLElement, run: () => void) {
  let down = -1
  e.addEventListener('pointerdown', v => { down = v.button ? -1 : v.pointerId })
  e.addEventListener('pointerup', v => {
    const r = e.getBoundingClientRect(), inside = v.clientX >= r.left && v.clientX <= r.right && v.clientY >= r.top && v.clientY <= r.bottom
    if (v.pointerId === down && inside) run()
    down = -1
  })
  e.addEventListener('click', v => { if (!v.detail) run() })
}

export type Scene = 'load' | 'start' | 'play' | 'bag' | 'code' | 'sketch' | 'map' | 'atlas' | 'settings' | 'place'

export class Menu {
  #scene: Scene = 'load'
  #back: Scene = 'start'      // 設定を閉じたら戻る所
  #opened = 0
  #wait: { action: Action; key: HTMLElement } | null = null      // 次に押したキーを待っている
  #tabs: { open(): void; page: HTMLElement; tab: HTMLElement }[] = []
  #area: HTMLElement
  #show: (scene: Scene) => void

  // area = マウスを固定する所、show = 画面が変わった
  constructor(area: HTMLElement, on: { start(mode: Mode): void; leave(): void; show(scene: Scene): void }) {
    this.#area = area
    this.#show = on.show
    for (const mode of ['alone', 'online'] as const) press(find(`#start .${mode}`), () => { if (find('#start').dataset.busy === undefined) { this.lock(); on.start(mode) } })
    press(find('#start .settings'), () => { if (find('#start').dataset.busy === undefined) this.open() })
    press(find('#gear'), () => this.open())
    press(find('#shut'), () => this.shut())
    press(find('#settings .back'), () => this.close())
    press(find('#settings .leave'), () => { on.leave(); this.go('start') })
    this.#tab('操作', this.#bar('turn', '見回す速さ'), this.#bar('aimTurn', '狙うときの速さ'), this.#pick('flip', '上下の見回し', ['ふつう', '逆']))
    if (PC) this.#tab('キー', ...this.#keys()).classList.add('two')
    this.#tab('表示', this.#bar('size', 'ボタンの大きさ'), ...PC ? [this.#full()] : [this.#row('ボタンの配置', ['変える'], () => -1, () => this.go('place')).row])
    this.#tab('画質', this.#pick('quality', '細かさ', ['低', '中', '高']), this.#pick('shadow', '影', ['なし', '低', '高']), this.#pick('frames', '1秒のコマ数', ['30', '60', '最大']), this.#pick('stats', 'FPSの表示', ['なし', 'FPS', 'くわしく']))
    this.#tab('音', this.#bar('volume', '全体'), this.#bar('nature', '自然の音'))
    this.#tabs[0]!.open()

    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement) { if (this.#scene === 'play') this.open() }
      else if (this.#scene !== 'play' && this.#scene !== 'start') document.exitPointerLock()      // 頼んだ固定が、板を開いたあとで届いた
    })
    addEventListener('keydown', e => {
      if (this.#scene === 'bag' || this.#scene === 'code' || this.#scene === 'sketch' || this.#scene === 'atlas') {
        const a = actionOf(settings, e.code)
        if (e.code !== 'Escape' && a !== 'use' && a !== 'bag' && (a !== 'map' || this.#scene !== 'atlas')) return
        e.preventDefault()
        if (!e.repeat) this.shut()
        return
      }
      if (e.code !== 'Escape' || e.repeat || this.#wait || document.pointerLockElement || performance.now() - this.#opened < ESC) return
      if (this.#scene === 'settings') this.close(); else if (this.#scene === 'play' || this.#scene === 'map') this.open()
    })
    // このページを配った所で、みんなで遊べるか
    fetch('online').then(async r => { find('#start .online').hidden = !r.ok || await r.text() !== 'yes' }, () => {})
  }

  get scene() { return this.#scene }
  go(scene: Scene, note = '') {
    this.#scene = document.body.dataset.scene = scene
    find('#start .note').textContent = note
    if (scene !== 'play' && document.pointerLockElement) document.exitPointerLock()
    this.#show(scene)
  }
  busy(on: boolean) { find('#start').toggleAttribute('data-busy', on) }
  open() {
    this.#back = this.#scene
    this.#opened = performance.now()
    find('#settings').toggleAttribute('data-playing', this.#scene !== 'start')
    this.go('settings')
  }
  close() {
    this.#stop()
    if (this.#back === 'play') this.lock()
    this.go(this.#back)
  }
  // 持ち物か数字ボタンか看板か地図を閉じて、遊びに戻る
  shut() {
    this.#opened = performance.now()
    this.lock()
    this.go('play')
  }
  // マウスのときだけ固定する。断られたら、次に画面を押したときに固定する (controls.ts)
  lock() { if (PC) this.#area.requestPointerLock()?.catch?.(() => {}) }

  // タブを1枚足す。開いているのは、いつも1枚だけ
  #tab(name: string, ...rows: HTMLElement[]) {
    const tab = make('button', name), page = make('div', '', ...rows), open = () => {
      this.#stop()
      for (const t of this.#tabs) { t.page.hidden = t.page !== page; t.tab.setAttribute('aria-selected', String(t.page === page)) }
    }
    tab.setAttribute('role', 'tab')
    page.setAttribute('role', 'tabpanel')
    page.setAttribute('aria-label', name)
    press(tab, open)
    this.#tabs.push({ open, page, tab })
    find('#settings nav').append(tab)
    find('#settings .pages').append(page)
    return page
  }

  #bar(name: keyof typeof RANGE, label: string) {
    const [low, high, step] = RANGE[name], input = make('input'), count = make('b'), row = make('label', label, input, count)
    Object.assign(input, { type: 'range', min: low, max: high, step, value: settings[name] })
    const put = () => {
      settings[name] = Number(input.value)
      input.style.setProperty('--part', `${(settings[name] - low) / (high - low) * 100}%`)
      count.textContent = settings[name].toFixed(2)
    }
    put()
    input.addEventListener('input', () => { put(); changed() })
    // iPhoneは、つまみの外を押しても動かないので、押した所に合わせる
    let held = -1
    const slide = (e: PointerEvent) => {
      if (e.pointerId !== held) return
      const r = input.getBoundingClientRect()
      input.value = String(low + (e.clientX - r.left) / r.width * (high - low))
      put()
      changed()
    }
    row.addEventListener('pointerdown', e => {
      if (e.button || e.clientX < input.getBoundingClientRect().left - 8) return
      held = e.pointerId
      row.setPointerCapture(held)
      slide(e)
    })
    row.addEventListener('pointermove', slide)
    for (const end of ['pointerup', 'pointercancel'] as const) row.addEventListener(end, () => { held = -1 })
    return row
  }

  #pick(name: keyof typeof CHOICE, label: string, words: string[]) {
    const { row, show } = this.#row(label, words, () => CHOICE[name].findIndex(v => v === settings[name]), n => { settings[name] = CHOICE[name][n]!; show(); changed() })
    return row
  }
  // 全画面は残さず、今の様子を見せる (Escで外れることもある)
  #full() {
    const { row, show } = this.#row('全画面', ['なし', 'あり'], () => +!!document.fullscreenElement, n => { (n ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => {}) })
    document.addEventListener('fullscreenchange', show)
    return row
  }
  #row(label: string, words: string[], now: () => number, pick: (n: number) => void) {
    const buttons = words.map(w => make('button', w)), show = () => buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(n === now())))
    buttons.forEach((b, n) => press(b, () => { if (n !== now()) pick(n) }))
    show()
    return { row: make('div', label, make('span', '', ...buttons)), show }
  }

  // キー。押してから、新しいキーかマウスの印を押すと替わる
  #keys() {
    const keys = ACTIONS.map(([action, label]) => { const key = make('button'); press(key, () => this.#listen(action, key)); return { action, key, row: make('div', label, key) } })
    const show = () => keys.forEach(({ action, key }) => { key.textContent = nameOf(settings.keys[action]) })
    const take = (e: Event, code: string) => {
      const w = this.#wait
      if (!w) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (code !== 'Escape') {
        if (!canBind(code)) return
        bind(settings, w.action, code)
        changed()
      }
      this.#stop()
      show()
    }
    addEventListener('keydown', e => take(e, e.code), true)
    addEventListener('pointerdown', e => {
      if (!this.#wait) return
      take(e, 'Mouse' + e.button)
      addEventListener('pointerup', v => v.stopImmediatePropagation(), { capture: true, once: true })
    }, true)
    show()
    return keys.map(k => k.row)
  }
  #listen(action: Action, key: HTMLElement) {
    this.#stop()
    this.#wait = { action, key }
    key.setAttribute('aria-pressed', 'true')
    key.blur()
  }
  #stop() {
    this.#wait?.key.removeAttribute('aria-pressed')
    this.#wait = null
  }
}
