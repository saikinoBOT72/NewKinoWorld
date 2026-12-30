// 扉の錠の番号と、それを開けられる人。番号はここから外へ出さない。鍵の錠は、番号の合う鍵を持つ人も開けられる。
import { CODE_LOCK, ITEMS, KEY, KEY_LOCK, type Slot } from '#shared/items.ts'

type Lock = { keyed: boolean; code: number | null; known: Set<number> }      // code = 決めた番号か、付けるたびに替わる鍵の番号、known = 人の、ずっと変わらない番号 (men.ts の who)
export type Packed = [string, number | null, number[]]
export interface Holder { who: number; hands?: { belt: Slot[] }; bag?: Slot[] }
const MOST = 9999, KEYS = 2 ** 31      // 4けた、鍵の番号の種類

export class Locks {
  #all = new Map<number, Lock>()      // 扉の番号から

  // 鍵の錠は、付けた人だけが鍵なしで開けられる
  fix(id: number, who: number, keyed: boolean) { this.#all.set(id, { keyed, code: keyed ? Math.floor(Math.random() * KEYS) : null, known: new Set(keyed ? [who] : []) }) }
  drop(id: number) { this.#all.delete(id) }
  // 錠が無い、番号を決めていない、番号を知っている、鍵を持っている
  opens(id: number, { who, hands, bag }: Holder) {
    const l = this.#all.get(id)
    return !l || l.code === null || l.known.has(who) || l.keyed && [...hands?.belt ?? [], ...bag ?? []].some(s => s?.item === KEY && s.load === l.code)
  }
  // この錠に合う鍵の番号
  keyOf(id: number): number | null { const l = this.#all.get(id); return l?.keyed ? l.code : null }

  // 番号を決める。ほかの人は、入れ直しになる
  choose(id: number, who: number, code: number): boolean {
    const l = this.#all.get(id)
    if (!l || l.keyed || code > MOST) return false
    l.code = code
    l.known = new Set([who])
    return true
  }
  // 番号を入れる。合えば、次からは聞かない
  enter(id: number, who: number, code: number): boolean {
    const l = this.#all.get(id)
    if (!l || l.keyed || l.code !== code) return false
    l.known.add(who)
    return true
  }

  // 端末の鍵が無い人は、出たら忘れる
  save(id: number): Packed | undefined { const l = this.#all.get(id); return l && [ITEMS[l.keyed ? KEY_LOCK : CODE_LOCK]!.id, l.code, [...l.known].filter(w => w >= 0)] }
  load(id: number, [item, code, known]: Packed) { this.#all.set(id, { keyed: item === ITEMS[KEY_LOCK]!.id, code, known: new Set(known) }) }
}
