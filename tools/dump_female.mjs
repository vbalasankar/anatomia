// Dumps the female models' meshes for tools/fit_to_skin.py (same format as tools/dump_male.mjs).
// Usage: node tools/dump_female.mjs OUT_DIR
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const out = process.argv[2];
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const records = JSON.parse(fs.readFileSync('public/data/structures-female.json'));
const byId = new Map(records.map((r) => [r.id, r]));
const found = new Map();
for (const f of fs.readdirSync('public/models/female').filter((f) => f.endsWith('.glb'))) {
  const doc = await io.read(`public/models/female/${f}`);
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const id = byId.has(node.getName()) ? node.getName() : node.getParentNode()?.getName();
    if (!byId.has(id)) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const p = prim.getAttribute('POSITION'), ix = prim.getIndices();
      const g = found.get(id) ?? { v: [], i: [] };
      const base = g.v.length / 3, el = [];
      for (let k = 0; k < p.getCount(); k++) {
        const [x, y, z] = p.getElement(k, el);
        g.v.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      }
      for (let k = 0; k < ix.getCount(); k++) g.i.push(base + ix.getScalar(k));
      found.set(id, g);
    }
  }
}
fs.mkdirSync(out, { recursive: true });
const meta = [], blobs = [];
let at = 0;
for (const [id, g] of found) {
  const v = Buffer.from(new Float32Array(g.v).buffer), i = Buffer.from(new Uint32Array(g.i).buffer);
  meta.push({ ...byId.get(id), positions: at, indices: at + v.length, vertexCount: g.v.length / 3, indexCount: g.i.length });
  blobs.push(v, i); at += v.length + i.length;
}
fs.writeFileSync(`${out}/male.bin`, Buffer.concat(blobs));
fs.writeFileSync(`${out}/male.json`, JSON.stringify(meta));
console.log('female meshes', meta.length, 'of', records.length);
