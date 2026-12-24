// node pack.mjs in.glb out.glb [largest texture, 1024]: textures to KTX2, geometry to meshopt. Names stay. Needs: npm i -D ktx2-encoder @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { ktx2 } from 'ktx2-encoder/gltf-transform';
import sharp from 'sharp'; import { mkdirSync } from 'node:fs'; import { dirname } from 'node:path';
const [,, src, out, size = 1024] = process.argv;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const imageDecoder = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
for (const m of doc.getRoot().listMaterials()) if (/opacity|hair|leaf|leaves/i.test(m.getName())) m.setAlphaMode('MASK').setAlphaCutoff(.5); // blended hair and leaves sort wrongly
await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'png', resize: [+size, +size] }),
  // Relief and roughness are numbers, not colours: linear, and relief in the better format. The rest is colour.
  ktx2({ slots: /^normalTexture$/, isUASTC: true, isNormalMap: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, needSupercompression: true, uastcLDRQualityLevel: 1, generateMipmap: true, imageDecoder }),
  ktx2({ slots: /^(metallicRoughness|occlusion)Texture$/, isUASTC: false, qualityLevel: 200, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, generateMipmap: true, imageDecoder }),
  ktx2({ isUASTC: false, qualityLevel: 220, isPerceptual: true, isSetKTX2SRGBTransferFunc: true, generateMipmap: true, imageDecoder }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
mkdirSync(dirname(out), { recursive: true }); await io.write(out, doc);
for (const t of doc.getRoot().listTextures()) console.log(t.getName() || '-', t.getMimeType(), t.getSize()?.join('x'), (t.getImage().byteLength / 1024).toFixed(0) + ' KB');
