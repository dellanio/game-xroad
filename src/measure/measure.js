// Frame meter for a Three.js game. Works with WebGPURenderer (WebGPU or its WebGL 2 fallback)
// and with the classic WebGLRenderer.
//
//   const measure = createMeasure({ renderer });            // after await renderer.init()
//   renderer.setAnimationLoop(() => measure.frame(() => { update(); render(); }));
//   measure.ready();                                        // first playable scene is on screen
//
// Opened with ?measure, `measure.active` is true: skip the menu and play the heaviest moment alone.

const EVERY = 4; // the GPU is timed on one frame in four, so reading queries back costs little

const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const p95 = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.ceil(a.length * 0.95) - 1] : null);

export function createMeasure({ renderer, label = document.title } = {}) {
  if (!renderer) throw new Error('createMeasure needs { renderer }');
  const modern = renderer.isWebGPURenderer === true;
  const active = new URLSearchParams(location.search).has('measure');
  const keep = active ? 200_000 : 3000; // a recording is kept whole
  const samples = { frame: [], gpu: [], draws: [], triangles: [], scene: [] };
  let last = 0, tick = 0, epoch = 0, readyAt = null, stopped = false, since = performance.now(), gap = 0, biggest = null, inside = false;

  const info = renderer.info;
  // The classic renderer clears its counters on every render() call, which would hide extra passes.
  if (!modern) info.autoReset = false;
  const draws = () => (modern ? info.render.drawCalls : info.render.calls);
  const push = (list, v) => { list.push(v); if (list.length > keep) list.shift(); };
  const timer = modern ? modernTimer(renderer) : classicTimer(renderer);

  // The canvas can have 1080 lines and show a scene that was drawn with 700. This looks at the size each scene is drawn at.
  // Shadow maps and mirrors do not count: they have another shape, or are smaller than the scene itself.
  const render = renderer.render;
  renderer.render = function (scene, camera, ...rest) {
    if (inside && scene?.isScene) {
      const target = renderer.getRenderTarget(), { width, height } = target ?? renderer.domElement, canvas = renderer.domElement;
      if (Math.abs((width / height) / (canvas.width / canvas.height) - 1) < 0.02 && !(biggest?.[1] >= height)) biggest = [width, height];
    }
    return render.call(this, scene, camera, ...rest);
  };

  function frame(fn) {
    if (stopped) return fn();
    const now = performance.now();
    if (last) push(samples.frame, now - last);
    gap = Math.max(gap, now - (last || since));
    last = now;
    if (!modern) info.reset();
    const d0 = draws(), t0 = info.render.triangles;
    const end = tick++ % EVERY === 0 ? timer() : null;
    biggest = null; inside = true;
    try { fn(); } finally {
      inside = false;
      if (biggest) push(samples.scene, biggest);
      if (end) { const e = epoch; end().then((ms) => { if (ms > 0 && e === epoch) push(samples.gpu, ms); }, () => {}); }
      push(samples.draws, draws() - d0);
      push(samples.triangles, info.render.triangles - t0);
    }
  }

  function reset() { epoch++; last = gap = 0; since = performance.now(); for (const k in samples) samples[k].length = 0; }

  function ready() {
    if (readyAt !== null) return;
    readyAt = performance.now();
    globalThis.__rwgReady?.();
  }

  /**
   * The numbers since the last reset. `gpuMsAvg` is null when the browser has no GPU timer. `sceneResolution` is the size the
   * scene was drawn at in the smallest 5% of the frames, or null when no scene was seen.
   */
  function snapshot() {
    return {
      label, ...describeRenderer(renderer),
      resolution: [renderer.domElement.width, renderer.domElement.height],
      sceneResolution: [...samples.scene].sort((a, b) => a[1] - b[1])[Math.floor(samples.scene.length * 0.05)] ?? null,
      frames: samples.frame.length, longestGapMs: Math.max(gap, performance.now() - (last || since)), readyMs: readyAt,
      gpuMsAvg: avg(samples.gpu), gpuSamples: samples.gpu.length,
      frameMsAvg: avg(samples.frame), frameMsP95: p95(samples.frame),
      drawCalls: p95(samples.draws), triangles: p95(samples.triangles),
    };
  }

  const api = { active, frame, ready, reset, snapshot, stop: () => { stopped = true; } };
  if (active) globalThis.__rwgMeasure = api;
  return api;
}

/** Which backend drew the game and what the browser says about its card. */
export function describeRenderer(renderer) {
  const backend = renderer.backend;
  if (backend?.isWebGPUBackend) {
    const { vendor = '', architecture = '', device = '', description = '', type = '' } = backend.device?.adapterInfo ?? {};
    return { backend: 'webgpu', webgpu: { vendor, architecture, device, description, type } };
  }
  const gl = backend?.gl ?? renderer.getContext?.();
  const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  return { backend: 'webgl', webgl: gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '' };
}

function modernTimer(renderer) {
  let timer = null;
  // Loaded on demand, so a game on the classic renderer never downloads the WebGPU build.
  import('three/webgpu').then(({ GPUTimer }) => { if (GPUTimer) timer = new GPUTimer(renderer); }, () => {});
  return () => {
    if (!timer) return null;
    try { timer.begin(); } catch { return null; }
    return () => timer.end().then((r) => r?.delta ?? null);
  };
}

function classicTimer(renderer) {
  const gl = renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return () => null;
  return () => {
    const query = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    return () => {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      return new Promise((resolve) => {
        const poll = () => {
          if (gl.isContextLost()) return resolve(null);
          if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return setTimeout(poll, 4);
          const ns = gl.getParameter(ext.GPU_DISJOINT_EXT) ? null : gl.getQueryParameter(query, gl.QUERY_RESULT);
          gl.deleteQuery(query);
          resolve(ns === null ? null : ns / 1e6);
        };
        setTimeout(poll, 4);
      });
    };
  };
}
