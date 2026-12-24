#!/usr/bin/env node
// Opens a built game in Chrome, waits for ready(), records a stretch of play and writes a JSON report.
//
//   node run.mjs --dir dist --out measure.json [--seconds 10] [--timeout 60] [--chrome PATH]
//                [--budget budget.json] [--headless] [--allow-software]
//
// RWG_HEADLESS=1 in the environment is the same as --headless.
//
// Exit code: 0 inside the budget, 1 outside it, 2 the numbers do not count, 3 could not run.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { classifyGpu, judge, serve } from './lib.mjs';

const DEFAULT_BUDGET = JSON.parse(readFileSync(new URL('./budget.json', import.meta.url)));

// Without these the frame time only shows the refresh rate of the screen, and a laptop may pick the wrong card.
const FLAGS = ['--disable-gpu-vsync', '--disable-frame-rate-limit', '--force_high_performance_gpu', '--enable-webgpu-developer-features',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required'];

async function loadPlaywright() {
  for (const from of [join(process.cwd(), 'x.js'), fileURLToPath(import.meta.url)]) {
    try { return (await import(pathToFileURL(createRequire(from).resolve('playwright-core')))).default; } catch { /* next place */ }
  }
  throw new Error('playwright-core was not found. Run: npm install --save-dev playwright-core');
}

export async function launchChrome({ chrome = process.env.RWG_CHROME, headless = false, args = [] } = {}) {
  const { chromium } = await loadPlaywright();
  const options = { headless, args: [...FLAGS, ...args] };
  if (chrome) return chromium.launch({ ...options, executablePath: chrome });
  try { return await chromium.launch({ ...options, channel: 'chrome' }); } catch (e) {
    throw new Error(`Chrome did not open. Install Google Chrome or pass --chrome PATH. (${String(e.message).split('\n')[0]})`);
  }
}

const sleep = (s) => new Promise((ok) => setTimeout(ok, s * 1000));

export async function measureDir({ dir, seconds = 10, warmup = 2, timeout = 60, chrome, headless = false, allowSoftware = false, args = [], viewport, budget = DEFAULT_BUDGET }) {
  if (!existsSync(join(dir, 'index.html'))) throw new Error(`${dir} has no index.html. Build the game first.`);
  const [width, height] = viewport ?? budget.resolution;
  const errors = [];
  const report = { version: 1, date: new Date().toISOString(), browser: null, backend: null, gpu: null, resolution: null, sceneResolution: null, seconds, readyMs: null, frames: 0, longestGapMs: null, gpuMsAvg: null, gpuSamples: 0, frameMsAvg: null, frameMsP95: null, drawCalls: null, triangles: null, firstSceneBytes: null, errors };
  const server = await serve(resolve(dir));
  let browser;
  try {
    browser = await launchChrome({ chrome, headless, args });
    report.browser = browser.version();
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    page.on('crash', () => errors.push('the page crashed'));
    page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
    page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText ?? '')) errors.push(`${r.failure()?.errorText} ${r.url()}`); });

    const far = new Set();
    page.on('request', (r) => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && u.origin !== new URL(server.url).origin && !far.has(u.origin)) { far.add(u.origin); errors.push(`loads from another server, which the byte count does not see: ${u.origin}${u.pathname}`); } });

    let isReady;
    const readySignal = new Promise((ok) => { isReady = ok; });
    await page.exposeFunction('__rwgReady', () => { report.firstSceneBytes ??= server.state.bytes; isReady(true); });
    let timer;
    const deadline = new Promise((ok) => { timer = setTimeout(ok, timeout * 1000, false); });
    page.goto(`${server.url}?measure`, { timeout: timeout * 1000 }).catch((e) => errors.push(String(e.message).split('\n')[0]));

    const arrived = await Promise.race([readySignal, deadline]);
    clearTimeout(timer);
    if (!arrived) {
      errors.push(`ready() was not called within ${timeout} s`);
    } else {
      const first = await page.evaluate(() => globalThis.__rwgMeasure?.snapshot());
      if (!first) errors.push('createMeasure() is not active: the page must be opened with ?measure');
      else {
        Object.assign(report, { backend: first.backend, resolution: first.resolution, readyMs: first.readyMs, gpu: classifyGpu(first, budget) });
        if (report.gpu.kind === 'discrete' || allowSoftware) {
          await sleep(warmup);
          await page.evaluate(() => globalThis.__rwgMeasure.reset());
          await sleep(seconds);
          let s = await page.evaluate(() => globalThis.__rwgMeasure.snapshot());
          // GPU times are read back late; give the first ones up to five more seconds to arrive.
          for (let i = 0; i < 20 && s.frames >= 30 && s.gpuSamples === 0; i++) {
            await sleep(0.25);
            s = await page.evaluate(() => globalThis.__rwgMeasure.snapshot());
          }
          for (const k of ['label', 'resolution', 'sceneResolution', 'frames', 'longestGapMs', 'gpuMsAvg', 'gpuSamples', 'frameMsAvg', 'frameMsP95', 'drawCalls', 'triangles']) report[k] = s[k];
        }
      }
    }
  } catch (e) {
    if (!browser) throw e;
    errors.push(String(e.message).split('\n')[0]);
  } finally {
    await browser?.close().catch(() => {});
    await server.close();
  }
  for (const m of new Set(server.state.missing)) errors.push(`404 ${m}`);
  report.budget = budget;
  report.verdict = judge(report, budget);
  return report;
}

async function main() {
  const { values: v } = parseArgs({ options: { dir: { type: 'string', default: 'dist' }, out: { type: 'string', default: 'measure.json' }, seconds: { type: 'string', default: '10' }, timeout: { type: 'string', default: '60' }, chrome: { type: 'string' }, budget: { type: 'string' }, headless: { type: 'boolean', default: false }, 'allow-software': { type: 'boolean', default: false } } });
  const budget = v.budget ? { ...DEFAULT_BUDGET, ...JSON.parse(readFileSync(v.budget, 'utf8')) } : DEFAULT_BUDGET;
  const r = await measureDir({ dir: v.dir, seconds: Number(v.seconds), timeout: Number(v.timeout), chrome: v.chrome, headless: v.headless || process.env.RWG_HEADLESS === '1', allowSoftware: v['allow-software'], budget });
  writeFileSync(v.out, `${JSON.stringify(r, null, 2)}\n`);
  const n = (x, d = 2) => (typeof x === 'number' ? x.toFixed(d) : '-');
  console.log(`${r.gpu ? `${r.gpu.name} (${r.gpu.kind})` : 'card unknown'}, ${r.backend ?? 'no backend'}, ${r.resolution?.join('×') ?? 'no resolution'}${r.sceneResolution && r.sceneResolution[1] !== r.resolution[1] ? `, scene at ${r.sceneResolution.join('×')}` : ''}`);
  console.log(`GPU avg ${n(r.gpuMsAvg)} ms | frame p95 ${n(r.frameMsP95)} ms | draws ${n(r.drawCalls, 0)} | first scene ${n((r.firstSceneBytes ?? NaN) / 1e6)} MB | frames ${r.frames}`);
  for (const reason of r.verdict.reasons) console.log(`- ${reason}`);
  console.log(r.verdict.pass ? 'PASS: inside the budget' : r.verdict.valid ? 'FAIL: outside the budget' : 'INVALID: these numbers do not count as performance');
  console.log(`Report: ${v.out}`);
  process.exitCode = r.verdict.pass ? 0 : r.verdict.valid ? 1 : 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.message); process.exitCode = 3; });
