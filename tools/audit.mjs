import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
const root = 'public';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const J = (f) => JSON.parse(fs.readFileSync(`${root}/data/${f}`));
const defs = J('definitions.json'), notes = J('definitions-female.json');
for (const [label, file, dir] of [['male','structures.json','models'],['female','structures-female.json','models/female']]) {
  const S = J(file), ids = new Map(S.map((s) => [s.id, s])), cx = new Map(), empty = [];
  for (const f of fs.readdirSync(`${root}/${dir}`).filter((f) => f.endsWith('.glb'))) {
    const d = await io.read(`${root}/${dir}/${f}`);
    for (const n of d.getRoot().listNodes()) {
      if (!n.getMesh()) continue;
      let id = n.getName(); if (!ids.has(id)) id = n.getMesh().getName();
      if (!ids.has(id)) continue;
      let x = 0, c = 0; const M = n.getWorldMatrix(), v = [0,0,0];
      for (const p of n.getMesh().listPrimitives()) { const P = p.getAttribute('POSITION'); for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); x += M[0]*v[0]+M[4]*v[1]+M[8]*v[2]+M[12]; c++; } }
      if (!c) empty.push(id); else cx.set(id, x / c);
    }
  }
  const missing = S.filter((s) => !cx.has(s.id));
  const real = S.filter((s) => !s.attachment);
  const wrongSide = real.filter((s) => s.side && cx.has(s.id) && Math.abs(cx.get(s.id)) > 0.015 && (cx.get(s.id) > 0) !== (s.side === 'l'));
  const noText = real.filter((s) => !(s.def && (defs[s.def] || notes[s.def])));
  const by = {}; for (const s of real) { by[s.system] ??= [0,0]; by[s.system][1]++; if (noText.includes(s)) by[s.system][0]++; }
  console.log(label, 'records', S.length, 'parts', real.length, 'meshless', missing.length, 'wrongSide', wrongSide.length, 'noText', noText.length);
  console.log(' noText/total', JSON.stringify(by));
  for (const n of ["Left ovary","Right ovary","Liver","Spleen","Descending colon","Ascending colon","Left optic nerve","Putamen"]) for (const s of real.filter(s=>s.name.startsWith(n)).slice(0,2)) console.log("  X",s.name,s.side,cx.get(s.id)?.toFixed(3));
  console.log(' missing', missing.slice(0,8).map((s)=>s.name), ' wrong', wrongSide.slice(0,15).map((s)=>`${s.name}[${s.side}] ${cx.get(s.id).toFixed(2)}`));
  fs.writeFileSync(`/tmp/notext-${label}.txt`, noText.map((s) => `${s.system}|${s.name}|${s.path.join('>')}`).join('\n'));
}
