import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

export const percentile = (list, p) => (list.length ? [...list].sort((a, b) => a - b)[Math.max(0, Math.ceil((list.length * p) / 100) - 1)] : null);

const SOFTWARE = /swiftshader|llvmpipe|lavapipe|softpipe|basic render|software/i;
const DISCRETE = /nvidia|geforce|quadro|radeon(?:\(tm\))? (?:rx (?!vega \d+ graphics)|pro|vii)|arc(?:\(tm\))? (?:pro )?[ab]\d{2,3}/i;
const INTEGRATED = /intel|iris|uhd|radeon|vega|apple|adreno|mali/i;

/** Only the backend that drew the game counts: a laptop can use one card for WebGL and another for WebGPU. */
export function classifyGpu({ backend, webgpu, webgl }, budget) {
  const parts = backend === 'webgpu' ? [webgpu?.vendor, webgpu?.architecture, webgpu?.description] : [webgl];
  const text = parts.filter(Boolean).join(' ');
  const name = (backend === 'webgpu' && webgpu?.description) || text;
  const type = backend === 'webgpu' ? webgpu?.type ?? '' : '';
  let kind = 'unknown';
  if (SOFTWARE.test(text) || /^cpu$/i.test(type)) kind = 'software';
  else if (/integrated/i.test(type)) kind = 'integrated';
  else if (/discrete/i.test(type) || DISCRETE.test(text)) kind = 'discrete';
  else if (INTEGRATED.test(text) || /^(amd|qualcomm|arm)\b/i.test(text)) kind = 'integrated';
  return { kind, name, isTarget: kind === 'discrete' && name.toLowerCase().includes(budget.gpu.toLowerCase()) };
}

/** `valid` says whether the numbers mean anything, `pass` whether they fit the budget. */
export function judge(r, budget) {
  const invalid = [], over = [];
  const [w, h] = budget.resolution;
  if (r.gpu?.kind !== 'discrete') invalid.push(`the card is ${r.gpu?.kind ?? 'unknown'} (${r.gpu?.name || 'no name'}), a discrete one is needed`);
  else if (!r.gpu.isTarget) invalid.push(`the budget is for ${budget.gpu}, this is ${r.gpu.name}`);
  if (!r.resolution) invalid.push('no resolution was recorded');
  else if (r.resolution[0] < w || r.resolution[1] < h) invalid.push(`drawn at ${r.resolution.join('×')}, the budget is for ${w}×${h}`);
  else if (r.sceneResolution && (r.sceneResolution[0] < w || r.sceneResolution[1] < h)) invalid.push(`the scene is drawn at ${r.sceneResolution.join('×')} and enlarged, the budget is for ${w}×${h}`);
  if (r.errors?.length) over.push(`${r.errors.length} error(s), first: ${r.errors[0]}`);
  if (!(r.frames >= 30)) over.push(`only ${r.frames ?? 0} frames were drawn after ready()`);
  else {
    if (r.longestGapMs > 1000) over.push(`the game stopped drawing for ${(r.longestGapMs / 1000).toFixed(1)} s`);
    if (typeof r.gpuMsAvg !== 'number') invalid.push('the browser gave no GPU time');
    else if (r.gpuMsAvg > budget.gpuMsAvg) over.push(`GPU average ${r.gpuMsAvg.toFixed(2)} ms, limit ${budget.gpuMsAvg}`);
    if (!(r.frameMsP95 <= budget.frameMsP95)) over.push(`frame p95 ${r.frameMsP95?.toFixed(2)} ms, limit ${budget.frameMsP95}`);
    if (!(r.drawCalls <= budget.drawCalls)) over.push(`${r.drawCalls} draw calls, limit ${budget.drawCalls}`);
  }
  if (!(r.firstSceneBytes <= budget.firstSceneMB * 1e6)) over.push(`first scene ${((r.firstSceneBytes ?? 0) / 1e6).toFixed(2)} MB, limit ${budget.firstSceneMB}`);
  return { valid: invalid.length === 0, pass: invalid.length === 0 && over.length === 0, reasons: [...invalid, ...over] };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

/** Serves one folder on this machine only and counts every byte of body it sends, uncompressed. */
export async function serve(dir, port = 0) {
  const state = { bytes: 0, missing: [] };
  const server = createServer((req, res) => {
    let path;
    try { path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { res.writeHead(400).end(); return; }
    if (path.endsWith(sep)) path += 'index.html';
    const file = join(dir, path);
    let size;
    try { const s = statSync(file); if (!s.isFile() || path.split(sep).includes('..')) throw 0; size = s.size; } catch {
      if (path.endsWith('favicon.ico')) { res.writeHead(204).end(); return; }
      state.missing.push(path.replaceAll('\\', '/'));
      res.writeHead(404).end(); return;
    }
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const start = range ? Number(range[1]) : 0, end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end && size > 0) { res.writeHead(416).end(); return; }
    res.writeHead(range ? 206 : 200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'content-length': size ? end - start + 1 : 0, 'cache-control': 'no-store', 'accept-ranges': 'bytes', ...(range && { 'content-range': `bytes ${start}-${end}/${size}` }) });
    if (req.method === 'HEAD' || size === 0) { res.end(); return; }
    createReadStream(file, { start, end }).on('data', (c) => { state.bytes += c.length; }).on('error', () => res.destroy()).pipe(res);
  });
  await new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', ok));
  return { state, url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); return new Promise((ok) => server.close(ok)); } };
}
