// 時計のスイッチ。使うたびに1分足し、残りが無くなると切れる。
import { ticks } from '#shared/hands.ts'
import type { Fire } from './burn.ts'

const MINUTE = ticks(60)

// 残りの分。少しでも残っていれば1。left = 切れるまでの刻み
export const minutes = ({ left }: Fire) => Math.ceil(left / MINUTE)
// 1分足す。most 分まで足してあれば、0へ戻す
export function wind(f: Fire, most: number) { f.left = minutes(f) >= most ? 0 : f.left + MINUTE }
