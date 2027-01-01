// 角のマスと向きだけの物を、地面に合わせた位置と、当たりの箱に直す。
import models from '#assets/models.json' with { type: 'json' }
import type { Box } from './boxes.ts'
import type { Land } from './land.ts'

export interface Thing { model: string; x: number; y: number; z: number; turn: number; boxes: Box[]; outer: Box; off?: boolean; soft?: boolean }      // boxes = 当たり、outer = 置けるかと手が届くかを見る、全体を囲む箱、turn = 上から見て左へ90度ずつ、off = 今は無い (採った木や岩、空になった箱)、soft = 通り抜ける

const CELL = .5      // 1マス
const MODELS = models.models as unknown as Record<string, { size: number[]; hit: { box?: number[][]; all?: number[]; rungs?: number[] } }>
// 屋根の当たり。25cmずつの段なので、歩いて登れる
const SLOPE = Array.from({ length: 6 }, (_, n) => { const top = (n + 1) * .25, low = Math.max(0, top - .4); return [0, (top + low) / 2, .625 - n * .25, 1.5, top - low, .25] })

// 角のマス (i, j) に置いた物。いちばん低い地面に合わせ、下にすき間を作らない
export function settle(model: string, i: number, j: number, turn: number, height: Land['height']): Thing & { drop: number } {
  const { size, hit } = MODELS[model]!, odd = turn % 2, x = (i + size[odd ? 2 : 0]! / 2) * CELL, z = (j + size[odd ? 0 : 2]! / 2) * CELL
  const c = [1, 0, -1, 0][turn]!, s = [0, 1, 0, -1][turn]!, turned = ([bx, by, bz, w, h, d]: number[]) => {
    const mx = x + bx! * c + bz! * s, mz = z - bx! * s + bz! * c, hw = (odd ? d! : w!) / 2, hd = (odd ? w! : d!) / 2
    return { low: [mx - hw, by! - h! / 2, mz - hd], high: [mx + hw, by! + h! / 2, mz + hd] } as Box
  }
  const boxes = (hit.box ?? SLOPE).map(turned), [tx, tz] = hit.rungs?.slice(6) ?? []
  if (hit.rungs) boxes.push({ ...turned(hit.rungs), climb: [tx! * c + tz! * s, tz! * c - tx! * s] })
  const outer = hit.all ? turned(hit.all) : boxes[0]!, all = hit.all ? [outer] : boxes
  let y = Infinity, top = -Infinity
  for (const { low, high } of all) if (low[1] < CELL) for (const px of [low[0], high[0]]) for (const pz of [low[2], high[2]]) { const h = height(px, pz); y = Math.min(y, h); top = Math.max(top, h) }
  for (const b of new Set([outer, ...boxes])) { b.low[1] += y; b.high[1] += y }
  return { model, x, y, z, turn, boxes, outer, drop: top - y }      // drop = 下の地面の高低差
}
