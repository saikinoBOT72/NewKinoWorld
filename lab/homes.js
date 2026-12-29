// 坂の上の見本の家を読みこみ、島に置く。描く、影、当たり判定をまとめて面倒を見る。
import { Boxes } from './boxes.js'
import { makeDraw } from './draw.js'
import { home, PLANS } from './home.js'
import { colorFinder, loadModels } from './models.js'
import { partModels } from './parts.js'

const SITES = [[0, [-4, 44], 0], [1, [-46, 50], 0], [2, [-22, 50], 0]]      // 間取り、場所、向き
export const VIEW = { at: [-24, 74], toward: [-24, 45] }
// 自動で付く物の箱。床と壁の箱に重なるので、外へ出る所だけ効く
const POST = [[0, 1.5, 0, .5, 3, .5]], LEG = [[0, -1.5, 0, .3, 3, .3]]
const LOOK = { sloppy: 1.4, grass: 0 }

export async function loadHomes({ scene, renderer, sun, land, phone }) {
  const { models, material, hits } = await loadModels('./homes.json')
  Object.assign(models, partModels(colorFinder(material.map)))
  for (const m of ['wood', 'stone', 'metal']) Object.assign(hits, { [`building_post_${m}`]: POST, [`building_leg_${m}`]: LEG })
  const boxes = new Boxes(), items = SITES.flatMap(([n, at, turn], house) => {
    const h = home(PLANS[n], at, turn, land.height)
    if (h.why) throw new Error(`${PLANS[n].name}: ${h.why}`)
    return h.items.map(i => ({ ...i, house }))
  })
  boxes.add(items, hits)
  const draw = makeDraw(models, material, items)
  scene.add(draw.main, draw.shadow)

  // 影の地図を描く間だけ、影用の形に入れかえる
  renderer.shadowMap.enabled = true
  sun.set(phone ? { shadow: 1024, reach: 30 } : { shadow: 2048, reach: 40 })
  const drawShadow = renderer.shadowMap.render
  renderer.shadowMap.render = (...a) => {
    draw.main.visible = false; draw.shadow.visible = true
    drawShadow.apply(renderer.shadowMap, a)
    draw.main.visible = true; draw.shadow.visible = false
  }
  return {
    boxes, items, models, look: LOOK,
    update(camera, scale) {
      sun.follow(camera)
      draw.update(camera, sun, { scale, ...LOOK })
    },
  }
}
