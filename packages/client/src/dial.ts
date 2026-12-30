// 扉の錠の画面。番号の錠は数字ボタンで、4つ押すと送る。開いた錠の印なら番号を決め、閉じた錠の印なら番号を入れる。鍵の錠は、合鍵を作るか外す。
import { KEY, SPARE } from '#shared/items.ts'
import { ASK } from '#shared/protocol.ts'
import { press } from './menu.ts'

const LONG = 4, SHAKE = 420      // けた数、まちがえて揺れる時間 (ミリ秒)
const BACK = '<svg viewBox="0 0 24 24"><path d="M8 5h13v14H8l-6-7zM11.500 9l6 6M17.500 9l-6 6"/></svg>'
const AWAY = '<svg viewBox="0 0 24 24"><path d="M12 14V3M7 7.500L12 3l5 4.500M4 12v9h16v-9"/></svg>'

export class Dial {
  #box = document.getElementById('code')!
  #cells = [...this.#box.querySelectorAll('b')]
  #id = 0
  #text = ''
  #send: (id: number, code: number) => void
  #copy = this.#box.querySelector<HTMLButtonElement>('.copy')!

  // art = 物ごとの絵、send = 番号を送る、away = 錠を外す、spare = 合鍵を作る
  constructor(art: string[], { send, away, spare }: { send(id: number, code: number): void; away(id: number): void; spare(id: number): void }) {
    this.#send = send
    const [key, need] = this.#copy.querySelectorAll('img')
    key!.src = art[KEY]!
    need!.src = art[SPARE.item]!
    this.#copy.querySelector('i')!.textContent = String(SPARE.count)
    press(this.#copy, () => { if (!this.#copy.disabled) spare(this.#id) })
    const keys = [...'123456789'].map(n => [n, n, () => this.#push(n)] as const)
    for (const [name, inside, run] of [...keys, ['外す', AWAY, () => away(this.#id)], ['0', '0', () => this.#push('0')], ['消す', BACK, () => this.#back()]] as const) {
      const b = document.createElement('button')
      b.innerHTML = inside
      b.setAttribute('aria-label', name)
      if (inside === AWAY) b.className = 'off'
      press(b, run)
      this.#box.querySelector('.keys')!.append(b)
    }
    addEventListener('keydown', e => {
      const n = e.code.match(/^(?:Digit|Numpad)(\d)$/)?.[1]
      if (document.body.dataset.scene !== 'code' || e.repeat || this.#box.classList.contains('spare')) return
      if (n) this.#push(n); else if (e.code === 'Backspace') this.#back(); else return
      e.preventDefault()
    })
  }

  // ask = 番号を入れるか、決めるか、合鍵を作るか (ASK)、had = 持っている合鍵の材料
  open(id: number, ask: number, had: number) {
    this.#id = id
    this.#copy.disabled = had < SPARE.count
    this.#box.classList.toggle('choose', ask !== ASK.enter)
    this.#box.classList.toggle('spare', ask === ASK.keys)
    this.#show('')
  }
  wrong() {
    this.#box.classList.add('no')
    setTimeout(() => this.#show(''), SHAKE)
  }

  #push(n: string) {
    if (this.#text.length >= LONG) return
    this.#show(this.#text + n)
    if (this.#text.length === LONG) this.#send(this.#id, Number(this.#text))
  }
  #back() { if (this.#text.length < LONG) this.#show(this.#text.slice(0, -1)) }      // 送ったあとは、返事を待つ
  #show(text: string) {
    this.#text = text
    this.#box.classList.remove('no')
    this.#cells.forEach((c, n) => { c.textContent = text[n] ?? '' })
  }
}
