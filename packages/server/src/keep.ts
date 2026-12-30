// 保存の書き方と、決まった間かくで変わった分だけ書く係。番号は表の並びでずれるので、物は名前、島の物は場所で書く。
import type { Clock } from '#shared/clock.ts'
import { ITEMS, wornBy, type Slot } from '#shared/items.ts'
import { GRADES } from '#shared/piece.ts'
import type { World } from './world.ts'

export type Rows = Map<string, string>      // 行の名前と、JSONの中身
// 置き場。Node なら SQLite、ブラウザなら IndexedDB。write は全部書けるか、何も書かないかのどちらか
export interface Shelf { read(): Promise<Rows>; write(put: [string, string][], drop: string[]): Promise<void> }

const SAVE = 5      // 書き方を変えたら1つ上げ、下に直す手順を足す
// 先頭が、版1を版2に直す手順。建てた部品を足した、部品にHPを足した、波板の段階の名前を metal から scrap に変えた、水筒に水の量を持たせた
const STEPS: ((rows: Rows) => void)[] = [
  rows => rows.set('pieces', '[]'),
  rows => rows.set('pieces', JSON.stringify((JSON.parse(rows.get('pieces')!) as unknown[][]).map(p => [...p, GRADES.find(g => g.id === p[2])?.hp ?? 0]))),
  rows => rows.set('pieces', JSON.stringify((JSON.parse(rows.get('pieces')!) as unknown[][]).map(p => p[2] === 'metal' ? p.with(2, 'scrap') : p))),
  rows => { for (const [name, text] of rows) rows.set(name, text.replaceAll(/\["water_canteen",\d+,0\]/g, '["water_canteen",1,100]')) },
]
export class Newer extends Error {}      // 新しい版で保存してある。上書きしてはいけない

export type Packed = [string, number, number, number?, number?] | 0      // 名前、数、弾。傷んだ物だけ、使った回数と、下がった上限
export const packSlots = (slots: Slot[]): Packed[] => slots.map(s => {
  if (!s) return 0
  const { item, count, load, used = 0, lost = 0 } = s, { id } = ITEMS[item]!
  return used || lost ? [id, count, load, used, lost] : [id, count, load]
})
// 表から消えた物は、空きになる
export const takeSlots = (all: Packed[], room: number): Slot[] => Array.from({ length: room }, (_, n) => {
  const [id, count, load, used, lost] = all[n] || ['', 0, 0], item = ITEMS.findIndex(i => i.id === id)
  return item < 0 ? null : { item, count, load, ...wornBy({ used, lost }) }
})
// 島に始めからある物の名前
export const spotOf = ({ model, x, z }: { model: string; x: number; z: number }) => `${model} ${x.toFixed(2)} ${z.toFixed(2)}`

export class Keeper {
  #world: World
  #shelf: Shelf
  #was: Rows      // 置き場にある中身
  #busy: Promise<void> = Promise.resolve()

  private constructor(world: World, shelf: Shelf, was: Rows) { this.#world = world; this.#shelf = shelf; this.#was = was }

  // 前の続きにする。人が入る前に呼ぶ
  static async open(world: World, shelf: Shelf): Promise<Keeper> {
    const was = await shelf.read(), rows = new Map(was), version = Number(rows.get('version') ?? SAVE)
    if (version > SAVE) throw new Newer(`保存の版 ${version} は読めない`)
    for (const step of STEPS.slice(version - 1)) step(rows)
    if (rows.size) world.load(rows)
    return new Keeper(world, shelf, was)
  }

  // 前の分を書き終えてから、今の世界を書く。書けなかった分は、次に書く
  save(): Promise<void> {
    const run = this.#busy.then(async () => {
      const now = this.#world.save().set('version', String(SAVE)), was = this.#was
      await this.#shelf.write([...now].filter(([name, text]) => was.get(name) !== text), [...was.keys()].filter(name => !now.has(name)))
      this.#was = now
    })
    this.#busy = run.catch(() => {})
    return run
  }

  every(seconds: number, clock: Clock, failed: (e: unknown) => void) {
    clock.later(() => { this.save().catch(failed).then(() => this.every(seconds, clock, failed)) }, seconds * 1000)
  }
}
