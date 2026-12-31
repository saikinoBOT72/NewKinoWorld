// 変換ずみのモデルを読む。近くの形 (near) と、軽い形 (far) に分ける。全部で材質1つ。
import { Box3, Group, Vector3, LinearFilter, Mesh, MeshLambertMaterial, SRGBColorSpace, TextureLoader, DoubleSide, type Material, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const FILES: Record<string, URL> = {
  gun_hunting_bow: new URL('../../../assets/models/gun_hunting_bow.glb', import.meta.url),
  gun_pipe_shotgun: new URL('../../../assets/models/gun_pipe_shotgun.glb', import.meta.url),
  gun_semi_rifle: new URL('../../../assets/models/gun_semi_rifle.glb', import.meta.url),
  nature_forage_berries: new URL('../../../assets/models/nature_forage_berries.glb', import.meta.url),
  nature_forage_mushroom_brown: new URL('../../../assets/models/nature_forage_mushroom_brown.glb', import.meta.url),
  nature_crops_potato_1: new URL('../../../assets/models/nature_crops_potato_1.glb', import.meta.url),
  nature_crops_potato_2: new URL('../../../assets/models/nature_crops_potato_2.glb', import.meta.url),
  nature_crops_potato_3: new URL('../../../assets/models/nature_crops_potato_3.glb', import.meta.url),
  nature_crops_corn_1: new URL('../../../assets/models/nature_crops_corn_1.glb', import.meta.url),
  nature_crops_corn_2: new URL('../../../assets/models/nature_crops_corn_2.glb', import.meta.url),
  nature_crops_corn_3: new URL('../../../assets/models/nature_crops_corn_3.glb', import.meta.url),
  nature_crops_pumpkin_1: new URL('../../../assets/models/nature_crops_pumpkin_1.glb', import.meta.url),
  nature_crops_pumpkin_2: new URL('../../../assets/models/nature_crops_pumpkin_2.glb', import.meta.url),
  nature_crops_pumpkin_3: new URL('../../../assets/models/nature_crops_pumpkin_3.glb', import.meta.url),
  building_block_rampart_wall: new URL('../../../assets/models/building_block_rampart_wall.glb', import.meta.url),
  building_log_gate_whole: new URL('../../../assets/models/building_log_gate_whole.glb', import.meta.url),
  building_outer_wall_logs: new URL('../../../assets/models/building_outer_wall_logs.glb', import.meta.url),
  building_steel_gate_whole: new URL('../../../assets/models/building_steel_gate_whole.glb', import.meta.url),
  building_ladder_hatch_whole: new URL('../../../assets/models/building_ladder_hatch_whole.glb', import.meta.url),
  building_steel_shutter_whole: new URL('../../../assets/models/building_steel_shutter_whole.glb', import.meta.url),
  prop_base_cabinet: new URL('../../../assets/models/prop_base_cabinet.glb', import.meta.url),
  prop_fallen_pack: new URL('../../../assets/models/prop_fallen_pack.glb', import.meta.url),
  prop_recycler: new URL('../../../assets/models/prop_recycler.glb', import.meta.url),
  prop_repair_bench: new URL('../../../assets/models/prop_repair_bench.glb', import.meta.url),
  prop_research_table: new URL('../../../assets/models/prop_research_table.glb', import.meta.url),
  prop_sleeping_bag: new URL('../../../assets/models/prop_sleeping_bag.glb', import.meta.url),
  prop_wood_bed: new URL('../../../assets/models/prop_wood_bed.glb', import.meta.url),
  prop_lanterns_oil: new URL('../../../assets/models/prop_lanterns_oil.glb', import.meta.url),
  prop_plank_table_table: new URL('../../../assets/models/prop_plank_table_table.glb', import.meta.url),
  prop_plank_table_bench: new URL('../../../assets/models/prop_plank_table_bench.glb', import.meta.url),
  prop_braided_rug: new URL('../../../assets/models/prop_braided_rug.glb', import.meta.url),
  prop_sign_boards_stand: new URL('../../../assets/models/prop_sign_boards_stand.glb', import.meta.url),
  prop_wall_canvas_large: new URL('../../../assets/models/prop_wall_canvas_large.glb', import.meta.url),
  prop_wall_canvas_small: new URL('../../../assets/models/prop_wall_canvas_small.glb', import.meta.url),
  prop_wall_canvas_square: new URL('../../../assets/models/prop_wall_canvas_square.glb', import.meta.url),
  prop_wall_canvas_tall: new URL('../../../assets/models/prop_wall_canvas_tall.glb', import.meta.url),
  prop_wall_canvas_wide: new URL('../../../assets/models/prop_wall_canvas_wide.glb', import.meta.url),
  prop_rain_catch: new URL('../../../assets/models/prop_rain_catch.glb', import.meta.url),
  prop_rain_collector: new URL('../../../assets/models/prop_rain_collector.glb', import.meta.url),
  prop_raised_planter: new URL('../../../assets/models/prop_raised_planter.glb', import.meta.url),
  prop_compost_bin: new URL('../../../assets/models/prop_compost_bin.glb', import.meta.url),
  prop_fish_trap: new URL('../../../assets/models/prop_fish_trap.glb', import.meta.url),
  prop_clay_oven: new URL('../../../assets/models/prop_clay_oven.glb', import.meta.url),
  prop_tripod_pot: new URL('../../../assets/models/prop_tripod_pot.glb', import.meta.url),
  prop_sea_still: new URL('../../../assets/models/prop_sea_still.glb', import.meta.url),
  prop_stone_hearth: new URL('../../../assets/models/prop_stone_hearth.glb', import.meta.url),
  prop_storage_large: new URL('../../../assets/models/prop_storage_large.glb', import.meta.url),
  prop_storage_small: new URL('../../../assets/models/prop_storage_small.glb', import.meta.url),
  prop_wood_cabinet: new URL('../../../assets/models/prop_wood_cabinet.glb', import.meta.url),
  prop_fridge: new URL('../../../assets/models/prop_fridge.glb', import.meta.url),
  prop_refinery: new URL('../../../assets/models/prop_refinery.glb', import.meta.url),
  prop_fuel_generator: new URL('../../../assets/models/prop_fuel_generator.glb', import.meta.url),
  prop_shop_lamps_desk: new URL('../../../assets/models/prop_shop_lamps_desk.glb', import.meta.url),
  prop_shop_lamps_cage: new URL('../../../assets/models/prop_shop_lamps_cage.glb', import.meta.url),
  prop_switch_set_lever: new URL('../../../assets/models/prop_switch_set_lever.glb', import.meta.url),
  prop_switch_set_timer: new URL('../../../assets/models/prop_switch_set_timer.glb', import.meta.url),
  prop_door_opener: new URL('../../../assets/models/prop_door_opener.glb', import.meta.url),
  prop_water_tank: new URL('../../../assets/models/prop_water_tank.glb', import.meta.url),
  prop_step_plate: new URL('../../../assets/models/prop_step_plate.glb', import.meta.url),
  tool_wire_coil: new URL('../../../assets/models/tool_wire_coil.glb', import.meta.url),
  prop_curb_fixtures_mailbox: new URL('../../../assets/models/prop_curb_fixtures_mailbox.glb', import.meta.url),
  prop_code_lock: new URL('../../../assets/models/prop_code_lock.glb', import.meta.url),
  prop_furnace: new URL('../../../assets/models/prop_furnace.glb', import.meta.url),
  prop_electric_furnace: new URL('../../../assets/models/prop_electric_furnace.glb', import.meta.url),
  prop_solar_panel: new URL('../../../assets/models/prop_solar_panel.glb', import.meta.url),
  prop_wind_turbine: new URL('../../../assets/models/prop_wind_turbine.glb', import.meta.url),
  prop_battery_case: new URL('../../../assets/models/prop_battery_case.glb', import.meta.url),
  building_pump_jack: new URL('../../../assets/models/building_pump_jack.glb', import.meta.url),
  prop_key_lock_body: new URL('../../../assets/models/prop_key_lock_body.glb', import.meta.url),
  prop_key_lock_key: new URL('../../../assets/models/prop_key_lock_key.glb', import.meta.url),
  prop_mud_furnace: new URL('../../../assets/models/prop_mud_furnace.glb', import.meta.url),
  prop_workbench: new URL('../../../assets/models/prop_workbench.glb', import.meta.url),
  prop_workbench_2: new URL('../../../assets/models/prop_workbench_2.glb', import.meta.url),
  prop_workbench_3: new URL('../../../assets/models/prop_workbench_3.glb', import.meta.url),
  tool_ammo_boxes_arrow: new URL('../../../assets/models/tool_ammo_boxes_arrow.glb', import.meta.url),
  tool_ammo_boxes_rifle: new URL('../../../assets/models/tool_ammo_boxes_rifle.glb', import.meta.url),
  tool_ammo_boxes_shell: new URL('../../../assets/models/tool_ammo_boxes_shell.glb', import.meta.url),
  tool_bandage: new URL('../../../assets/models/tool_bandage.glb', import.meta.url),
  tool_cloth_leather_cloth: new URL('../../../assets/models/tool_cloth_leather_cloth.glb', import.meta.url),
  tool_cloth_leather_leather: new URL('../../../assets/models/tool_cloth_leather_leather.glb', import.meta.url),
  tool_wood_mallet: new URL('../../../assets/models/tool_wood_mallet.glb', import.meta.url),
  tool_fuel_can: new URL('../../../assets/models/tool_fuel_can.glb', import.meta.url),
  tool_crude_oil: new URL('../../../assets/models/tool_crude_oil.glb', import.meta.url),
  tool_machine_parts_gear: new URL('../../../assets/models/tool_machine_parts_gear.glb', import.meta.url),
  tool_metal_axe: new URL('../../../assets/models/tool_metal_axe.glb', import.meta.url),
  tool_metal_ingots_fine: new URL('../../../assets/models/tool_metal_ingots_fine.glb', import.meta.url),
  tool_metal_ingots_plates: new URL('../../../assets/models/tool_metal_ingots_plates.glb', import.meta.url),
  tool_metal_pickaxe: new URL('../../../assets/models/tool_metal_pickaxe.glb', import.meta.url),
  tool_ore_chunks_iron: new URL('../../../assets/models/tool_ore_chunks_iron.glb', import.meta.url),
  tool_ore_chunks_stone: new URL('../../../assets/models/tool_ore_chunks_stone.glb', import.meta.url),
  tool_ore_chunks_sulfur: new URL('../../../assets/models/tool_ore_chunks_sulfur.glb', import.meta.url),
  tool_powder_bags_charcoal: new URL('../../../assets/models/tool_powder_bags_charcoal.glb', import.meta.url),
  tool_powder_bags_gunpowder: new URL('../../../assets/models/tool_powder_bags_gunpowder.glb', import.meta.url),
  tool_flashlight: new URL('../../../assets/models/tool_flashlight.glb', import.meta.url),
  tool_pine_torch: new URL('../../../assets/models/tool_pine_torch.glb', import.meta.url),
  tool_rations_can: new URL('../../../assets/models/tool_rations_can.glb', import.meta.url),
  tool_rations_canteen: new URL('../../../assets/models/tool_rations_canteen.glb', import.meta.url),
  tool_harvest_potato: new URL('../../../assets/models/tool_harvest_potato.glb', import.meta.url),
  tool_harvest_corn: new URL('../../../assets/models/tool_harvest_corn.glb', import.meta.url),
  tool_harvest_pumpkin: new URL('../../../assets/models/tool_harvest_pumpkin.glb', import.meta.url),
  tool_fertilizer: new URL('../../../assets/models/tool_fertilizer.glb', import.meta.url),
  tool_branch_rod: new URL('../../../assets/models/tool_branch_rod.glb', import.meta.url),
  tool_fish_aji: new URL('../../../assets/models/tool_fish_aji.glb', import.meta.url),
  tool_fish_tai: new URL('../../../assets/models/tool_fish_tai.glb', import.meta.url),
  tool_fish_hata: new URL('../../../assets/models/tool_fish_hata.glb', import.meta.url),
  tool_fish_baked_aji: new URL('../../../assets/models/tool_fish_baked_aji.glb', import.meta.url),
  tool_fish_baked_tai: new URL('../../../assets/models/tool_fish_baked_tai.glb', import.meta.url),
  tool_fish_baked_hata: new URL('../../../assets/models/tool_fish_baked_hata.glb', import.meta.url),
  tool_stew: new URL('../../../assets/models/tool_stew.glb', import.meta.url),
  tool_rotten: new URL('../../../assets/models/tool_rotten.glb', import.meta.url),
  tool_baked_mushroom: new URL('../../../assets/models/tool_baked_mushroom.glb', import.meta.url),
  tool_baked_potato: new URL('../../../assets/models/tool_baked_potato.glb', import.meta.url),
  tool_baked_corn: new URL('../../../assets/models/tool_baked_corn.glb', import.meta.url),
  tool_baked_pumpkin: new URL('../../../assets/models/tool_baked_pumpkin.glb', import.meta.url),
  tool_seed_bags_potato: new URL('../../../assets/models/tool_seed_bags_potato.glb', import.meta.url),
  tool_seed_bags_corn: new URL('../../../assets/models/tool_seed_bags_corn.glb', import.meta.url),
  tool_seed_bags_pumpkin: new URL('../../../assets/models/tool_seed_bags_pumpkin.glb', import.meta.url),
  tool_rock: new URL('../../../assets/models/tool_rock.glb', import.meta.url),
  tool_stone_axe: new URL('../../../assets/models/tool_stone_axe.glb', import.meta.url),
  tool_stone_pickaxe: new URL('../../../assets/models/tool_stone_pickaxe.glb', import.meta.url),
  tool_wood_bundle_logs: new URL('../../../assets/models/tool_wood_bundle_logs.glb', import.meta.url),
}
export const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const GLOW = { at: [0, .5], strength: 1.6 } as const      // 色見本の光る段 (assets/models.json の palette)

// parts = 動かす部品 (弾倉、弦など)。near の中の物
export interface Model { near: Group; far: Group; parts: Record<string, Object3D> }

// 弓につがえた矢を、先が手前の原点から -Z へ向く形で取り出す
export function shaftOf(bow: Model) {
  const arrow = bow.parts.Arrow!.clone(), shaft = new Group()
  arrow.position.set(0, 0, .78)
  return shaft.add(arrow)
}

// 手に持つ食べ物など。真ん中を原点に、手に収まる大きさにする
const PALM = .16      // m
export function palm({ near, far, parts }: Model): Model {
  const hold = (g: Group) => {
    const box = new Box3().setFromObject(g), size = box.getSize(new Vector3()), all = new Group()
    g.position.sub(box.getCenter(new Vector3()))
    all.scale.setScalar(Math.min(1, PALM / Math.max(size.x, size.y, size.z)))
    return all.add(g)
  }
  return { near: hold(near), far: hold(far), parts }
}

export async function loadMaterial() {
  const map = await new TextureLoader().loadAsync(new URL('../../../assets/palette.png', import.meta.url).href)
  Object.assign(map, { flipY: false, colorSpace: SRGBColorSpace, generateMipmaps: false, minFilter: LinearFilter })
  const light = map.clone()
  light.offset.set(...GLOW.at)
  return new MeshLambertMaterial({ map, emissiveMap: light, emissive: 0xffffff, emissiveIntensity: GLOW.strength, side: DoubleSide })
}

export async function loadModels(names: string[], material: Material): Promise<Model[]> {
  return Promise.all(names.map(async name => {
    const { scene } = await loader.loadAsync(FILES[name]!.href), near = new Group(), far = new Group(), parts: Record<string, Object3D> = {}
    for (const o of [...scene.children]) {
      const lod = Number(o.name.match(/_LOD(\d)$/)?.[1] ?? 0)
      if (!(o instanceof Mesh) || lod > 1) continue
      o.material = material
      ;(lod ? far : near).add(o)
      if (!lod) parts[o.name] = o
    }
    return { near, far, parts }
  }))
}
