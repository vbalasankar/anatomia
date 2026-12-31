// raw GLB -> welded, simplified, meshopt-compressed GLB (node names preserved, nothing joined: picking needs one node per structure)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, meshopt, prune, normals } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
const [inDir, outDir] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const ratio = { muscular: 0.2, nervous: 0.3, cardiovascular: 0.5, skeletal: 0.5, joints: 0.45 };
let total = 0;
for (const f of fs.readdirSync(inDir).filter((f) => f.endsWith('.glb'))) {
  const doc = await io.read(`${inDir}/${f}`);
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: ratio[f.slice(0, -4)] ?? 0.7, error: f === 'muscular.glb' || f === 'nervous.glb' ? 0.002 : 0.0006, lockBorder: false }), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${outDir}/${f}`, doc);
  let tris = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? 0) / 3;
  total += tris;
  console.log(f.padEnd(22), Math.round(tris), 'tris', (fs.statSync(`${outDir}/${f}`).size / 1e6).toFixed(2), 'MB');
}
console.log('total tris', Math.round(total));
