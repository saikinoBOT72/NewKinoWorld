// 水をくむ。海からは海水、池と井戸からは真水で、どれも減らない。海水は、海水の釜に注ぐ。鍋には真水を注ぐ。海水の入った水筒は別の物 (water_salt) で、飲めない。サーバーと画面が同じこれを使う。
import body from '#content/body.json' with { type: 'json' }
import type { Point } from './boxes.ts'
import { FLASK, ITEMS, SALT } from './items.ts'
import { REACH, ahead, type Way } from './loose.ts'
import type { Place } from './move.ts'
import type { Hands, Me } from './protocol.ts'
import { along, wall } from './shot.ts'
import { FULL, kindOf, type Station } from './station.ts'
import { faced } from './store.ts'
import { room, scoop } from './use.ts'
import { PONDS, waterAt } from './water.ts'

const DEEP = .05      // くめる深さ (m)

export const WELLS: Record<string, Source> = { prop_well: 'well', building_water_tower_tub: 'tub' }      // 置いた物のうち、真水をくめる物
export type Source = 'sea' | 'pond' | 'well' | 'tub'

// 見ている、手の届く水。more = 通信の遅れに備えて広げる分
export function waterBy(eye: Point, look: Way, place: Place, more = 0): Source | null {
  const well = place.wells && faced(eye, look, place.wells, place, more)
  if (well) return WELLS[well.model]!
  const d = ahead(look)
  for (const level of [0, ...PONDS.map(p => p.level)]) {
    const far = (eye.y - level) / -d.y
    if (!(far > 0 && far <= REACH + more)) continue
    const to = { x: eye.x + d.x * far, y: level, z: eye.z + d.z * far }
    if (waterAt(to.x, to.z) === level && place.height(to.x, to.z) < level - DEEP && wall(eye, along(eye, to, .99), place) > 1) return level ? 'pond' : 'sea'
  }
  return null
}
// そこから、くめるか飲めるか
export const wants = (from: Source, me: Me) => from === 'sea' ? thirsty(me.hands) : room(me, body.water.sip) > 0
// くむか飲む
export function draw(from: Source, me: Me) { if (from === 'sea') dip(me.hands); else scoop(me, room(me, body.water.sip)) }

const held = ({ belt, slot }: Hands) => belt[slot - 1]
// 手の水筒に海水を足せるか。真水が残っていれば足せない
function thirsty(h: Hands): boolean {
  const s = held(h)
  return !!s && (s.item === SALT ? s.load < ITEMS[SALT]!.holds! : s.item === FLASK && !s.load)
}
// 海からくんだ
function dip(h: Hands) { if (thirsty(h)) Object.assign(held(h)!, { item: SALT, load: ITEMS[SALT]!.holds }) }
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
