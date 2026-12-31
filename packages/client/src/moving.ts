// 施設の、大きく動く部品。近いと細かい形、遠いと軽い形で、影も落とす。風車 (mill.ts) と石油のくみ上げ機 (jack.ts) が使う。
import { Mesh, type Group, type Material } from 'three'

export interface Part { name: string; mesh: Mesh; lods: Mesh[] }
export interface Turn { angle: number; speed: number; at: number }      // 向き (ラジアン)、速さ (1秒のラジアン)、その時刻

// 名前の合う部品を group に入れる。near と far = 細かい形と軽い形
export function moving(near: Group, far: Group, names: RegExp, material: Material, black: Material, group: Group): Part[] {
  const pick = (g: Group) => g.children.filter((o): o is Mesh => o instanceof Mesh && names.test(o.name)), light = pick(far)
  return pick(near).map(o => {
    const mesh = o.clone(), rough = light.find(l => l.name.startsWith(o.name)) ?? o, dark = new Mesh(rough.geometry, black)
    mesh.material = material
    mesh.receiveShadow = dark.castShadow = true
    dark.layers.set(1)      // 影だけの形 (sun.ts)
    mesh.add(dark)
    group.add(mesh)
    return { name: o.name, mesh, lods: [o, rough] }
  })
}
// 回る物の向きを今まで進める。速さは goal へ、ease 秒で半分ほど近づく。turns = 作り直しても続くように、外で持つ
export function spin(turns: Map<number, Turn>, id: number, goal: number, ease: number, now: number) {
  const t = turns.get(id) ?? { angle: id, speed: 0, at: now }, dt = Math.min(1, (now - t.at) / 1000)
  t.speed += (goal - t.speed) * (1 - Math.exp(-dt / ease))
  t.angle = (t.angle + t.speed * dt) % (Math.PI * 2)
  t.at = now
  turns.set(id, t)
  return t.angle
}
