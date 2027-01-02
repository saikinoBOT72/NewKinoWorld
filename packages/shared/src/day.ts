// 1日の時刻。昼45分、夜15分。サーバーの刻みだけで決まるので、全員同じで、保存した世界は同じ時刻から続く。
import { cheat } from '#cheat/hook.ts'
import { TICK } from './protocol.ts'

const MINUTE = 60 * TICK
export const DAY = 45 * MINUTE, NIGHT = 15 * MINUTE, FIRST = 6 * MINUTE      // 昼と夜の長さ、新しい世界が始まる時刻 (日の出から)

export const BRIGHT = 4      // 太陽の発電の、日の強さの段

// way = 日の出から日の入り、日の入りから日の出までを、それぞれ 0〜1
export function hour(tick: number): { night: boolean; way: number } {
  tick += cheat.shift ?? 0      // チート
  const t = (tick + FIRST) % (DAY + NIGHT)
  return t < DAY ? { night: false, way: t / DAY } : { night: true, way: (t - DAY) / NIGHT }
}
// 太陽の発電に使う日の強さ。夜は0、朝と夕方は弱く、昼のまん中の半分は BRIGHT
export function bright(tick: number): number {
  const { night, way } = hour(tick)
  return night ? 0 : Math.min(BRIGHT, Math.floor(Math.sin(way * Math.PI) * BRIGHT * 1.5))
}
