// 設定。端末に残し、変わったら知らせる。キーの割り当てもここ。画面は menu.ts。
import { load, store } from './local.ts'

export type Action = 'ahead' | 'back' | 'left' | 'right' | 'run' | 'jump' | 'crouch' | 'reload' | 'fire' | 'aim' | 'use' | 'bag' | 'map' | 'wide'

// 動かせる印 (arrange.ts) と、その置き場所。画面の左上が0、右下が1。無ければ、始めの所
export const SPOTS = ['ring', 'fire', 'aim', 'jump', 'crouch', 'reload', 'wide', 'use', 'gear', 'open', 'map', 'slots'] as const
export type Spot = typeof SPOTS[number]
export const LARGE = [.6, 2] as const      // 1つずつの大きさ。もとの何倍か

// turn = 見回す速さ、aimTurn = 狙っている間にさらに掛ける、size = 印とマスの大きさ、quality = 0〜2 (低、中、高)、shadow = 影 (0 なし、1 低、2 高)、frames = 1秒のコマ数の上限 (0 は無し)、stats = 数字の表示 (0 なし、1 FPS、2 くわしく)、volume = 全部の音の大きさ、nature = そのうち、波や風や雨や鳥
export interface Settings { turn: number; aimTurn: number; flip: number; size: number; quality: number; shadow: number; frames: number; stats: number; volume: number; nature: number; keys: Record<Action, string>; spots: Partial<Record<Spot, [number, number]>>; sizes: Partial<Record<Spot, number>> }

// 動かせる幅 [最小、最大、刻み] か、選べる数
export const RANGE = { turn: [.2, 3, .05], aimTurn: [.2, 2, .05], size: [.8, 1.3, .05], volume: [0, 1, .05], nature: [0, 1, .05] } as const
export const CHOICE = { flip: [0, 1], quality: [0, 1, 2], shadow: [0, 1, 2], frames: [30, 60, 0], stats: [0, 1, 2] } as const
const MORE: Record<string, Action> = { ArrowUp: 'ahead', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'run' }      // いつも使える、もう1つのキー
const STORE = 'settings'

export const first = (phone: boolean): Settings => ({
  turn: 1, aimTurn: 1, flip: 0, size: 1, quality: phone ? 1 : 2, shadow: 2, frames: 0, stats: 0, volume: .8, nature: 1, spots: {}, sizes: {},
  keys: { ahead: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', run: 'ShiftLeft', jump: 'Space', crouch: 'KeyC', reload: 'KeyR', fire: 'Mouse0', aim: 'Mouse2', use: 'KeyE', bag: 'Tab', map: 'KeyM', wide: 'KeyF' },
})

// 残してあった物から、使える値だけ拾う
export function clean(saved: unknown, base: Settings): Settings {
  const s = { ...base, keys: { ...base.keys }, spots: { ...base.spots }, sizes: { ...base.sizes } }, from = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>
  for (const [k, [low, high]] of Object.entries(RANGE) as [keyof typeof RANGE, readonly number[]][]) if (Number.isFinite(from[k])) s[k] = Math.max(low!, Math.min(high!, from[k] as number))
  for (const [k, all] of Object.entries(CHOICE) as [keyof typeof CHOICE, readonly number[]][]) if (all.includes(from[k] as number)) s[k] = from[k] as number
  const keys = (from.keys && typeof from.keys === 'object' ? from.keys : {}) as Record<string, unknown>
  for (const a of Object.keys(s.keys) as Action[]) if (typeof keys[a] === 'string' && canBind(keys[a])) bind(s, a, keys[a])
  const spots = (from.spots && typeof from.spots === 'object' ? from.spots : {}) as Record<string, unknown>
  for (const name of SPOTS) { const at = spots[name]; if (Array.isArray(at) && at.length === 2 && at.every(v => typeof v === 'number' && v >= 0 && v <= 1)) s.spots[name] = [at[0], at[1]] }
  const sizes = (from.sizes && typeof from.sizes === 'object' ? from.sizes : {}) as Record<string, unknown>
  for (const name of SPOTS) { const k = sizes[name]; if (typeof k === 'number' && k >= LARGE[0] && k <= LARGE[1]) s.sizes[name] = k }
  return s
}

// 手元の数字、設定を開くEsc、ブラウザが使うキーは割り当てない
export const canBind = (code: string) => /^(Mouse\d|[A-Z][A-Za-z]*\d*)$/.test(code) && !/^(Digit|Escape|Control|Meta|Alt|OS|F\d)/.test(code)
// もう使っているキーなら、入れかえる
export function bind(s: Settings, action: Action, code: string) {
  const other = (Object.keys(s.keys) as Action[]).find(a => s.keys[a] === code)
  if (other) s.keys[other] = s.keys[action]
  s.keys[action] = code
}
export const actionOf = (s: Settings, code: string) => (Object.keys(s.keys) as Action[]).find(a => s.keys[a] === code) ?? MORE[code]

export const settings = clean(load(STORE), first((globalThis as { matchMedia?(q: string): { matches: boolean } }).matchMedia?.('(pointer: coarse)').matches ?? false))

const hear: (() => void)[] = []
// 今すぐ1回と、変わるたびに呼ぶ
export function onSettings(run: () => void) { hear.push(run); run() }
export function changed() {
  store(STORE, settings)
  for (const run of hear) run()
}
