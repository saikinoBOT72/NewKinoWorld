// 海水。水筒で海からくみ、海水の釜に注ぐ。鍋には真水を注ぐ。海水の入った水筒は別の物 (water_salt) で、飲めない。サーバーと画面が同じこれを使う。
import type { Point } from './boxes.ts'
import { FLASK, ITEMS, SALT } from './items.ts'
import { REACH, ahead, type Way } from './loose.ts'
import type { Place } from './move.ts'
import type { Hands } from './protocol.ts'
import { along, wall } from './shot.ts'
import { FULL, kindOf, type Station } from './station.ts'

const DEEP = .05      // くめる深さ (m)

// 見ている所が、手の届く海か。more = 通信の遅れに備えて広げる分
export function atSea(eye: Point, look: Way, { height, boxes }: Place, more = 0): boolean {
  const d = ahead(look), far = eye.y / -d.y
  if (!(far > 0 && far <= REACH + more)) return false
  const to = { x: eye.x + d.x * far, y: 0, z: eye.z + d.z * far }
  return height(to.x, to.z) < -DEEP && wall(eye, along(eye, to, .99), { height, boxes }) > 1
}

const held = ({ belt, slot }: Hands) => belt[slot - 1]
// 手の水筒に海水を足せるか。真水が残っていれば足せない
export function thirsty(h: Hands): boolean {
  const s = held(h)
  return !!s && (s.item === SALT ? s.load < ITEMS[SALT]!.holds! : s.item === FLASK && !s.load)
}
// 海からくんだ
export function dip(h: Hands) { if (thirsty(h)) Object.assign(held(h)!, { item: SALT, load: ITEMS[SALT]!.holds }) }
// 手の海水を more まで注ぎ、注いだ量を返す。空になれば、ふつうの水筒に戻る
export function pour(h: Hands, more: number): number {
  const s = held(h), n = s?.item === SALT ? Math.min(s.load, Math.floor(more)) : 0
  if (n && !(s!.load -= n)) s!.item = FLASK
  return n
}
// 手の真水を more まで注ぎ、注いだ量を返す
export function fill(h: Hands, more: number): number {
  const s = held(h), n = s?.item === FLASK ? Math.min(s.load, Math.ceil(more)) : 0
  if (n) s!.load -= n
  return n
}
// 手の水筒を、釜か鍋に使えるか。釜には海水を注ぐか、真水をくむ。鍋には真水を注ぐ
export function suits(s: Station, h: Hands): boolean {
  const f = held(h)
  if (kindOf(s).pot) return f?.item === FLASK && f.load > 0 && s.level < FULL
  return !!kindOf(s).still && !!f && (f.item === SALT ? s.brine < FULL : f.item === FLASK && s.level > 0 && f.load < ITEMS[FLASK]!.holds!)
}
