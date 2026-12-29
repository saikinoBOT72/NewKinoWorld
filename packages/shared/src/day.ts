// 1日の時刻。昼45分、夜15分。サーバーの刻みだけで決まるので、全員同じで、保存した世界は同じ時刻から続く。
import { TICK } from './protocol.ts'

const MINUTE = 60 * TICK
export const DAY = 45 * MINUTE, NIGHT = 15 * MINUTE, FIRST = 6 * MINUTE      // 昼と夜の長さ、新しい世界が始まる時刻 (日の出から)

// way = 日の出から日の入り、日の入りから日の出までを、それぞれ 0〜1
export function hour(tick: number): { night: boolean; way: number } {
  const t = (tick + FIRST) % (DAY + NIGHT)
  return t < DAY ? { night: false, way: t / DAY } : { night: true, way: (t - DAY) / NIGHT }
}
