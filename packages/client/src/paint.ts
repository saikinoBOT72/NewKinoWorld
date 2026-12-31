// 島の地面を塗る材質。種類の境目、道の足跡と縁、かけらの凹凸は、画素ごとに計算して描く。
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, type Texture } from 'three'
import { WET } from './day.ts'
import info from '#assets/models.json' with { type: 'json' }
import type { Land } from '#shared/land.ts'
import type { Thing } from '#shared/settle.ts'
import { PONDS, waterAt } from '#shared/water.ts'

// 荒廃した世界、自然、ミリタリー、汚染地帯、離島
export const SOIL = [0x7f7257, 0x55683a, 0x7c7d5c, 0x6b6a35, 0x8e9a55], SAND = [0xc4ab7c, 0xb5a583, 0xbba982, 0x9a8c55, 0xe0cda0], ROCK = [0x7d6f5c, 0x77756c, 0x7f796c, 0x6a6450, 0x8d8372]
const SIZES = info.models as unknown as Record<string, { size: number[] }>
const DEEP = [2, 10] as const      // 海の深さの記録: 高さ 2m → 0、-8m → 1

const texture = (data: Uint8Array, size: number, sharp: number) => Object.assign(new DataTexture(data, size, size), { magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: sharp, needsUpdate: true })

// 赤 = 砂、緑 = 岩、青 = 明るさ (くぼみと物の下は暗く、尾根は明るく。半分がふつう)、透明度 = 海と池の深さ
function makeWays({ points: N, heights: h, kind, step, half }: Land, things: Thing[], sharp: number) {
  const data = new Uint8Array(N * N * 4), wide = smooth(smooth(h, N, 3), N, 3), at = (v: number) => Math.max(0, Math.min(N - 1, v))
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    // 道の下の種類は、まわりから決める。ほかは、角が立たないように少しならす
    const r = kind[k] === 3 ? 2 : 1
    let sand = 0, rock = 0, all = 0
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const t = kind[at(j + b) * N + at(i + a)]!, w = t === 3 ? 0 : a || b ? 1 : 2
      all += w
      if (t === 1) sand += w; else if (t === 2) rock += w
    }
    data[k * 4] = all ? sand / all * 255 : 0
    data[k * 4 + 1] = all ? rock / all * 255 : 0
    data[k * 4 + 2] = 128 * (1 - Math.max(-.22, Math.min(.38, (wide[k]! - h[k]!) * .3)))
    data[k * 4 + 3] = Math.max(0, Math.min(1, (DEEP[0] - h[k]!) / DEEP[1])) * 255
  }
  // 池の中と岸は、池の水面からの深さ
  const depth = (y: number) => Math.max(0, Math.min(1, (DEEP[0] - y) / DEEP[1])) * 255
  for (const { at: [px, pz], wide, level } of PONDS) {
    const far = Math.max(...wide) * 2, from = (v: number) => Math.ceil((v - far + half) / step)
    for (let j = from(pz!); j * step - half <= pz! + far; j++) for (let i = from(px!); i * step - half <= px! + far; i++) if (waterAt(i * step - half, j * step - half)) data[(j * N + i) * 4 + 3] = depth(h[j * N + i]! - level)
  }
  // 木と岩の下
  for (const { model, x, z } of things) {
    const [w, , d] = SIZES[model]!.size, r = Math.max(1.6, Math.max(w!, d!) * .3), u = (x + half) / step, v = (z + half) / step, R = r / step
    for (let j = Math.ceil(v - R); j <= v + R; j++) for (let i = Math.ceil(u - R); i <= u + R; i++) data[(at(j) * N + at(i)) * 4 + 2]! *= 1 - .34 * (1 - Math.hypot(i - u, j - v) / R) ** .6 || 1
  }
  return texture(data, N, sharp)
}
// まわり r 点の平均
function smooth(from: Float32Array, N: number, r: number) {
  let a = from
  for (const [step, line] of [[1, N], [N, 1]] as const) {
    const b = new Float32Array(N * N)
    for (let n = 0; n < N; n++) {
      const at = (v: number) => a[n * line + Math.max(0, Math.min(N - 1, v)) * step]!
      let sum = 0
      for (let v = -r; v <= r; v++) sum += at(v)
      for (let v = 0; v < N; v++) { b[n * line + v * step] = sum / (2 * r + 1); sum += at(v + r + 1) - at(v - r) }
    }
    a = b
  }
  return a
}
// 赤と緑 = 道の真ん中からのずれ、青 = その長さ (1/16m刻み)
function makeRoad({ points: N, road }: Land, sharp: number) {
  const data = new Uint8Array(N * N * 4)
  for (let k = 0; k < N * N; k++) {
    const u = road[k]!, v = road[N * N + k]!
    data[k * 4] = u; data[k * 4 + 1] = v
    data[k * 4 + 2] = Math.min(255, Math.hypot(u - 128, v - 128))
    data[k * 4 + 3] = 255
  }
  return texture(data, N, sharp)
}
function makeAreas({ areaPoints: M, area }: Land) {
  const data = new Uint8Array(M * M * 4)
  for (let k = 0; k < M * M; k++) for (let n = 0; n < 4; n++) data[k * 4 + n] = area[n * M * M + k]!
  return texture(data, M, 1)
}

const FIELDS = (name: string) => `${name}[0] * rest + ${name}[1] * area.r + ${name}[2] * area.g + ${name}[3] * area.b + ${name}[4] * area.a`
const PAINT = `
  vec2 p = vSpot.xz, uv = ((p + HALF) / STEP + .5) / POINTS;
  vec4 big = texture2D(grain, p / 61.), mid = texture2D(grain, p.yx / 17.3 + .37), fine = texture2D(grain, p / 5.3);
  vec4 way = texture2D(ways, uv + (vec2(mid.b, big.b) - .5) * 5. / (POINTS * STEP)), side = texture2D(road, uv), area = vArea;
  float rest = max(0., 1. - dot(area, vec4(1.))), rag = (fine.b - .5) * .4 + (mid.r - .5) * .35 + (fine.r - .5) * .2;
  float isSand = smoothstep(.44, .56, way.r + rag), isRock = smoothstep(.42, .58, way.g + rag), pebble = smoothstep(.12, .3, fine.a);

  // 土: 草の多い所、はだかの所、ふつうの所
  vec3 soil = ${FIELDS('SOIL')};
  float lush = vHuge * .45 + big.b * .45 + mid.b * .35 + (mid.r - .5) * .16 - .125, green = smoothstep(.52, .58, lush), bare = smoothstep(.43, .36, lush);
  vec3 color = soil * mix(vec3(1.), vec3(.66, .82, .5), green) * mix(vec3(1.), vec3(1.2, 1.1, .98), bare);
  color *= .87 + .13 * fine.r + .14 * mid.g;
  color = mix(color, soil * vec3(1.45, 1.4, 1.35), pebble * bare * .6);
  color = mix(color, soil * vec3(.5, .45, .4) * (.8 + .4 * fine.r), smoothstep(-.42, -.08, way.a * 10. - 2.));      // 池の岸と底は、ぬれた泥
  float rough = .8;

  // 砂: 風の波もよう。水ぎわはぬれて暗い
  if (isSand > 0.) {
  vec3 sand = ${FIELDS('SAND')};
  sand *= .93 + .1 * mid.r + .06 * fine.g + .05 * sin((p.x * .8 + p.y * .6) * 7. + mid.b * 14.);
  sand = mix(sand, sand * vec3(.6, .57, .55), smoothstep(.85, .45, vSpot.y + (mid.b - .5) * .7));
  color = mix(color, sand, isSand);
  rough = mix(rough, .35, isSand);
  }

  // 岩: 横に重なった層と割れ目
  vec2 q = vec2((p.x + p.y) * .55 + mid.b * 1.5, vSpot.y * 2.3) / 13., qx = dFdx(q), qy = dFdy(q);
  if (isRock > 0.) {
  vec4 wall = textureGrad(grain, q, qx, qy);
  vec3 rock = (${FIELDS('ROCK')}) * (.68 + .42 * wall.r + .22 * mid.g) * (1. - .3 * smoothstep(.44, .36, wall.b));
  color = mix(color, rock, isRock);
  rough = mix(rough, 1.25, isRock);
  }

  // 道: 踏み固めた土。足跡くらいのかけらが、真ん中ほど多く、縁ほどまばらに散る。線は引かない
  if (side.b < .4) {
  float away = max(length(side.rg * 255. - 128.), side.b * 255. - 20.) / 16.;
  float d = away + (mid.b - .5) * 1.3 + (fine.r - .5) * 1.5 + (mid.r - .5) * .9, body = smoothstep(2.65, 2.5, d), verge = smoothstep(4.6, 2.9, d);
  float worn = smoothstep(2.6, .4, away + (mid.b - .5) * 1.6), step1 = smoothstep(.0, .06, fine.g - 1. + .5 * worn), step2 = smoothstep(.0, .06, mid.g - 1. + .38 * worn);
  color = mix(color, mix(DUST, STONE, pebble), verge * (.2 + .4 * fine.g) * (1. - .6 * isRock));
  vec3 track = DUST * (.82 + .2 * mid.r + .2 * fine.r);
  track = mix(track, TRACK * (.95 + .5 * fine.r), max(step1 * .6, step2 * .4));
  track = mix(track, STONE, pebble * .45 * (1. - worn));
  color = mix(color, track, body);
  rough = mix(rough, .55, body);
  }

  color *= way.b * 2. * (vSpot.y < 0. ? max(.35, 1. + vSpot.y / 22.) : 1.);
  diffuseColor.rgb = color * (1. - .34 * wet);
  vec2 bump = ((fine.rg - .5) * .38 + (mid.rg - .5) * .45) * rough;`

export function paint(land: Land, things: Thing[], grain: Texture, sharp: number) {
  const ways = makeWays(land, things, 1), colors = (set: number[]) => ({ value: set.map(c => new Color(c)) })
  const uniforms = {
    wet: WET, grain: { value: grain }, ways: { value: ways }, road: { value: makeRoad(land, Math.min(2, sharp)) }, areas: { value: makeAreas(land) },
    SOIL: colors(SOIL), SAND: colors(SAND), ROCK: colors(ROCK), DUST: { value: new Color(0x837a6b) }, TRACK: { value: new Color(0x4b4136) }, STONE: { value: new Color(0xa29b8d) },
  }
  const material = new MeshLambertMaterial({ flatShading: true })
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    const sizes = `const float HALF = ${land.half.toFixed(1)}, STEP = ${land.step.toFixed(1)}, POINTS = ${land.points.toFixed(1)}, AREAS = ${land.areaPoints.toFixed(1)};\n`
    // ゆっくり変わる物は、角ごとに読んで軽くする
    s.vertexShader = `varying vec3 vSpot; varying vec4 vArea; varying float vHuge; uniform sampler2D grain, areas; ${sizes}` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vSpot = position;
      vHuge = texture2D(grain, position.xz / 211. + .2).b;
      vArea = texture2D(areas, ((position.xz + HALF) / 8. + .5) / AREAS);`)
    s.fragmentShader = `varying vec3 vSpot; varying vec4 vArea; varying float vHuge;
      uniform sampler2D grain, ways, road; uniform float wet; uniform vec3 SOIL[5], SAND[5], ROCK[5], DUST, TRACK, STONE;
      ${sizes}` + s.fragmentShader.replace('#include <map_fragment>', PAINT).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        // 垂れ幕はまっすぐ縦なので、地面と同じ明るさにして目立たなくする
        if (!(abs(dot(normal, viewMatrix[1].xyz)) > .01)) normal = viewMatrix[1].xyz;
        normal = normalize(normal + (viewMatrix * vec4(bump.x, 0., bump.y, 0.)).xyz);`)
  }
  return { material, ways }
}
