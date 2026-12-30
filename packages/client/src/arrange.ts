// スマホの印の置き場所。配置の画面 (scene が place) で引きずって動かし、押して選ぶと大きさも変えられる。設定に残す。
import { press } from './menu.ts'
import { LARGE, SPOTS, changed, onSettings, settings, type Spot } from './settings.ts'

const STEP = .1
const find = (q: string) => document.querySelector<HTMLElement>(q)!
const placeOf: Record<string, string> = { gear: '#gear', open: '#open', map: '#where', slots: '#slots' }      // ほかは #pad の中の名前

export function arrange(done: () => void) {
  const all = SPOTS.map(name => ({ name, e: find(placeOf[name] ?? `#pad .${name}`) }))
  const less = find('#place .less') as HTMLButtonElement, more = find('#place .more') as HTMLButtonElement
  let chosen: { name: Spot; e: HTMLElement } | null = null      // 大きさを変える印
  let held: { id: number; name: Spot; e: HTMLElement; x: number; y: number } | null = null      // x と y = 印の左上から指まで
  // 置き場所は、画面の端から端までを0〜1とする。どの大きさの画面でも、はみ出さない
  onSettings(() => {
    for (const { name, e } of all) {
      const at = settings.spots[name], size = settings.sizes[name]
      e.classList.toggle('sized', !!size)
      e.style.setProperty('--k', String(size ?? 1))
      e.classList.toggle('moved', !!at)
      if (at) { e.style.setProperty('--x', String(at[0])); e.style.setProperty('--y', String(at[1])) }
    }
    document.body.style.setProperty('--belt', String(settings.sizes.slots ?? 1))
    limit()
  })
  function limit() {
    const size = chosen ? settings.sizes[chosen.name] ?? 1 : 0
    less.disabled = size <= LARGE[0]
    more.disabled = !size || size >= LARGE[1]
  }
  function choose(one: typeof chosen) {
    chosen?.e.classList.remove('chosen')
    chosen = one
    one?.e.classList.add('chosen')
    limit()
  }
  // 左上を、画面のここへ
  function put({ name, e }: { name: Spot; e: HTMLElement }, x: number, y: number) {
    const part = (v: number, room: number) => Math.round(Math.max(0, Math.min(1, v / room)) * 1e4) / 1e4
    settings.spots[name] = [part(x, innerWidth - e.offsetWidth), part(y, innerHeight - e.offsetHeight)]
    changed()
  }
  // 真ん中を動かさずに、大きさを変える
  function resize(step: number) {
    if (!chosen) return
    const { name, e } = chosen, r = e.getBoundingClientRect()
    settings.sizes[name] = Math.round(Math.max(LARGE[0], Math.min(LARGE[1], (settings.sizes[name] ?? 1) + step)) * 100) / 100
    changed()
    put(chosen, r.left + (r.width - e.offsetWidth) / 2, r.top + (r.height - e.offsetHeight) / 2)
  }
  // 配置の画面では、印を押しても働かせない
  addEventListener('pointerdown', e => {
    if (document.body.dataset.scene !== 'place' || !(e.target instanceof Element)) return
    const { target } = e, one = all.find(o => o.e.contains(target))
    if (!one) return
    e.stopImmediatePropagation()
    if (held) return
    const r = one.e.getBoundingClientRect()
    held = { ...one, id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top }
    choose(one)
  }, true)
  addEventListener('pointermove', e => {
    if (e.pointerId !== held?.id) return
    put(held, e.clientX - held.x, e.clientY - held.y)
  })
  for (const end of ['pointerup', 'pointercancel'] as const) addEventListener(end, e => {
    if (e.pointerId === held?.id) held = null
  })
  press(less, () => resize(-STEP))
  press(more, () => resize(STEP))
  press(find('#place .reset'), () => { settings.spots = {}; settings.sizes = {}; choose(null); changed() })
  press(find('#place .done'), () => { choose(null); done() })
}
