// 建てた部品を、つながった家ごとに分ける。変わった家だけを分け直す。
import { Box3, Sphere } from 'three'

const CELL = 2, WIDE = 8, ROW = 4096      // となりとみなす升目 (m)、1軒を広げる升目の数 (大きすぎる拠点は分ける)、番号の付け方
const NEXT = [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => a * ROW + b))

export interface Member { ball: Sphere; house?: House<this> }
export class House<T> {
  ones: T[] = []
  cells: number[] = []
  box = new Box3()
  ball = new Sphere()
}

export class Village<T extends Member> {
  all = new Set<House<T>>()
  #cells = new Map<number, House<T>>()

  // 無くなった家を返す
  change(add: Iterable<T>, drop: Iterable<T>): Set<House<T>> {
    const pool = new Map<number, T[]>(), old = new Set<House<T>>(), gone = new Set(drop)
    const put = (one: T) => { const { x, z } = one.ball.center, key = (Math.floor(x / CELL) + ROW / 2) * ROW + Math.floor(z / CELL) + ROW / 2, list = pool.get(key); if (list) list.push(one); else pool.set(key, [one]) }
    for (const one of gone) old.add(one.house as House<T>)
    for (const one of add) put(one)
    for (const key of pool.keys()) for (const n of NEXT) { const h = this.#cells.get(key + n); if (h) old.add(h) }
    for (const h of old) {
      this.all.delete(h)
      for (const key of h.cells) this.#cells.delete(key)
      for (const one of h.ones) if (!gone.has(one)) put(one)
    }
    // となりの升目へ広げ、つながった分を1軒にする
    for (const from of pool.keys()) {
      if (this.#cells.has(from)) continue
      const h = new House<T>(), near = (key: number) => Math.abs((key % ROW) - (from % ROW)) <= WIDE && Math.abs(Math.floor(key / ROW) - Math.floor(from / ROW)) <= WIDE, take = (key: number) => { this.#cells.set(key, h); h.cells.push(key) }
      take(from)
      for (const key of h.cells) {
        for (const one of pool.get(key)!) { h.ones.push(one); one.house = h as never; h.box.union(BOX.setFromCenterAndSize(one.ball.center, SIZE.setScalar(one.ball.radius * 2))) }
        for (const n of NEXT) if (pool.has(key + n) && !this.#cells.has(key + n) && near(key + n)) take(key + n)
      }
      h.box.getBoundingSphere(h.ball)
      this.all.add(h)
    }
    return old
  }
}
const BOX = new Box3(), SIZE = BOX.min.clone()
