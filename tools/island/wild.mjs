// 最初の土地と、後から足した土地に、木と岩、道ばたと廃墟のそばのドラム缶と木箱を散らす。content/island.json の wild と lands → assets/wild.json。位置はマスの角 [東, 南] と向き。
import { settle } from '#shared/settle.ts'
import { sitesOf } from '#shared/sites.ts'
import { PONDS, shoreOf } from '#shared/water.ts'
import { hash, layers, mix, smooth } from './noise.mjs'

const CELL = .5, GRID = 12, TRY = 4000, EDGE = 50      // 1マス、近くの物を探す升目 (m)、道ばたと廃墟のそばに1つ置くために試す回数、木がまばらになる端の幅 (m)

export function makeWild({ start, lands, wild, seed, pads, harbor }, { kind, height, road }, { N, STEP, HALF }) {
  const { spawns } = start, placed = [], grid = new Map(), things = {}, bad = [], say = []
  const key = (x, z) => Math.floor(x / GRID) * 4096 + Math.floor(z / GRID)
  const kindAt = (x, z) => kind[Math.round((z + HALF) / STEP) * N + Math.round((x + HALF) / STEP)]
  const field = (name, x, z) => layers(x / wild.fields[name].size, z / wild.fields[name].size, seed + wild.fields[name].seed, 3)
  // 物どうしのすき間 (m)。重なれば負
  const gap = (a, b) => Math.hypot(Math.max(0, a.low[0] - b.high[0], b.low[0] - a.high[0]), Math.max(0, a.low[1] - b.high[1], b.low[1] - a.high[1]))
  const near = (x, z) => [-1, 0, 1].flatMap(u => [-1, 0, 1].flatMap(v => grid.get(key(x + u * GRID, z + v * GRID)) ?? []))

  // 手で置いた物と、平らにした所と、池には置かない
  const { things: fixed, stores } = sitesOf(height), taken = [...pads.list, ...harbor.quays].map(([x, z, w, d]) => ({ pad: true, low: [x - w / 2, z - d / 2], high: [x + w / 2, z + d / 2] }))
  for (const p of PONDS) { const line = shoreOf(p, 40); taken.push({ low: [0, 1].map(k => Math.min(...line.map(q => q[k]))), high: [0, 1].map(k => Math.max(...line.map(q => q[k]))) }) }
  for (const t of [...fixed, ...stores]) {
    if (t.drop > wild.pass / 3) bad.push(`${t.model} の下の地面が ${t.drop.toFixed(2)}m ちがう`)
    taken.push({ low: [0, 2].map(k => Math.min(...t.boxes.map(b => b.low[k]))), high: [0, 2].map(k => Math.max(...t.boxes.map(b => b.high[k]))) })
  }

  // 陸の側の端では、だんだんまばらにする (海の側と、lap で前の土地へ重ねる側は、そのまま)。後の土地は、前の土地のまばらな端を、足りない分だけ埋める
  const all = [{ ...start, lap: [1, 1] }, ...lands.list], inside = ({ corner: [a, b], size }, x, z) => x >= a && x <= a + size && z >= b && z <= b + size
  const own = ({ corner: [a, b], size, lap: [north, east] }, x, z) => smooth(0, EDGE, Math.min(x - a, b + size - z, north ? Infinity : z - b, east ? Infinity : a + size - x))
  const thick = (m, x, z) => all.slice(0, m).reduce((left, l) => left * (inside(l, x, z) ? 1 - own(l, x, z) : 1), own(all[m], x, z))
  ;all.forEach((land, m) => wild.groups.forEach((g, n) => {
    const { size } = land, [north, east] = m ? land.lap : [0, 0], corner = [land.corner[0], land.corner[1] - north], deep = [size + east, size + north], total = m ? land.counts[g.name] ?? 0 : g.count
    const models = Object.entries(g.models), sum = models.reduce((sum, [, w]) => sum + w, 0), ruins = fixed.filter(t => g.beside?.includes(t.model)).map(t => t.outer)
    let left = total
    for (let t = 0; t < total * (g.road || g.beside ? TRY : 400) && left; t++) {
      const dice = k => hash(t * 8 + k, n, seed + 90 + m * 1000) / 2 ** 32
      const ruin = ruins[t % ruins.length], from = k => ruin ? mix(ruin.low[k] - g.around, ruin.high[k] + g.around, dice(k / 2)) : corner[k / 2] + dice(k / 2) * deep[k / 2]
      const i = Math.floor(from(0) / CELL), j = Math.floor(from(2) / CELL), x = i * CELL, z = j * CELL
      if (!g.on.includes(kindAt(x, z)) || height(x, z) < g.above) continue
      // かたまりの中ほど濃い
      if (g.field ? dice(2) > (g.stray + (1 - g.stray) * smooth(...g.from, field(g.field, x, z))) * thick(m, x, z) : m && dice(2) > thick(m, x, z)) continue
      let pick = dice(3) * sum
      const model = models.find(([, w]) => (pick -= w) < 0)[0], thing = settle(model, i, j, Math.floor(dice(4) * 4), height)
      if (thing.drop > g.drop) continue
      const low = [0, 2].map(k => Math.min(...thing.boxes.map(b => b.low[k]))), high = [0, 2].map(k => Math.max(...thing.boxes.map(b => b.high[k])))
      const me = { low, high, apart: g.apart }
      if (high[0] > corner[0] + deep[0] || high[1] > corner[1] + deep[1] || spawns.some(([a, b]) => gap(me, { low: [a, b], high: [a, b] }) < wild.clear)) continue
      if ([low, high, [low[0], high[1]], [high[0], low[1]]].some(p => road(...p) < (g.road?.[0] ?? wild.road))) continue
      if (g.road && road((low[0] + high[0]) / 2, (low[1] + high[1]) / 2) > g.road[1]) continue
      if (taken.some(o => !(o.pad && ruin) && gap(me, o) < wild.pass)) continue
      if (near(x, z).some(o => gap(me, o) < Math.max(wild.pass, Math.min(g.apart, o.apart)))) continue
      const list = grid.get(key(x, z))
      if (list) list.push(me); else grid.set(key(x, z), [me])
      placed.push(me)
      ;(things[model] ??= []).push(i, j, thing.turn)
      left--
    }
    if (left) bad.push(`${land.name ?? '最初の土地'} ${g.name}: ${left}個置けない`)
  }))

  // 何も無い平らな土地が、家のために残っているか (7.5m四方)
  for (const { name = '最初の土地', corner, size } of all) {
    let land = 0, open = 0
    for (let z = corner[1] + 4; z < corner[1] + size; z += 4) for (let x = corner[0] + 4; x < corner[0] + size; x += 4) {
      if (height(x, z) <= 0) continue
      land++
      const ys = [-3.75, 0, 3.75].flatMap(u => [-3.75, 0, 3.75].map(v => height(x + u, z + v))), home = { low: [x - 3.75, z - 3.75], high: [x + 3.75, z + 3.75] }
      if (Math.min(...ys) > .8 && Math.max(...ys) - Math.min(...ys) <= 2 && kindAt(x, z) < 2 && ![...near(x, z), ...taken].some(o => gap(home, o) <= 0)) open++
    }
    const share = Math.round(open / land * 100)
    say.push(`${name}: 家を建てられる所が${share}%残る`)
    if (share < wild.open) bad.push(`${name}: 家を建てられる所が${share}%しか残らない`)
  }
  say.push(`置いた物 ${placed.length}個`)
  return { things, bad, say }
}
