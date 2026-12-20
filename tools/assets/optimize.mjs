// The game's cut of a character exported from Blender: surfaces given the right alpha (skin and eyes solid; hair,
// brows and lashes cut out at their edge, not blended), textures resized and re-encoded, geometry welded, quantized
// and meshopt-compressed.   node tools/assets/optimize.mjs in.glb out.glb
// (needs @gltf-transform/core, extensions, functions, meshoptimizer and sharp; see tools/assets/setup.sh)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, meshopt, textureCompress, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [src, dst] = process.argv.slice(2);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const cut = /hair|ponytail|brow|lash/i;
// Colours the character's sheet asks for, multiplied over the textures (MakeHuman's are neutral)
const tint = JSON.parse(process.env.TINT || '{}');
for (const m of doc.getRoot().listMaterials()) {
  const name = m.getName();
  if (cut.test(name)) m.setAlphaMode('MASK').setAlphaCutoff(0.42).setDoubleSided(true);
  else m.setAlphaMode('OPAQUE').setDoubleSided(/jacket|harness|strap/i.test(name));
  // nothing a climber wears is bare metal but the hardware
  if (!/metal|steel|karabiner|buckle/i.test(name)) m.setMetallicFactor(0);
  for (const k in tint) if (name.toLowerCase().includes(k)) m.setBaseColorFactor([...tint[k], 1]);
}
const size = +(process.env.TEX || 1024);
await doc.transform(
  dedup(),
  prune(),
  weld(),
  resample(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 86 }),
  quantize(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(dst, doc);
const fs = await import('fs');
console.log(dst, (fs.statSync(dst).size / 1024) | 0, 'KiB');
