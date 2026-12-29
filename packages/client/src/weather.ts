// 置いた物の古さ。表面に、しみ、色あせ、流れた汚れのむらを、場所から計算して付ける。三角形は増えない。
import type { MeshLambertMaterial, Texture } from 'three'

const SPOT = 'varying vec3 vAt;\nvarying vec3 vFace;\n'

export function weather(from: MeshLambertMaterial, grain: Texture) {
  const m = from.clone()
  m.onBeforeCompile = s => {
    s.uniforms.grain = { value: grain }
    s.vertexShader = SPOT + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 at = vec4(position, 1.), face = vec4(normal, 0.);
      #ifdef USE_INSTANCING
      at = instanceMatrix * at;
      face = instanceMatrix * face;
      #endif
      vAt = (modelMatrix * at).xyz;
      vFace = (modelMatrix * face).xyz;`)
    s.fragmentShader = SPOT + 'uniform sampler2D grain;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        // 面の向きで、上から貼るか横から貼るかを選ぶ。向きは形から読む (となりの画素との差から出すと、近くで桁が足りず粒になる)。ちょうど45度でも迷わないように、片方をひいきする
        vec3 face = abs(vFace);
        bool flat1 = face.y > max(face.x, face.z) * 1.05, side = face.x > face.z * 1.05;
        vec2 p = flat1 ? vAt.xz : side ? vAt.zy : vAt.xy;
        vec2 run = flat1 ? vec2(1. / 4.6) : vec2(1. / 2.3, 1. / 7.5);      // 縦の面では、下へ長くのびる
        float wide = texture2D(grain, p * run).b, fine = texture2D(grain, p / 1.3 + .37).b, spot = wide * .55 + fine * .45;
        float dirt = smoothstep(.49, .62, spot) * .85, worn = smoothstep(.44, .34, spot);
        diffuseColor.rgb *= mix(vec3(1.), vec3(.60, .54, .47), dirt) * (1. + .16 * worn) * (.90 + .20 * fine);
      }`)
  }
  m.customProgramCacheKey = () => 'weather'
  return m
}
