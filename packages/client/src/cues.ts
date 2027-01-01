// 出来事の音。採る、倒れる、くずれる、拾う、扉、箱と、動いている施設の音。何が起きたかは main.ts が知らせる。
import table from '#content/sounds.json' with { type: 'json' }
import type { Point } from '#shared/boxes.ts'
import { reached, type Grove, type Node } from '#shared/gather.ts'
import { TOOLS, WEAPONS } from '#shared/hands.ts'
import { eyeOf } from '#shared/loose.ts'
import { GRADES, PIECES, center, type Piece } from '#shared/piece.ts'
import type { Person } from '#shared/protocol.ts'
import { isStation, kindOf, type Station } from '#shared/station.ts'
import type { Store } from '#shared/store.ts'
import { GALE } from '#shared/wind.ts'
import type { Mixer } from './mixer.ts'

interface Hum { ring: string; gain?: number; cut?: number; rate?: number }
const HUMS = table.hums as Record<string, Hum>
const CHEST = 1, MOST = 6, HEAR = 90      // 扉の音の出る高さ (m)、一度に鳴らす施設の数と、調べる広さ (m)
const TAKE = 400      // 叩いてから、この間に入った物には、拾う音を付けない (ミリ秒)
// 扉の素材の音。段階 (pieces.json の grades) の順
const DOORS = ['wood', 'wood', 'stone', 'metal', 'metal']

export class Cues {
  #mixer: Mixer
  #place: Grove
  #struck = -Infinity
  #swung = new Map<number, number>()      // ほかの人の、前のコマの振りぐあい

  constructor(mixer: Mixer, place: Grove) { this.#mixer = mixer; this.#place = place }

  // 道具が当たった。by = 当たった物 (gather.json の by か、grades の id)
  strike(at: Point, by: string, tool: string, now: number) {
    this.#struck = now
    const stone = by === 'rock' || by === 'stone', metal = by === 'drum' || by === 'scrap' || by === 'metal'
    this.#mixer.play(metal ? 'drum' : stone ? tool === 'pick' ? 'pick' : 'crack' : tool === 'axe' ? 'chop' : 'knock', { at, ...metal && by !== 'drum' ? { rate: 1.45, gain: .8 } : by === 'twig' ? { rate: 1.3, gain: .6 } : {} })
  }
  good() { this.#mixer.play('bonus') }
  got(now: number) { if (now - this.#struck > TAKE) this.#mixer.play('grab') }
  open() { this.#mixer.play('rustle') }
  locked(at: Point | null) { this.#mixer.play('rattle', at ? { at: { ...at, y: at.y + CHEST } } : {}) }

  // 木と岩とドラム缶が、減ったか無くなった。戻ったときは鳴らさない
  change({ stages, stage, kind }: Node) {
    if (!stage) return
    const { x, y, z } = stages[0]!, name = kind.by === 'rock' ? 'crumble' : kind.by === 'drum' ? 'burst' : kind.by === 'hand' ? 'pluck' : 'fell', small = name === 'fell' ? Math.max(0, 1 - kind.hp / 1200) : 0
    this.#mixer.play(name, { at: { x, y: y + CHEST, z }, own: stages[0]!.outer, rate: 1 + .12 * small, gain: 1 - .4 * small })
  }

  // 扉が動いた。門と鉄の幕は、別の音
  swing(p: Piece) {
    const { lift, wings, lid } = PIECES[p.kind]!, { x, y, z } = center(p.kind, p), at = { x, y: y + CHEST, z }, way = p.open ? 'open' : 'shut'
    this.#mixer.play(lift ? 'shutter' : wings ? `gate_${way}` : `${lid ? 'metal' : DOORS[p.grade]}_${way}`, { at, own: p.outer, ...!p.grade ? { rate: 1.35, gain: .5 } : GRADES[p.grade]!.id === 'scrap' ? { rate: 1.12 } : {} })
  }

  // ほかの人が道具を当てたら、その人の前の物の音を鳴らす
  people(all: Person[], now: number) {
    for (const p of all) {
      const tool = TOOLS[p.weapon - WEAPONS.length], was = this.#swung.get(p.id) ?? 0, hit = tool && tool.strike / tool.wait
      this.#swung.set(p.id, p.swing)
      if (!tool || tool.rod || tool.wire || was >= hit! || p.swing < hit! || p.swing - was > .5) continue
      const f = reached(eyeOf(p), p, this.#place), struck = this.#struck
      if (f) this.strike(f.at, f.node.kind.by, tool.kind, now)
      this.#struck = struck
    }
    if (this.#swung.size > all.length) for (const id of this.#swung.keys()) if (!all.some(p => p.id === id)) this.#swung.delete(id)
  }

  // 動いている施設。近い順に
  hum(eye: Point, stores: Store[]) {
    const near: { s: Station; d: number }[] = []
    for (const s of stores) {
      if (!isStation(s) || !s.lit || !(kindOf(s).id in HUMS) || kindOf(s).wind && !s.level) continue
      const d = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z)
      if (d < HEAR) near.push({ s, d })
    }
    for (const { s } of near.sort((a, b) => a.d - b.d).slice(0, MOST)) {
      const { ring, gain = 1, cut, rate = 1 } = HUMS[kindOf(s).id]!, { low, high } = s.outer, turn = kindOf(s).wind ? s.level / GALE : 1
      this.#mixer.ring(ring, { at: { x: (low[0] + high[0]) / 2, y: kindOf(s).wind ? high[1] - 1 : (low[1] + high[1]) / 2, z: (low[2] + high[2]) / 2 }, own: s.outer, gain: gain * (.4 + .6 * turn), rate: rate * (.6 + .4 * turn), ...cut && { cut } }, `hum${s.id}`)
    }
  }
}
