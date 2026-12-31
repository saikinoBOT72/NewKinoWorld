// 弾の当たりをまとめて、着ている物で防いだ残りの体力を減らし、撃った人と撃たれた人に知らせる。
import { batter, through } from '#shared/armor.ts'
import { BLEED } from '#shared/damage.ts'
import { WEAPONS } from '#shared/hands.ts'
import type { Link } from '#shared/link.ts'
import { packHit, packHurt } from '#shared/protocol.ts'
import type { Man } from './men.ts'
import type { Strike } from './shots.ts'
import { cut } from './vital.ts'

export function judge(strikes: Strike[], guests: Iterable<{ me: Man | null; link: Link }>) {
  if (!strikes.length) return
  const all = [...guests], guest = (id: number) => all.find(g => g.me?.id === id), groups = new Map<string, Strike[]>()
  for (const s of strikes) groups.set(`${s.owner} ${s.target}`, [...groups.get(`${s.owner} ${s.target}`) ?? [], s])
  for (const mine of groups.values()) {
    const { owner, target } = mine[0]!
    const to = guest(target), by = guest(owner)
    if (!to?.me || to.me.hp <= 0) continue
    const { bag } = to.me, hits = mine.map(s => ({ ...s, damage: s.damage * through(bag, s.zone) })), loss = Math.max(1, Math.round(hits.reduce((sum, s) => sum + s.damage, 0)))
    if (batter(bag, mine.map(s => s.zone))) to.me.told = false
    to.me.hp = Math.max(0, to.me.hp - loss)
    cut(to.me, hits.reduce((sum, s) => sum + s.damage * (BLEED[WEAPONS[s.weapon]!.kind] ?? 0), 0))
    if (by?.me) {
      by.link.send(packHit(Math.max(...mine.map(s => s.zone)), !to.me.hp))
      to.link.send(packHurt(Math.atan2(to.me.x - by.me.x, to.me.z - by.me.z), loss))
    }
  }
}
