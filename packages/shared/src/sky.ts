// 天気。晴れ、雨、砂ぼこり。時刻 (day.ts) と同じく、サーバーの刻みだけで決まるので、全員同じで、送る物は無い。見た目、見える距離、おけと畑にたまる水、風 (wind.ts) に効く。
import { cheat } from '#cheat/hook.ts'
import { TICK } from './protocol.ts'
import { dice } from './shot.ts'

const MINUTE = 60 * TICK
export const TURN = 20 * MINUTE      // この長さに1回、天気を引く。新しい世界の最初の1回は、必ず晴れ
const FADE = MINUTE, DRY = 4 * MINUTE      // 降り始めと終わりの移りかわり、降ったあと地面が乾くまで
const RAINY = .3, DUSTY = .2      // 引いたときに、雨と砂ぼこりになる割合
const LONG = { rain: [5, 9], dust: [3, 5] } as const      // 続く長さ (分)。移りかわりも入れる
export const POUR = { tub: 10, soil: 1200 }      // 雨の間の、おけのたまる速さの倍と、畑に1時間でたまる水

// rain と dust = 強さ、wet = 地面のぬれ具合 (どれも 0〜1)
export interface Sky { rain: number; dust: number; wet: number }
export const CLEAR: Sky = { rain: 0, dust: 0, wet: 0 }

export function sky(tick: number): Sky {
  if (cheat.sky) return cheat.sky      // チート
  const turn = Math.floor(tick / TURN), random = dice(turn), luck = random()
  if (turn < 1 || luck >= RAINY + DUSTY) return CLEAR
  const kind = luck < RAINY ? 'rain' : 'dust', [low, high] = LONG[kind], long = (low + random() * (high - low)) * MINUTE
  const at = tick - turn * TURN - random() * (TURN - long - DRY), ramp = (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t) }
  const now = Math.min(ramp(at / FADE), ramp((long - at) / FADE))
  return kind === 'dust' ? { ...CLEAR, dust: now } : { rain: now, dust: 0, wet: Math.min(ramp(at / FADE), ramp(1 - (at - long + FADE) / DRY)) }
}
