// Writes the positions from tools/fit_to_skin.py back into the female models and recomputes normals.
// Usage: node tools/apply_positions.mjs DUMP_DIR
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const dir = process.argv[2];
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const meta = JSON.parse(fs.readFileSync(`${dir}/male.json`)), bin = fs.readFileSync(`${dir}/fitted.bin`);
let at = 0;
const fitted = new Map(meta.map((r) => {
  const n = r.vertexCount * 3, v = new Float32Array(Uint8Array.prototype.slice.call(bin, at, at + n * 4).buffer);
  at += n * 4;
  return [r.id, v];
}));
for (const f of fs.readdirSync('public/models/female').filter((f) => f.endsWith('.glb') && f !== 'surface.glb')) {
  const file = `public/models/female/${f}`, doc = await io.read(file);
  await doc.transform(dequantize());
  const buffer = doc.getRoot().listBuffers()[0];
  for (const node of doc.getRoot().listNodes()) {
    const v = fitted.get(node.getName()), prims = node.getMesh()?.listPrimitives();
    if (!v || !prims) continue;
    if (prims.length !== 1 || prims[0].getAttribute('POSITION').getCount() * 3 !== v.length) throw new Error(`${file}: ${node.getName()} does not match the dump`);
    const I = prims[0].getIndices().getArray(), N = new Float32Array(v.length);
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
      const u = [v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]], w = [v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      for (const k of [a, b, c]) for (let j = 0; j < 3; j++) N[k + j] += n[j];
    }
    for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
    node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
    prims[0].setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(v).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buffer));
  }
  await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(file, doc);
  console.log(f, (fs.statSync(file).size / 1e6).toFixed(2), 'MB');
}
