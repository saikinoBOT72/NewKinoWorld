// 空気。霧と空は同じ色の式を使い、遠くの物は空にとける。霧は画質に関係なく全員同じ (公平のため)。
import { BackSide, FogExp2, Mesh, ShaderChunk, ShaderMaterial, SphereGeometry, type Texture } from 'three'
import { WAY } from './sun.ts'

export const THICK = 75, FAR = 230      // 6割かすむ距離、何も見えなくなる距離 (m)
export const fog = new FogExp2(0xffffff, 1 / THICK)
export const clock = { value: 0 }      // 波、雲、草のゆれの秒

// 画面に出す色のまま。向き (世界の座標) で決まる
export const SKY = `const vec3 SUN = vec3(${WAY.toArray().map(v => v.toFixed(4)).join(', ')});
vec3 skyColor(vec3 way) {
  float up = clamp(way.y, 0., 1.), sun = max(dot(way, SUN), 0.), glow = sun * sun;
  return mix(vec3(.70, .635, .65), vec3(.36, .44, .60), sqrt(up)) + vec3(.24, .115, -.06) * (glow * glow);
}`

// 霧の濃さは、画面の奥行きでなく目からの距離で決める。奥行きだと、画面の端に置いた物だけよく見えてしまう
Object.assign(ShaderChunk, {
  fog_pars_vertex: '#ifdef USE_FOG\nvarying vec3 vFogWay;\n#endif',
  fog_vertex: '#ifdef USE_FOG\nvFogWay = mvPosition.xyz * mat3(viewMatrix);\n#endif',
  fog_pars_fragment: `#ifdef USE_FOG\nuniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogWay;\n${SKY}\n#endif`,
  fog_fragment: `#ifdef USE_FOG
    float fogFar = length(vFogWay) * fogDensity;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, skyColor(vFogWay / max(length(vFogWay), 1e-4)), 1. - exp(-fogFar * fogFar));
  #endif`,
})

// 空の丸天井。目について動く。雲は高い所だけ
export function makeSky(grain: Texture) {
  const sky = new Mesh(new SphereGeometry(FAR * .9, 32, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { grain: { value: grain }, clock },
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww; }',
    fragmentShader: `varying vec3 way; uniform sampler2D grain; uniform float clock; ${SKY}
      void main() {
        vec3 w = normalize(way), color = skyColor(w);
        vec2 p = w.xz / (max(w.y, 0.) + .12) * .11 + clock * .0006;
        color = mix(color, vec3(.83, .79, .79), smoothstep(.5, .74, texture2D(grain, p).b * .65 + texture2D(grain, p * 3.1 + .4).b * .35) * smoothstep(.1, .4, w.y) * .6);
        float disc = max(dot(w, SUN), 0.);
        color += vec3(.22, .14, .04) * pow(disc, 90.) + vec3(.5, .42, .3) * smoothstep(.9991, .9996, disc);
        gl_FragColor = vec4(color, 1.);
      }`,
  }))
  sky.renderOrder = 1      // ほかの物の後に、空いた所だけ塗る
  sky.frustumCulled = false
  sky.onBeforeRender = (_r, _s, camera) => { sky.position.setFromMatrixPosition(camera.matrixWorld); sky.updateMatrixWorld(); sky.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, sky.matrixWorld) }
  return sky
}
