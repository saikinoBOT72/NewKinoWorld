// 施設どうしをつなぐ線の全部。つないだ先まで電気が届き、足りる分だけ、番号の小さい灯りから点く。余りは電池へ入り、足りない分は電池から出る。切ってあるスイッチは、何も通さない。
import { drawOf, giveOf, kindOf, type Station } from '#shared/station.ts'
import { joins, type Wire } from '#shared/wire.ts'
import type { Tie } from '#shared/protocol.ts'

export class Wires {
  all: Wire[] = []
  #news: Tie[] = []
  flows = new Map<number, number>()      // 電池に入る電気。出るなら負
  #due = true      // 数え直すか

  stir() { this.#due = true }
  // つなぐか、もうつないであれば外す
  turn(a: number, b: number) {
    const gone = this.all.some(w => joins(w, a, b))
    this.all = gone ? this.all.filter(w => !joins(w, a, b)) : [...this.all, [a, b]]
    this.#news.push({ a, b, gone })
    this.stir()
  }
  // 施設が無くなった
  drop(id: number) { for (const [a, b] of this.all.filter(w => w.includes(id))) this.turn(a, b) }
  load(all: Wire[], has: (id: number) => boolean) { this.all = all.filter(w => w.every(has)) }

  // 点くか消える灯りと扉開けと水くみと炉と、電気が来たか切れたスイッチと、出入りが始まったか止まった電池。変わっていなければ、数えない
  feed(list: () => Station[]): Station[] {
    if (!this.#due) return []
    this.#due = false
    const all = list(), live = fed(all, this.all, this.flows = new Map())
    return all.filter(s => drawOf(s) && s.lit !== live.has(s.id) || kindOf(s).switch && !!s.level !== live.has(s.id) || kindOf(s).cell && s.lit !== this.flows.has(s.id))
  }
  news(): Tie[] { return this.#news.splice(0) }
}

// 電気の届く灯りと扉開けと水くみと炉とスイッチ。flows に、電池の出入りを書く
export function fed(stations: Station[], wires: Wire[], flows = new Map<number, number>()): Set<number> {
  const all = new Map(stations.filter(s => kindOf(s).plug && (s.lit || !kindOf(s).switch)).map(s => [s.id, s])), next = new Map<number, number[]>(), seen = new Set<number>(), lit = new Set<number>()
  for (const [a, b] of wires) for (const [from, to] of [[a, b], [b, a]] as const) { const list = next.get(from); if (list) list.push(to); else next.set(from, [to]) }
  for (const first of all.keys()) {
    if (seen.has(first)) continue
    const group = [first]
    seen.add(first)
    for (const id of group) for (const to of next.get(id) ?? []) if (all.has(to) && !seen.has(to)) { seen.add(to); group.push(to) }
    const kinds = group.sort((a, b) => a - b).map(id => all.get(id)!)
    const made = kinds.reduce((n, s) => n + giveOf(s), 0), cells = kinds.filter(s => kindOf(s).cell && s.level), held = cells.reduce((n, s) => n + kindOf(s).cell!.give, 0)
    let left = made + held
    if (left) for (const s of kinds) if (kindOf(s).switch) lit.add(s.id)
    for (const s of kinds) { const draw = drawOf(s); if (draw && draw <= left) { left -= draw; lit.add(s.id) } }
    const spare = left - held, takers = spare > 0 ? kinds.filter(s => kindOf(s).cell && s.sprouts < 100) : cells      // spare = 余り。足りなければ負
    if (spare) for (const s of takers) flows.set(s.id, spare > 0 ? spare / takers.length : spare * kindOf(s).cell!.give / held)
  }
  return lit
}
