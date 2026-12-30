// よく作る物。作るたびに数え、前の分は少しずつ薄れる。端末に残す。
import { load, store } from './local.ts'

const KEY = 'often', FADE = .95, GONE = .05, MOST = 12      // 1回作るごとに残る割合、忘れる点、並べる数
export type Scores = Record<string, number>

export const clean = (saved: unknown): Scores => Object.fromEntries(Object.entries(saved && typeof saved === 'object' ? saved : {}).filter(([, v]) => Number.isFinite(v) && v > 0))
// 物の id を1回数える
export const count = (s: Scores, id: string): Scores => Object.fromEntries(Object.entries({ ...s, [id]: (s[id] ?? 0) + 1 / FADE }).map(([k, v]) => [k, v * FADE] as const).filter(([, v]) => v > GONE))
// 点の多い順
export const rank = (s: Scores) => Object.keys(s).sort((a, b) => s[b]! - s[a]!).slice(0, MOST)

let scores = clean(load(KEY))
export const made = (id: string) => { scores = count(scores, id); store(KEY, scores) }
export const often = () => rank(scores)
