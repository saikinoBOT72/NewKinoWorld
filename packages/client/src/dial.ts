// 扉の錠の数字ボタン。4つ押すと送る。開いた錠の印なら番号を決め、閉じた錠の印なら番号を入れる。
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

  // send = 番号を送る、away = 錠を外す
  constructor(send: (id: number, code: number) => void, away: (id: number) => void) {
    this.#send = send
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
      if (document.body.dataset.scene !== 'code' || e.repeat) return
      if (n) this.#push(n); else if (e.code === 'Backspace') this.#back(); else return
      e.preventDefault()
    })
  }

  // choose = 番号を決める。違えば、入れる
  open(id: number, choose: boolean) {
    this.#id = id
    this.#box.classList.toggle('choose', choose)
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
