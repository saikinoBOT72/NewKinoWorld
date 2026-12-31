// 風のゆれ。草 (cover.ts) と同じ風で、飾り (adorn.ts) は先ほど大きく、立っている木 (wild.ts) は幹の根元を動かさず、てっぺんがゆっくりゆれる。
import type { Material } from 'three'
import { clock } from './air.ts'

const WAYS = {
  bit: 'transformed.xz += sin(clock * 1.7 + instanceMatrix[3].x * .7 + instanceMatrix[3].z) * .05 * max(0., position.y);',
  // 高さ20mで約30cm、7mで約4cm。枝先は、少し早く細かく動く
  tree: `float gust = clock * .9 + instanceMatrix[3].x * .11 + instanceMatrix[3].z * .07, tall = max(0., position.y);
      transformed.xz += vec2(sin(gust) + .35 * sin(gust * 2.3), .6 * sin(gust * .8 + 1.)) * .0006 * tall * tall;
      transformed.y += sin(clock * 2.1 + position.x * 1.3 + position.z * 1.7 + instanceMatrix[3].x) * .02 * smoothstep(.4, 2.5, length(position.xz));`,
}

export function sway(from: Material, way: keyof typeof WAYS) {
  const m = from.clone()
  m.onBeforeCompile = s => {
    s.uniforms.clock = clock
    // 影は止まったままなので、影を調べる所も動かさない。動かすと、木の上の影がちらつく
    s.vertexShader = 'uniform float clock;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 still = transformed;
      ${WAYS[way]}`).replace('#include <worldpos_vertex>', 'transformed = still;\n#include <worldpos_vertex>')
  }
  m.customProgramCacheKey = () => 'sway' + way
  return m
}
