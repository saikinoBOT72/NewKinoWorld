// たくさん置く物の形。モデルを読み、細かさの段ごとに1つの形へまとめる。
import { BufferAttribute, BufferGeometry, Matrix3, Mesh, Vector3, type Object3D } from 'three'
import info from '#assets/models.json' with { type: 'json' }
import { loader } from './models.ts'

const FILES: Record<string, URL> = {
  building_block_rampart_wall: new URL('../../../assets/models/building_block_rampart_wall.glb', import.meta.url),
  building_log_gate_frame: new URL('../../../assets/models/building_log_gate_frame.glb', import.meta.url),
  building_log_gate_l: new URL('../../../assets/models/building_log_gate_l.glb', import.meta.url),
  building_log_gate_r: new URL('../../../assets/models/building_log_gate_r.glb', import.meta.url),
  building_outer_wall_logs: new URL('../../../assets/models/building_outer_wall_logs.glb', import.meta.url),
  building_steel_gate_frame: new URL('../../../assets/models/building_steel_gate_frame.glb', import.meta.url),
  building_steel_gate_l: new URL('../../../assets/models/building_steel_gate_l.glb', import.meta.url),
  building_steel_gate_r: new URL('../../../assets/models/building_steel_gate_r.glb', import.meta.url),
  building_jetty_middle: new URL('../../../assets/models/building_jetty_middle.glb', import.meta.url),
  building_jetty_tip: new URL('../../../assets/models/building_jetty_tip.glb', import.meta.url),
  building_ladder_hatch_frame: new URL('../../../assets/models/building_ladder_hatch_frame.glb', import.meta.url),
  building_ladder_hatch_leaf: new URL('../../../assets/models/building_ladder_hatch_leaf.glb', import.meta.url),
  building_gateway_metal: new URL('../../../assets/models/building_gateway_metal.glb', import.meta.url),
  building_gateway_scrap: new URL('../../../assets/models/building_gateway_scrap.glb', import.meta.url),
  building_gateway_stone: new URL('../../../assets/models/building_gateway_stone.glb', import.meta.url),
  building_gateway_twig: new URL('../../../assets/models/building_gateway_twig.glb', import.meta.url),
  building_gateway_wood: new URL('../../../assets/models/building_gateway_wood.glb', import.meta.url),
  building_gate_door_metal_l: new URL('../../../assets/models/building_gate_door_metal_l.glb', import.meta.url),
  building_gate_door_metal_r: new URL('../../../assets/models/building_gate_door_metal_r.glb', import.meta.url),
  building_gate_door_scrap_l: new URL('../../../assets/models/building_gate_door_scrap_l.glb', import.meta.url),
  building_gate_door_scrap_r: new URL('../../../assets/models/building_gate_door_scrap_r.glb', import.meta.url),
  building_gate_door_stone_l: new URL('../../../assets/models/building_gate_door_stone_l.glb', import.meta.url),
  building_gate_door_stone_r: new URL('../../../assets/models/building_gate_door_stone_r.glb', import.meta.url),
  building_gate_door_twig_l: new URL('../../../assets/models/building_gate_door_twig_l.glb', import.meta.url),
  building_gate_door_twig_r: new URL('../../../assets/models/building_gate_door_twig_r.glb', import.meta.url),
  building_gate_door_wood_l: new URL('../../../assets/models/building_gate_door_wood_l.glb', import.meta.url),
  building_gate_door_wood_r: new URL('../../../assets/models/building_gate_door_wood_r.glb', import.meta.url),
  building_steel_shutter_frame: new URL('../../../assets/models/building_steel_shutter_frame.glb', import.meta.url),
  building_steel_shutter_leaf: new URL('../../../assets/models/building_steel_shutter_leaf.glb', import.meta.url),
  building_door_metal: new URL('../../../assets/models/building_door_metal.glb', import.meta.url),
  building_door_scrap: new URL('../../../assets/models/building_door_scrap.glb', import.meta.url),
  building_door_stone: new URL('../../../assets/models/building_door_stone.glb', import.meta.url),
  building_door_wood: new URL('../../../assets/models/building_door_wood.glb', import.meta.url),
  building_floor_metal: new URL('../../../assets/models/building_floor_metal.glb', import.meta.url),
  building_floor_scrap: new URL('../../../assets/models/building_floor_scrap.glb', import.meta.url),
  building_floor_stone: new URL('../../../assets/models/building_floor_stone.glb', import.meta.url),
  building_floor_wood: new URL('../../../assets/models/building_floor_wood.glb', import.meta.url),
  building_post_corner_metal: new URL('../../../assets/models/building_post_corner_metal.glb', import.meta.url),
  building_post_corner_scrap: new URL('../../../assets/models/building_post_corner_scrap.glb', import.meta.url),
  building_post_corner_stone: new URL('../../../assets/models/building_post_corner_stone.glb', import.meta.url),
  building_post_corner_twig: new URL('../../../assets/models/building_post_corner_twig.glb', import.meta.url),
  building_post_corner_wood: new URL('../../../assets/models/building_post_corner_wood.glb', import.meta.url),
  building_post_leg_metal: new URL('../../../assets/models/building_post_leg_metal.glb', import.meta.url),
  building_post_leg_scrap: new URL('../../../assets/models/building_post_leg_scrap.glb', import.meta.url),
  building_post_leg_stone: new URL('../../../assets/models/building_post_leg_stone.glb', import.meta.url),
  building_post_leg_twig: new URL('../../../assets/models/building_post_leg_twig.glb', import.meta.url),
  building_post_leg_wood: new URL('../../../assets/models/building_post_leg_wood.glb', import.meta.url),
  building_post_seam_metal: new URL('../../../assets/models/building_post_seam_metal.glb', import.meta.url),
  building_post_seam_scrap: new URL('../../../assets/models/building_post_seam_scrap.glb', import.meta.url),
  building_post_seam_stone: new URL('../../../assets/models/building_post_seam_stone.glb', import.meta.url),
  building_post_seam_twig: new URL('../../../assets/models/building_post_seam_twig.glb', import.meta.url),
  building_post_seam_wood: new URL('../../../assets/models/building_post_seam_wood.glb', import.meta.url),
  building_roof_metal: new URL('../../../assets/models/building_roof_metal.glb', import.meta.url),
  building_roof_scrap: new URL('../../../assets/models/building_roof_scrap.glb', import.meta.url),
  building_roof_stone: new URL('../../../assets/models/building_roof_stone.glb', import.meta.url),
  building_roof_wood: new URL('../../../assets/models/building_roof_wood.glb', import.meta.url),
  building_ruined_fence_chipped: new URL('../../../assets/models/building_ruined_fence_chipped.glb', import.meta.url),
  building_ruined_fence_fallen: new URL('../../../assets/models/building_ruined_fence_fallen.glb', import.meta.url),
  building_ruined_fence_post: new URL('../../../assets/models/building_ruined_fence_post.glb', import.meta.url),
  building_ruined_fence_whole: new URL('../../../assets/models/building_ruined_fence_whole.glb', import.meta.url),
  building_stairs_metal: new URL('../../../assets/models/building_stairs_metal.glb', import.meta.url),
  building_stairs_scrap: new URL('../../../assets/models/building_stairs_scrap.glb', import.meta.url),
  building_stairs_stone: new URL('../../../assets/models/building_stairs_stone.glb', import.meta.url),
  building_stairs_wood: new URL('../../../assets/models/building_stairs_wood.glb', import.meta.url),
  building_store: new URL('../../../assets/models/building_store.glb', import.meta.url),
  building_twig_door_leaf: new URL('../../../assets/models/building_twig_door_leaf.glb', import.meta.url),
  building_twig_doorway: new URL('../../../assets/models/building_twig_doorway.glb', import.meta.url),
  building_twig_floor_base: new URL('../../../assets/models/building_twig_floor_base.glb', import.meta.url),
  building_twig_floor_upper: new URL('../../../assets/models/building_twig_floor_upper.glb', import.meta.url),
  building_twig_roof_middle: new URL('../../../assets/models/building_twig_roof_middle.glb', import.meta.url),
  building_twig_stairs: new URL('../../../assets/models/building_twig_stairs.glb', import.meta.url),
  building_twig_wall_frame: new URL('../../../assets/models/building_twig_wall_frame.glb', import.meta.url),
  building_twig_window: new URL('../../../assets/models/building_twig_window.glb', import.meta.url),
  building_wall_doorway_metal: new URL('../../../assets/models/building_wall_doorway_metal.glb', import.meta.url),
  building_wall_doorway_scrap: new URL('../../../assets/models/building_wall_doorway_scrap.glb', import.meta.url),
  building_wall_doorway_stone: new URL('../../../assets/models/building_wall_doorway_stone.glb', import.meta.url),
  building_wall_doorway_wood: new URL('../../../assets/models/building_wall_doorway_wood.glb', import.meta.url),
  building_wall_metal: new URL('../../../assets/models/building_wall_metal.glb', import.meta.url),
  building_wall_scrap: new URL('../../../assets/models/building_wall_scrap.glb', import.meta.url),
  building_wall_stone: new URL('../../../assets/models/building_wall_stone.glb', import.meta.url),
  building_wall_window_metal: new URL('../../../assets/models/building_wall_window_metal.glb', import.meta.url),
  building_wall_window_scrap: new URL('../../../assets/models/building_wall_window_scrap.glb', import.meta.url),
  building_wall_window_stone: new URL('../../../assets/models/building_wall_window_stone.glb', import.meta.url),
  building_wall_window_wood: new URL('../../../assets/models/building_wall_window_wood.glb', import.meta.url),
  building_wall_wood: new URL('../../../assets/models/building_wall_wood.glb', import.meta.url),
  nature_bare_tree: new URL('../../../assets/models/nature_bare_tree.glb', import.meta.url),
  nature_boulder_large_ledge: new URL('../../../assets/models/nature_boulder_large_ledge.glb', import.meta.url),
  nature_boulder_large_split: new URL('../../../assets/models/nature_boulder_large_split.glb', import.meta.url),
  nature_boulder_large_tower: new URL('../../../assets/models/nature_boulder_large_tower.glb', import.meta.url),
  nature_boulder_medium_block: new URL('../../../assets/models/nature_boulder_medium_block.glb', import.meta.url),
  nature_boulder_medium_pair: new URL('../../../assets/models/nature_boulder_medium_pair.glb', import.meta.url),
  nature_boulder_medium_slabs: new URL('../../../assets/models/nature_boulder_medium_slabs.glb', import.meta.url),
  nature_boulder_small_group: new URL('../../../assets/models/nature_boulder_small_group.glb', import.meta.url),
  nature_boulder_small_lump: new URL('../../../assets/models/nature_boulder_small_lump.glb', import.meta.url),
  nature_boulder_small_shards: new URL('../../../assets/models/nature_boulder_small_shards.glb', import.meta.url),
  nature_conifer_large_green: new URL('../../../assets/models/nature_conifer_large_green.glb', import.meta.url),
  nature_conifer_large_red: new URL('../../../assets/models/nature_conifer_large_red.glb', import.meta.url),
  nature_conifer_large_twin: new URL('../../../assets/models/nature_conifer_large_twin.glb', import.meta.url),
  nature_conifer_medium_broken: new URL('../../../assets/models/nature_conifer_medium_broken.glb', import.meta.url),
  nature_conifer_medium_green: new URL('../../../assets/models/nature_conifer_medium_green.glb', import.meta.url),
  nature_conifer_medium_red: new URL('../../../assets/models/nature_conifer_medium_red.glb', import.meta.url),
  nature_conifer_small_clump: new URL('../../../assets/models/nature_conifer_small_clump.glb', import.meta.url),
  nature_conifer_small_green: new URL('../../../assets/models/nature_conifer_small_green.glb', import.meta.url),
  nature_conifer_small_red: new URL('../../../assets/models/nature_conifer_small_red.glb', import.meta.url),
  nature_dead_snags_broken: new URL('../../../assets/models/nature_dead_snags_broken.glb', import.meta.url),
  nature_dead_snags_holes: new URL('../../../assets/models/nature_dead_snags_holes.glb', import.meta.url),
  nature_dead_snags_white: new URL('../../../assets/models/nature_dead_snags_white.glb', import.meta.url),
  nature_fallen_conifer_halves: new URL('../../../assets/models/nature_fallen_conifer_halves.glb', import.meta.url),
  nature_fallen_conifer_snapped: new URL('../../../assets/models/nature_fallen_conifer_snapped.glb', import.meta.url),
  nature_fallen_conifer_uprooted: new URL('../../../assets/models/nature_fallen_conifer_uprooted.glb', import.meta.url),
  nature_fiber_plant: new URL('../../../assets/models/nature_fiber_plant.glb', import.meta.url),
  nature_forage_berries: new URL('../../../assets/models/nature_forage_berries.glb', import.meta.url),
  nature_forage_bush: new URL('../../../assets/models/nature_forage_bush.glb', import.meta.url),
  nature_forage_mushroom_brown: new URL('../../../assets/models/nature_forage_mushroom_brown.glb', import.meta.url),
  nature_grass_tufts_buried: new URL('../../../assets/models/nature_grass_tufts_buried.glb', import.meta.url),
  nature_grass_tufts_fallen: new URL('../../../assets/models/nature_grass_tufts_fallen.glb', import.meta.url),
  nature_grass_tufts_short: new URL('../../../assets/models/nature_grass_tufts_short.glb', import.meta.url),
  nature_grass_tufts_tall: new URL('../../../assets/models/nature_grass_tufts_tall.glb', import.meta.url),
  nature_leaf_litter: new URL('../../../assets/models/nature_leaf_litter.glb', import.meta.url),
  nature_ore_rock_iron_1: new URL('../../../assets/models/nature_ore_rock_iron_1.glb', import.meta.url),
  nature_ore_rock_iron_2: new URL('../../../assets/models/nature_ore_rock_iron_2.glb', import.meta.url),
  nature_ore_rock_iron_3: new URL('../../../assets/models/nature_ore_rock_iron_3.glb', import.meta.url),
  nature_ore_rock_stone_1: new URL('../../../assets/models/nature_ore_rock_stone_1.glb', import.meta.url),
  nature_ore_rock_stone_2: new URL('../../../assets/models/nature_ore_rock_stone_2.glb', import.meta.url),
  nature_ore_rock_stone_3: new URL('../../../assets/models/nature_ore_rock_stone_3.glb', import.meta.url),
  nature_ore_rock_sulfur_1: new URL('../../../assets/models/nature_ore_rock_sulfur_1.glb', import.meta.url),
  nature_ore_rock_sulfur_2: new URL('../../../assets/models/nature_ore_rock_sulfur_2.glb', import.meta.url),
  nature_ore_rock_sulfur_3: new URL('../../../assets/models/nature_ore_rock_sulfur_3.glb', import.meta.url),
  nature_pebbles: new URL('../../../assets/models/nature_pebbles.glb', import.meta.url),
  nature_stump_conifer_cut: new URL('../../../assets/models/nature_stump_conifer_cut.glb', import.meta.url),
  nature_stump_conifer_rotten: new URL('../../../assets/models/nature_stump_conifer_rotten.glb', import.meta.url),
  nature_stump_conifer_snapped: new URL('../../../assets/models/nature_stump_conifer_snapped.glb', import.meta.url),
  nature_thorn_bush_large: new URL('../../../assets/models/nature_thorn_bush_large.glb', import.meta.url),
  nature_thorn_bush_small: new URL('../../../assets/models/nature_thorn_bush_small.glb', import.meta.url),
  nature_wildflowers_blue: new URL('../../../assets/models/nature_wildflowers_blue.glb', import.meta.url),
  nature_wildflowers_dead: new URL('../../../assets/models/nature_wildflowers_dead.glb', import.meta.url),
  nature_wildflowers_fluff: new URL('../../../assets/models/nature_wildflowers_fluff.glb', import.meta.url),
  nature_wildflowers_yellow: new URL('../../../assets/models/nature_wildflowers_yellow.glb', import.meta.url),
  prop_capsized_dinghy: new URL('../../../assets/models/prop_capsized_dinghy.glb', import.meta.url),
  prop_code_lock: new URL('../../../assets/models/prop_code_lock.glb', import.meta.url),
  prop_driftwood_pile: new URL('../../../assets/models/prop_driftwood_pile.glb', import.meta.url),
  prop_junk_pile_fridge: new URL('../../../assets/models/prop_junk_pile_fridge.glb', import.meta.url),
  prop_junk_pile_sofa: new URL('../../../assets/models/prop_junk_pile_sofa.glb', import.meta.url),
  prop_junk_pile_washer: new URL('../../../assets/models/prop_junk_pile_washer.glb', import.meta.url),
  prop_key_lock_body: new URL('../../../assets/models/prop_key_lock_body.glb', import.meta.url),
  prop_drum_dented: new URL('../../../assets/models/prop_drum_dented.glb', import.meta.url),
  prop_drum_fallen: new URL('../../../assets/models/prop_drum_fallen.glb', import.meta.url),
  prop_drum_plain: new URL('../../../assets/models/prop_drum_plain.glb', import.meta.url),
  prop_loot_crate_toolbox: new URL('../../../assets/models/prop_loot_crate_toolbox.glb', import.meta.url),
  prop_loot_crate_wood: new URL('../../../assets/models/prop_loot_crate_wood.glb', import.meta.url),
  prop_pavement_bits: new URL('../../../assets/models/prop_pavement_bits.glb', import.meta.url),
  prop_road_signs_arrows: new URL('../../../assets/models/prop_road_signs_arrows.glb', import.meta.url),
  prop_road_signs_guide: new URL('../../../assets/models/prop_road_signs_guide.glb', import.meta.url),
  prop_road_signs_round: new URL('../../../assets/models/prop_road_signs_round.glb', import.meta.url),
  prop_rubble_bits: new URL('../../../assets/models/prop_rubble_bits.glb', import.meta.url),
  prop_storage_small: new URL('../../../assets/models/prop_storage_small.glb', import.meta.url),
  prop_street_benches_bag: new URL('../../../assets/models/prop_street_benches_bag.glb', import.meta.url),
  prop_street_benches_pole: new URL('../../../assets/models/prop_street_benches_pole.glb', import.meta.url),
  prop_street_benches_shelter: new URL('../../../assets/models/prop_street_benches_shelter.glb', import.meta.url),
  prop_street_lights_lamp: new URL('../../../assets/models/prop_street_lights_lamp.glb', import.meta.url),
  prop_tideline_junk: new URL('../../../assets/models/prop_tideline_junk.glb', import.meta.url),
  prop_trash_bins: new URL('../../../assets/models/prop_trash_bins.glb', import.meta.url),
  prop_washed_cargo: new URL('../../../assets/models/prop_washed_cargo.glb', import.meta.url),
  building_tent_cloth: new URL('../../../assets/models/building_tent_cloth.glb', import.meta.url),
  building_tent_crate: new URL('../../../assets/models/building_tent_crate.glb', import.meta.url),
  prop_camp_fire: new URL('../../../assets/models/prop_camp_fire.glb', import.meta.url),
  prop_wrecked_camper_kitchen: new URL('../../../assets/models/prop_wrecked_camper_kitchen.glb', import.meta.url),
  prop_wrecked_camper_shell: new URL('../../../assets/models/prop_wrecked_camper_shell.glb', import.meta.url),
  prop_wrecked_car_blue: new URL('../../../assets/models/prop_wrecked_car_blue.glb', import.meta.url),
  prop_wrecked_car_teal: new URL('../../../assets/models/prop_wrecked_car_teal.glb', import.meta.url),
  prop_wrecked_truck: new URL('../../../assets/models/prop_wrecked_truck.glb', import.meta.url),
}

// lods = 近くから順の形、error = 2段目からの、形のずれ (m)
export interface Shape { lods: BufferGeometry[]; error: number[] }

export async function loadShapes(): Promise<Record<string, Shape>> {
  return Object.fromEntries(await Promise.all(Object.entries(FILES).map(async ([name, file]) => {
    const { scene } = await loader.loadAsync(file.href), { error } = info.models[name as 'nature_stump_conifer_cut']
    scene.updateMatrixWorld(true)
    return [name, { error, lods: Array.from({ length: error.length + 1 }, (_, lod) => merge(scene, lod)) }] as const
  })))
}

export function merge(scene: Object3D, lod: number) {
  const meshes: Mesh[] = []
  scene.traverse(o => { if (o instanceof Mesh && Number(o.name.match(/_LOD(\d)$/)?.[1] ?? 0) === lod) meshes.push(o) })
  const count = meshes.reduce((n, m) => n + m.geometry.attributes.position!.count, 0), pos = new Float32Array(count * 3), normal = new Int8Array(count * 4), uv = new Float32Array(count * 2)
  const index: number[] = [], v = new Vector3(), turn = new Matrix3()
  let p = 0
  for (const { geometry, matrixWorld } of meshes) {
    const { position, normal: side, uv: spot } = geometry.attributes, order = geometry.index!
    turn.getNormalMatrix(matrixWorld)
    for (let i = 0; i < position!.count; i++, p++) {
      v.fromBufferAttribute(position!, i).applyMatrix4(matrixWorld).toArray(pos, p * 3)
      v.fromBufferAttribute(side!, i).applyMatrix3(turn).normalize().multiplyScalar(127).toArray(normal, p * 4)
      uv[p * 2] = spot!.getX(i)
      uv[p * 2 + 1] = spot!.getY(i)
    }
    for (let i = 0; i < order.count; i++) index.push(order.getX(i) + p - position!.count)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('normal', new BufferAttribute(normal, 4, true))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}
