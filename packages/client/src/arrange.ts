// スマホの印の置き場所。配置の画面 (scene が place) で引きずって動かし、設定に残す。
import { press } from './menu.ts'
import { SPOTS, changed, onSettings, settings, type Spot } from './settings.ts'

const find = (q: string) => document.querySelector<HTMLElement>(q)!
const placeOf: Record<string, string> = { gear: '#gear', open: '#open', map: '#where', slots: '#slots' }      // ほかは #pad の中の名前

export function arrange(done: () => void) {
  const all = SPOTS.map(name => ({ name, e: find(placeOf[name] ?? `#pad .${name}`) }))
  let held: { id: number; name: Spot; e: HTMLElement; x: number; y: number } | null = null      // x と y = 印の左上から指まで
  // 置き場所は、画面の端から端までを0〜1とする。どの大きさの画面でも、はみ出さない
  onSettings(() => {
    for (const { name, e } of all) {
      const at = settings.spots[name]
      e.classList.toggle('moved', !!at)
      if (at) { e.style.setProperty('--x', String(at[0])); e.style.setProperty('--y', String(at[1])) }
    }
  })
  // 配置の画面では、印を押しても働かせない
  addEventListener('pointerdown', e => {
    if (document.body.dataset.scene !== 'place' || !(e.target instanceof Element)) return
    const { target } = e, one = all.find(o => o.e.contains(target))
    if (!one) return
    e.stopImmediatePropagation()
    if (held) return
    const r = one.e.getBoundingClientRect()
    held = { ...one, id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top }
    one.e.classList.add('held')
  }, true)
  addEventListener('pointermove', e => {
    if (e.pointerId !== held?.id) return
    const { offsetWidth: w, offsetHeight: h } = held.e, part = (v: number, room: number) => Math.round(Math.max(0, Math.min(1, v / room)) * 1e4) / 1e4
    settings.spots[held.name] = [part(e.clientX - held.x, innerWidth - w), part(e.clientY - held.y, innerHeight - h)]
    changed()
  })
  for (const end of ['pointerup', 'pointercancel'] as const) addEventListener(end, e => {
    if (e.pointerId !== held?.id) return
    held.e.classList.remove('held')
    held = null
  })
  press(find('#place .reset'), () => { settings.spots = {}; changed() })
  press(find('#place .done'), done)
}
