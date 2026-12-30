// 物の名前。マスにマウスを乗せるか、押すと、そのマスの上に出す。名前は、各マスの data-name。
const STAY = 1500      // 指を放すか、持ちかえてから、消えるまで (ミリ秒)
const EDGE = 6      // 画面の端と、マスから離す幅 (画素)

export class Label {
  #tag = document.querySelector<HTMLElement>('#label')!
  #on: HTMLElement | null = null      // 名前を出しているマス
  #until = 0
  #scene = ''
  #was: HTMLElement | null = null      // 置いたときのマス

  constructor() {
    const under = (e: Event) => e.target instanceof Element ? e.target.closest<HTMLElement>('[data-name]') : null
    addEventListener('pointerover', e => { if (e.pointerType === 'mouse') this.show(under(e), Infinity) })
    addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') this.show(under(e), Infinity) })
    for (const end of ['pointerup', 'pointercancel'] as const) addEventListener(end, e => { if (e.pointerType !== 'mouse') this.#until = performance.now() + STAY })
  }

  show(box: HTMLElement | null, until = performance.now() + STAY) {
    this.#on = box
    this.#until = until
    this.#scene = document.body.dataset.scene!
    this.update(performance.now())
  }

  // 毎コマ呼ぶ。中身が替われば名前も替え、画面が替わるか、中身が無くなれば消す
  update(now: number) {
    const name = this.#on?.isConnected && now < this.#until && this.#scene === document.body.dataset.scene ? this.#on.dataset.name ?? '' : ''
    if (!name) this.#on = null
    if (this.#tag.textContent === name && this.#was === this.#on) return
    this.#tag.textContent = name
    this.#was = this.#on
    if (!name) return
    const r = this.#on!.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = this.#tag, top = r.top - h - EDGE
    this.#tag.style.left = `${Math.max(EDGE, Math.min(innerWidth - w - EDGE, r.left + (r.width - w) / 2))}px`
    this.#tag.style.top = `${top < EDGE ? r.bottom + EDGE : top}px`
  }
}
