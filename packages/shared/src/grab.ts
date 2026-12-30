// 箱から物を出すのにかかる時間。サーバーと画面が同じこれを使う。
import table from '#content/items.json' with { type: 'json' }
import { LAMP_OF, TOOL_OF, WEAPON_OF } from './items.ts'

// 物の番号から、出すのにかかる秒
export const grabTime = (item: number) => WEAPON_OF[item]! >= 0 ? table.grab.gun : TOOL_OF[item]! >= 0 || LAMP_OF[item]! >= 0 ? table.grab.tool : table.grab.other
