// 元のGLBを読む。変換後のGLBを、圧縮して書く。
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

export async function read(file) {
  const root = (await io.read(file)).getRoot()
  const material = root.listMaterials()[0]
  if (root.listMaterials().length !== 1) throw new Error(`${file}: 材質が1つでない`)
  const out = { parts: [], sockets: [], cells: null, color: material.getBaseColorTexture().getImage(), glow: material.getEmissiveTexture().getImage() }
  for (const node of root.listNodes()) {
    if (node.listChildren().length) { out.cells = node.getExtras(); continue }
    if (node.getRotation().some((v, i) => Math.abs(v - (i === 3)) > 1e-4) || node.getScale().some(v => Math.abs(v - 1) > 1e-4))
      throw new Error(`${file}: ${node.getName()} に回転か拡大がある`)
    const at = node.getTranslation(), name = node.getName()
    if (!node.getMesh()) { out.sockets.push({ name, at }); continue }
    const prim = node.getMesh().listPrimitives()
    if (prim.length !== 1) throw new Error(`${file}: ${name} の面の組が1つでない`)
    const get = k => new Float32Array(prim[0].getAttribute(k).getArray())
    out.parts.push({ name, at, pos: get('POSITION'), normal: get('NORMAL'), uv: get('TEXCOORD_0'), index: Uint32Array.from(prim[0].getIndices().getArray()) })
  }
  return out
}

// levels = [近く, 中, 遠く (木はもう1つ)]。節の名前は 部品名、部品名_LOD1、部品名_LOD2 …
export async function write(parts) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene()
  doc.createExtension(KHRMeshQuantization).setRequired(true)
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  const accessor = (type, array, normalized) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer)
  // 位置の細かさは部品ごと。節の拡大で元の大きさに戻るので、支点は動かない
  for (const { name, at, levels } of parts) {
    const scale = levels.reduce((n, g) => g.pos.reduce((m, v) => Math.max(m, Math.abs(v)), n), 0)
    levels.forEach((g, i) => {
      if (!g.index.length) return
      const index = g.index.slice(), [remap, count] = MeshoptEncoder.reorderMesh(index, true, true)
      const pack = (from, n, Type, max, div) => {
        const to = new Type(count * n)
        remap.forEach((k, v) => { if (k !== 0xffffffff) for (let c = 0; c < n; c++) to[k * n + c] = Math.round(from[v * n + c] / div * max) })
        return to
      }
      const prim = doc.createPrimitive().setIndices(accessor('SCALAR', count > 65535 ? index : new Uint16Array(index), false))
        .setAttribute('POSITION', accessor('VEC3', pack(g.pos, 3, Int16Array, 32767, scale), true))
        .setAttribute('NORMAL', accessor('VEC3', pack(g.normal, 3, Int8Array, 127, 1), true))
        .setAttribute('TEXCOORD_0', accessor('VEC2', pack(g.uv, 2, Uint16Array, 65535, 1), true))
      const id = i ? `${name}_LOD${i}` : name
      scene.addChild(doc.createNode(id).setMesh(doc.createMesh(id).addPrimitive(prim)).setTranslation(at).setScale([scale, scale, scale]))
    })
  }
  return io.writeBinary(doc)
}
