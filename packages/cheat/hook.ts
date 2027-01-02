// チートの差しこみ口。歩き (move.ts)、時刻 (day.ts)、天気 (sky.ts) がここを見る。ふだんは空で、何も変わらない。
import type { Place } from '#shared/move.ts'
import type { Body, Step } from '#shared/protocol.ts'
import type { Sky } from '#shared/sky.ts'

// fly = 歩くかわりに飛ぶ、shift = 時刻を進める刻み、sky = 決めた天気
export const cheat: { fly?(b: Body, i: Step, place: Place): boolean; shift?: number; sky?: Sky } = {}
