// Female body from the Human Atlas repo (github.com/slorksmo/Human-Atlas, CC BY 4.0):
// HuBMAP female v1.10 organs; all muscles come from the male model (tools/adapt_male.py). -> public/models/female/*.glb + structures-female.json
// plus the bones HuBMAP lacks, from tools/register_skeleton.py (Visible Human Female CT).
// Usage: node tools/convert_atlas.mjs PATH/TO/Human-Atlas/public/models TA2.csv BONES_DIR
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';
const [dir, ta2Path, bonesDir, drawnDir] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const atlas = JSON.parse(fs.readFileSync(path.join(dir, 'atlas-female.json')));
const chunks = atlas.chunks.map((c) => fs.readFileSync(path.join(dir, c.url.split('/').pop())));
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ta2 = new Map(fs.readFileSync(ta2Path, 'utf8').split('\n').map((l) => l.split(';')).filter((p) => /^\d+$/.test(p[0])).map((p) => [norm(p[1]), [+p[0], p[2]]]));
const defs = JSON.parse(fs.readFileSync('public/data/definitions.json'));
const notes = JSON.parse(fs.readFileSync('tools/female_notes.json'));
const male = JSON.parse(fs.readFileSync('public/data/structures.json')).filter((s) => !s.attachment);
const maleByName = new Map(male.map((s) => [norm(s.name), s]));

const SYSTEM = { integumentary: 'surface', brain: 'nervous', nervous: 'nervous', sensory: 'nervous', muscular: 'muscular', 'donor-muscle': 'muscular',
  reproductive: 'reproductive', digestive: 'digestive', urinary: 'urinary', cardiac: 'cardiovascular', arterial: 'cardiovascular', venous: 'cardiovascular',
  respiratory: 'respiratory', lymphatic: 'lymphoid', skeletal: 'skeletal', connective: 'joints', joints: 'joints', cardiovascular: 'cardiovascular', lymphoid: 'lymphoid', digestive: 'digestive', respiratory: 'respiratory', endocrine: 'endocrine' }; // "pregnancy" is left out

function parse(raw) {
  let name = raw, side = '';
  const paren = name.match(/ \((left|right)\)/i);
  if (paren) { side = paren[1][0].toLowerCase(); name = name.replace(paren[0], ''); }
  else {
    const word = name.match(/\b(left|right)\b/i);
    // "Left ventricle" and "Right lobe of liver" are names, not sides of a pair
    if (word && !/atrium|ventricle|lobe|hepatic|colic|gastric|lung|lingula|flexure|coronary|bronch|portal/i.test(name)) side = word[1][0].toLowerCase();
  }
  return { name: name.trim(), side };
}
function material(name, system, source) {
  if (/arter|aorta/i.test(name)) return /pulmonary/i.test(name) ? 'Pulmonary artery' : 'Artery';
  if (/vein|vena|venous/i.test(name)) return 'Vein';
  if (/cartilage|disk|disc|meniscus/i.test(name)) return 'Cartilage';
  if (/ligament|tendon|enthesis/i.test(name)) return 'Ligament';
  if (system === 'skeletal') return 'Bone';
  if (system === 'muscular') return 'Muscle';
  if (system === 'surface') return /skin/i.test(name) ? 'Skin' : 'Organ';
  return 'Organ';
}

// Fallbacks for parts with no entry of their own: the organ they belong to. Always flagged as inherited.
const PARENT = [
  [/cervical vertebra/i, 'cervical vertebrae'], [/thoracic vertebra/i, 'thoracic vertebrae'], [/lumbar vertebra/i, 'lumbar vertebrae'],
  [/intervertebral dis/i, 'intervertebral disc'], [/spinal cord/i, 'spinal cord'], [/kidney|renal (papilla|pyramid|column|cortex|pelvis|sinus)|calyx/i, 'kidney'],
  [/ureter/i, 'ureter'], [/urinary bladder|trigone/i, 'urinary bladder'], [/bronch/i, 'bronchus'], [/lung|hilum (upper|lower)|^hilum$/i, 'lung'],
  [/lymph/i, 'lymph nodes'], [/spleen|splenic (surface)/i, 'spleen'], [/pancrea/i, 'pancreas'], [/liver|hepatic lobe/i, 'liver'], [/thymus/i, 'thymus'],
  [/caudate/i, 'caudate nucleus'], [/amygdal/i, 'amygdaloid body'], [/thalamus/i, 'thalamus'], [/hippocamp|dentate gyrus/i, 'hippocampus'], [/cerebell/i, 'cerebellum'],
  [/retina|fovea|macula|optic disc/i, 'retina'], [/pectoralis major/i, 'pectoralis major muscle'], [/masseter/i, 'masseter'], [/orbicularis oculi/i, 'orbicularis oculi muscle'], [/occipitofrontalis/i, 'occipitofrontalis muscle'],
  [/extensor digitorum to/i, 'extensor digitorum'], [/flexor digitorum to/i, 'flexor digitorum superficialis'], [/caecum|cecum/i, 'caecum'], [/colon/i, 'colon'], [/duodenum/i, 'duodenum'], [/jejunum/i, 'jejunum'], [/ileum|ileocecal/i, 'ileum'],
  [/ilium|ischium|pubis/i, 'hip bone'], [/gastrocnemius medial/i, 'medial head of gastrocnemius'], [/gastrocnemius lateral/i, 'lateral head of gastrocnemius'],
];
const hasDef = (k) => k && defs[k];
function describe(name, system, groups) {
  const clean = norm(name);
  const tries = [clean, `${clean} muscle`, `${clean} bone`, clean.replace(/ (muscle|bone)$/, '')];
  for (const k of tries) {
    if (hasDef(k)) return { key: k, own: true };
    const m = maleByName.get(k); if (m && hasDef(m.def)) return { key: m.def, own: !m.defInherited };
  }
  for (const [re, key] of PARENT) if (re.test(name)) {
    const k = hasDef(key) ? key : maleByName.get(key)?.def;
    if (hasDef(k)) return { key: k, own: false };
  }
  for (const g of groups) { const k = norm(g); if (hasDef(k)) return { key: k, own: false }; const m = maleByName.get(k); if (m && hasDef(m.def)) return { key: m.def, own: false }; }
}
const femaleNote = (name, groups) => {
  const all = `${groups.join(' ')} ${name}`;
  if (/mammary|areol|nipple|lactiferous/i.test(all)) return 'female:breast';
  if (/uterine arter|uterine vein/i.test(name)) return;
  if (/uterine tube|fallopian/i.test(name)) return 'female:tube';
  if (/ligament.*(uter|ovar)|(uter|ovar).*ligament|meso(salpinx|varium)|broad ligament/i.test(name)) return 'female:ligaments';
  if (/ovary/i.test(name)) return 'female:ovary';
  if (/uter(us|ine segment)|cervi(x|cal os)|cornua/i.test(name)) return 'female:uterus';
};

// Female data only: male bones offered by the source ("borrowed") are not used.
const bodyParts = atlas.parts.filter((p) => SYSTEM[p.system] && p.system !== 'borrowed' && p.system !== 'donor-muscle');

// The CT skeleton, already placed on this body. Appended last so earlier ids do not change.
const ctChunk = chunks.push(fs.readFileSync(path.join(bonesDir, 'bones.bin'))) - 1;
const region = (n) => /cranium|mandible/i.test(n) ? ['Skull'] : / rib/i.test(n) ? ['Thoracic cage'] : /clavicle|scapula/i.test(n) ? ['Shoulder girdle']
  : /humerus|radius|ulna/i.test(n) ? ['Upper limb'] : /metacarpal|of hand|capitate|hamate|lunate|pisiform|scaphoid|trapez|triquetrum/i.test(n) ? ['Hand'] : ['Foot'];
for (const [i, p] of JSON.parse(fs.readFileSync(path.join(bonesDir, 'bones.json'))).entries())
  if (!/of foot|metatarsal|calcaneus|talus|navicular|cuboid|cuneiform/i.test(p.name)) bodyParts.push({ ...p, id: `ct${i}`, chunk: ctChunk }); // feet come from the male model
// Structures she lacks, adapted from the male model onto her skeleton by tools/adapt_male.py.
const drawnChunk = chunks.push(fs.readFileSync(path.join(drawnDir, 'bones.bin'))) - 1;
for (const [i, p] of JSON.parse(fs.readFileSync(path.join(drawnDir, 'bones.json'))).entries()) bodyParts.push({ ...p, id: `ad${i}`, chunk: drawnChunk });
const groupsOf = new Map(bodyParts.map((p) => [p.id, []]));
[...atlas.concepts].filter((c) => c.elements.length > 1 && c.elements.length < 120).sort((a, b) => b.elements.length - a.elements.length)
  .forEach((c) => c.elements.forEach((e) => groupsOf.get(e)?.push(parse(c.name).name)));

const records = [], docs = {};
let flipped = 0;
for (const [i, p] of bodyParts.entries()) {
  // eye muscles float in mid-air in muscle views (there is no female skull), so they are filed with the eye
  const system = /extraocular/i.test(p.name) ? 'nervous' : SYSTEM[p.system], buf = chunks[p.chunk];
  const pos = new Float32Array(Uint8Array.prototype.slice.call(buf, p.positions, p.positions + p.vertexCount * 12).buffer);
  const idx = new Uint32Array(Uint8Array.prototype.slice.call(buf, p.indices, p.indices + p.indexCount * 4).buffer);
  const id = `f${String(i).padStart(4, '0')}`;
  const d = (docs[system] ??= (() => { const doc = new Document(); doc.createBuffer(); doc.createScene(); return doc; })());
  const b = d.getRoot().listBuffers()[0];
  d.getRoot().listScenes()[0].addChild(d.createNode(id).setMesh(d.createMesh(id).addPrimitive(d.createPrimitive()
    .setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(pos).setBuffer(b))
    .setIndices(d.createAccessor().setType('SCALAR').setArray(idx).setBuffer(b)))));

  let { name, side } = parse(p.name);
  // Left is +x. Some source labels (mostly brain regions) sit on the opposite side: trust the geometry.
  const x = (p.bounds[0][0] + p.bounds[1][0]) / 2;
  if (side && Math.abs(x) > 0.008 && (x > 0) !== (side === 'l')) {
    flipped++; side = side === 'l' ? 'r' : 'l';
    name = name.replace(/\b(left|right)\b/i, (w) => (w[0] === 'L' ? 'Right' : w[0] === 'l' ? 'right' : w[0] === 'R' ? 'Left' : 'left'));
  }
  // "Left optic nerve" + side would read "Left optic nerve (left)"
  if (side) name = name.replace(/^(left|right) /i, '').replace(/ (left|right)$/i, '').replace(/ of (left|right) /i, ' of ');
  name = name.charAt(0).toUpperCase() + name.slice(1);
  const groups = p.origin === 'adapted' || p.origin === 'drawn' ? p.path : p.origin ? region(name) : [...new Set(groupsOf.get(p.id))].filter((g) => g !== name);
  const source = p.origin;
  const rec = { id, name, side, system, material: material(name, system, source), path: groups.slice(-3) };
  if (source) rec.source = source;
  const m = maleByName.get(norm(name)), t = ta2.get(norm(name));
  if (t) [rec.ta2, rec.latin] = t; else if (m?.latin) { rec.ta2 = m.ta2; rec.latin = m.latin; }
  const note = ['reproductive', 'surface', 'joints'].includes(system) ? femaleNote(name, groups) : undefined;
  const hit = note ? { key: note, own: norm(notes[note].title.split(' (')[0]) === norm(name) } : describe(name, system, [...groups].reverse());
  if (name === 'Skin') rec.def = 'app:skin';
  else if (/^phalanges of/i.test(name)) rec.def = 'app:phalanx';
  else if (name === 'Cranium and maxilla') rec.def = 'app:skull';
  else if (hit) { rec.def = hit.key; if (!hit.own) rec.defInherited = true; }
  if (p.origin === 'adapted' || p.origin === 'drawn') {
    // same structure as on the male body: keep its name, description and terminology
    for (const [k, v] of [['def', p.def_], ['latin', p.latin], ['ta2', p.ta2], ['material', p.material]]) if (v) rec[k] = v; else if (k !== 'material') delete rec[k];
    delete rec.defInherited;
  }
  records.push(rec);
}
/** Area-weighted vertex normals on the indexed mesh. */
function smoothNormals(doc) {
  for (const prim of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
    const P = prim.getAttribute('POSITION').getArray(), I = prim.getIndices().getArray(), N = new Float32Array(P.length);
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
      const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const k of [a, b, c]) for (let j = 0; j < 3; j++) N[k + j] += n[j];
    }
    for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
    prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(doc.getRoot().listBuffers()[0]));
  }
}
fs.rmSync('public/models/female', { recursive: true, force: true }); fs.mkdirSync('public/models/female', { recursive: true });
let total = 0;
for (const [system, d] of Object.entries(docs)) {
  const tri = () => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + p.getIndices().getCount() / 3, 0);
  await d.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, ({ muscular: 900000, nervous: 620000, cardiovascular: 520000, joints: 380000, skeletal: 380000, lymphoid: 190000, digestive: 200000 }[system] ?? 170000) / tri()), error: 0.004 }), smoothNormals, prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const file = `public/models/female/${system}.glb`;
  await io.write(file, d);
  total += tri();
  console.log(system.padEnd(16), d.getRoot().listNodes().length, 'parts', Math.round(tri()), (fs.statSync(file).size / 1e6).toFixed(2), 'MB');
}
fs.writeFileSync('public/data/structures-female.json', JSON.stringify(records));
fs.writeFileSync('public/data/definitions-female.json', JSON.stringify(notes));
console.log('parts', records.length, 'tris', total, 'sides corrected', flipped, 'own text', records.filter((r) => r.def && !r.defInherited).length, 'parent', records.filter((r) => r.defInherited).length);
