// Dev tool: node tools/shot.mjs <out-dir> <script.js> [WxH]  - opens the running dev server and runs a script with { page, shot }
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import pw from 'playwright-core';
const [out, script, size = '1280x720', url = 'http://localhost:5199/?test'] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch({ executablePath: process.env.RWG_CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height } });
const seen = new Set(); const log = (s) => { s = s.slice(0, 1800); if (!seen.has(s)) { seen.add(s); console.log(s); } };
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log(`[${m.type()}] ${m.text()}`); }); page.on('pageerror', (e) => log(`[pageerror] ${e.stack}`));
await page.goto(url); 
try { await page.waitForFunction(() => window.__ready, null, { timeout: 90000 }); await (await import(pathToFileURL(resolve(script)))).default({ page, shot: (name) => page.screenshot({ path: `${out}/${name}.png` }) }); } catch (e) { console.log(String(e.message).slice(0, 600)); }
await browser.close();
