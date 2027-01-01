// Adds what the digestive and urinary systems lacked. Run from the project root: node tools/add_viscera.mjs  (safe to re-run)
//  1. male: inner kidney, caecum, rectum and bile ducts, fitted from the female HuBMAP meshes (marked "adapted")
//  2. both: anal canal, and SCHEMATIC, ENLARGED microscopic units (nephron, liver lobule, villi, gastric gland), marked "drawn"
import fs from 'node:fs';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const SYSTEMS = ['digestive', 'urinary', 'cardiovascular', 'nervous', 'respiratory', 'skeletal', 'muscular', 'surface', 'endocrine', 'lymphoid', 'reproductive'];
async function body(sex) {
  const dir = sex === 'male' ? 'public/models' : 'public/models/female';
  const file = sex === 'male' ? 'public/data/structures.json' : 'public/data/structures-female.json';
  const records = JSON.parse(fs.readFileSync(file)).filter((r) => !r.id.startsWith('add'));
  const docs = {}, geo = new Map();
  for (const sys of SYSTEMS) {
    const doc = await io.read(`${dir}/${sys}.glb`);
    for (const n of doc.getRoot().listNodes()) if (n.getName().startsWith('add')) { n.getMesh()?.dispose(); n.dispose(); }
    await doc.transform(prune());
    docs[sys] = doc;
    for (const n of doc.getRoot().listNodes()) {
      if (!n.getMesh()) continue;
      const m = new THREE.Matrix4().fromArray(n.getWorldMatrix()), pos = [], idx = [];
      for (const p of n.getMesh().listPrimitives()) {
        const a = p.getAttribute('POSITION'), base = pos.length / 3, e = [0, 0, 0];
        for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); pos.push(...V(...e).applyMatrix4(m)); }
        for (const i of p.getIndices().getArray()) idx.push(base + i);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingBox();
      geo.set(n.getName(), g);
    }
  }
  const all = (re, side = null) => records.filter((r) => re.test(r.name) && geo.has(r.id) && (side === null || r.side === side));
  const boxOf = (list) => list.reduce((b, r) => b.union(geo.get(r.id).boundingBox), new THREE.Box3());
  let count = 0;
  function add(system, name, side, geometry, extra) {
    const id = `add-${sex[0]}-${String(count++).padStart(4, '0')}`;
    geometry.computeVertexNormals();
    const doc = docs[system], buffer = doc.getRoot().listBuffers()[0];
    const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', acc('VEC3', new Float32Array(geometry.attributes.position.array)))
      .setAttribute('NORMAL', acc('VEC3', new Float32Array(geometry.attributes.normal.array)))
      .setIndices(acc('SCALAR', new Uint32Array(geometry.index.array)));
    doc.getRoot().listScenes()[0].addChild(doc.createNode(id).setMesh(doc.createMesh(id).addPrimitive(prim)));
    records.push({ id, name, side, system, material: 'Organ', path: ['Visceral systems'], ...extra });
    geometry.computeBoundingBox(); geo.set(id, geometry);
  }

  return { sex, records, geo, all, boxOf, add, async save() {
    for (const sys of SYSTEMS) await io.write(`${dir}/${sys}.glb`, docs[sys]);
    fs.writeFileSync(file, JSON.stringify(records));
    console.log(sex, 'added', count);
  } };
}

const male = await body('male'), female = await body('female');

// ---------- 1. male: what only the female data has ----------
for (const r of male.all(/^Jejunum$/)) r.name = 'Jejunum and ileum'; // this one mesh is the whole small intestine
/** Copy female structures into the male, mapping the box `from` onto the box `to` (axis by axis). */
function borrow(list, from, to, side) {
  const s = to.getSize(V(0, 0, 0)).divide(from.getSize(V(0, 0, 0))), a = from.getCenter(V(0, 0, 0)), b = to.getCenter(V(0, 0, 0));
  for (const r of list) {
    const g = female.geo.get(r.id).clone();
    g.applyMatrix4(new THREE.Matrix4().makeTranslation(b).multiply(new THREE.Matrix4().makeScale(s.x, s.y, s.z)).multiply(new THREE.Matrix4().makeTranslation(a.clone().negate())));
    male.add(r.system, r.name, side ?? r.side, g, { path: r.path, source: 'adapted', ...(r.def ? { def: r.def, defInherited: r.defInherited } : {}) });
  }
}
for (const side of ['l', 'r']) {
  const to = male.boxOf(male.all(/^Kidney$/, side)), mid = to.getCenter(V(0, 0, 0)), half = to.getSize(V(0, 0, 0)).multiplyScalar(0.43);
  borrow(female.all(/^(Outer cortex of kidney|Renal column|Renal pyramid .|Renal papilla .|Minor calyx .|Major calyx .)$/, side),
    female.boxOf(female.all(/^Kidney capsule$/, side)), new THREE.Box3(mid.clone().sub(half), mid.clone().add(half)), side);
}
{ // caecum: hung under the ascending colon
  const asc = male.boxOf(male.all(/^Ascending colon$/)), from = female.boxOf(female.all(/^Caecum$/)), size = from.getSize(V(0, 0, 0)).multiplyScalar(0.9);
  const g = male.geo.get(male.all(/^Ascending colon$/)[0].id).attributes.position, low = V(0, 0, 0); let n = 0;
  for (let i = 0; i < g.count; i++) if (g.getY(i) < asc.min.y + 0.012) { low.add(V(g.getX(i), g.getY(i), g.getZ(i))); n++; }
  low.divideScalar(n);
  const centre = V(low.x, asc.min.y - size.y / 2 + 0.027, low.z);
  borrow(female.all(/^Caecum$/), from, new THREE.Box3().setFromCenterAndSize(centre, size));
}
{ // rectum: from the lower end of the sigmoid colon down the front of the sacrum
  const sig = male.boxOf(male.all(/^Sigmoid colon$/)), from = female.boxOf(female.all(/^Rectum$/)), size = from.getSize(V(0, 0, 0));
  const top = Math.min(sig.min.y + 0.045, 0.86);
  borrow(female.all(/^Rectum$/), from, new THREE.Box3(V(-size.x / 2, 0.775, -0.082), V(size.x / 2, top, -0.028)));
}
{ // bile ducts: same shift and scale as the male bile duct needs
  const ducts = female.all(/^(Right hepatic duct|Left hepatic duct|Common hepatic duct|Cystic duct)$/);
  const from = female.boxOf(female.all(/^(Right hepatic duct|Left hepatic duct|Common hepatic duct|Cystic duct|Common bile duct)$/));
  borrow(ducts, from, male.boxOf(male.all(/^Bile duct$/)));
}

// ---------- 2. both: drawn structures ----------
const tube = (pts, r, n = 120) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 10, false);
const ball = (p, r) => new THREE.SphereGeometry(r, 18, 12).translate(p.x, p.y, p.z);
const join = (list) => mergeGeometries(list.map((g) => { g.deleteAttribute('uv'); return g; }));
const rod = (a, b, r) => tube([a, a.clone().lerp(b, 0.5), b], r, 8);

for (const b of [male, female]) {
  const micro = (system, group, name, side, g, def) => b.add(system, name, side, g.index ? g : join([g]), { path: ['Schematic models (enlarged)', group], source: 'drawn', def, latin: undefined });

  // anal canal with its two sphincters
  {
    const rect = b.all(/^Rectum$/)[0], p = b.geo.get(rect.id).attributes.position, box = b.geo.get(rect.id).boundingBox, low = V(0, 0, 0); let n = 0;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < box.min.y + 0.008) { low.add(V(p.getX(i), p.getY(i), p.getZ(i))); n++; }
    low.divideScalar(n);
    const end = low.clone().add(V(0, -0.032, -0.012)), dir = end.clone().sub(low).normalize();
    b.add('digestive', 'Anal canal', '', join([rod(low, end, 0.007)]), { source: 'drawn', def: 'app:anal' });
    for (const [name, r, thick, t] of [['Internal anal sphincter', 0.0085, 0.0022, 0.5], ['External anal sphincter', 0.0125, 0.0028, 0.7]]) {
      const c = low.clone().lerp(end, t), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir);
      b.add('digestive', name, '', join([new THREE.TorusGeometry(r, thick, 12, 32).applyQuaternion(q).translate(c.x, c.y, c.z)]), { source: 'drawn', def: 'app:anal' });
    }
  }

  // nephron: one per kidney, drawn inside one renal pyramid
  for (const side of ['l', 'r']) {
    const kidney = b.boxOf(b.all(/^(Kidney|Kidney capsule)$/, side)), k = kidney.getCenter(V(0, 0, 0));
    const pyr = b.all(/^Renal pyramid .$/, side).map((r) => b.geo.get(r.id).boundingBox.getCenter(V(0, 0, 0)));
    const sx = side === 'l' ? 1 : -1;
    const c = pyr.sort((p, q) => (q.x - p.x) * sx)[0]; // the most lateral pyramid
    // laid flat in the frontal plane, so the whole path is readable from the front: u = towards the cortex, w = down, t = forward
    const u = V(sx, 0, 0), w = V(0, -1, 0), t = V(0, 0, 1);
    const P = (out, across = 0, depth = 0) => c.clone().addScaledVector(u, out).addScaledVector(w, across).addScaledVector(t, depth); // metres
    const coil = (centre, r, turns, n = 60) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * turns * 2 * Math.PI, s = i / n - 0.5;
      return centre.clone().addScaledVector(w, Math.cos(a) * r + s * r * 1.6).addScaledVector(t, Math.sin(a) * r).addScaledVector(u, Math.sin(a * 0.5) * r * 0.7); });
    const g = P(0.016, -0.005);
    const N = (name, geometry, def = 'micro:nephron') => micro('urinary', 'Nephron', `Nephron: ${name}`, side, geometry, def);
    const tuft = Array.from({ length: 90 }, (_, i) => g.clone().add(V(Math.sin(i * 2.4) * Math.cos(i * 0.7), Math.sin(i * 0.7), Math.cos(i * 2.4) * Math.cos(i * 0.7)).multiplyScalar(0.0019)));
    N('glomerulus', tube(tuft, 0.00045, 360));
    const cap = new THREE.SphereGeometry(0.0033, 28, 18, 0, Math.PI * 1.35).translate(g.x, g.y, g.z);
    N("Bowman's capsule", join([cap]));
    N('afferent arteriole', tube([P(0.019, -0.013, 0.002), P(0.018, -0.009, 0.001), g.clone().addScaledVector(u, 0.001)], 0.0008, 30));
    N('efferent arteriole', tube([g.clone().addScaledVector(u, -0.001), P(0.012, -0.009, -0.001), P(0.006, -0.011, -0.002)], 0.0005, 30));
    const pct = coil(P(0.0135, 0.0005), 0.0026, 5);
    N('proximal convoluted tubule', tube([g.clone().addScaledVector(w, 0.0034), ...pct, P(0.0085, 0.0015)], 0.0008, 300));
    N('loop of Henle, descending limb', tube([P(0.0085, 0.0015), P(0.002, 0.0015), P(-0.007, 0.0012), P(-0.0105, 0.0026)], 0.00045));
    N('loop of Henle, ascending limb', tube([P(-0.0105, 0.0026), P(-0.007, 0.0042), P(0.002, 0.0048), P(0.012, 0.0058)], 0.0009));
    const dct = coil(P(0.0165, 0.005), 0.002, 3.5);
    N('distal convoluted tubule', tube([P(0.012, 0.0058), ...dct, P(0.0165, 0.0092)], 0.0008, 220));
    N('collecting duct', tube([P(0.0165, 0.0092), P(0.011, 0.01), P(0, 0.0095), P(-0.013, 0.009)], 0.0012));
  }

  // liver lobule, in the right lobe
  {
    const box = b.geo.get(b.all(/^Liver$/)[0].id).boundingBox, c = box.getCenter(V(0, 0, 0)).add(V(-box.getSize(V(0, 0, 0)).x * 0.25, 0, 0));
    const R = 0.018, H = 0.022, corner = (i, r = R) => c.clone().add(V(Math.cos((i * Math.PI) / 3) * r, 0, Math.sin((i * Math.PI) / 3) * r));
    const up = (p, y) => p.clone().add(V(0, y, 0));
    const L = (name, g) => micro('digestive', 'Liver lobule', `Liver lobule: ${name}`, '', g, 'micro:lobule');
    L('central vein', rod(up(c, -H / 2 - 0.004), up(c, H / 2 + 0.004), 0.0022));
    L('hepatocyte plates', join(Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2;
      return new THREE.BoxGeometry(0.0115, H, 0.0018).translate(0.0096, 0, 0).rotateY(-a).translate(c.x, c.y, c.z); })));
    for (const [name, off, r] of [['portal vein branches', V(0, 0, 0), 0.0017], ['hepatic artery branches', V(0.0028, 0, 0.001), 0.0009], ['bile ductules', V(-0.001, 0, 0.0029), 0.0009]])
      L(name, join(Array.from({ length: 6 }, (_, i) => rod(up(corner(i), -H / 2 - 0.003).add(off), up(corner(i), H / 2 + 0.003).add(off), r))));
  }

  // villi and crypts, among the loops of small intestine
  {
    const c = b.boxOf(b.all(/^Jejunum( and ileum)?$/)).getCenter(V(0, 0, 0));
    const I = (name, g) => micro('digestive', 'Small intestine wall', `Gut wall: ${name}`, '', g, 'micro:villi');
    const spots = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => c.clone().add(V(i * 0.008, 0, j * 0.008))));
    const finger = (p) => join([new THREE.CapsuleGeometry(0.0027, 0.014, 6, 16).translate(p.x, p.y + 0.0097, p.z)]);
    const open = (p) => join([new THREE.CylinderGeometry(0.0027, 0.0027, 0.016, 20, 1, true, Math.PI * 0.6, Math.PI * 1.4).translate(p.x, p.y + 0.008, p.z)]);
    const front = c.clone().add(V(0, 0, 0.008));
    I('villi', join(spots.map((p) => (p.distanceTo(front) < 1e-4 ? open(p) : finger(p)))));
    I('lacteal', rod(front.clone(), front.clone().add(V(0, 0.0145, 0)), 0.0007));
    I('villus capillaries', join([0, 1, 2, 3].map((k) => { const a = (k * Math.PI) / 2 + 0.4, x = Math.cos(a) * 0.0017, z = Math.sin(a) * 0.0017;
      return tube([front.clone().add(V(x, -0.002, z)), front.clone().add(V(x * 1.05, 0.007, z * 1.05)), front.clone().add(V(x * 0.6, 0.014, z * 0.6)), front.clone().add(V(0, 0.0155, 0))], 0.00035, 40); })));
    I('crypts', join(spots.map((p) => tube([p.clone().add(V(0.004, 0, 0.004)), p.clone().add(V(0.004, -0.004, 0.004)), p.clone().add(V(0.004, -0.007, 0.004))], 0.0011, 12))));
    I('base (lamina propria and muscle)', join([new THREE.BoxGeometry(0.027, 0.002, 0.027).translate(c.x, c.y - 0.0085, c.z)]));
  }

  // gastric gland, inside the stomach
  {
    const c = b.boxOf(b.all(/^Stomach$/)).getCenter(V(0, 0, 0));
    const G = (name, g) => micro('digestive', 'Gastric gland', `Gastric gland: ${name}`, '', g, 'micro:gastric');
    const at = (x, y, z) => c.clone().add(V(x, y, z));
    G('pit and tube', join([new THREE.CylinderGeometry(0.0034, 0.0034, 0.034, 24, 1, true, Math.PI * 0.35, Math.PI * 1.5).translate(c.x, c.y, c.z)]));
    const ring = (y0, y1, n) => Array.from({ length: n }, (_, i) => { const a = i * 2.4; return at(Math.cos(a) * 0.0036, y0 + ((y1 - y0) * i) / n, Math.sin(a) * 0.0036); });
    G('surface mucous cells', join(ring(0.008, 0.018, 40).map((p) => ball(p, 0.0011))));
    G('parietal cells', join(ring(-0.005, 0.008, 22).map((p) => ball(p, 0.00165))));
    G('chief cells', join(ring(-0.017, -0.005, 40).map((p) => ball(p, 0.0012))));
  }
}


// ---------- 3. both: one schematic, enlarged unit for the other organs ----------
const NOTES = {};
let at0;
for (const b of [male, female]) {
  const centre = (re, side = null) => { const l = b.all(re, side); if (!l.length) throw new Error(`${b.sex}: nothing matches ${re}`); return b.geo.get(l[0].id).boundingBox.getCenter(V(0, 0, 0)); };
  function unit(system, group, at, title, text, parts) {
    const def = `app:${group.toLowerCase().replace(/[^a-z]+/g, '-')}`;
    NOTES[def] = { title, text: `This is a schematic drawing, greatly enlarged; shapes and numbers are simplified.\n== What it shows ==\n${text}` };
    at0 = at;
    const P = (x, y, z) => at.clone().add(V(x, y, z).multiplyScalar(0.001)); // millimetres of the drawing
    for (const [name, color, geometries] of parts(P)) {
      b.add(system, `${group}: ${name}`, '', join(geometries.map((g) => (g.index ? g : mergeGeometries([g])))), { path: ['Schematic models (enlarged)', group], source: 'drawn', def, color });
    }
  }
  const s = (p, r) => ball(p, r * 0.001);
  const t = (pts, r, n = 60) => tube(pts, r * 0.001, n);
  const box = (p, x, y, z) => new THREE.BoxGeometry(x * 0.001, y * 0.001, z * 0.001).translate(p.x, p.y, p.z);
  const disc = (p, r, h, open = false, arc = Math.PI * 2) => new THREE.CylinderGeometry(r * 0.001, r * 0.001, h * 0.001, 32, 1, open, 0, arc).translate(p.x, p.y, p.z);
  const around = (n, fn) => Array.from({ length: n }, (_, i) => fn((i / n) * Math.PI * 2, i));

  unit('cardiovascular', 'Heart muscle', centre(/^Left ventricle$/), 'Heart muscle cells',
    'Cardiac muscle cells are short branching cylinders joined end to end at intercalated discs, which pass force and electrical signals from cell to cell. Each cell has one or two central nuclei.', (P) => [
    ['muscle cells', '#a8423c', [-7, 0, 7].flatMap((y) => [t([P(-16, y, 0), P(-1, y, 0)], 2.8), t([P(1, y, 0), P(16, y, 0)], 2.8)]).concat(t([P(-8, -7, 0), P(0, -3.5, 0), P(8, 0, 0)], 1.8))],
    ['intercalated discs', '#f0d9a8', [-7, 0, 7].map((y) => box(P(0, y, 0), 1.2, 6.4, 6.4))],
    ['nuclei', '#4b3d8f', [-7, 0, 7].flatMap((y) => [s(P(-8, y, 2.8), 1.3), s(P(8, y, 2.8), 1.3)])],
  ]);
  unit('cardiovascular', 'Artery wall', centre(/^(Thoracic aorta|Descending aorta|Abdominal aorta|Ascending aorta|Aortic arch)/), 'Wall of an artery',
    'An artery wall has three coats: the inner tunica intima lined by endothelium, the muscular and elastic tunica media, and the outer connective tissue tunica adventitia. Red cells flow in the lumen.', (P) => [
    ['tunica intima', '#f2c7b8', [disc(P(0, 0, 0), 5, 26, true, Math.PI * 1.4)]],
    ['tunica media', '#b8443a', [disc(P(0, 0, 0), 7, 21, true, Math.PI * 1.4)]],
    ['tunica adventitia', '#d9c08a', [disc(P(0, 0, 0), 9.4, 16, true, Math.PI * 1.4)]],
    ['red blood cells', '#c4201c', around(14, (a, i) => s(P(Math.cos(a * 3) * 2.6, i * 1.8 - 12, Math.sin(a * 3) * 2.6), 1.25))],
  ]);
  unit('nervous', 'Neuron', centre(/^(Precentral gyrus|Superior frontal gyrus)/), 'Neuron and synapse',
    'A neuron receives signals on its dendrites and cell body and sends them along its axon. Myelin wraps many axons, with gaps called nodes of Ranvier that speed conduction. The axon ends in terminals that release transmitter onto the next cell.', (P) => [
    ['cell body', '#d8b64c', [s(P(-14, 0, 0), 4.5)]],
    ['nucleus', '#6a4f9f', [s(P(-14, 0, 4), 1.8)]],
    ['dendrites', '#e6cd7a', around(6, (a) => [t([P(-14, 0, 0), P(-19, Math.sin(a) * 6, Math.cos(a) * 5), P(-23, Math.sin(a) * 11 + 1, Math.cos(a) * 8)], 0.8), t([P(-19, Math.sin(a) * 6, Math.cos(a) * 5), P(-20, Math.sin(a) * 10 - 2, Math.cos(a) * 8)], 0.5)]).flat()],
    ['axon', '#c9963a', [t([P(-10, 0, 0), P(0, 0.5, 0), P(12, 0, 0), P(18, 0, 0)], 0.7)]],
    ['myelin sheath', '#f4efe2', [-6, -0.5, 5, 10.5].map((x) => t([P(x, 0.3, 0), P(x + 4.4, 0.3, 0)], 1.9, 8))],
    ['axon terminals', '#e08a2e', [-1, 0, 1].flatMap((k) => [t([P(18, 0, 0), P(21, k * 2.5, 0), P(23, k * 5, 0)], 0.55), s(P(23, k * 5, 0), 1.3)])],
  ]);
  unit('respiratory', 'Alveoli', centre(/^(Superior lobe of right lung|Right apical bronchopulmonary segment)$/), 'Alveoli',
    'Alveoli are tiny air sacs at the ends of the smallest airways. Oxygen and carbon dioxide cross their very thin walls to and from the surrounding capillaries.', (P) => [
    ['bronchiole', '#c9a89a', [t([P(0, 18, 0), P(0, 10, 0), P(0, 5, 0)], 1.8)]],
    ['air sacs', '#e29a96', around(6, (a) => s(P(Math.cos(a) * 6, Math.sin(a * 2) * 2, Math.sin(a) * 6), 4)).concat(s(P(0, -6, 0), 4.2))],
    ['capillaries', '#7b3f8c', [-2, 2, -6].map((y) => new THREE.TorusGeometry(0.0096, 0.00045, 8, 60).rotateX(Math.PI / 2 + y * 0.02).translate(at0.x, at0.y + y * 0.001, at0.z))],
  ]);
  unit('skeletal', 'Osteon', centre(/^Femur$/), 'Osteon of compact bone',
    'Compact bone is built from osteons: rings (lamellae) of mineralised matrix around a central canal that carries blood vessels and nerves. Bone cells (osteocytes) sit in small spaces between the rings.', (P) => [
    ['lamellae', '#e3d3ac', [4, 6.5, 9, 11.5].map((r) => disc(P(0, 0, 0), r, 30 - r * 1.6, true, Math.PI * 1.5))],
    ['central canal vessel', '#b3261e', [t([P(-0.8, -18, 0), P(-0.8, 0, 0), P(-0.8, 18, 0)], 0.9)]],
    ['central canal nerve', '#d8b64c', [t([P(1, -18, 0), P(1, 0, 0), P(1, 18, 0)], 0.6)]],
    ['osteocytes', '#6b4a2f', around(27, (a, i) => { const r = [5.25, 7.75, 10.25][i % 3]; return s(P(Math.cos(a * 4) * r, ((i * 7) % 17) - 8, Math.sin(a * 4) * r), 0.7); })],
  ]);
  unit('muscular', 'Muscle fibre', centre(/biceps brachii|long head of biceps/i), 'Skeletal muscle fibre',
    'A skeletal muscle fibre is one long cell with many nuclei at its edge. It is packed with myofibrils, whose repeating units, sarcomeres, shorten when thin actin filaments slide past thick myosin filaments.', (P) => [
    ['sarcolemma (cell membrane)', '#d99a8c', [disc(P(0, 4, 0), 8, 20, true, Math.PI * 1.35)]],
    ['myofibrils', '#a83c34', around(6, (a) => t([P(Math.cos(a) * 4.5, -14, Math.sin(a) * 4.5), P(Math.cos(a) * 4.5, 20, Math.sin(a) * 4.5)], 1.5)).concat(t([P(0, -14, 0), P(0, 20, 0)], 1.5))],
    ['Z lines', '#f0d9a8', [-12, -7, -2, 3, 8, 13, 18].map((y) => disc(P(0, y, 0), 6.2, 0.45))],
    ['nuclei', '#4b3d8f', around(5, (a, i) => s(P(Math.cos(a) * 7.4, i * 3.5 - 4, Math.sin(a) * 7.4), 1.2))],
  ]);
  unit('surface', 'Skin layers', V(0.28, 1.25, 0.08), 'Layers of the skin',
    'Skin has an outer epidermis, a dermis of connective tissue with blood vessels, nerves, hair follicles and sweat glands, and beneath it the subcutaneous layer (hypodermis), rich in fat.', (P) => [
    ['epidermis', '#d9a189', [box(P(0, 9, 0), 30, 2.4, 18)]],
    ['dermis', '#e8b8a8', [box(P(0, 1.5, -5), 30, 12.4, 8)]],
    ['hypodermis (fat)', '#e6c86a', Array.from({ length: 24 }, (_, i) => s(P((i % 8) * 3.9 - 13.5, -7.5 - (i % 2), Math.floor(i / 8) * 5.5 - 5.5), 2.4))],
    ['sweat gland', '#5a7fc0', [t([P(-8, -3, 3), P(-6, -1, 5), P(-9, 0, 4), P(-7, -2, 2), P(-8, 1, 4), P(-8, 5, 4), P(-7, 10.4, 4)], 0.55, 160)]],
    ['hair and follicle', '#4a3526', [t([P(5, -4, 2), P(7, 6, 3), P(10, 18, 4)], 0.65), s(P(5, -4, 2), 1.4)]],
    ['blood vessels', '#b3261e', [t([P(-15, -3.5, 1), P(-5, -2, 2), P(0, 4, 2), P(3, -2, 2), P(15, -3, 1)], 0.6, 120)]],
    ['nerve ending', '#d8b64c', [t([P(15, -5, 5), P(2, -3, 5), P(1, 3, 4)], 0.45), s(P(1, 4, 4), 1.1)]],
  ]);
  unit('digestive', 'Pancreas tissue', centre(/^(Pancreas|Body of pancreas)$/), 'Acini and islet of the pancreas',
    'Most of the pancreas is acini, clusters of cells that send digestive enzymes into ducts. Scattered among them are islets, which release hormones such as insulin and glucagon into the blood.', (P) => [
    ['acini', '#c97b5a', [[-11, 5], [-9, -7], [10, 7], [11, -5]].flatMap(([x, y]) => around(6, (a) => s(P(x + Math.cos(a) * 2.6, y + Math.sin(a) * 2.6, 0), 1.7)))],
    ['duct', '#6f9a4a', [t([P(-11, 5, 0), P(-5, 0, 0), P(-9, -7, 0)], 0.6), t([P(-5, 0, 0), P(0, -12, 0), P(11, -5, 0)], 0.6), t([P(10, 7, 0), P(13, 0, 0), P(11, -5, 0)], 0.6)]],
    ['islet', '#e6c86a', Array.from({ length: 30 }, (_, i) => { const y = 1 - (i / 29) * 2, r = Math.sqrt(1 - y * y), a = i * 2.4; return s(P(Math.cos(a) * r * 4, y * 4 + 2, Math.sin(a) * r * 4), 1.4); })],
    ['islet capillary', '#b3261e', [t([P(-6, 10, 2), P(-1, 3, 4), P(2, 1, -3), P(7, -3, 2)], 0.55)]],
  ]);
  unit('endocrine', 'Thyroid follicle', centre(/^Thyroid gland$/), 'Thyroid follicles',
    'The thyroid is made of round follicles: a single layer of follicular cells around a store of colloid, from which thyroid hormones are made. Parafollicular (C) cells between follicles release calcitonin.', (P) => [
    ['colloid', '#e0a8a0', [[-8, 0], [7, 4], [4, -10]].map(([x, y]) => s(P(x, y, 0), 4.6))],
    ['follicular cells', '#a5653f', [[-8, 0], [7, 4], [4, -10]].flatMap(([x, y]) => around(14, (a) => s(P(x + Math.cos(a) * 5.4, y + Math.sin(a) * 5.4, 0), 1.25)))],
    ['parafollicular cells', '#5a6fc0', [s(P(0, 3.5, 0), 1.5), s(P(-1, -6, 0), 1.5)]],
  ]);
  unit('lymphoid', 'Lymph node section', centre(/^(Spleen|Diaphragmatic surface of spleen)$/).add(V(0, -0.09, 0.02)), 'Inside a lymph node',
    'Lymph enters a node through afferent vessels, filters past follicles in the cortex and through the medulla, and leaves by an efferent vessel at the hilum. B cells gather in follicles and T cells in the paracortex.', (P) => [
    ['capsule', '#c9b9a6', [new THREE.SphereGeometry(0.014, 40, 20, 0, Math.PI).rotateY(Math.PI).scale(1.25, 1, 0.8).translate(at0.x, at0.y, at0.z)]],
    ['follicles', '#6f8f5a', around(7, (a) => s(P(Math.cos(a * 0.75 + 0.5) * 13, Math.sin(a * 0.75 + 0.5) * 10, -1), 3))],
    ['medullary cords', '#9ab57a', [-4, 0, 4].map((x) => t([P(x, 4, -2), P(x * 0.5, -2, -2), P(0, -9, -2)], 0.9))],
    ['afferent vessels', '#4f8fc0', [-1, 0, 1].map((k) => t([P(k * 16, 20 - Math.abs(k) * 5, 0), P(k * 10, 12 - Math.abs(k) * 2, 0)], 0.8))],
    ['efferent vessel', '#2f5f9e', [t([P(0, -10, 0), P(0, -21, 0)], 1.3)]],
  ]);
  if (b.sex === 'male') unit('reproductive', 'Seminiferous tubule', centre(/^Testis$/), 'Seminiferous tubule',
    'Sperm are made in coiled seminiferous tubules in the testis. Cells mature from the outer edge towards the lumen, supported by Sertoli cells. Leydig cells between tubules make testosterone.', (P) => [
    ['tubule wall', '#d9b0a0', [disc(P(0, 0, 0), 9, 22, true, Math.PI * 1.4)]],
    ['developing sperm cells', '#7a5fa0', around(30, (a, i) => s(P(Math.cos(a) * (7.2 - (i % 3) * 1.6), (i % 5) * 3.6 - 7, Math.sin(a) * (7.2 - (i % 3) * 1.6)), 1.15))],
    ['sperm tails', '#e8e0d0', around(6, (a) => t([P(Math.cos(a) * 3, 0, Math.sin(a) * 3), P(Math.cos(a + 0.4) * 1.5, 5, Math.sin(a + 0.4) * 1.5), P(0, 10, 0)], 0.25))],
    ['Leydig cells', '#e6c86a', [[-12, 2], [-11.5, -2], [12, 1]].map(([x, y]) => s(P(x, y, 0), 1.8))],
  ]);
  else unit('reproductive', 'Ovarian follicle', centre(/^Ovary$/), 'Mature ovarian follicle',
    'In a mature follicle the egg cell (oocyte) sits on a mound of granulosa cells beside a fluid-filled cavity, the antrum, wrapped by theca cells. At ovulation the follicle opens and releases the egg.', (P) => [
    ['theca', '#b96f66', [new THREE.SphereGeometry(0.012, 40, 24, Math.PI * 0.85, Math.PI * 1.35).translate(at0.x, at0.y, at0.z)]],
    ['granulosa cells', '#d9a36a', around(22, (a) => s(P(Math.cos(a) * 9.6, Math.sin(a) * 9.6, 0), 1.4)).concat(around(9, (a) => s(P(Math.cos(a) * 3.4, Math.sin(a) * 3.4 - 5.5, 0), 1.3)))],
    ['oocyte', '#e8d07a', [s(P(0, -5.5, 0), 2.6)]],
  ]);
}

await male.save(); await female.save();

// ---------- descriptions ----------
const note = (title, src, text) => ({ title, src, text });
fs.writeFileSync('public/data/notes-viscera.json', JSON.stringify({
  'micro:nephron': note('Nephron', 'https://www.ncbi.nlm.nih.gov/books/NBK554411/', 'The nephron is the working unit of the kidney. This is a schematic drawing, enlarged so it can be seen: real tubules are microscopic and each kidney holds a very large number of nephrons.\n== Path of the fluid ==\nBlood is filtered in the glomerulus, a tuft of capillaries, into Bowman\'s capsule. The filtrate passes through the proximal convoluted tubule, the descending and ascending limbs of the loop of Henle, and the distal convoluted tubule, then drains into a collecting duct.\n== Position ==\nThe glomerulus and convoluted tubules lie in the cortex. The loop of Henle dips into the medulla.\n== Work of each part ==\nThe proximal tubule takes back most of the filtered water and solutes. The loop of Henle helps set up the concentration gradient of the medulla. The distal tubule and collecting duct make the final adjustments.'),
  'micro:lobule': note('Liver lobule', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6448667', 'The classic liver lobule is a roughly hexagonal unit. This is a schematic drawing, greatly enlarged.\n== Parts ==\nPlates of hepatocytes radiate from a central vein. Portal tracts at the corners carry a branch of the portal vein, a branch of the hepatic artery and a bile duct.\n== Flow ==\nBlood runs from the portal tracts through sinusoids between the plates to the central vein. Bile flows the opposite way, towards the portal tracts.'),
  'micro:villi': note('Wall of the small intestine', 'https://statpearls.com/sp/al/39/32127/', 'Villi are finger-like projections that enlarge the absorbing surface of the small intestine. This is a schematic drawing, greatly enlarged.\n== Parts ==\nEach villus has capillaries and a central lymph vessel, the lacteal, in its core (lamina propria). Between the villi, crypts hold the cells that renew the lining.\n== Function ==\nSugars and amino acids enter the capillaries; most absorbed fat enters the lacteal.'),
  'micro:gastric': note('Gastric gland', 'https://www.ncbi.nlm.nih.gov/books/NBK535425/', 'The stomach lining folds into pits that open into gastric glands. This is a schematic drawing, greatly enlarged; cell numbers and positions are simplified.\n== Cells ==\nSurface mucous cells make protective mucus. Parietal cells secrete hydrochloric acid and intrinsic factor. Chief cells secrete pepsinogen, which acid turns into pepsin.'),
  'app:anal': { title: 'Anal canal', text: 'The anal canal is the last short part of the digestive tract, below the rectum. An inner ring of smooth muscle (internal sphincter, involuntary) and an outer ring of skeletal muscle (external sphincter, voluntary) keep it closed. Shape and size here are simplified.' },
  ...NOTES,
}));
