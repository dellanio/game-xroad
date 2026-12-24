import budget from '../tools/measure/budget.json';

/** Performance panel: P shows and hides it. Hidden, it costs nothing. */
export function createPerfPanel(measure, element = document.querySelector('#perf')) {
  let timer = 0;
  const line = (name, value, limit, digits = 1, unit = '') => {
    if (typeof value !== 'number') return `  ${name.padEnd(12)} -`;
    return `${value > limit ? '!' : ' '} ${name.padEnd(12)} ${value.toFixed(digits)}${unit}${limit < Infinity ? `  (limit ${limit}${unit})` : ''}`;
  };
  const draw = () => {
    const s = measure.snapshot();
    measure.reset(); // each refresh shows the last half second
    const card = s.webgpu ? s.webgpu.description || `${s.webgpu.vendor} ${s.webgpu.architecture}` : s.webgl;
    const bytes = performance.getEntriesByType('resource').reduce((n, r) => n + r.encodedBodySize, 0);
    element.textContent = [
      `  ${s.backend.toUpperCase()}  ${s.resolution.join('x')}`, `  ${card}`,
      line('GPU avg', s.gpuMsAvg, budget.gpuMsAvg, 1, ' ms'), line('frame p95', s.frameMsP95, budget.frameMsP95, 1, ' ms'),
      line('draws', s.drawCalls, budget.drawCalls, 0), line('triangles', s.triangles, Infinity, 0), line('downloaded', bytes / 1e6, budget.firstSceneMB, 1, ' MB'),
    ].join('\n');
  };
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyP' || e.repeat || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    element.hidden = !element.hidden;
    clearInterval(timer);
    if (!element.hidden) { draw(); timer = setInterval(draw, 500); }
  });
}
