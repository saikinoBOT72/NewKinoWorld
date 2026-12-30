// 畑の育ち。土がぬれている間だけ育ち、育つ株の数だけ水が減る。乾くと止まるだけで、枯れない。
import { make, type Stack } from '#shared/items.ts'
import { CROPS, RICH, type Row } from '#shared/plot.ts'
import type { Random } from './loot.ts'

const HOUR = 3600

// 1秒進める。減る水を返す
export function grow(row: Row, wet: number, dry: number): number {
  const young = row.filter(p => p && p.age < 1)
  if (!(wet > 0) || !young.length) return 0
  for (const p of young) p!.age = Math.min(1, p!.age + 1 / (CROPS[p!.crop]!.hours * HOUR))
  return Math.min(wet, young.length * dry / HOUR)
}
// 採れる物と、戻る種。rich = 肥料が効いている
export function reap(crop: number, rich: boolean, random: Random): Stack[] {
  const { id, seed, gives, seeds } = CROPS[crop]!, [low, high] = seeds as [number, number]
  return [make(id, gives * (rich ? RICH.times : 1)), make(seed, low + Math.floor(random() * (high - low + 1)))]
}

// 保存には作物の名前で書く。表から消えた作物は、空きになる
export type Kept = [string, number] | 0
export const keepRow = (row: Row): Kept[] => row.map(p => p ? [CROPS[p.crop]!.id, p.age] : 0)
export const takeRow = (all: Kept[] = []): Row => all.map(k => { const crop = k ? CROPS.findIndex(c => c.id === k[0]) : -1; return k && crop >= 0 ? { crop, age: k[1] } : null })
