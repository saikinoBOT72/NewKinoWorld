// 人の体の変換。骨で曲がる形なので、硬い部品の変換 (convert.mjs) とは別。頭と手を1つの形にまとめ、始めの服16と着る物の服6を同じ骨に、始めの頭16と着る物の頭6を頭の骨に付けて、person.glb 1つに書く。骨の場所と、弾が当たる部分は assets/person.json。
import { writeFileSync } from 'node:fs'
import { Document } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { MeshoptEncoder } from 'meshoptimizer'
import { PNG } from 'pngjs'
import { io } from './glb.mjs'
import { Palette } from './palette.mjs'

const TALL = 32      // まとめた色見本の、1段の高さ
const depth = j => { let n = 0; for (let p = j.getParentNode(); p; p = p.getParentNode?.()) n++; return n }
const load = async file => (await io.read(file)).getRoot()

// 体の色見本を、ほかの世界と同じ高さに縮める。光る色は無い
function shrink(bytes) {
  const src = PNG.sync.read(Buffer.from(bytes)), out = new PNG({ width: src.width, height: TALL }), dark = new PNG({ width: src.width, height: TALL }), k = src.height / TALL
  for (let y = 0; y < TALL; y++) for (let x = 0; x < src.width; x++) for (let c = 0; c < 4; c++) {
    let sum = 0
    for (let n = 0; n < k; n++) sum += src.data[((y * k + n) * src.width + x) * 4 + c]
    out.data[(y * src.width + x) * 4 + c] = Math.round(sum / k)
    dark.data[(y * src.width + x) * 4 + c] = c === 3 ? 255 : 0
  }
  return [out, dark].map(p => PNG.sync.write(p))
}

export async function addColors(palette, dir, row) {
  const image = (await load(`${dir}/person_base.glb`)).listMaterials()[0].getBaseColorTexture().getImage()
  palette.add(row, ...shrink(image))
}

// 弾が当たる部分。骨ごとに、その骨で動く点に沿う、だ円の筒 (骨から見た場所)。at = 骨の高さでの中心、lean = 上へ1m行くごとの中心のずれ
const BEND = .03, ZONE = { Head: 2, Chest: 1, Hips: 1 }, r3 = v => Math.round(v * 1000) / 1000 || 0
function shell(base, joints) {
  const at = joints.map(j => j.getWorldTranslation()), points = joints.map(() => [])
  for (const node of base.listNodes().filter(n => n.getMesh() && n.getSkin())) for (const p of node.getMesh().listPrimitives()) {
    const [pos, bone, weight] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map(k => p.getAttribute(k).getArray())
    for (let i = 0; i < pos.length / 3; i++) for (let k = 0; k < 4; k++) if (weight[i * 4 + k] >= .45) points[bone[i * 4 + k]].push([0, 1, 2].map(c => pos[i * 3 + c] - at[bone[i * 4 + k]][c]))
  }
  return Object.fromEntries(joints.map((j, n) => {
    const name = j.getName(), next = joints.findIndex(o => o.getParentNode() === j), end = next < 0 ? null : joints[next].getTranslation(), limb = /^(UpperArm|Forearm|Thigh|Shin)/.test(name), lean = limb ? [end[0] / end[1], end[2] / end[1]] : [0, 0]
    // 関節から次の関節まで、すき間なくつなぐ。曲げたひじとひざは角が出るので、BEND だけ余分に
    const ys = points[n].map(p => p[1]), low = Math.min(...ys, limb ? end[1] - (/^(UpperArm|Thigh)/.test(name) ? BEND : 0) : name === 'Chest' ? 0 : Infinity), high = Math.max(...ys, limb ? /^(Forearm|Shin)/.test(name) ? BEND : 0 : name === 'Hips' ? joints.find(o => o.getName() === 'Chest').getTranslation()[1] : -Infinity)
    const side = c => { const v = points[n].map(p => p[c && 2] - p[1] * lean[c]), a = Math.min(...v), b = Math.max(...v); return [(a + b) / 2, (b - a) / 2] }, [x, wide] = side(0), [z, deep] = side(1)
    const most = Math.max(...points[n].map(p => Math.hypot((p[0] - p[1] * lean[0] - x) / wide, (p[2] - p[1] * lean[1] - z) / deep))), k = (1 + most) / 2      // 角が出る分と、平らな面で余る分を、半分ずつにする
    return [name, { up: joints.includes(j.getParentNode()) ? j.getParentNode().getName() : null, joint: j.getTranslation().map(r3), zone: ZONE[name] ?? 0, low: r3(low), high: r3(high), wide: r3(wide * k), deep: r3(deep * k), at: [x, z].map(r3), lean: lean.map(r3) }]
  }))
}

export async function person(dir, out, row) {
  const base = await load(`${dir}/person_base.glb`), wear = await load(`${dir}/person_wear.glb`), hats = await load(`${dir}/person_hat.glb`), gear = await load(`${dir}/person_gear.glb`), [skin, ...more] = base.listSkins()
  if (!skin || more.length) throw new Error('person_base: 骨の組が1つでない')
  const width = base.listMaterials()[0].getBaseColorTexture().getSize()[0]
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene()
  doc.createExtension(KHRMeshQuantization).setRequired(true)
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  const accessor = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer)

  // 形をまとめて、色の場所を直し、軽く詰める
  const pack = nodes => {
    const all = { POSITION: [], NORMAL: [], TEXCOORD_0: [], JOINTS_0: [], WEIGHTS_0: [] }, list = []
    for (const node of nodes) for (const p of node.getMesh().listPrimitives()) {
      const from = all.POSITION.length / 3
      for (const i of p.getIndices().getArray()) list.push(i + from)
      for (const k in all) for (const v of p.getAttribute(k)?.getArray() ?? []) all[k].push(v)
    }
    all.TEXCOORD_0 = Palette.move(all.TEXCOORD_0, row, width)
    const index = Uint32Array.from(list), [remap, count] = MeshoptEncoder.reorderMesh(index, true, true), prim = doc.createPrimitive().setIndices(accessor('SCALAR', Uint16Array.from(index)))
    for (const [name, type, n, Type, max] of [['POSITION', 'VEC3', 3, Float32Array, 0], ['NORMAL', 'VEC3', 3, Int8Array, 127], ['TEXCOORD_0', 'VEC2', 2, Uint16Array, 65535], ['JOINTS_0', 'VEC4', 4, Uint8Array, 0], ['WEIGHTS_0', 'VEC4', 4, Uint8Array, 255]]) {
      if (!all[name].length) continue
      const to = new Type(count * n)
      remap.forEach((k, v) => { if (k !== 0xffffffff) for (let c = 0; c < n; c++) to[k * n + c] = max ? Math.round(all[name][v * n + c] * max) : name === 'POSITION' ? Math.round(all[name][v * n + c] * 4096) / 4096 : all[name][v * n + c] })      // 0.2ミリより細かい数は、詰めにくいだけ
      prim.setAttribute(name, accessor(type, to, !!max))
    }
    return [doc.createMesh().addPrimitive(prim), list.length / 3]
  }

  const joints = skin.listJoints(), bones = new Map(joints.map(j => [j, doc.createNode(j.getName()).setTranslation(j.getTranslation())])), rig = doc.createSkin().setInverseBindMatrices(accessor('MAT4', new Float32Array(skin.getInverseBindMatrices().getArray())))
  for (const j of joints) {
    if (j.getRotation().some((v, i) => Math.abs(v - (i === 3)) > 1e-4)) throw new Error(`person_base: 骨 ${j.getName()} が回っている`)
    rig.addJoint(bones.get(j))
    const up = bones.get(j.getParentNode())
    if (up) up.addChild(bones.get(j)); else scene.addChild(bones.get(j))
  }
  const note = [], names = joints.map(j => j.getName()).join(), skinned = (name, nodes) => { const [mesh, tris] = pack(nodes); scene.addChild(doc.createNode(name).setMesh(mesh).setSkin(rig)); note.push(`${name} ${tris}`) }
  if ([...wear.listSkins(), ...gear.listSkins()].some(s => s.listJoints().map(j => j.getName()).join() !== names)) throw new Error('person_wear: 骨の並びが体と違う')
  skinned('Body', base.listNodes().filter(n => n.getSkin() && /^(Head|Eyes|Hands)$/.test(n.getName())))
  for (const n of [...wear.listNodes(), ...gear.listNodes()].filter(n => n.getMesh() && n.getSkin())) skinned(n.getName(), [n])
  const head = bones.get(joints.find(j => j.getName() === 'Head'))
  for (const n of [...hats.listNodes(), ...gear.listNodes()].filter(n => n.getMesh() && !n.getSkin())) {      // 帽子の原点は、頭の関節。Item_ = 服の、落ちている時の形
    const [hat, count] = pack([n])
    ;(n.getName().startsWith('Item_') ? scene : head).addChild(doc.createNode(n.getName()).setMesh(hat))
    note.push(`${n.getName()} ${count}`)
  }
  const order = joints.toSorted((a, b) => depth(a) - depth(b)), parts = shell(base, joints)      // 親が先
  writeFileSync('assets/person.json', `{\n${order.map(j => `  ${JSON.stringify(j.getName())}: ${JSON.stringify(parts[j.getName()])}`).join(',\n')}\n}\n`)
  const bytes = await io.writeBinary(doc)
  writeFileSync(`${out}/person.glb`, bytes)
  return `person ${(bytes.length / 1024).toFixed(0)}KB  三角形 ${note.join('、')}`
}
