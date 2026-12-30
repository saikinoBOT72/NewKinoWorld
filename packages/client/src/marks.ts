// 地図に付けた自分の印。遊び方ごとに分けて、端末に残す。
import { load, store } from './local.ts'

export type Mark = [x: number, z: number]
// 残してあった物から、使える印だけ拾う
export const clean = (saved: unknown): Mark[] => Array.isArray(saved) ? saved.filter((m): m is Mark => Array.isArray(m) && m.length === 2 && m.every(Number.isFinite)) : []

export class Marks {
  list: Mark[] = []
  #key = ''
  // mode = 遊び方
  from(mode: string) { this.#key = `marks ${mode}`; this.list = clean(load(this.#key)) }
  add(x: number, z: number) { this.list.push([Math.round(x), Math.round(z)]); store(this.#key, this.list) }
  drop(n: number) { this.list.splice(n, 1); store(this.#key, this.list) }
}
