// 石油のくみ上げ機。発電機 (power.ts) と同じく燃料を使い、1つ使い終わるたびに、2つ目のマスへ原油を1つ出す。いっぱいなら、次の燃料を使わずに止まる。
import { make, type Slot } from '#shared/items.ts'
import type { Power, Well } from '#shared/station.ts'
import type { Fire } from './burn.ts'
import { power } from './power.ts'

const OUT = 1      // 原油の出るマス

// 1刻み進める。返す物は power と同じ
export function rig(f: Fire, slots: Slot[], p: Power, { gives, most }: Well): { lit: boolean; changed: boolean } {
  const have = slots[OUT]?.count ?? 0
  if (f.left <= 0 && have >= most) return { lit: false, changed: false }
  const fuel = slots.slice(0, OUT), { lit, changed } = power(f, fuel, p)      // 燃料は、始めのマスからだけ
  slots.splice(0, OUT, ...fuel)
  if (!lit || f.left > 0) return { lit, changed }
  slots[OUT] = have ? { ...slots[OUT]!, count: have + 1 } : make(gives, 1)
  return { lit, changed: true }
}
