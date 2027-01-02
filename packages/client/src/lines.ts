// 線の地図。海岸と池は太く、12mごとの高さは薄く、道と建物も白で描く。倒れたあとの地図 (chart.ts) と、生きている間の地図 (atlas.ts) が使う。
import type { Land } from '#shared/land.ts'
import type { Thing } from '#shared/settle.ts'
import { PONDS, shoreOf } from '#shared/water.ts'

const CELL = 5, STEP = 12, ROAD = 3, HOUSE = 6      // 線を調べる細かさ (画素)、高さの線の間かく (m)、道の地面の種類、建物の印の下限 (画素)

const HOUSES = ['building_store', 'building_fuel_stop', 'building_town_house_shell', 'building_farmhouse_shell', 'building_watchtower_stand', 'building_motel_shell', 'building_barn_silo_shell', 'building_plane_wreck_shell', 'building_diner_shell', 'building_power_pylon_whole', 'building_power_pylon_broken', 'building_power_pylon_fallen', 'building_water_tower_stand', 'building_cargo_ship_hull', 'building_dock_crane_work', 'building_dock_crane_worn', 'building_container_yard_stack', 'building_warehouse_teal', 'building_warehouse_red', 'building_harbor_office_house', 'building_harbor_pier', 'building_harbor_tug', 'building_harbor_gate_house']      // 印を描く建物

export interface View { x: number; z: number; scale: number }      // 真ん中の場所と、1mの画素
export type Paint = (c: HTMLCanvasElement, view: View, w: number, h: number) => void

export function painter(land: Land, things: Thing[]): Paint {
  const roads: number[] = []
  land.kind.forEach((k, n) => { if (k === ROAD) roads.push(n % land.points * land.step - land.half, Math.floor(n / land.points) * land.step - land.half) })
  return (c, { x, z, scale }, w, h) => {
    const g = c.getContext('2d')!, dense = Math.min(2, devicePixelRatio)
    c.width = w * dense
    c.height = h * dense
    g.scale(dense, dense)
    const wx = (px: number) => x + (px - w / 2) / scale, wz = (py: number) => z + (py - h / 2) / scale, px = (v: number) => w / 2 + (v - x) * scale, py = (v: number) => h / 2 + (v - z) * scale
    // 調べる点を世界に止め、動かしても線がゆれないようにする
    const left = -(((x * scale - w / 2) % CELL + CELL) % CELL), top = -(((z * scale - h / 2) % CELL + CELL) % CELL), across = Math.ceil(w / CELL) + 2, down = Math.ceil(h / CELL) + 2, high = Float32Array.from({ length: across * down }, (_, k) => { const a = wx(left + k % across * CELL), b = wz(top + Math.floor(k / across) * CELL); return Math.max(Math.abs(a), Math.abs(b)) < land.half ? land.height(a, b) : -9 })
    const coast = new Path2D(), hills = new Path2D()
    for (let j = 0; j < down - 1; j++) for (let i = 0; i < across - 1; i++) {
      const k = j * across + i, v = [high[k]!, high[k + 1]!, high[k + across + 1]!, high[k + across]!], low = Math.min(...v), most = Math.max(...v)
      for (let level = Math.max(0, Math.ceil(low / STEP) * STEP); level < most; level += STEP) if (level > low || !level && low < 0) cut(level ? hills : coast, v, level, left + i * CELL, top + j * CELL)
    }
    for (const p of PONDS) { shoreOf(p, 28).forEach(([a, b], n) => n ? coast.lineTo(px(a), py(b)) : coast.moveTo(px(a), py(b))); coast.closePath() }
    // 道
    const dot = Math.max(1.200, land.step * scale), way = new Path2D()
    for (let n = 0; n < roads.length; n += 2) { const a = px(roads[n]!), b = py(roads[n + 1]!); if (a > -dot && a < w + dot && b > -dot && b < h + dot) way.rect(a - dot / 2, b - dot / 2, dot, dot) }
    g.fillStyle = '#ffffff73'
    g.fill(way)      // 重なっても濃くならないよう、まとめて塗る
    g.strokeStyle = '#ffffff5c'
    g.lineWidth = 1
    g.stroke(hills)
    g.strokeStyle = '#fff'
    g.lineWidth = 2
    g.stroke(coast)
    g.lineWidth = 1.500
    for (const { model, boxes } of things) {
      if (!HOUSES.includes(model)) continue
      const [l, t] = [0, 2].map(n => Math.min(...boxes.map(b => b.low[n]!))), [r, b] = [0, 2].map(n => Math.max(...boxes.map(b => b.high[n]!))), wide = Math.max(HOUSE, (r! - l!) * scale), deep = Math.max(HOUSE, (b! - t!) * scale)
      g.strokeRect(px((l! + r!) / 2) - wide / 2, py((t! + b!) / 2) - deep / 2, wide, deep)
    }
  }
}

// 四角の角の高さ (左上から右回り) から、level の線を1〜2本引く
function cut(path: Path2D, v: number[], level: number, x: number, y: number) {
  const ends: number[][] = [], corner = [[0, 0], [1, 0], [1, 1], [0, 1]]
  for (let n = 0; n < 4; n++) {
    const a = v[n]!, b = v[(n + 1) % 4]!, p = corner[n]!, q = corner[(n + 1) % 4]!
    if (a < level === b < level) continue
    const t = (level - a) / (b - a)
    ends.push([x + (p[0]! + (q[0]! - p[0]!) * t) * CELL, y + (p[1]! + (q[1]! - p[1]!) * t) * CELL])
  }
  for (let n = 0; n + 1 < ends.length; n += 2) { path.moveTo(ends[n]![0]!, ends[n]![1]!); path.lineTo(ends[n + 1]![0]!, ends[n + 1]![1]!) }
}
