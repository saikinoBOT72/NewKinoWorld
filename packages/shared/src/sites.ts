// 手で場所を決めた物 (content/island.json の things と stores)。箱は、店の床や地面にのせる。高さを書いた物は、地面に合わせず、その高さに置く (続く桟橋)。
import island from '#content/island.json' with { type: 'json' }
import { Boxes } from './boxes.ts'
import type { Land } from './land.ts'
import { settle } from './settle.ts'
import type { Stock, Store } from './store.ts'

const CROP = /^nature_crops_(?!soil)/      // 畑の株は、うねとちがい通り抜ける
const FOOT = .1, LOW = .35      // 床を探す太さ、地面からの高さの上限 (m)。島の表に高さがあれば、それを使う

export function sitesOf(height: Land['height']) {
  const boxes = new Boxes(), things = (island.things.list as [string, number, number, number, number?][]).map(([model, i, j, turn, at]) => at === undefined ? settle(model, i, j, turn, height) : { ...settle(model, i, j, turn, () => at), ...CROP.test(model) && { soft: true } })
  for (const t of things) if (!('soft' in t)) t.boxes.forEach(b => boxes.add(b))
  const floor = (up = LOW) => (x: number, z: number) => { const y = height(x, z); return Math.max(y, boxes.floor(x, z, FOOT, y + up)) }
  const stores: Store[] = (island.stores.list as [string, number, number, number, Stock?, number?][]).map(([model, i, j, turn, stock, up], n) => ({ ...settle(model, i, j, turn, floor(up)), id: n + 1, ...stock && { stock } }))
  return { things, stores }
}
