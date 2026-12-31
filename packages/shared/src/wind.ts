// 風。強さと、来る向き。時刻や天気と同じく、サーバーの刻みだけで決まるので、全員同じで、送る物は無い。風車に使う。
import { TICK } from './protocol.ts'
import { dice } from './shot.ts'
import { sky } from './sky.ts'

export const GALE = 8      // いちばん強い風の段。風車は、これで電気をいっぱいまで出す
const TURN = 180 * TICK      // この長さごとに、次の強さと向きを引き、間はなめらかに移る
const CALM = [2, 4], WET = 6      // 晴れの間の強さの下限と上限、雨の強さ (段)。砂ぼこりは GALE
const FROM = Math.atan2(-8.5, -3.2), SWAY = 1.2      // 風の来る向き (砂ぼこりの流れ (fall.ts) の逆) と、晴れの間に振れる幅 (ラジアン)

const mix = (a: number, b: number, t: number) => a + (b - a) * t
// force = 強さの段 (整数)、way = 風の来る向き (+z から +x へ回るラジアン)
export function blow(tick: number): { force: number; way: number } {
  const n = Math.floor(tick / TURN), t = tick / TURN - n, s = t * t * (3 - 2 * t), [a, b] = [n, n + 1].map(v => { const luck = dice(v * 7919 + 13); return [luck(), luck()] as const }) as [readonly [number, number], readonly [number, number]]
  const { rain, dust } = sky(tick), calm = mix(CALM[0]!, CALM[1]!, mix(a[0], b[0], s))
  return { force: Math.round(mix(mix(calm, WET, rain), GALE, dust)), way: FROM + (mix(a[1], b[1], s) - .5) * SWAY * (1 - dust) }
}
