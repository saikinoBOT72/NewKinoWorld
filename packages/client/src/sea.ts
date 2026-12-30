// 海。浅いほど明るくすき通り、水ぎわに泡が寄せる。
import { CircleGeometry, Group, Mesh, MeshLambertMaterial, ShaderMaterial, UniformsLib, UniformsUtils, type Texture } from 'three'
import type { Land } from '#shared/land.ts'
import { FAR, clock } from './air.ts'
import { GLIM } from './day.ts'
import { AIMS, BEAMS, GLOWS, SHINES, SPOTS } from './lamps.ts'

// ways = 地面の絵 (paint.ts)。透明度に海の深さが入っている
export function makeSea({ half, step, points }: Land, ways: Texture, grain: Texture) {
  const disc = new CircleGeometry(FAR * 1.2, 32).rotateX(-Math.PI / 2), group = new Group()
  const sea = new Mesh(disc, new ShaderMaterial({
    transparent: true, fog: true, depthWrite: false, defines: { LAMPS: GLOWS.value.length, TORCHES: BEAMS.value.length }, uniforms: { ...UniformsUtils.clone(UniformsLib.fog), grain: { value: grain }, ways: { value: ways }, clock, glim: GLIM, spots: SPOTS, glows: GLOWS, beams: BEAMS, aims: AIMS, shines: SHINES },
    vertexShader: `#include <fog_pars_vertex>
      varying vec2 spot;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.), mvPosition = viewMatrix * world;
        spot = world.xz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      varying vec2 spot; uniform sampler2D grain, ways; uniform float clock; uniform vec3 glim, glows[LAMPS], shines[TORCHES]; uniform vec4 spots[LAMPS], beams[TORCHES], aims[TORCHES];
      void main() {
        vec4 a = texture2D(grain, spot / 29. + clock * .006), b = texture2D(grain, spot.yx / 13. - clock * .009), c = texture2D(grain, spot / 97. + .3);
        float wave = a.b + b.b - 1., deep = texture2D(ways, ((spot + ${half.toFixed(1)}) / ${step.toFixed(1)} + .5) / ${points.toFixed(1)}).a * 10. - 2.;
        if (deep < -1.2) discard;      // 陸の上には描かない
        vec3 color = mix(vec3(.13, .40, .37), vec3(.035, .19, .25), smoothstep(.2, 3.5, deep + c.b - .5));
        color = mix(color, vec3(.018, .10, .16), smoothstep(3., 8., deep));
        color *= .86 + .3 * a.r * b.g + .5 * wave + .25 * (c.b - .5);
        color += vec3(.30, .32, .28) * smoothstep(.44, .62, wave);
        float edge = deep + wave * .7 + sin(clock * .8 + c.b * 9.) * .16;
        float foam = smoothstep(.12, .03, edge) + .55 * smoothstep(.13, .05, abs(edge - .6)) * smoothstep(-.02, .12, b.b - .5);
        vec3 light = glim;
        for (int i = 0; i < LAMPS; i++) if (glows[i].r > 0.) {      // 火が水ぎわを照らす
          float far = distance(spots[i].xyz, vec3(spot.x, 0., spot.y)), fade = max(0., 1. - pow(far / spots[i].w, 4.));
          light += glows[i] * fade * fade / far * .2;
        }
        for (int i = 0; i < TORCHES; i++) if (shines[i].r > 0.) {      // 懐中電灯
          vec3 way = vec3(spot.x, 0., spot.y) - beams[i].xyz; float far = length(way), fade = max(0., 1. - pow(far / beams[i].w, 4.));
          light += shines[i] * fade * fade / sqrt(far) * .2 * smoothstep(aims[i].w, mix(aims[i].w, 1., .5), dot(way / far, aims[i].xyz));
        }
        gl_FragColor = vec4(mix(color, vec3(.82, .86, .82), min(foam, 1.) * .85) * light, max(mix(.5, .94, smoothstep(.1, 3.2, deep)), min(foam, 1.) * .8));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }))
  const floor = new Mesh(disc, new MeshLambertMaterial({ color: 0x2c281e }))
  floor.position.y = -50
  group.add(sea, floor)
  return group
}
