// 1ファイル分の変換。並べて置いた物を分け、近く、中、遠くの形と当たり判定を作って書き出す。
import { writeFileSync } from 'node:fs'
import { read, write } from './glb.mjs'
import { bounds, makeHit } from './hit.mjs'
import { colorField, paint, simplify, solid, weld } from './lod.mjs'
import { Palette } from './palette.mjs'

const NEED = { gun: ['Socket_Grip', 'Socket_Muzzle'], tool: ['Socket_Grip'] }
// 種類ごとの作り方。fine = 遠くの形の細かさ (小さいほど細かい)、min = その下限 (m)、keep = 中くらいで残す割合の下限
const HELD = { fine: .4, min: .012, keep: .15 }, BLOCK = { fine: 1, min: .03, keep: 0 }
const MAKE = { tool: HELD, gun: HELD, creature: { fine: .6, min: .012, keep: 0 }, prop: BLOCK, building: BLOCK, nature: BLOCK }
const r3 = v => Math.round(v * 1000) / 1000 || 0
const fail = text => { throw new Error(text) }

// 並べて置いた物を、1つずつに分けて原点へ戻す。原点 = マスの中心 (分けた物は最初の部品の支点)、地面の高さ
function cut(name, src, set) {
  if (!set.split) {
    const { cells, cells_center: c = [0, 0] } = src.cells ?? {}
    return [{ id: name, origin: [c[0], 0, -c[1]], parts: src.parts, sockets: src.sockets, size: cells && [cells[0], cells[2], cells[1]] }]
  }
  const groups = Object.entries(set.split).map(([key, g]) => {
    const parts = g.parts.map(n => src.parts.find(p => p.name === n) ?? fail(`${name}: 部品 ${n} が無い`))
    return { id: `${name}_${key}`, origin: parts[0].at, parts, sockets: [], size: g.size }
  })
  const rest = src.parts.filter(p => !groups.some(g => g.parts.includes(p)))
  if (rest.length) fail(`${name}: どこにも入らない部品 ${rest.map(p => p.name)}`)
  for (const s of src.sockets) {      // 目印は、いちばん近い物に付ける
    const far = g => Math.hypot(g.origin[0] - s.at[0], g.origin[2] - s.at[2])
    const g = groups.reduce((a, b) => far(b) < far(a) ? b : a)
    g.sockets.push({ name: s.name.split('_').slice(0, 2).join('_'), at: s.at })
  }
  return groups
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
    const e1 = Math.min(.03, Math.max(.005, long * .008)), cell = Math.max(how.min, Math.min(.1, long * .02) * how.fine)
    const e2 = cell * (how.fine < 1 ? 1 : 1.25)
    const parts = m.parts.map((p, n) => {
      const near = { ...p, uv: Palette.move(p.uv, row, width) }, thin = weld(p.pos, p.index)
      const color = colorField(near, Math.max(e1, cell / 2))
      return {
        name: p.name, at: at[n], pos: p.pos, index: p.index,
        levels: [near, paint(simplify(thin, e1, how.keep), color, palette.rgb, e1), paint(solid(thin, cell, e2, how.fine < 1 ? 0 : Math.max(80, p.index.length / 3 * .05), color, palette.rgb), color, palette.rgb, cell)],
      }
    })
    const { file, ...hit } = makeHit(set.hit, { type, parts, points, size: m.size, hole: set.hole }) ?? {}
    writeFileSync(`${out}/${m.id}.glb`, await write(parts))
    if (file) writeFileSync(`${out}/${m.id}.hit`, file)

    const sockets = Object.fromEntries(m.sockets.map(s => [s.name, s.at.map((v, k) => r3(v - m.origin[k]))]))
    if (Object.keys(sockets).length !== m.sockets.length) fail(`${m.id}: 目印の名前が重なる`)
    for (const s of NEED[type] ?? []) if (!sockets[s]) warn.push(`${m.id}: ${s} が無い`)
    if (type === 'creature') for (const p of parts) if (p.levels.some(g => !g.index.length)) warn.push(`${m.id}: 遠くで ${p.name} が消える`)
    models[m.id] = {
      tris: [0, 1, 2].map(i => parts.reduce((n, p) => n + p.levels[i].index.length / 3, 0)),
      error: [e1, e2].map(r3), size: m.size ?? null, box: [...lo, ...hi].map(r3),
      parts: Object.fromEntries(parts.map(p => [p.name, p.at])), sockets,
      hit: Object.keys(hit).length ? hit : null,
    }
  }
  return { models, warn }
}
