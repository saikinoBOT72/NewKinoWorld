// 扉の錠の番号と、それを知っている人。番号はここから外へ出さない。
import table from '#content/pieces.json' with { type: 'json' }

type Lock = { code: number | null; known: Set<number> }      // code = 決めた番号、known = 人の、ずっと変わらない番号 (men.ts の who)
export type Packed = [string, number | null, number[]]
const MOST = 9999      // 4けた

export class Locks {
  #all = new Map<number, Lock>()      // 扉の番号から

  fix(id: number) { this.#all.set(id, { code: null, known: new Set() }) }
  drop(id: number) { this.#all.delete(id) }
  // 錠が無い、番号を決めていない、番号を知っている
  opens(id: number, who: number) { const l = this.#all.get(id); return !l || l.code === null || l.known.has(who) }

  // 番号を決める。ほかの人は、入れ直しになる
  choose(id: number, who: number, code: number): boolean {
    const l = this.#all.get(id)
    if (!l || code > MOST) return false
    l.code = code
    l.known = new Set([who])
    return true
  }
  // 番号を入れる。合えば、次からは聞かない
  enter(id: number, who: number, code: number): boolean {
    const l = this.#all.get(id)
    if (!l || l.code !== code) return false
    l.known.add(who)
    return true
  }

  // 端末の鍵が無い人は、出たら忘れる
  save(id: number): Packed | undefined { const l = this.#all.get(id); return l && [table.lock.item, l.code, [...l.known].filter(w => w >= 0)] }
  load(id: number, [, code, known]: Packed) { this.#all.set(id, { code, known: new Set(known) }) }
}
