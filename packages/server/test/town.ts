// 重い世界の試験の土台。段階を混ぜた4階建てを、島に部品の上限 (2万枚) まで建て、家ごとに管理箱と炉を置く。
import island from '#content/island.json' with { type: 'json' }
import table from '#content/pieces.json' with { type: 'json' }
import type { Place } from '#shared/move.ts'
import { GRADES, TALL, type Cell } from '#shared/piece.ts'
import type { Rows } from '#server/keep.ts'

export type Part = [kind: string, at: Cell, floor: number]
export const WIDTH = 5, FLOORS = 4

// 5×5枚の家の全部の部品。h = 土台の段。支えになる順に並ぶ。真ん中に間仕切り、階段の上は吹きぬけ
export function house(i: number, h: number, j: number): Part[] {
  const all: Part[] = [], at = (x: number, y: number, z: number, turn = 0): Cell => ({ i: i + x * 3, h: h + y, j: j + z * 3, turn }), row = [0, 1, 2, 3, 4]
  for (const x of row) for (const z of row) all.push(['base', at(x, 0, z), 0])
  for (let k = 0; k < FLOORS; k++) {
    const y = 1 + k * TALL, odd = k % 2, stair = odd ? 0 : 4, from = odd ? 2 : 1
    for (const n of row) {
      all.push([n === 2 && !k ? 'doorway' : n % 2 ? 'window' : 'wall', at(n, y, 5), k], ['wall', at(n, y, 0, 2), k], ['wall', at(0, y, n, 3), k], [n % 2 ? 'window' : 'wall', at(5, y, n, 1), k])
      if (n !== 2) all.push(['wall', at(2, y, n, 1), k], ['wall', at(3, y, n, 1), k]); else all.push(['doorway', at(2, y, n, 1), k], ['doorway', at(3, y, n, 1), k])
    }
    if (!k) all.push(['door', at(2, y, 5), k])
    all.push(['stairs', at(stair, y, from, odd ? 2 : 0), k])
    for (const x of row) for (const z of row) if (x !== stair || z !== from && z !== from + 1) all.push(['floor', at(x, y + 5, z), k])
  }
  return all
}

// 家の場所。step = 家どうしの間かく (マス)
export function* lots(place: Place, step: number): Generator<Cell> {
  const [x, z] = island.start.spawns[0] as [number, number]
  const spots: [number, number][] = []
  for (let a = -20; a <= 20; a++) for (let b = -20; b <= 20; b++) spots.push([Math.round(x * 2) + a * step, Math.round(z * 2) + b * step])
  spots.sort((p, q) => Math.hypot(p[0] / 2 - x, p[1] / 2 - z) - Math.hypot(q[0] / 2 - x, q[1] / 2 - z))
  for (const [i, j] of spots) {
    if (Math.hypot(i / 2 + 3.75 - x, j / 2 + 3.75 - z) < 10) continue      // 目覚める所は空ける
    let low = Infinity, high = -Infinity
    for (let a = 0; a <= 15; a += 3) for (let b = 0; b <= 15; b += 3) { const y = place.height((i + a) / 2, (j + b) / 2); low = Math.min(low, y); high = Math.max(high, y) }
    const h = Math.ceil(high * 2) - 1
    if (low > .1 && h / 2 - low <= table.legs) yield { i, h, j, turn: 0 }
  }
}

// 保存の行。world.load で読む
export function town(place: Place, step: number, most = table.most) {
  const pieces: unknown[][] = [], builds: object[] = [], stores: object[] = [], homes: Cell[] = []
  let id = 0, box = 1000
  for (const lot of lots(place, step)) {
    const parts = house(lot.i, lot.h, lot.j), n = homes.length
    if (pieces.length + parts.length > most) break
    homes.push(lot)
    for (const [kind, at, k] of parts) { const grade = kind === 'door' ? 1 : (k + n) % GRADES.length; pieces.push([++id, kind, GRADES[grade]!.id, at.i, at.h, at.j, at.turn, GRADES[grade]!.hp, 0]) }
    const put = (kind: string, x: number, z: number, lit: boolean, slots: unknown[], more = {}) => {
      builds.push({ id: ++box, kind, i: (lot.i + x) * 2, j: (lot.j + z) * 2, turn: 0, y: (lot.h + 1) / 2, lit, fire: { left: 0, ash: 0, melt: 0 }, ...more })
      stores.push({ at: String(box), slots, back: 0 })
    }
    put('prop_base_cabinet', 7, 1, false, [['wood', 1000, 0], ['stone', 1000, 0], ['iron', 1000, 0]], { hp: 250, known: [], rest: {} })
    put('prop_mud_furnace', 1, 1, true, [['wood', 1000, 0], ['iron_ore', 1000, 0]])
  }
  const rows: Rows = new Map(Object.entries({ tick: 1, pieces, builds, stores, harvest: [], floor: [] }).map(([name, v]) => [name, JSON.stringify(v)]))
  return { rows, homes, count: pieces.length }
}
