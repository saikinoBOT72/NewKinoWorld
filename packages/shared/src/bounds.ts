// 家を建ててよい土地。最初の土地と、後から足した土地 (content/island.json の start と lands)。外では部品を置けず、施設は置ける。
import island from '#content/island.json' with { type: 'json' }

export const LANDS = [island.start, ...island.lands.list].map(({ corner, size }) => ({ x: corner[0]!, z: corner[1]!, size }))

export const settled = (x: number, z: number) => LANDS.some(l => x >= l.x && z >= l.z && x <= l.x + l.size && z <= l.z + l.size)
