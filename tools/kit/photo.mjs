// Photographed surfaces, skies and models from Poly Haven (CC0), straight from its public API.
//   node photo.mjs find textures asphalt          names that match, most downloaded first (textures | hdris | models)
//   node photo.mjs get asphalt_02 public/tex 2k    colour, normal (GL) and arm (occlusion, roughness, metalness in one picture)
// Trees and hero props can have millions of faces: read the number that find prints, and thin them in Blender first.
//   node photo.mjs get <sky> public/sky 2k         .hdr        node photo.mjs get <model> source/models 1k    .gltf with its parts
import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
import { mkdirSync, writeFileSync, appendFileSync, existsSync, statSync } from 'node:fs'; import { dirname, join } from 'node:path';
// curl, not fetch: in a cloud session fetch goes past the proxy and finds no host.
const curl = async (...a) => (await promisify(execFile)('curl', ['-sSfL', '--retry', '2', '-m', '100', '-A', 'game-asset-kit', ...a], { maxBuffer: 1e8 })).stdout;
const api = async (p) => JSON.parse(await curl('https://api.polyhaven.com/' + p));
const save = async (url, file) => { mkdirSync(dirname(file), { recursive: true }); await curl('-o', file, url); console.log(file, (statSync(file).size / 1024).toFixed(0) + ' KB'); };
const [,, what, a, b, res = '1k'] = process.argv;
if (what === 'find') {
  const all = await api('assets?type=' + a), w = (b ?? '').toLowerCase().split(/[ ,]+/);
  const hit = Object.entries(all).filter(([id, v]) => w.every((x) => [id, v.name, ...(v.tags ?? []), ...(v.categories ?? [])].join(' ').toLowerCase().includes(x)));
  hit.sort((x, y) => y[1].download_count - x[1].download_count); for (const [id, v] of hit.slice(0, 25)) console.log(id.padEnd(36), v.polycount ? `${v.polycount} faces`.padEnd(16) : '', (v.categories ?? []).join(', '));
  console.log(hit.length, 'found');
} else if (what === 'get') {
  const f = await api('files/' + a), dir = join(b, a);
  if (f.hdri) await save(f.hdri[res].hdr.url, join(b, a + '.hdr'));
  else if (!f.Diffuse || a in (await api('assets?type=models'))) { const g = f.gltf[res].gltf; await save(g.url, join(dir, a + '.gltf')); await Promise.all(Object.entries(g.include ?? {}).map(([n, v]) => save(v.url, join(dir, n)))); }
  else await Promise.all([['Diffuse', 'color'], ['nor_gl', 'normal'], f.arm ? ['arm', 'arm'] : ['Rough', 'roughness']].map(([k, n]) => f[k]?.[res] ? save(f[k][res].jpg.url, join(dir, n + '.jpg')) : console.log('no', k, 'for', a)));
  if (!existsSync('CREDITS.md')) writeFileSync('CREDITS.md', '# Credits\n'); appendFileSync('CREDITS.md', `- ${a}: Poly Haven, CC0, https://polyhaven.com/a/${a}\n`);
} else console.log('node photo.mjs find|get …: see the top of this file');
