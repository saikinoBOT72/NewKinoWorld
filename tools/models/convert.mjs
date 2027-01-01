// 1ファイル分の変換。並べて置いた物を分け、近く、中、遠くの形と当たり判定を作って書き出す。
import { writeFileSync } from 'node:fs'
import { panel, twigs } from './far.mjs'
import { read, write } from './glb.mjs'
import { bounds, makeHit } from './hit.mjs'
import { colorField, paint, simplify, solid, weld } from './lod.mjs'
import { Palette } from './palette.mjs'

const NEED = { gun: ['Socket_Grip', 'Socket_Muzzle'], tool: ['Socket_Grip'] }
// 種類ごとの作り方。fine = 遠くの形の細かさ (小さいほど細かい)、min = その下限 (m)、keep = 中くらいで残す割合の下限
const HELD = { fine: .4, min: .012, keep: .15 }, BLOCK = { fine: 1, min: .03, keep: 0 }
const MAKE = { tool: HELD, gun: HELD, creature: { fine: .6, min: .012, keep: 0 }, prop: BLOCK, building: BLOCK, nature: BLOCK }
const TREE = .2, NONE = { pos: [], normal: [], uv: [], index: [] }
// 床、壁、屋根の厚みの中に入れて、継ぎ目の光をふさぐ薄い板。マスの大きさから決まる
const SEAL = { '3,1,3': [[-.752, .25, -.752], [.752, .25, -.752], [.752, .25, .752], [-.752, .25, .752]], '3,6,1': [[-.75, -.05, 0], [.75, -.05, 0], [.75, 3, 0], [-.75, 3, 0]], '3,3,3': [[-.752, 0, .752], [.752, 0, .752], [.752, 1.504, -.752], [-.752, 1.504, -.752]] }
const r3 = v => Math.round(v * 1000) / 1000 || 0
const fail = text => { throw new Error(text) }

// 板を足す。色は、その物のいちばん暗い所
function seal(g, corners, at, rgb) {
  const n = g.pos.length / 3, bright = i => rgb([g.uv[i * 2], g.uv[i * 2 + 1]]).reduce((a, b) => a + b), [, y, z] = corners[2].map((v, k) => v - corners[0][k]), side = [0, -z, y].map(v => v / Math.hypot(y, z) || 0)
  let dark = 0
  for (let i = 1; i < n; i++) if (bright(i) < bright(dark)) dark = i
  const join = (list, more) => Float32Array.from([...list, ...more])
  return { ...g, pos: join(g.pos, corners.flatMap(c => c.map((v, k) => v - at[k]))), normal: join(g.normal, corners.flatMap(() => side)), uv: join(g.uv, corners.flatMap(() => [g.uv[dark * 2], g.uv[dark * 2 + 1]])), index: Uint32Array.from([...g.index, n, n + 2, n + 1, n, n + 3, n + 2]) }
}

// 並べて置いた物を、1つずつに分けて原点へ戻す。原点 = マスの中心 (分けた物は最初の部品の支点。low = そこから底までの高さ、back = 壁に付ける物を、中心から後ろへ寄せる長さ)、地面の高さ
function cut(name, src, set) {
  if (!set.split) {
    const { cells, cells_center: c = [0, 0] } = src.cells ?? {}
    return [{ id: name, origin: [c[0], set.low ?? 0, -c[1]], parts: src.parts.filter(p => !set.without?.includes(p.name)), sockets: src.sockets, size: cells && [cells[0], cells[2], cells[1]] }]
  }
  // without = 使わない部品。目印ごと捨てる
  const groups = [...Object.entries(set.split), ...(set.without ?? []).map(n => [null, { parts: [n] }])].map(([key, g]) => {
    const parts = g.parts.map(n => src.parts.find(p => p.name === n) ?? fail(`${name}: 部品 ${n} が無い`))
    return { id: key && `${name}_${key}`, origin: parts[0].at.map((v, k) => v + (k === 1 ? g.low ?? 0 : k === 2 ? g.back ?? 0 : 0)), parts, sockets: [], size: g.size, scale: g.scale, boxes: g.boxes, all: g.all, rungs: g.rungs, hit: g.hit }
  })
  const rest = src.parts.filter(p => !groups.some(g => g.parts.includes(p)))
  if (rest.length) fail(`${name}: どこにも入らない部品 ${rest.map(p => p.name)}`)
  for (const s of src.sockets) {      // 目印は、いちばん近い物に付ける
    const far = g => Math.hypot(g.origin[0] - s.at[0], g.origin[2] - s.at[2])
    const g = groups.reduce((a, b) => far(b) < far(a) ? b : a)
    const short = s.name.split('_').slice(0, 2).join('_')
    g.sockets.push({ name: g.sockets.some(o => o.name === short) ? s.name : short, at: s.at })      // 1つに2つ付けば、2つ目は番号を残す
  }
  return groups.filter(g => g.id)
}

export async function convert({ dir, out, name, set, row, width, palette }) {
  const src = await read(`${dir}/${name}.glb`), type = name.split('_')[0], models = {}, warn = []
  if (Buffer.compare(Buffer.from(src.color), Buffer.from(palette.colors[row]))) fail(`${name}: 色見本がほかと違う`)

  for (const m of cut(name, src, set)) {
    const at = m.parts.map(p => p.at.map((v, k) => r3(v - m.origin[k])))
    const points = m.parts.flatMap((p, n) => Array.from(p.pos, (v, i) => v + at[n][i % 3]))
    const [lo, hi] = bounds(points), long = Math.hypot(...hi.map((v, k) => v - lo[k]))
    // 形のずれは物の大きさに合わせる。大きい物でも、中3cm、遠く12cmまで
    const how = { ...MAKE[type], ...set.make }
    const big = set.hit === 'trunk' ? Math.max(1, hi[1] / 9) : 1      // 9mより高い木は、その分だけ粗く、遠くまで近くの形を使う
    const e1 = Math.min(.03, Math.max(.005, long * .008)) * big, cell = Math.max(how.min, Math.min(.1, long * .02) * how.fine)
    const e2 = cell * (how.fine < 1 ? 1 : 1.25) * big
    const parts = m.parts.map((p, n) => {
      const near = { ...p, uv: Palette.move(p.uv, row, width) }, thin = weld(p.pos, p.index)
      const color = colorField(near, Math.max(e1, cell / 2))
      return {
        name: p.name, at: at[n], pos: p.pos, index: p.index,
        levels: [near, paint(simplify(thin, e1, how.keep), color, palette.rgb, e1), paint(solid(thin, cell, e2, how.fine < 1 ? 0 : Math.max(80, p.index.length / 3 * .05), color, palette.rgb), color, palette.rgb, cell)],
      }
    })
    const error = [e1, e2]
    if (set.hit === 'trunk') {      // 木は遠くを2段にする
      error[2] = TREE * big
      parts.forEach((p, n) => {
        const color = colorField(p.levels[0], .12), stem = p.name !== 'Leaves', far = how => paint(twigs(p, how), color, palette.rgb, .05)
        p.levels.splice(2, 1, far({ stem, trunk: .06 * big }), far({ stem, keep: 70, one: true, trunk: .15 * big }))
      })
    } else if (type === 'building' && !['mesh', 'boxes', 'stairs'].includes(set.hit)) {      // 建材は、いちばん大きい部品に全部まとめる
      const main = parts.reduce((a, b) => a.index.length > b.index.length ? a : b), all = { pos: Float32Array.from(points), uv: [], index: [] }
      let from = 0
      for (const p of parts) { all.uv.push(...p.levels[0].uv); for (const i of p.index) all.index.push(i + from); from += p.pos.length / 3; p.levels[2] = NONE }
      main.levels[2] = panel({ ...all, index: new Uint32Array(all.index) }, { size: m.size, slope: set.hit === 'slope', rgb: palette.rgb })
      main.levels[2].pos = main.levels[2].pos.map((v, i) => v - main.at[i % 3])
    }
    for (const p of parts) if (p.levels[2].index.length > p.levels[1].index.length) p.levels[2] = p.levels[1]      // 細い棒は、もとの方が軽い
    const gap = type === 'building' && !set.hole && (!set.hit || set.hit === 'slope') && SEAL[m.size]
    if (gap) { const main = parts.reduce((a, b) => a.index.length > b.index.length ? a : b); main.levels = main.levels.map(g => seal(g, gap, main.at, palette.rgb)) }
    // scale = 何倍にするか。遠くの形の作り方は元の大きさで決め、できた物を全部のばす
    const k = m.scale ?? set.scale ?? 1, size = m.size?.map(v => Math.ceil(v * k)), grow = list => list.map(v => v * k)
    if (k !== 1) {
      for (const p of parts) { p.at = grow(p.at).map(r3); p.pos = grow(p.pos); p.levels = p.levels.map(g => ({ ...g, pos: grow(g.pos) })) }
      for (const list of [points, lo, hi, error]) list.forEach((v, i) => { list[i] = v * k })
    }
    const { file, ...hit } = makeHit(m.hit ?? set.hit, { type, parts, points, size, hole: set.hole, boxes: m.boxes ?? set.boxes, all: m.all ?? set.all, rungs: m.rungs }) ?? {}
    writeFileSync(`${out}/${m.id}.glb`, await write(parts))
    if (file) writeFileSync(`${out}/${m.id}.hit`, file)

    const sockets = Object.fromEntries(m.sockets.map(s => [s.name, s.at.map((v, n) => r3((v - m.origin[n]) * k))]))
    if (Object.keys(sockets).length !== m.sockets.length) fail(`${m.id}: 目印の名前が重なる`)
    for (const s of set.split ? [] : NEED[type] ?? []) if (!sockets[s]) warn.push(`${m.id}: ${s} が無い`)
    if (type === 'creature') for (const p of parts) if (p.levels.some(g => !g.index.length)) warn.push(`${m.id}: 遠くで ${p.name} が消える`)
    models[m.id] = {
      tris: parts[0].levels.map((_, i) => parts.reduce((n, p) => n + p.levels[i].index.length / 3, 0)),
      error: error.map(r3), size: size ?? null, box: [...lo, ...hi].map(r3),
      parts: Object.fromEntries(parts.map(p => [p.name, p.at])), sockets,
      hit: Object.keys(hit).length ? hit : null,
    }
  }
  return { models, warn }
}
