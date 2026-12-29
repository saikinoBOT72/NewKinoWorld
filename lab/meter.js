// 1コマごとの時間を集める。GPUの時間は、測れるブラウザ (PCのChromeなど) だけ。
export class Meter {
  constructor(gl) {
    this.gl = gl
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    this.waiting = []
    this.reset()
  }
  reset() { this.data = { frame: [], cpu: [], gpu: [], tris: [], shade: [], calls: [] } }
  begin() {
    this.start = performance.now()
    if (!this.ext || this.waiting.length > 5) return
    this.query = this.gl.createQuery()
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.query)
  }
  end(frame, info) {
    if (this.query) {
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT)
      this.waiting.push(this.query)
      this.query = null
    }
    while (this.waiting.length && this.gl.getQueryParameter(this.waiting[0], this.gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.waiting.shift()
      if (!this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) this.data.gpu.push(this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6)
      this.gl.deleteQuery(q)
    }
    const d = this.data
    d.frame.push(frame)
    d.cpu.push(performance.now() - this.start)
    for (const k of ['tris', 'shade', 'calls']) d[k].push(info[k])
  }
  result() {
    const at = (list, p) => list.length ? [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] : null
    const d = this.data, sum = d.frame.reduce((a, b) => a + b, 0)
    return {
      fps: d.frame.length / sum * 1000, slow: 1000 / at(d.frame, .99), cpu: at(d.cpu, .5), gpu: at(d.gpu, .5), gpuMax: at(d.gpu, .95),
      tris: at(d.tris, 1), trisMid: at(d.tris, .5), shade: at(d.shade, 1), calls: at(d.calls, 1),
    }
  }
}
