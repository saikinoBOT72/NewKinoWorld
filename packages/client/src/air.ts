// 空気。霧と空は同じ色の式を使い、遠くの物は空にとける。霧は画質に関係なく全員同じ (公平のため)。
import { BackSide, FogExp2, Mesh, ShaderChunk, ShaderLib, ShaderMaterial, SphereGeometry, UniformsLib, type Texture } from 'three'
import { CLOUD, MOON, STARS, THICK, TONES, VEIL } from './day.ts'

export const FAR = 230      // 何も見えなくなる距離 (m)
export const fog = new FogExp2(0xffffff, 1 / THICK)      // 濃さは、天気で変わる (day.ts の MIST)
export const clock = { value: 0 }      // 波、雲、草のゆれの秒

// 画面に出す色のまま。向き (世界の座標) と時刻 (day.ts の TONES) で決まる
const SKY = `uniform vec3 tones[4];
vec3 skyColor(vec3 way) {
  float up = clamp(way.y, 0., 1.), sun = max(dot(way, tones[3]), 0.), glow = sun * sun;
  return mix(tones[0], tones[1], sqrt(up)) + tones[2] * (glow * glow);
}`

// 写しても中身を共有する数の並びなので、1か所を書きかえると、霧のある材質の全部に届く
const tones = { value: TONES }
for (const uniforms of [UniformsLib.fog, ...Object.values(ShaderLib).map(s => s.uniforms)]) Object.assign(uniforms, { tones })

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

// 空の丸天井。目について動く。雲は高い所だけ、星は暗い空だけ
export function makeSky(grain: Texture) {
  const sky = new Mesh(new SphereGeometry(FAR * .9, 32, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { grain: { value: grain }, clock, tones, moon: MOON, cloud: CLOUD, stars: STARS, veil: VEIL },
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww; }',
    fragmentShader: `varying vec3 way; uniform sampler2D grain; uniform float clock, stars, veil; uniform vec3 moon, cloud; ${SKY}
      void main() {
        vec3 w = normalize(way), color = skyColor(w);
        vec2 p = w.xz / (max(w.y, 0.) + .12) * .11 + clock * .0006;
        float cover = smoothstep(.5, .74, texture2D(grain, p).b * .65 + texture2D(grain, p * 3.1 + .4).b * .35) * smoothstep(.1, .4, w.y) * .6;
        if (stars > 0.) {
          vec3 s = w * 85., cell = floor(s), at = fract(s) - .5;
          float luck = fract(sin(dot(cell, vec3(12.99, 78.23, 37.72))) * 43758.5), lit = max(0., 1. - dot(at, at) * 14.);
          color += vec3(.8, .87, 1.) * (lit * lit * smoothstep(.975, 1., luck) * smoothstep(.02, .3, w.y) * stars);
          float ring = max(dot(w, moon), 0.);
          color += (vec3(.10, .13, .19) * pow(ring, 60.) + vec3(.80, .84, .86) * (.85 + .3 * (texture2D(grain, w.xz * 6.).b - .5)) * smoothstep(.99955, .9997, ring)) * stars;
        }
        color = mix(color, cloud, cover);
        float disc = max(dot(w, tones[3]), 0.) * smoothstep(-.06, .02, tones[3].y) * (1. - veil);
        color += vec3(.22, .14, .04) * pow(disc, 90.) + vec3(.5, .42, .3) * smoothstep(.9991, .9996, disc);
        gl_FragColor = vec4(color, 1.);
      }`,
  }))
  sky.renderOrder = 1      // ほかの物の後に、空いた所だけ塗る
  sky.frustumCulled = false
  sky.onBeforeRender = (_r, _s, camera) => { sky.position.setFromMatrixPosition(camera.matrixWorld); sky.updateMatrixWorld(); sky.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, sky.matrixWorld) }
  return sky
}
