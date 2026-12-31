// 看板の絵。横72、縦54 (看板の大きさで替わる) の升に、色の番号 (0 は何も無い) を1つずつ置き、4つずつ1バイトに詰める。1回の通信 (1024バイト) に収まる大きさ。
export const WIDE = 72, HIGH = 54, INK = WIDE * HIGH / 4
export const COLORS = [[43, 36, 32], [156, 50, 38], [52, 84, 116]] as const      // 炭、赤、青。番号は1から

export const at = (ink: Uint8Array, x: number, y: number, wide = WIDE, high = HIGH) => { const n = y * wide + x; return x < 0 || y < 0 || x >= wide || y >= high ? 0 : ink[n >> 2]! >> (n & 3) * 2 & 3 }
function set(ink: Uint8Array, x: number, y: number, color: number, wide: number) { const n = y * wide + x, k = (n & 3) * 2; ink[n >> 2] = ink[n >> 2]! & ~(3 << k) | color << k }

interface Dot { x: number; y: number }      // 升で数えた場所
// a から b まで、太さ (半分) size の線を引く。color が0なら消す
export function stroke(ink: Uint8Array, a: Dot, b: Dot, size: number, color: number, wide = WIDE, high = HIGH) {
  const dx = b.x - a.x, dy = b.y - a.y, long = dx * dx + dy * dy
  for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y) - size)); y <= Math.min(high - 1, Math.max(a.y, b.y) + size); y++)
    for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x) - size)); x <= Math.min(wide - 1, Math.max(a.x, b.x) + size); x++) {
      const px = x + .5 - a.x, py = y + .5 - a.y, t = long ? Math.max(0, Math.min(1, (px * dx + py * dy) / long)) : 0
      if (Math.hypot(px - dx * t, py - dy * t) <= size) set(ink, x, y, color, wide)
    }
}

// 保存に書く字。16進
export const inkOut = (ink: Uint8Array) => Array.from(ink, v => v.toString(16).padStart(2, '0')).join('')
export const inkIn = (text: string) => Uint8Array.from({ length: INK }, (_, n) => parseInt(text.slice(n * 2, n * 2 + 2), 16) || 0)
