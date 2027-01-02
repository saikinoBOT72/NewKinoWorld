// 海と池。同じ水で、浅いほど明るくすき通り、水ぎわに泡が寄せる。池は波も泡も小さい。
import { CircleGeometry, Group, LatheGeometry, Mesh, MeshLambertMaterial, ShaderMaterial, UniformsLib, UniformsUtils, Vector2, type Texture } from 'three'
import type { Land } from '#shared/land.ts'
import { PONDS } from '#shared/water.ts'
import { FAR, clock } from './air.ts'
import { GLIM } from './day.ts'
import { AIMS, BEAMS, GLOWS, SHINES, SPOTS } from './lamps.ts'

const RINGS = [FAR * 1.2, 120, 40, 10, 2, 0]      // 海の面の輪 (m)。外から並べると上を向く。目の下から果てまで1枚の三角だと、計算の誤差で、手前の床や壁の前に出る

// ways = 地面の絵 (paint.ts)。透明度に水の深さが入っている。sea は目について動かし、ponds は動かさない
export function makeSea({ half, step, points }: Land, ways: Texture, grain: Texture) {
  const disc = new LatheGeometry(RINGS.map(r => new Vector2(r, 0)), 32), sea = new Group(), ponds = new Group()
  const water = new ShaderMaterial({
    transparent: true, fog: true, depthWrite: false, defines: { LAMPS: GLOWS.value.length, TORCHES: BEAMS.value.length }, uniforms: { ...UniformsUtils.clone(UniformsLib.fog), grain: { value: grain }, ways: { value: ways }, clock, glim: GLIM, spots: SPOTS, glows: GLOWS, beams: BEAMS, aims: AIMS, shines: SHINES },
    vertexShader: `#include <fog_pars_vertex>
      varying vec3 spot;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.), mvPosition = viewMatrix * world;
        spot = world.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      varying vec3 spot; uniform sampler2D grain, ways; uniform float clock; uniform vec3 glim, glows[LAMPS], shines[TORCHES]; uniform vec4 spots[LAMPS], beams[TORCHES], aims[TORCHES];
      void main() {
        vec4 a = texture2D(grain, spot.xz / 29. + clock * .006), b = texture2D(grain, spot.zx / 13. - clock * .009), c = texture2D(grain, spot.xz / 97. + .3);
        float calm = step(.01, spot.y), wave = (a.b + b.b - 1.) * (1. - .5 * calm), deep = texture2D(ways, ((spot.xz + ${half.toFixed(1)}) / ${step.toFixed(1)} + .5) / ${points.toFixed(1)}).a * 10. - 2.;
        if (deep < -1.2) discard;      // 陸の上には描かない
        vec3 color = mix(vec3(.13, .40, .37), vec3(.035, .19, .25), smoothstep(.2, 3.5, deep + c.b - .5));
        color = mix(color, vec3(.018, .10, .16), smoothstep(3., 8., deep));
        color *= .86 + .3 * a.r * b.g + .5 * wave + .25 * (c.b - .5);
        color += vec3(.30, .32, .28) * smoothstep(.44, .62, wave);
        float edge = deep + wave * .7 + sin(clock * .8 + c.b * 9.) * .16 * (1. - .75 * calm);
        float foam = smoothstep(.12, .03, edge) + .55 * smoothstep(.13, .05, abs(edge - .6)) * smoothstep(-.02, .12, b.b - .5);
        foam *= 1. - .7 * calm;
        vec3 light = glim;
        for (int i = 0; i < LAMPS; i++) if (glows[i].r > 0.) {      // 火が水ぎわを照らす
          float far = distance(spots[i].xyz, spot), fade = max(0., 1. - pow(far / spots[i].w, 4.));
          light += glows[i] * fade * fade / far * .2;
        }
        for (int i = 0; i < TORCHES; i++) if (shines[i].r > 0.) {      // 懐中電灯
          vec3 way = spot - beams[i].xyz; float far = length(way), fade = max(0., 1. - pow(far / beams[i].w, 4.));
          light += shines[i] * fade * fade / sqrt(far) * .2 * smoothstep(aims[i].w, mix(aims[i].w, 1., .5), dot(way / far, aims[i].xyz));
        }
        gl_FragColor = vec4(mix(color, vec3(.82, .86, .82), min(foam, 1.) * .85) * light, max(mix(.5, .94, smoothstep(.1, 3.2, deep)), min(foam, 1.) * .8));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  for (const { at, wide, level } of PONDS) {
    const pond = new Mesh(new CircleGeometry(1, 32).rotateX(-Math.PI / 2), water)
    pond.position.set(at[0]!, level, at[1]!)
    pond.scale.set(wide[0]! * 1.25, 1, wide[1]! * 1.25)
    ponds.add(pond)
  }
  const floor = new Mesh(disc, new MeshLambertMaterial({ color: 0x2c281e }))
  floor.position.y = -50
  sea.add(new Mesh(disc, water), floor)
  return { sea, ponds }
}
