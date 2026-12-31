// Shrinks the models for sharing: drops the stored normals, which the app recalculates on load. Shapes are unchanged.
// Usage: node tools/strip_normals.mjs MODELS_DIR
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const f of fs.readdirSync(process.argv[2], { recursive: true }).filter((f) => f.endsWith('.glb'))) {
  const file = path.join(process.argv[2], f), doc = await io.read(file);
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) prim.setAttribute('NORMAL', null);
  for (const a of doc.getRoot().listAccessors()) if (a.listParents().every((p) => p === doc.getRoot())) a.dispose();
  await io.write(file, doc);
}
