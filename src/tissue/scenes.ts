// The tissue and cell views. They show the accepted arrangement of each tissue in a simplified way: not scans, not to scale.
import * as THREE from 'three';
import { coil, dirs, range, rnd, Tissue, V } from './kit';

export interface Scene { title: string; about: string; build: (t: Tissue) => void; deeper?: string; distance?: number }

const RED = '#b9271f', VEIN = '#3f4f9c', NERVE = '#e3c24f', NUC = '#4d3a8c', LYM = '#7fa84f';
const slab = (w: number, h: number, d: number, seg = 40) => new THREE.BoxGeometry(w, h, d, seg, Math.max(4, Math.round((seg * h) / w)), Math.max(4, Math.round((seg * d) / w)));
const cut = (r: number, h: number, arc = 1.4) => new THREE.CylinderGeometry(r, r, h, 64, 40, true, 0, Math.PI * arc);
const scatter = (n: number, x: [number, number], y: [number, number], z: [number, number]) => range(n).map(() => V(rnd(...x), rnd(...y), rnd(...z)));
/** A mesh of short, crooked, branching capillaries lying on a sphere. */
const net = (t: Tissue, part: string, color: string, c: THREE.Vector3, R: number, loops: number, r: number) =>
  range(loops).forEach(() => { const p = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), step = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
    t.tube(part, color, range(7).map(() => { step.add(V(rnd(-0.8, 0.8), rnd(-0.8, 0.8), rnd(-0.8, 0.8))).normalize(); p.addScaledVector(step, 0.33).normalize(); return c.clone().addScaledVector(p, R); }), r); });

export const SCENES: Record<string, Scene> = {
  villi: { title: 'Small intestine: villi', deeper: 'enterocyte', distance: 15, about: 'The inner wall is a carpet of finger-like villi that multiply the absorbing surface. Each holds a capillary network and a central lymph vessel (lacteal). Crypts between them renew the lining.', build: (t) => {
    t.add('Mucosa and submucosa', '#d98a80', slab(15, 1.4, 11).translate(0, -0.8, 0), { amp: 0.12, freq: 1.2 });
    t.add('Muscle coat', '#a4453d', slab(15, 1, 11).translate(0, -2, 0), { amp: 0.06, bands: 14 });
    const cells: THREE.Vector3[] = [], goblet: THREE.Vector3[] = [], crypt: THREE.Vector3[] = [];
    range(11).forEach((i) => range(8).forEach((j) => {
      const x = -6.6 + i * 1.3 + rnd(-0.25, 0.25) + (j % 2) * 0.6, z = -4.6 + j * 1.3 + rnd(-0.2, 0.2), h = rnd(2.1, 3.2), open = j === 7 && i % 2 === 0;
      const lean = V(rnd(-0.35, 0.35), 0, rnd(-0.25, 0.25));
      const profile = [[0.02, 0], [0.5, 0.05], [0.42, h * 0.3], [0.4, h * 0.75], [0.36, h * 0.92], [0.22, h], [0.01, h + 0.07]].map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(40), 28, open ? Math.PI * 0.45 : 0, open ? Math.PI * 1.45 : Math.PI * 2);
      const pos = g.attributes.position;
      for (let k = 0; k < pos.count; k++) { const f = (pos.getY(k) / h) ** 2; pos.setXYZ(k, pos.getX(k) + lean.x * f + x, pos.getY(k) - 0.15, pos.getZ(k) + lean.z * f + z); }
      t.add('Villi', '#e79a92', g, { amp: 0.045, freq: 5 });
      range(7).forEach(() => { const a = rnd(0, 6.3), y = rnd(0.3, h * 0.9), f = (y / h) ** 2; goblet.push(V(x + lean.x * f + Math.cos(a) * 0.4, y, z + lean.z * f + Math.sin(a) * 0.4)); });
      crypt.push(V(x + 0.65, -0.08, z + 0.6));
      if (open) {
        t.tube('Lacteal (lymph)', LYM, [V(x, 0, z), V(x + lean.x * 0.25, h / 2, z + lean.z * 0.25), V(x + lean.x * 0.75, h * 0.86, z + lean.z * 0.75)], 0.09);
        [RED, VEIN].forEach((c, k) => t.tube(k ? 'Venule' : 'Arteriole and capillaries', c, range(30).map((s) => { const y = (s / 29) * h * 0.85, a = s * 0.75 + k * Math.PI, f = (y / h) ** 2; return V(x + lean.x * f + Math.cos(a) * 0.25, y, z + lean.z * f + Math.sin(a) * 0.25); }), 0.045));
        range(14).forEach(() => cells.push(V(x + rnd(-0.15, 0.15), rnd(0.2, h * 0.85), z + rnd(-0.15, 0.15))));
      }
    }));
    t.many('Goblet cells (mucus)', '#f3e3cf', 0.07, goblet);
    t.many('Immune cells', '#7c6bb0', 0.07, cells);
    crypt.forEach((p) => t.add('Crypt openings', '#8f3f45', new THREE.TorusGeometry(0.17, 0.08, 10, 24).rotateX(Math.PI / 2).translate(p.x, p.y, p.z), { amp: 0.02 }));
  } },

  enterocyte: { title: 'Absorbing cells of a villus', distance: 13, about: 'A villus is covered by a single layer of tall enterocytes. Their top carries a brush border of microvilli; goblet cells between them release mucus.', build: (t) => {
    range(5).forEach((i) => range(3).forEach((j) => {
      const x = -4.4 + i * 2.2, z = -2.2 + j * 2.2, goblet = i === 2 && j === 2;
      t.add(goblet ? 'Goblet cell' : 'Enterocyte', goblet ? '#f0dfc6' : '#e9a59a', new THREE.CylinderGeometry(1.08, 0.92, 5, 6, 30).translate(x, 0, z), { amp: 0.09, freq: 1.6, alpha: 0.55 });
      t.ball('Nucleus', NUC, V(x, -1.3, z), 0.55);
      t.many('Mitochondria', '#e08a3c', 0.17, scatter(9, [x - 0.5, x + 0.5], [-0.6, 1.9], [z - 0.5, z + 0.5]), { squash: [0.7, 2, 0.7] });
      if (goblet) t.many('Mucus granules', '#d7c06a', 0.24, scatter(30, [x - 0.5, x + 0.5], [0.7, 2.4], [z - 0.5, z + 0.5]));
      else t.many('Microvilli (brush border)', '#f2bdb0', 0.07, range(90).map((k) => V(x + Math.sqrt(k / 90) * 0.95 * Math.cos(k * 2.4), 2.85, z + Math.sqrt(k / 90) * 0.95 * Math.sin(k * 2.4))), { squash: [0.8, 5.5, 0.8] });
    }));
    t.add('Basement membrane', '#cdb79a', slab(12, 0.25, 7).translate(0, -2.7, 0), { amp: 0.05 });
    t.tube('Capillary', RED, [V(-6, -3.5, 0.5), V(-2, -3.3, 1), V(2, -3.6, 0), V(6, -3.4, 0.8)], 0.5, { alpha: 0.6 });
    t.many('Red blood cells', '#a81d18', 0.36, range(16).map((i) => V(-5.6 + i * 0.74, -3.45, 0.5 + rnd(-0.2, 0.2))), { squash: [1, 0.45, 1] });
  } },

  lung: { title: 'Lung: alveoli', deeper: 'airblood', distance: 17, about: 'The smallest airways end in bunches of thin-walled air sacs (alveoli), each wrapped in a dense capillary net. Gas crosses between air and blood here.', build: (t) => {
    const trunk = [V(0, 8, 0), V(0, 5, 0), V(0, 2.6, 0)];
    t.tube('Bronchiole', '#d8a99c', trunk, 0.55, { bands: 7 });
    [[-3.4, 0.4, 0.5], [3.2, 0.9, -0.8], [0.3, -2.2, 1.4], [-0.9, -0.2, -2.9]].forEach(([x, y, z]) => {
      const c = V(x, y, z);
      t.tube('Alveolar ducts', '#dda397', [trunk[2], trunk[2].clone().lerp(c, 0.5).add(V(0, 0.4, 0)), c], 0.3);
      dirs(13).forEach((d) => { const p = c.clone().addScaledVector(d, rnd(1.15, 1.4)), r = rnd(0.62, 0.82); t.ball('Alveoli', '#efa9a2', p, r, { alpha: 0.82, amp: 0.06 }); net(t, 'Capillary net', RED, p, r * 1.05, 11, 0.028); });
    });
    t.tube('Pulmonary artery branch (oxygen-poor)', VEIN, [V(1.1, 8, 0), V(1, 3, 0.3), V(2.4, 1.6, 0.2), V(3.4, -0.4, 0.4)], 0.24);
    t.tube('Pulmonary vein branch (oxygen-rich)', RED, [V(-1.1, 8, 0), V(-1, 3, -0.3), V(-2.4, 1.6, -0.2), V(-3.4, -0.9, -0.4)], 0.24);
  } },

  airblood: { title: 'Wall of one alveolus', distance: 13, about: 'The air-blood barrier is extremely thin: a flat type I cell, a shared basement membrane and the capillary wall. Type II cells make surfactant; macrophages clear dust.', build: (t) => {
    t.add('Alveolar wall (type I cells)', '#eeb0a8', new THREE.SphereGeometry(6, 90, 60, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), { amp: 0.14, freq: 0.8, alpha: 0.5 });
    range(6).forEach((i) => { const a = (i / 6) * 6.28; const pts = range(9).map((k) => { const p = Math.PI * (0.54 + k * 0.055); return V(Math.sin(p) * Math.cos(a) * 6.35, Math.cos(p) * 6.35, Math.sin(p) * Math.sin(a) * 6.35); }); t.tube('Capillaries', RED, pts, 0.42, { alpha: 0.5 }); t.many('Red blood cells', '#a81d18', 0.3, pts.flatMap((p, k) => (k < 8 ? [p, p.clone().lerp(pts[k + 1], 0.5)] : [p])), { squash: [1, 0.5, 1] }); });
    [V(3, -4.9, 1.5), V(-2.5, -5.1, -2), V(0.5, -5.4, 2.6)].forEach((p) => { t.ball('Type II cell (surfactant)', '#d9b36a', p, 0.75); t.many('Surfactant bodies', '#f4e4a4', 0.13, scatter(14, [p.x - 0.4, p.x + 0.4], [p.y + 0.4, p.y + 0.8], [p.z - 0.4, p.z + 0.4])); });
    t.ball('Macrophage', '#8f7ab8', V(-1, -4.6, 0.8), 0.9, { amp: 0.35, freq: 2.6 });
    t.group.position.y = 3.5;
  } },

  kidney: { title: 'Kidney: nephrons in the cortex', deeper: 'filter', distance: 20, about: 'Each nephron starts with a glomerulus, a knot of capillaries inside Bowman\'s capsule. Filtrate runs through coiled tubules, dips into the medulla in the loop of Henle and drains into collecting ducts.', build: (t) => {
    [-4.5, 0, 4.5].forEach((x, i) => [-2.2, 2.2].forEach((z, j) => {
      const g = V(x + rnd(-0.6, 0.6), 2.6 + rnd(-0.7, 0.7), z);
      t.tube('Glomerulus', RED, coil(g, 0.72, 70), 0.13);
      t.add('Bowman\'s capsule', '#ecdcae', new THREE.SphereGeometry(1.05, 48, 32, Math.PI * 0.85, Math.PI * 1.35).translate(g.x, g.y, g.z), { alpha: 0.75 });
      t.tube('Afferent arteriole', RED, [V(x - 2.2, 5.4, z), V(x - 1.2, 3.8, z), g], 0.2);
      t.tube('Efferent arteriole', '#8e3a8c', [g, V(g.x + 0.9, g.y + 1, z + 0.3), V(x + 2, 4.6, z + 0.6)], 0.13);
      const p = coil(g.clone().add(V(1.5, -0.6, 0)), 1.1, 26), d = coil(g.clone().add(V(-1.4, -0.5, 0.3)), 0.75, 18), s = j ? 0.5 : -0.5;
      t.tube('Proximal convoluted tubule', '#e0923a', [g.clone().add(V(0.9, -0.2, 0)), ...p], 0.24);
      t.tube('Loop of Henle, thin limb', '#4f9ad6', [p[p.length - 1], V(x + 0.5, -1, z + s), V(x + 0.4, -6 - i * 0.5, z + s), V(x, -6.5 - i * 0.5, z + s)], 0.11);
      t.tube('Loop of Henle, thick limb', '#2f5f9e', [V(x, -6.5 - i * 0.5, z + s), V(x - 0.4, -6 - i * 0.5, z + s), V(x - 0.8, -1, z + s), d[0]], 0.24);
      t.tube('Distal convoluted tubule', '#3f9e6a', [...d, V(x - 1.8, 0.2, z)], 0.21);
      t.tube('Collecting duct', '#d9b43c', [V(x - 1.8, 0.2, z), V(x - 2.1, -2, z), V(x - 2.1, -8.2, z)], 0.36);
      t.tube('Peritubular capillaries (vasa recta)', '#a8323c', range(22).map((k) => V(x + Math.cos(k * 1.4) * 0.95, 1.2 - k * 0.34, z + s + Math.sin(k * 1.4) * 0.5)), 0.055);
    }));
  } },

  filter: { title: 'Glomerular filter', distance: 13, about: 'Blood is filtered through three layers: pierced capillary endothelium, the basement membrane, and the interlocking foot processes of podocytes.', build: (t) => {
    t.add('Capillary endothelium', '#c9473d', cut(3, 10, 1.35).rotateY(Math.PI * 0.65), { amp: 0.08, alpha: 0.85 });
    t.add('Basement membrane', '#d8c7a0', cut(3.35, 9, 1.15).rotateY(Math.PI * 0.75), { amp: 0.05, alpha: 0.75 });
    t.many('Fenestrations (pores)', '#6e1f1c', 0.09, range(260).map((i) => V(Math.cos(Math.PI * (0.9 + rnd(-0.5, 0.5))) * 2.96, rnd(-4.8, 4.8), Math.sin(Math.PI * (0.9 + (i % 10) / 10)) * 2.96)));
    t.many('Red blood cells', '#a81d18', 0.85, scatter(16, [-1.4, 1.4], [-4.5, 4.5], [-1.4, 1.4]), { squash: [1, 0.4, 1] });
    [[-3.2, 2], [3.4, -1.5], [2.2, 3.4]].forEach(([x, y]) => {
      const body = V(x * 1.75, y, 2.4); t.ball('Podocyte body', '#8f7ab8', body, 1); t.ball('Podocyte nucleus', NUC, body.clone().add(V(0, 0, 0.8)), 0.45);
      range(4).forEach((k) => { const h = y - 2 + k * 1.3, side = x < 0 ? -1 : 1; const arm = range(8).map((s) => { const a = side * (1.25 - s * 0.16); return V(Math.sin(a) * 3.5, h + s * 0.06, Math.cos(a) * 3.5); }); t.tube('Primary processes', '#a98fcc', [body, ...arm], 0.16); arm.forEach((p) => t.tube('Foot processes (filtration slits between)', '#c3aee0', [p.clone().add(V(0, -0.55, 0)), p.clone().add(V(0, 0.55, 0))], 0.07)); });
    });
  } },

  heart: { title: 'Heart muscle', deeper: 'cardiomyocyte', distance: 16, about: 'Heart muscle is a branching mesh of short striated cells joined at intercalated discs, fed by very many capillaries.', build: (t) => {
    const nuclei: THREE.Vector3[] = [];
    range(6).forEach((i) => range(4).forEach((j) => {
      const y = -4.2 + i * 1.65, z = -2.4 + j * 1.55, shift = rnd(0, 3);
      range(4).forEach((k) => {
        const x = -8 + k * 4.1 + shift, pts = range(5).map((s) => V(x + s * 0.98, y + rnd(-0.08, 0.08), z + rnd(-0.08, 0.08)));
        // striations run across the fibre: build along Y, then lay it down
        t.add('Muscle cells (striated)', '#b4413a', new THREE.CylinderGeometry(0.68, 0.68, 3.9, 24, 60).rotateZ(Math.PI / 2).translate(x + 1.96, y, z), { amp: 0.07, freq: 2 });
        t.add('Intercalated discs', '#f0dcae', new THREE.CylinderGeometry(0.72, 0.72, 0.14, 24, 1).rotateZ(Math.PI / 2).translate(x + 3.98, y, z), { amp: 0.06, freq: 6 });
        range(12).forEach((s) => t.add('Striations (sarcomeres)', '#7d2723', new THREE.TorusGeometry(0.69, 0.03, 6, 32).rotateY(Math.PI / 2).translate(pts[0].x + 0.25 + s * 0.32, y, z), { amp: 0.01 }));
        nuclei.push(V(x + 2, y + 0.62, z + 0.25));
        if (k % 2 === 0 && i < 5) t.tube('Branches between cells', '#b4413a', [V(x + 1.4, y, z), V(x + 2.4, y + 0.8, z + 0.3), V(x + 3.4, y + 1.65, z)], 0.34);
      });
      if ((i + j) % 2) t.tube('Capillaries', RED, range(12).map((s) => V(-8.5 + s * 1.65, y + 0.85 + Math.sin(s * 1.3 + j) * 0.15, z + 0.72)), 0.13);
    }));
    t.many('Nuclei', NUC, 0.24, nuclei, { squash: [1.9, 0.8, 1] });
  } },

  cardiomyocyte: { title: 'Inside a heart muscle cell', distance: 14, about: 'Myofibrils built from repeating sarcomeres fill the cell, with rows of mitochondria between them. Calcium stored in the sarcoplasmic reticulum, triggered through T-tubules, starts each beat.', build: (t) => fibreInside(t, true) },
  myofibril: { title: 'Inside a skeletal muscle fibre', distance: 14, about: 'A fibre is packed with myofibrils. Their sarcomeres, from one Z disc to the next, shorten as thin actin filaments slide past thick myosin filaments.', build: (t) => fibreInside(t, false) },

  muscle: { title: 'Skeletal muscle', deeper: 'myofibril', distance: 19, about: 'A muscle is bundles (fascicles) of long striated fibres wrapped in connective tissue, with nuclei at the edge of each fibre and capillaries between them.', build: (t) => {
    const nuclei: THREE.Vector3[] = [];
    [[0, 0], [4.6, 0], [2.3, 4], [-2.3, 4], [-4.6, 0], [-2.3, -4], [2.3, -4]].forEach(([cx, cz], f) => {
      const len = f === 0 ? 12 : rnd(8, 10.5);
      t.add('Perimysium (bundle wrapping)', '#e8d3bb', cut(2.2, len * 0.6, 1.15).rotateY(rnd(1, 2)).translate(cx, -2, cz), { amp: 0.12, alpha: 0.45 });
      range(19).forEach((i) => { const a = i * 2.4, r = Math.sqrt(i / 19) * 1.8, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, h = len + rnd(-0.7, 0.7);
        t.add('Muscle fibres', '#a93a33', new THREE.CylinderGeometry(0.39, 0.39, h, 12, Math.round(h * 9)).translate(x, h / 2 - 6, z), { amp: 0.035, freq: 3, bands: 17 });
        t.add('Myofibril ends', '#d8776a', new THREE.CircleGeometry(0.34, 14).rotateX(-Math.PI / 2).translate(x, h - 5.97, z), { amp: 0.04, freq: 14 });
        range(4).forEach(() => nuclei.push(V(x + Math.cos(a) * 0.4, rnd(-5, h - 7), z + Math.sin(a) * 0.4))); });
      t.tube('Capillaries', RED, range(20).map((s) => V(cx + Math.cos(s * 0.9) * 1.9, -6 + s * 0.5, cz + Math.sin(s * 0.9) * 1.9)), 0.1);
    });
    t.many('Nuclei', NUC, 0.11, nuclei, { squash: [0.8, 2.2, 0.8] });
  } },

  liver: { title: 'Liver lobules', deeper: 'hepatocytes', distance: 19, about: 'The liver is made of roughly hexagonal lobules: plates of hepatocytes radiating from a central vein, with a portal triad (portal vein, artery, bile duct) at the corners.', build: (t) => {
    const cells: THREE.Vector3[] = [], kupffer: THREE.Vector3[] = [];
    [[0, 0], ...range(6).map((i) => [Math.cos(i * 1.047 + 0.524) * 7.8, Math.sin(i * 1.047 + 0.524) * 7.8])].forEach(([cx, cz]) => {
      range(18).forEach((p) => range(9).forEach((k) => range(3).forEach((y) => { const a = (p / 18) * 6.283 + rnd(-0.03, 0.03), r = 0.85 + k * 0.4; cells.push(V(cx + Math.cos(a) * r, y * 0.5 - 0.5 + rnd(-0.06, 0.06), cz + Math.sin(a) * r)); })));
      range(18).forEach((i) => kupffer.push(V(cx + Math.cos(i * 0.349 + 0.17) * rnd(1, 4), 0.75, cz + Math.sin(i * 0.349 + 0.17) * rnd(1, 4))));
      t.tube('Central vein', VEIN, [V(cx, -2, cz), V(cx, 0, cz), V(cx, 1.6, cz)], 0.5, { alpha: 0.85 });
      range(6).forEach((i) => { const x = cx + Math.cos(i * 1.047) * 4.5, z = cz + Math.sin(i * 1.047) * 4.5;
        t.tube('Portal vein branch', '#3a66b8', [V(x, -2, z), V(x, 2, z)], 0.3); t.tube('Hepatic artery branch', RED, [V(x + 0.42, -2, z), V(x + 0.42, 2.1, z)], 0.15); t.tube('Bile ductule', LYM, [V(x - 0.4, -2, z + 0.2), V(x - 0.4, 2.2, z + 0.2)], 0.17); });
    });
    t.many('Hepatocyte plates', '#a0533a', 0.23, cells);
    t.many('Kupffer cells', '#8f7ab8', 0.14, kupffer);
  } },

  hepatocytes: { title: 'Hepatocytes and a sinusoid', distance: 14, about: 'Hepatocytes line leaky blood channels (sinusoids). Bile is secreted into tiny canaliculi between neighbouring cells.', build: (t) => {
    [-2.9, 2.9].forEach((y) => range(4).forEach((i) => { const x = -5.4 + i * 3.6; t.add('Hepatocyte', '#b9694a', new THREE.BoxGeometry(3.35, 3.2, 3.2, 20, 20, 20).translate(x, y, 0), { amp: 0.22, freq: 1.1, alpha: 0.5 }); t.ball('Nucleus', NUC, V(x, y, 0), 0.75);
      t.many('Mitochondria', '#e08a3c', 0.2, scatter(22, [x - 1.4, x + 1.4], [y - 1.3, y + 1.3], [-1.3, 1.3]), { squash: [1.8, 0.8, 0.8] }); t.many('Glycogen', '#f0e2b0', 0.07, scatter(80, [x - 1.4, x + 1.4], [y - 1.4, y + 1.4], [-1.4, 1.4])); }));
    range(3).forEach((i) => [-2.9, 2.9].forEach((y) => t.tube('Bile canaliculus', LYM, [V(-3.6 + i * 3.6, y - 1.6, 1.5), V(-3.6 + i * 3.6, y, 1.6), V(-3.6 + i * 3.6, y + 1.6, 1.5)], 0.14)));
    t.tube('Sinusoid wall', '#d98a80', [V(-8, 0, 0), V(-2, 0.2, 0.3), V(3, -0.2, 0), V(8, 0, 0)], 1.05, { alpha: 0.35 });
    t.many('Red blood cells', '#a81d18', 0.62, range(12).map((i) => V(-6.6 + i * 1.2, rnd(-0.2, 0.2), rnd(-0.3, 0.3))), { squash: [0.45, 1, 1] });
  } },

  brain: { title: 'Brain: neurons and glia', deeper: 'synapse', distance: 19, about: 'Brain tissue is a dense web of neurons and supporting glial cells. Dendrites receive, axons send, and capillaries supply them. Real tissue is packed far more tightly than this.', build: (t) => {
    const pos = range(20).map((i) => V(-7 + (i % 5) * 3.5 + rnd(-1, 1), -5 + Math.floor(i / 5) * 3.3 + rnd(-1, 1), rnd(-3.5, 3.5)));
    pos.forEach((p, i) => {
      t.ball('Neuron cell bodies', '#e2bd66', p, 0.55, { amp: 0.16 }); t.ball('Nuclei', NUC, p.clone().add(V(0, 0, 0.45)), 0.2);
      dirs(6).forEach((d) => { const a = p.clone().addScaledVector(d, rnd(0.9, 1.4)).add(V(rnd(-0.4, 0.4), rnd(-0.4, 0.4), 0)); t.tube('Dendrites', '#e8cd84', [p, p.clone().lerp(a, 0.5).add(V(rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3))), a], 0.11); range(2).forEach(() => t.tube('Dendrites', '#e8cd84', [a, a.clone().add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)))], 0.045)); });
      const q = pos[(i + 6) % pos.length]; t.tube('Axons', '#c98f3a', [p, p.clone().lerp(q, 0.35).add(V(rnd(-2, 2), rnd(-1, 1), rnd(-2, 2))), p.clone().lerp(q, 0.7).add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))), q], 0.065);
    });
    scatter(18, [-8, 8], [-5.5, 6], [-4, 4]).forEach((c) => { t.ball('Astrocytes (glia)', '#8f7ab8', c, 0.25); dirs(9).forEach((d) => t.tube('Astrocytes (glia)', '#8f7ab8', [c, c.clone().addScaledVector(d, rnd(0.6, 1.1))], 0.04)); });
    t.tube('Capillaries', RED, [V(-9, 5, -1), V(-4, 0, 2), V(0, 1, -2), V(4, -3, 1), V(9, -4, -1)], 0.22);
  } },

  synapse: { title: 'A synapse', distance: 12, about: 'An arriving signal makes vesicles release transmitter into a narrow cleft. It binds receptors on the next cell.', build: (t) => {
    t.tube('Axon', '#c98f3a', [V(0, 9, 0), V(0, 6, 0), V(0, 3.8, 0)], 0.75);
    t.add('Axon terminal', '#e0b056', new THREE.SphereGeometry(3, 64, 48, Math.PI * 0.8, Math.PI * 1.4).scale(1.25, 0.85, 1).translate(0, 1.8, 0), { amp: 0.16, freq: 1, alpha: 0.75 });
    t.many('Vesicles', '#f2e6c0', 0.27, scatter(70, [-2.6, 2.6], [0.1, 2.8], [-1.6, 1.6]));
    t.many('Transmitter molecules', '#5fc4e0', 0.09, scatter(220, [-3, 3], [-1.6, -0.35], [-2, 2]));
    t.ball('Mitochondrion', '#e08a3c', V(1.4, 3.3, 0), 0.55);
    t.add('Receiving dendrite', '#d69aa0', slab(9, 2, 5).translate(0, -2.8, 0), { amp: 0.18, freq: 0.9 });
    t.many('Receptors', '#4d3a8c', 0.2, range(60).map((i) => V(-3.6 + (i % 12) * 0.65, -1.72, -1.6 + Math.floor(i / 12) * 0.8)), { squash: [1, 1.8, 1] });
  } },

  nerve: { title: 'Peripheral nerve', deeper: 'synapse', distance: 18, about: 'A nerve is bundles of axons, many wrapped in myelin with gaps (nodes of Ranvier), held together by connective tissue sheaths.', build: (t) => {
    [[0, 0], [3.4, 0.8], [-3.2, 1], [0.4, -3.4]].forEach(([cx, cz]) => {
      t.add('Perineurium (bundle sheath)', '#d9c79a', cut(1.65, 10, 1.2).rotateY(1.5).rotateZ(Math.PI / 2).translate(0, cx, cz), { alpha: 0.5, amp: 0.08 });
      range(14).forEach((i) => { const a = i * 2.4, r = Math.sqrt(i / 14) * 1.3, y = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, off = rnd(0, 2);
        t.tube('Axons', '#c98f3a', [V(-8, y, z), V(0, y, z), V(8, y, z)], 0.09);
        range(5).forEach((k) => t.add('Myelin sheath', '#f3ecd9', new THREE.CapsuleGeometry(0.23, 2.7, 8, 20).rotateZ(Math.PI / 2).translate(-6.6 + k * 3.35 + off * 0.5, y, z), { amp: 0.025, freq: 5 }));
        t.add('Axon cut ends', '#a86a1c', new THREE.CircleGeometry(0.1, 12).rotateY(Math.PI / 2).translate(8.01, y, z), { amp: 0 }); });
    });
    t.tube('Blood vessel of the nerve', RED, [V(-8, 2, 2), V(-2, 1.6, -1.4), V(3, 2.2, -1.6), V(8, 1.8, 1)], 0.22);
    t.add('Epineurium (outer sheath)', '#e3cfa8', cut(5.6, 9, 0.9).rotateY(2).rotateZ(Math.PI / 2), { alpha: 0.35, amp: 0.2 });
    t.group.rotation.y = -0.75;
  } },

  bone: { title: 'Bone: osteons and marrow', deeper: 'osteocyte', distance: 19, about: 'Compact bone is packed osteons: ringed layers around a canal with vessels. Inner spongy bone is a lattice of struts whose spaces hold marrow.', build: (t) => {
    const cells: THREE.Vector3[] = [];
    [[-4.4, 0], [0, 1], [4.4, -0.2], [-2.2, -3.4], [2.4, -3.2]].forEach(([x, z]) => {
      const h = rnd(5, 7);
      [0.75, 1.15, 1.55, 1.95].forEach((r, i) => { t.add('Lamellae', i % 2 ? '#e8dbb6' : '#d9c79c', cut(r, h - i * 0.22, 2).translate(x, h / 2 - i * 0.11 - 0.5, z), { amp: 0.05, freq: 5 }); t.add('Lamellae', '#e8dbb6', new THREE.RingGeometry(r - 0.4, r, 64).rotateX(-Math.PI / 2).translate(x, h - i * 0.22 - 0.5, z), { amp: 0.03, freq: 7 });
        range(11).forEach(() => { const a = rnd(0, 6.3); cells.push(V(x + Math.cos(a) * (r - 0.2), h - i * 0.22 - 0.46, z + Math.sin(a) * (r - 0.2))); }); });
      t.tube('Haversian canal: artery', RED, [V(x - 0.1, -1.5, z), V(x - 0.1, h + 0.4, z)], 0.13); t.tube('Haversian canal: vein', VEIN, [V(x + 0.18, -1.5, z), V(x + 0.18, h + 0.2, z)], 0.13); t.tube('Haversian canal: nerve', NERVE, [V(x, -1.5, z + 0.2), V(x, h + 0.6, z + 0.2)], 0.06);
    });
    t.many('Osteocytes in lacunae', '#6b4a2f', 0.1, cells, { squash: [1.6, 0.5, 1] });
    scatter(46, [-6.5, 6.5], [-6, -1.8], [-4, 3]).forEach((p) => t.tube('Trabeculae (spongy bone)', '#dcc8a0', [p, p.clone().add(V(rnd(-1.6, 1.6), rnd(-1.4, 1.4), rnd(-1.4, 1.4))), p.clone().add(V(rnd(-2.6, 2.6), rnd(-2, 2), rnd(-2, 2)))], 0.22));
    t.many('Marrow: blood-forming cells', '#a8323c', 0.24, scatter(260, [-6.5, 6.5], [-6, -2], [-4, 3]));
    t.many('Marrow: fat cells', '#e8cd6c', 0.42, scatter(50, [-6.5, 6.5], [-6, -2.4], [-4, 3]));
  } },

  osteocyte: { title: 'An osteocyte in bone', distance: 13, about: 'Each osteocyte lives in a small cavity in mineralised matrix and reaches its neighbours through fine channels (canaliculi).', build: (t) => {
    [V(), V(-5, 3, -1), V(5, -3, 0)].forEach((c) => { t.ball('Osteocyte', '#b9825a', c, 1.1); t.ball('Nucleus', NUC, c.clone().add(V(0, 0, 0.9)), 0.45); dirs(22).forEach((d) => t.tube('Processes in canaliculi', '#c9976c', [c.clone().addScaledVector(d, 0.9), c.clone().addScaledVector(d, 2).add(V(rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(-0.4, 0.4))), c.clone().addScaledVector(d, rnd(3, 4.2))], 0.07)); });
    t.add('Mineralised matrix', '#e3d3ac', slab(15, 11, 1).translate(0, 0, -3.6), { amp: 0.35, freq: 0.8 });
  } },

  vessel: { title: 'Wall of a blood vessel', distance: 17, about: 'Three coats surround the lumen: a smooth endothelial lining (intima), a muscular and elastic media, and a fibrous adventitia with its own small vessels and nerves.', build: (t) => {
    const lay = (part: string, color: string, r: number, len: number, o = {}) => t.add(part, color, cut(r, len, 1.35).rotateY(Math.PI * 0.65).rotateZ(Math.PI / 2), { amp: 0.07, ...o });
    lay('Intima (endothelium)', '#f0b8ac', 2.9, 14, { alpha: 0.9 }); lay('Elastic lamina', '#e8d48a', 3.2, 12.6); lay('Adventitia', '#d9bd92', 4.7, 8, { amp: 0.22 });
    range(26).forEach((i) => t.add('Media: smooth muscle', '#b4473c', new THREE.TorusGeometry(3.75 + (i % 2) * 0.25, 0.2, 10, 90, Math.PI * 1.35).rotateZ(Math.PI * 0.85).rotateY(Math.PI / 2).translate(-5 + i * 0.4, 0, 0), { amp: 0.06 }));
    t.many('Red blood cells', '#a81d18', 0.55, scatter(110, [-7, 7], [-2, 1.6], [-2, 2]), { squash: [1, 0.42, 1] });
    t.many('White blood cells', '#e8e4f2', 0.65, scatter(5, [-6, 6], [-2, 1], [-1.5, 1.5])); t.many('Platelets', '#d9a6c8', 0.18, scatter(70, [-7, 7], [-2.3, 2], [-2.2, 2.2]), { squash: [1, 0.4, 1] });
    t.tube('Vasa vasorum', RED, range(16).map((i) => V(-4 + i * 0.55, Math.sin(i) * 4.9, Math.cos(i) * 4.9)), 0.11);
  } },

  stomach: { title: 'Stomach lining: pits and glands', distance: 18, about: 'The surface is dotted with pits that lead into deep gastric glands: mucous cells at the top, parietal cells (acid) in the middle, chief cells (pepsinogen) lower down.', build: (t) => glandSheet(t, { pit: 'Gastric pits', cells: [['Surface mucous cells', '#e8cf96', -0.3, -1.6], ['Parietal cells (acid)', '#d0524a', -1.6, -3.4], ['Chief cells (pepsinogen)', '#6a7cc4', -3.4, -5.2]] }) },
  colon: { title: 'Large intestine: crypts', distance: 18, about: 'The large intestine has no villi. Its flat surface opens into straight crypts crowded with mucus-secreting goblet cells; it absorbs water and salts.', build: (t) => glandSheet(t, { pit: 'Crypt openings', cells: [['Absorbing cells', '#e09a90', -0.3, -2], ['Goblet cells (mucus)', '#f1e4cd', -1.2, -4.6], ['Stem cells at the base', '#5f9a5a', -4.6, -5.2]] }) },

  skin: { title: 'Skin', distance: 19, about: 'Epidermis over a fibrous dermis carrying vessels, nerves, hair follicles and sweat glands, above the fatty hypodermis.', build: (t) => {
    t.add('Stratum corneum', '#c9997a', slab(13, 0.35, 7, 90).translate(0, 3.75, -1), { amp: 0.16, freq: 2.2 });
    t.add('Epidermis', '#e0a990', slab(13, 0.8, 7, 90).translate(0, 3.2, -1), { amp: 0.12, freq: 1.6 });
    t.add('Dermis', '#e9b4a8', slab(13, 4, 5, 60).translate(0, 0.8, -2), { amp: 0.1, freq: 1.2, alpha: 0.9 });
    t.many('Hypodermis: fat lobules', '#e9cb66', 0.62, scatter(230, [-6.2, 6.2], [-3.6, -1.4], [-4, 2]));
    [-4, 0.6, 4.4].forEach((x) => { t.tube('Hair', '#3f2c1e', [V(x, -0.6, 0.8), V(x + 0.6, 3.6, 0.9), V(x + 2, 6.6, 1.3)], 0.13); t.tube('Hair follicle', '#b9776a', [V(x - 0.05, -0.9, 0.8), V(x + 0.55, 3.2, 0.9)], 0.3, { alpha: 0.55 }); t.ball('Sebaceous gland', '#e5d27a', V(x + 0.75, 1.9, 0.9), 0.45, { amp: 0.14 }); });
    [-2, 2.6].forEach((x) => { t.tube('Sweat gland', '#5f8fc8', coil(V(x, -0.8, 1), 0.6, 30), 0.13); t.tube('Sweat duct', '#5f8fc8', [V(x, -0.4, 1), V(x + 0.3, 1.2, 1.2), V(x - 0.2, 2.4, 1), V(x + 0.1, 3.9, 1.1)], 0.09); });
    [RED, VEIN].forEach((c, k) => { t.tube(k ? 'Veins' : 'Arteries', c, [V(-6.5, -0.9 - k * 0.35, 1.4), V(-2, -0.5 - k * 0.35, 1), V(2, -1 - k * 0.35, 1.4), V(6.5, -0.7 - k * 0.35, 1)], 0.18); range(8).forEach((i) => t.tube(k ? 'Veins' : 'Arteries', c, [V(-5.6 + i * 1.6 + k * 0.2, -0.8, 1.1), V(-5.5 + i * 1.6, 1.2, 0.9), V(-5.4 + i * 1.6 + k * 0.2, 2.7, 0.8)], 0.06)); });
    t.tube('Nerve', NERVE, [V(6.5, -1.6, 1.8), V(2, -0.2, 1.6), V(-0.5, 1.6, 1.4), V(-1, 2.6, 1.2)], 0.09); t.ball('Touch receptor', '#d9a23c', V(-1, 2.75, 1.2), 0.22);
  } },

  pancreas: { title: 'Gland tissue: acini and an islet', distance: 17, about: 'Clusters of secretory cells (acini) drain into ducts. In the pancreas, islets scattered among them release hormones such as insulin into the blood.', build: (t) => {
    dirs(11).forEach((d) => { const c = d.clone().multiplyScalar(5.2); dirs(14).forEach((e) => { const p = c.clone().addScaledVector(e, 0.85); t.ball('Acinar cells', '#c97b5a', p, 0.52, { alpha: 0.9 }); }); t.many('Enzyme granules', '#f0d7a0', 0.11, dirs(26).map((e) => c.clone().addScaledVector(e, 0.4))); t.tube('Ducts', '#7fa05a', [c, c.clone().multiplyScalar(0.6).add(V(0, -0.6, 0)), V(0, -2.6, 0)], 0.2); });
    t.tube('Ducts', '#7fa05a', [V(0, -2.6, 0), V(1, -5, 0), V(1.4, -8, 0)], 0.42);
    t.many('Islet cells (hormones)', '#e9c95c', 0.36, dirs(70).map((d) => d.clone().multiplyScalar(1.9)).concat(dirs(25).map((d) => d.clone().multiplyScalar(1))));
    t.tube('Islet capillaries', RED, coil(V(), 1.7, 40), 0.1);
  } },

  thyroid: { title: 'Thyroid follicles', distance: 17, about: 'Rounded follicles, one cell thick, store colloid from which thyroid hormones are made, in a rich capillary bed.', build: (t) => {
    [[0, 0, 0], [4.6, 1.2, -1], [-4.4, 1.6, 0], [2, -4.2, 0.4], [-2.8, -3.8, -1], [0.6, 4.4, -1.2], [5.6, -2.8, -1.6]].forEach(([x, y, z]) => { const c = V(x, y, z), r = rnd(1.75, 2.15);
      t.ball('Colloid', '#dd8f92', c, r * 0.8, { alpha: 0.7, amp: 0.04 }); t.many('Follicular cells', '#b0704a', 0.36, dirs(75).filter((d) => d.z < 0.55).map((d) => c.clone().addScaledVector(d, r))); net(t, 'Capillaries', RED, c, r * 1.22, 12, 0.06); });
    t.many('Parafollicular (C) cells', '#6474c0', 0.42, [V(2.4, 0, 0.8), V(-2.2, 0, 1), V(0, -2.5, 1)]);
  } },

  lymph: { title: 'Lymph node', distance: 18, about: 'Lymph filters through a node packed with immune cells: B-cell follicles in the cortex, T cells around them, cords and sinuses in the medulla.', build: (t) => {
    t.add('Capsule', '#d3bfa2', new THREE.SphereGeometry(7, 80, 56, 0, Math.PI).scale(1.15, 0.9, 0.6).rotateY(Math.PI), { amp: 0.15, alpha: 0.75 });
    const b: THREE.Vector3[] = [], germ: THREE.Vector3[] = [], T: THREE.Vector3[] = [];
    range(8).forEach((i) => { const a = i * 0.74 - 0.35, c = V(Math.cos(a) * 5.8, Math.sin(a) * 4.5, -0.6); dirs(60).forEach((d) => b.push(c.clone().addScaledVector(d, 1.05))); dirs(30).forEach((d) => germ.push(c.clone().addScaledVector(d, rnd(0.2, 0.6)))); range(25).forEach(() => T.push(c.clone().multiplyScalar(0.72).add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 0.6))))); t.tube('Trabeculae', '#cbb08c', [c.clone().multiplyScalar(1.28).add(V(0.9, 0.7, 0)), c.clone().multiplyScalar(0.8).add(V(0.9, 0.7, 0)), V(0, -2, -0.6)], 0.12); });
    t.many('Follicle B cells', '#6f8f5a', 0.24, b); t.many('Germinal centre cells', '#c9dc8a', 0.26, germ); t.many('T cells (paracortex)', '#7c6bb0', 0.2, T);
    range(7).forEach((i) => t.tube('Medullary cords', '#9ab57a', [V(-3 + i, 1.6, -0.5), V((-3 + i) * 0.5 + rnd(-0.6, 0.6), -1.6, rnd(-0.8, 0.8)), V(0, -4.4, -0.4)], 0.22));
    range(5).forEach((i) => t.tube('Afferent lymph vessels', '#5f9fd0', [V(-7 + i * 3.5, 9 - Math.abs(i - 2), 0), V(-5 + i * 2.5, 6.2 - Math.abs(i - 2) * 0.7, -0.4)], 0.24));
    t.tube('Efferent lymph vessel', '#3f6fae', [V(0, -4.4, -0.4), V(0, -9, 0)], 0.45); t.tube('Artery', RED, [V(0.9, -9, 0), V(0.6, -4.4, 0), V(2, -1, 0), V(3.6, 1.4, -0.4)], 0.2); t.tube('Vein', VEIN, [V(-0.9, -9, 0), V(-0.6, -4.4, 0), V(-2, -1, 0), V(-3.6, 1.4, -0.4)], 0.24);
  } },

  testis: { title: 'Seminiferous tubules', distance: 18, about: 'Sperm form in coiled tubules, maturing from the wall towards the centre, supported by Sertoli cells. Leydig cells between tubules make testosterone.', build: (t) => {
    const germ: [number, number, THREE.Vector3[]][] = [[2, 0.34, []], [1.5, 0.3, []], [1, 0.2, []]];
    [[0, 0], [5.2, 1], [-5, 1.4], [2.2, -4.8], [-3, -4.4], [1, 5]].forEach(([x, y]) => {
      t.add('Tubule wall', '#dcb3a2', cut(2.4, 3, 2).rotateX(Math.PI / 2).translate(x, y, 0), { amp: 0.08, alpha: 0.85 });
      germ.forEach(([r, , l]) => range(Math.round(r * 14)).forEach((i) => { const a = (i / Math.round(r * 14)) * 6.28; l.push(V(x + Math.cos(a) * r, y + Math.sin(a) * r, rnd(-0.6, 1.3))); }));
      range(14).forEach(() => { const a = rnd(0, 6.3); t.tube('Sperm', '#ede6d6', [V(x + Math.cos(a), y + Math.sin(a), 1.2), V(x + Math.cos(a + 0.5) * 0.5, y + Math.sin(a + 0.5) * 0.5, 1.5), V(x + rnd(-0.2, 0.2), y + rnd(-0.2, 0.2), 1.3)], 0.03); });
    });
    (['Spermatogonia', 'Spermatocytes', 'Spermatids'] as const).forEach((n, i) => t.many(n, ['#7a4fa0', '#a070b8', '#c89ad0'][i], germ[i][1], germ[i][2]));
    t.many('Leydig cells', '#e6c660', 0.36, [[2.6, 2.8], [-2.6, 3.2], [2.8, -1.8], [-2.6, -1.6], [0, -2.9]].flatMap(([x, y]) => dirs(6).map((d) => V(x, y, 0).addScaledVector(d, 0.45))));
    t.tube('Capillaries', RED, [V(-7, -2, 1), V(-2.6, -1.4, 1.4), V(2.6, 2.4, 1.2), V(7, 4, 0.6)], 0.14);
  } },

  ovary: { title: 'Ovary: follicles', distance: 19, about: 'The ovarian cortex holds follicles at different stages. A mature one has an egg on a mound of granulosa cells beside a fluid-filled cavity.', build: (t) => {
    t.add('Ovarian stroma', '#d7a59c', slab(16, 12, 2).translate(0, 0, -3), { amp: 0.4, freq: 0.7 });
    const g: THREE.Vector3[] = [];
    const follicle = (c: THREE.Vector3, r: number, antrum: boolean) => { if (antrum) t.add('Theca', '#b96f66', new THREE.SphereGeometry(r * 1.12, 56, 36, Math.PI * 0.85, Math.PI * 1.35).translate(c.x, c.y, c.z), { amp: 0.1 });
      dirs(Math.round(r * r * 22)).filter((d) => d.z < 0.35).forEach((d) => g.push(c.clone().addScaledVector(d, r * 0.9)));
      const egg = c.clone().add(V(0, antrum ? -r * 0.5 : 0, 0.2)); t.ball('Oocyte (egg)', '#e9d27e', egg, antrum ? r * 0.22 : r * 0.55); t.ball('Egg nucleus', NUC, egg.clone().add(V(0, 0, antrum ? r * 0.2 : r * 0.5)), antrum ? r * 0.07 : r * 0.18);
      if (antrum) dirs(34).forEach((d) => g.push(egg.clone().addScaledVector(d, r * 0.32))); };
    follicle(V(2.4, 0, 0.4), 3.4, true); follicle(V(-4, 2.4, -0.6), 1.7, false); follicle(V(-4.4, -2, -0.8), 1.3, false); [V(-6.6, 0.4, -1), V(-2, -4.2, -1), V(-1.8, 4.4, -1), V(6.4, -3.6, -1), V(6.6, 3.4, -1)].forEach((p) => follicle(p, 0.65, false));
    t.many('Granulosa cells', '#dca96c', 0.24, g); t.tube('Blood vessels', RED, [V(-8, -5, -1), V(-2, -1.4, -1.4), V(3, -4.4, -0.6), V(8, -1, -1.4)], 0.2);
  } },

  cartilage: { title: 'Cartilage', distance: 16, about: 'Cartilage has cells (chondrocytes), often in small groups, set in a firm, smooth matrix without its own blood vessels.', build: (t) => {
    t.add('Matrix', '#bcd3dc', slab(14, 9, 3).translate(0, 0, -2), { amp: 0.12, freq: 0.9, alpha: 0.9 });
    range(20).forEach((i) => { const c = V(-5.6 + (i % 5) * 2.8 + rnd(-0.6, 0.6), -3.3 + Math.floor(i / 5) * 2.2 + rnd(-0.4, 0.4), 0.1); const n = i % 3 === 0 ? 1 : 2;
      t.add('Lacunae', '#8fb0c0', new THREE.TorusGeometry(0.72 * (n > 1 ? 1.25 : 0.9), 0.13, 10, 40).translate(c.x, c.y, c.z - 0.2), { amp: 0.05 });
      range(n).forEach((k) => { const p = c.clone().add(V(0, n > 1 ? (k - 0.5) * 0.75 : 0, 0)); t.ball('Chondrocytes', '#c98a94', p, 0.45); t.ball('Nuclei', NUC, p.clone().add(V(0, 0, 0.4)), 0.17); }); });
  } },

  collagen: { title: 'Ligament and tendon tissue', distance: 17, about: 'Dense rows of wavy collagen fibres, aligned with the pull, with flattened fibroblasts squeezed between them.', build: (t) => {
    const f: THREE.Vector3[] = [];
    range(9).forEach((i) => range(5).forEach((j) => { const y = -4 + i + rnd(-0.1, 0.1), z = -2 + j; t.tube('Collagen fibres', '#e9dcc4', range(25).map((s) => V(-8 + s * 0.67, y + Math.sin(s * 0.9 + j * 0.2) * 0.17, z)), 0.38, { amp: 0.06, freq: 4 }); if ((i + j) % 3 === 0) range(3).forEach((k) => f.push(V(-6 + k * 5 + rnd(-1, 1), y + 0.48, z + 0.2))); }));
    t.many('Fibroblasts', '#8f6aa8', 0.2, f, { squash: [3.2, 0.7, 1] });
    t.tube('Small vessel', RED, [V(-8, 4.8, 1), V(0, 5, 0.4), V(8, 4.7, 1.2)], 0.14);
  } },

  lining: { title: 'Lining of a hollow organ', distance: 17, about: 'Hollow organs such as the bladder, oesophagus or airways are lined by layered or specialised epithelium over connective tissue and smooth muscle.', build: (t) => {
    [['Surface cells', '#eab0a4', 2.4, 1.6, 0.4], ['Middle cells', '#d98f86', 1.5, 0.6, 1], ['Basal cells', '#b5655e', 0.6, 0.48, 1.3]].forEach(([n, c, y, w, h]) => { const at: THREE.Vector3[] = []; for (let x = -6; x <= 6; x += Number(w)) for (let z = -3; z <= 3; z += Number(w)) at.push(V(x + rnd(-0.1, 0.1), Number(y), z)); t.many(String(n), String(c), Number(w) * 0.58, at, { squash: [1, Number(h), 1] }); t.many('Nuclei', NUC, 0.15, at.map((p) => p.clone().add(V(0, 0, Number(w) * 0.55)))); });
    t.add('Connective tissue', '#e8c9b4', slab(13, 2, 7).translate(0, -1, 0), { amp: 0.18, alpha: 0.9 });
    range(9).forEach((i) => t.tube('Smooth muscle', '#a4453d', [V(-7, -2.7 - (i % 3) * 0.7, -3 + Math.floor(i / 3) * 3), V(0, -2.5 - (i % 3) * 0.7, -3 + Math.floor(i / 3) * 3), V(7, -2.8 - (i % 3) * 0.7, -3 + Math.floor(i / 3) * 3)], 0.42, { amp: 0.06 }));
    t.tube('Vessels', RED, [V(-7, -0.8, 3.6), V(-1, -0.3, 3.7), V(3, -1.2, 3.6), V(7, -0.7, 3.7)], 0.16);
  } },
  retina: { title: 'Eye: the retina', distance: 17, about: 'Light passes through the nerve layers to reach the rods and cones. Their signal returns through bipolar cells to ganglion cells, whose axons form the optic nerve. Beneath lie pigment cells and the vascular choroid.', build: (t) => {
    const at = (y: number, step: number, j = 0.15) => { const p: THREE.Vector3[] = []; for (let x = -6; x <= 6; x += step) for (let z = -2.4; z <= 2.4; z += step) p.push(V(x + rnd(-j, j), y + rnd(-j, j), z + rnd(-j, j))); return p; };
    t.add('Sclera', '#e4ded2', slab(13, 1, 6).translate(0, -6.2, 0), { amp: 0.08 });
    t.add('Choroid', '#7a2c2a', slab(13, 1.2, 6).translate(0, -5, 0), { amp: 0.1 });
    range(9).forEach((i) => t.tube('Choroidal vessels', RED, [V(-6.4, -5 + rnd(-0.4, 0.4), -2.6 + i * 0.65), V(0, -5 + rnd(-0.4, 0.4), -2.4 + i * 0.65), V(6.4, -5 + rnd(-0.4, 0.4), -2.6 + i * 0.65)], 0.16));
    t.many('Pigment epithelium', '#4a3526', 0.34, at(-4, 0.65, 0.04), { squash: [1, 0.8, 1] });
    at(-2.7, 0.55, 0.08).forEach((p, i) => { if (i % 7 === 0) { t.tube('Cones', '#5f9fd0', [p.clone().add(V(0, 0.8, 0)), p], 0.17); t.tube('Cones', '#5f9fd0', [p, p.clone().add(V(0, -0.75, 0))], 0.08); } else t.tube('Rods', '#d9b45c', [p.clone().add(V(0, 0.85, 0)), p.clone().add(V(0, -1.05, 0))], 0.1); });
    t.many('Photoreceptor nuclei', NUC, 0.23, at(-1.35, 0.52).concat(at(-0.85, 0.52)));
    const bi = at(0.7, 1.05, 0.25); t.many('Bipolar cells', '#5f9a5a', 0.3, bi, { squash: [1, 1.3, 1] });
    bi.forEach((p) => t.tube('Bipolar cells', '#5f9a5a', [p.clone().add(V(rnd(-0.3, 0.3), -1.5, 0)), p, p.clone().add(V(rnd(-0.3, 0.3), 1.5, 0))], 0.05));
    const g = at(2.6, 1.5, 0.3); t.many('Ganglion cells', '#c9789a', 0.46, g);
    range(14).forEach((i) => t.tube('Nerve fibres to the optic nerve', NERVE, [V(-6.5, 3.6 + rnd(-0.2, 0.2), -2.4 + i * 0.37), V(0, 3.5 + rnd(-0.3, 0.3), -2.4 + i * 0.37), V(6.5, 3.7 + rnd(-0.2, 0.2), -2.4 + i * 0.37)], 0.07));
  } },

  cornea: { title: 'Eye: layers of the cornea', distance: 16, about: 'The cornea has a surface epithelium, a thick stroma of very regular collagen sheets with flat keratocytes, and a single-cell inner lining. It has no blood vessels, which helps keep it clear.', build: (t) => {
    const cells = (part: string, color: string, y: number, r: number, h: number) => { const p: THREE.Vector3[] = []; for (let x = -6; x <= 6; x += r * 1.75) for (let z = -2.5; z <= 2.5; z += r * 1.75) p.push(V(x + rnd(-0.05, 0.05), y, z)); t.many(part, color, r, p, { squash: [1, h, 1] }); };
    cells('Epithelium: flat surface cells', '#f0d2c4', 4.2, 0.6, 0.25); cells('Epithelium: wing cells', '#e6b3a6', 3.65, 0.45, 0.6); cells('Epithelium: basal cells', '#cf8f88', 2.9, 0.34, 1.5);
    t.add('Bowman layer', '#dfe6e8', slab(13, 0.35, 5.6).translate(0, 2.2, 0), { amp: 0.04 });
    range(12).forEach((i) => { const y = 1.75 - i * 0.48; range(9).forEach((k) => t.tube('Stroma: collagen sheets', i % 2 ? '#b9d4dc' : '#cfe1e6', i % 2 ? [V(-6.4, y, -2.4 + k * 0.6), V(6.4, y, -2.4 + k * 0.6)] : [V(-6 + k * 1.5, y, -2.7), V(-6 + k * 1.5, y, 2.7)], 0.2, { alpha: 0.55, amp: 0.01 })); if (i % 2) t.many('Keratocytes', '#8f6aa8', 0.22, range(5).map(() => V(rnd(-5.5, 5.5), y - 0.24, rnd(-1, 2.6))), { squash: [3, 0.35, 1.4] }); });
    t.add('Descemet membrane', '#d8c7a0', slab(13, 0.25, 5.6).translate(0, -4.2, 0), { amp: 0.03 });
    cells('Endothelium', '#e0a6a0', -4.6, 0.5, 0.35);
  } },

  lens: { title: 'Eye: lens and iris', distance: 17, about: 'The lens is built of long transparent fibre cells in onion-like layers inside a capsule, held by fine zonules to the ciliary body. The pigmented iris in front sets the size of the pupil.', build: (t) => {
    const oval = (part: string, color: string, r: number, o = {}) => t.add(part, color, new THREE.SphereGeometry(r, 64, 48, Math.PI * 0.85, Math.PI * 1.35).scale(1, 1, 0.5), { amp: 0.04, ...o });
    oval('Lens capsule', '#bfe0ea', 4, { alpha: 0.35 }); [3.6, 3, 2.4, 1.8, 1.1].forEach((r, i) => oval('Lens fibres in layers', i % 2 ? '#dcebc9' : '#c9dfb4', r, { alpha: 0.75 }));
    range(72).forEach((i) => { const a = (i / 72) * 6.283; t.tube('Zonules (suspensory fibres)', '#e6dfc8', [V(Math.cos(a) * 3.9, Math.sin(a) * 3.9, 0), V(Math.cos(a + 0.03) * 5.7, Math.sin(a + 0.03) * 5.7, -0.4)], 0.028); });
    range(40).forEach((i) => { const a = (i / 40) * 6.283; t.tube('Ciliary processes', '#6d4234', [V(Math.cos(a) * 5.6, Math.sin(a) * 5.6, -0.4), V(Math.cos(a) * 6.9, Math.sin(a) * 6.9, -0.2)], 0.32); });
    range(150).forEach((i) => { const a = (i / 150) * Math.PI * 1.45 + Math.PI * 0.8; t.tube('Iris (stroma and muscle)', i % 3 ? '#7a5230' : '#a97c45', [V(Math.cos(a) * 2, Math.sin(a) * 2, 2.5), V(Math.cos(a + rnd(-0.04, 0.04)) * 4.2, Math.sin(a + rnd(-0.04, 0.04)) * 4.2, 2.6), V(Math.cos(a) * 6.4, Math.sin(a) * 6.4, 1.6)], 0.11); });
  } },

  ear: { title: 'Inner ear: organ of Corti', deeper: 'synapse', distance: 16, about: 'Inside the cochlea, sound moves the basilar membrane. One row of inner hair cells and three rows of outer hair cells bend their bristles against the overlying tectorial membrane.', build: (t) => {
    t.add('Basilar membrane', '#d8c7a0', slab(13, 0.5, 9).translate(0, -3, 0), { amp: 0.06 });
    range(11).forEach((i) => { const x = -5.5 + i * 1.1;
      ([[-2, 'Inner hair cells', '#d0524a'], [0.6, 'Outer hair cells', '#e08a4a'], [1.8, 'Outer hair cells', '#e08a4a'], [3, 'Outer hair cells', '#e08a4a']] as [number, string, string][]).forEach(([z, n, c]) => { t.tube(n, c, [V(x, -1.2, z), V(x, 0.9, z)], 0.4); t.ball('Nuclei', NUC, V(x, -0.8, z + 0.36), 0.2); range(9).forEach((k) => t.tube('Stereocilia (hair bundles)', '#f2e6c0', [V(x - 0.24 + (k % 3) * 0.24, 0.9, z - 0.2 + Math.floor(k / 3) * 0.2), V(x - 0.24 + (k % 3) * 0.24, 1.35 + Math.floor(k / 3) * 0.28, z - 0.2 + Math.floor(k / 3) * 0.2)], 0.05)); t.tube('Supporting cells', '#8fb8a0', [V(x + 0.55, -2.8, z), V(x + 0.5, -0.9, z), V(x + 0.55, 0.8, z)], 0.2); });
      t.tube('Pillar cells (tunnel of Corti)', '#5f9a8a', [V(x, -2.7, -1.5), V(x, 0.8, -0.8)], 0.2); t.tube('Pillar cells (tunnel of Corti)', '#5f9a8a', [V(x, -2.7, -0.1), V(x, 0.8, -0.8)], 0.2);
      t.tube('Cochlear nerve fibres', NERVE, [V(x, -1.1, -2), V(x * 0.7, -2.4, -3), V(x * 0.3, -3.6, -6)], 0.09); });
    t.add('Tectorial membrane', '#a9c8e0', slab(13, 0.6, 5.8).translate(0, 2.5, 0.4), { amp: 0.12, alpha: 0.45 });
  } },

  tooth: { title: 'Tooth: enamel, dentine and pulp', distance: 17, about: 'Hard enamel covers the crown and cementum the root. Below is dentine, full of fine tubules, around the living pulp with its vessels and nerves. A ligament holds the root in its socket.', build: (t) => {
    const turn = (part: string, color: string, profile: number[][], o = {}) => t.add(part, color, new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(70), 72, Math.PI * 0.25, Math.PI * 1.5), { amp: 0.03, ...o });
    turn('Enamel', '#f4f1e6', [[3, 1], [3.5, 2.6], [3.4, 4.4], [2.4, 5.3], [1.2, 4.9], [0.01, 5.3]]);
    turn('Dentine', '#e6cf94', [[0.5, -6], [1.3, -3.4], [2.2, -1], [2.9, 1], [2.8, 2.8], [2.3, 4], [1, 4.3], [0.01, 4.5]]);
    turn('Pulp', '#c8605a', [[0.12, -6], [0.4, -3], [0.7, -0.5], [1.3, 1.2], [1.1, 2.6], [0.6, 2.4], [0.01, 2.7]]);
    turn('Cementum', '#cbb07a', [[0.65, -6.2], [1.5, -3.4], [2.42, -1], [3.08, 1]]);
    turn('Periodontal ligament', '#d99a8c', [[0.9, -6.5], [1.85, -3.4], [2.8, -1], [3.4, 0.7]], { alpha: 0.5 });
    turn('Socket bone', '#d6c7a4', [[1.5, -7], [2.6, -3.4], [3.6, -1], [4.3, 0.2]], { amp: 0.22 });
    turn('Gum', '#d9827c', [[4.5, -0.6], [4.4, 0.6], [3.8, 1.4], [3.2, 1.7]], { amp: 0.08 });
    range(260).forEach((i) => { const a = i * 2.39996, y = -4.5 + (i % 37) * 0.22, r0 = y < 1 ? 0.5 + (y + 4.5) * 0.12 : 1.25, r1 = y < -1 ? 1.1 + (y + 4.5) * 0.28 : 2.7; if (Math.cos(a - Math.PI) < -0.75) return; t.tube('Dentinal tubules', '#b8955a', [V(Math.sin(a) * r0, y, Math.cos(a) * r0), V(Math.sin(a) * r1, y + 0.5, Math.cos(a) * r1)], 0.022); });
    [RED, VEIN, NERVE].forEach((c, k) => t.tube(['Pulp artery', 'Pulp vein', 'Pulp nerve'][k], c, [V(0, -7.5, 0), V((k - 1) * 0.18, -3, 0.1), V((k - 1) * 0.6, 0.6, 0), V((k - 1) * 0.5, 2.1, 0)], 0.08));
  } },

  tongue: { title: 'Tongue: papillae and taste buds', distance: 17, about: 'The top of the tongue is covered in papillae. Filiform ones give grip; fungiform and circumvallate ones carry taste buds, barrel-shaped clusters of cells that reach the surface at a pore.', build: (t) => {
    t.add('Mucosa', '#d98a84', slab(15, 1, 9).translate(0, -0.5, 0), { amp: 0.15 });
    t.add('Muscle of the tongue', '#a4453d', slab(15, 2, 9).translate(0, -2.1, 0), { amp: 0.08, bands: 11 });
    range(260).forEach(() => { const x = rnd(-7, 7), z = rnd(-4, 4); if (Math.hypot(x, z) < 2.6 || Math.hypot(x - 4.5, z + 1) < 1.3) return; t.tube('Filiform papillae', '#e7b4ac', [V(x, -0.1, z), V(x + 0.1, 0.8, z), V(x + 0.45, rnd(1.3, 1.9), z - 0.1)], 0.13); });
    t.add('Fungiform papilla', '#d9534f', new THREE.SphereGeometry(1.05, 40, 28).scale(1, 0.85, 1).translate(4.5, 0.75, -1), { amp: 0.07 });
    t.add('Circumvallate papilla', '#e0928a', new THREE.CylinderGeometry(1.9, 1.75, 2.2, 56, 24, true, 0, Math.PI * 1.35).rotateY(Math.PI * 0.65).translate(0, 1, 0), { amp: 0.06, alpha: 0.8 });
    t.add('Circumvallate papilla', '#e0928a', new THREE.CircleGeometry(1.9, 56).rotateX(-Math.PI / 2).translate(0, 2.1, 0), { amp: 0.08 });
    [0.6, 1.4, 2.4, 3.3].forEach((a) => { const c = V(Math.sin(a + 4.4) * 1.5, 0.95, Math.cos(a + 4.4) * 1.5); range(9).forEach((k) => { const u = (k / 9) * 6.28; t.tube('Taste bud cells', k % 3 ? '#e6cf8a' : '#8fb86a', [c.clone().add(V(Math.cos(u) * 0.08, 0.55, Math.sin(u) * 0.08)), c.clone().add(V(Math.cos(u) * 0.34, 0, Math.sin(u) * 0.34)), c.clone().add(V(Math.cos(u) * 0.1, -0.55, Math.sin(u) * 0.1))], 0.09); }); t.tube('Taste nerve fibres', NERVE, [c.clone().add(V(0, -0.55, 0)), V(c.x * 0.6, -0.9, c.z * 0.6), V(0.3, -3.2, 0)], 0.08); });
  } },

  salivary: { title: 'Salivary and tear glands', distance: 17, about: 'Secretory end pieces (acini) of watery serous cells or pale mucous cells drain through small ducts into larger ones.', build: (t) => {
    dirs(13).forEach((d, i) => { const c = d.clone().multiplyScalar(5), mucous = i % 3 === 0; dirs(16).forEach((e) => t.ball(mucous ? 'Mucous acini' : 'Serous acini', mucous ? '#e8d6c4' : '#b9677a', c.clone().addScaledVector(e, 0.85), 0.52)); t.many('Myoepithelial cells', '#8f6aa8', 0.2, dirs(6).map((e) => c.clone().addScaledVector(e, 1.4)), { squash: [2.4, 0.5, 0.8] }); t.tube('Intercalated and striated ducts', '#d9a85a', [c, c.clone().multiplyScalar(0.55).add(V(0, -0.5, 0)), V(0, -2, 0)], 0.26); });
    t.tube('Excretory duct', '#c98f3a', [V(0, -2, 0), V(0.8, -5, 0), V(1.2, -8, 0)], 0.6); t.tube('Blood vessels', RED, [V(-8, -5, 1), V(-2, -1, 1), V(1, 2, 1.4), V(6, 4, 1)], 0.18);
  } },

  spleen: { title: 'Spleen: red and white pulp', distance: 19, about: 'Blood is filtered here. White pulp is immune tissue sleeved around small arteries; the surrounding red pulp is a spongy bed of sinusoids that removes old red cells.', build: (t) => {
    t.add('Capsule', '#b98a96', slab(16, 0.5, 8).translate(0, 6, -1), { amp: 0.15 });
    [-4, 1.5, 5].forEach((x) => t.tube('Trabeculae', '#d8c0a8', [V(x, 6, -2), V(x + 0.6, 3, -2.4), V(x - 0.4, 1, -2)], 0.3));
    const white = [V(-3.6, 0.6, 0), V(3.4, -1, 0.4), V(0.6, 3.4, -1.2)];
    t.tube('Central arteries', RED, [V(-9, -1, 0), white[0], V(-0.4, 2.2, -0.6), white[2], white[1], V(8, -2, 0)], 0.25);
    const w: THREE.Vector3[] = [], germ: THREE.Vector3[] = [];
    white.forEach((c) => { dirs(110).forEach((d) => w.push(c.clone().addScaledVector(d, rnd(1.2, 1.7)))); dirs(40).forEach((d) => germ.push(c.clone().addScaledVector(d, rnd(0.4, 0.85)))); });
    t.many('White pulp: lymphocytes', '#7c6bb0', 0.28, w); t.many('White pulp: germinal centre', '#c9b8e6', 0.27, germ);
    const red = scatter(700, [-7.5, 7.5], [-6, 5], [-3, 1.5]).filter((p) => white.every((c) => p.distanceTo(c) > 2.3));
    t.many('Red pulp: red blood cells', '#a81d18', 0.3, red, { squash: [1, 0.45, 1] });
    range(16).forEach((i) => { const a = V(-7 + (i % 8) * 2, i < 8 ? -4.6 : -2.8, rnd(-2, 0.5)); if (white.some((c) => a.distanceTo(c) < 2.6)) return; t.tube('Red pulp: venous sinusoids', '#4f5fa8', [a, a.clone().add(V(rnd(-1, 1), -1, rnd(-1, 1))), a.clone().add(V(rnd(-1.4, 1.4), -2.2, 0))], 0.36, { alpha: 0.6 }); });
    t.many('Macrophages', '#e0a04a', 0.36, scatter(30, [-7, 7], [-5.5, 4], [0, 1.8]).filter((p) => white.every((c) => p.distanceTo(c) > 2)));
  } },

  thymus: { title: 'Thymus', distance: 18, about: 'Where T cells mature. Each lobule has a densely packed cortex of young lymphocytes and a looser medulla containing rounded Hassall corpuscles.', build: (t) => {
    [[-4.6, 0.6], [4.6, 0.8], [0, -4.4], [0.2, 5]].forEach(([x, y]) => { const c = V(x, y, 0); const cortex: THREE.Vector3[] = [], med: THREE.Vector3[] = [];
      range(260).forEach(() => { const a = rnd(0, 6.28), r = rnd(1.6, 2.8); cortex.push(c.clone().add(V(Math.cos(a) * r, Math.sin(a) * r, rnd(-0.8, 0.8)))); }); range(45).forEach(() => { const a = rnd(0, 6.28), r = rnd(0, 1.4); med.push(c.clone().add(V(Math.cos(a) * r, Math.sin(a) * r, rnd(-0.6, 0.6)))); });
      t.many('Cortex: young T cells', '#5f4a98', 0.24, cortex); t.many('Medulla: maturing T cells', '#a895d0', 0.23, med); t.many('Epithelial reticular cells', '#d8a07a', 0.34, range(14).map(() => c.clone().add(V(rnd(-2, 2), rnd(-2, 2), 0.7))));
      const h = c.clone().add(V(0.3, -0.2, 0.9)); [0.72, 0.5, 0.3].forEach((r, i) => t.add('Hassall corpuscle', i % 2 ? '#e8b0a8' : '#c97a80', new THREE.TorusGeometry(r, 0.13, 10, 40).translate(h.x, h.y, h.z), { amp: 0.06 }));
      t.add('Capsule and septa', '#d3bfa2', new THREE.TorusGeometry(3.1, 0.14, 10, 80).translate(c.x, c.y, -0.5), { amp: 0.12 }); });
    t.tube('Blood vessels', RED, [V(-9, -5, 1), V(-2, -0.5, 1), V(1, 1, 1.2), V(9, 5, 0.6)], 0.16);
  } },

  adrenal: { title: 'Adrenal gland: cortex and medulla', distance: 19, about: 'Three cortical zones make different hormones (aldosterone, cortisol, androgens); the central medulla releases adrenaline and noradrenaline.', build: (t) => {
    t.add('Capsule', '#c9b08a', slab(13, 0.6, 5).translate(0, 7, 0), { amp: 0.12 });
    range(7).forEach((i) => dirs(46).forEach((d, k) => { if (k === 0) t.tube('Capillaries (sinusoids)', RED, [V(-5.4 + i * 1.8, 6.6, 1), V(-6 + i * 1.8, 5, 1.1), V(-5.4 + i * 1.8, 3.8, 1)], 0.1); t.ball('Zona glomerulosa', '#e0b04a', V(-5.4 + i * 1.8, 5.2, 0).addScaledVector(d, 0.85), 0.27); }));
    const f: THREE.Vector3[] = [], r: THREE.Vector3[] = [], m: THREE.Vector3[] = [];
    range(17).forEach((i) => { const x = -6 + i * 0.75; for (let y = 3.6; y > -1.6; y -= 0.56) [-0.5, 0.15, 0.8].forEach((z) => f.push(V(x + rnd(-0.08, 0.08), y, z))); t.tube('Capillaries (sinusoids)', RED, [V(x + 0.37, 4, 1.1), V(x + 0.37, 1, 1.2), V(x + 0.37, -1.6, 1.1)], 0.08); });
    scatter(260, [-6, 6], [-3.6, -1.9], [-1, 1]).forEach((p) => r.push(p)); scatter(220, [-6, 6], [-7, -4], [-1, 1]).forEach((p) => m.push(p));
    t.many('Zona fasciculata', '#e9cf7a', 0.33, f); t.many('Zona reticularis', '#b9894a', 0.3, r); t.many('Medulla: chromaffin cells', '#8f4a5a', 0.45, m);
    t.tube('Central vein', VEIN, [V(-7, -5.4, 0.8), V(0, -5.8, 1), V(7, -5.2, 0.8)], 0.55);
  } },

  pituitary: { title: 'Pituitary gland', distance: 18, about: 'The front lobe is cords of hormone-making cells among wide capillaries. The back lobe is mostly nerve fibres from the hypothalamus, which store and release oxytocin and vasopressin.', build: (t) => {
    const cells: THREE.Vector3[][] = [[], [], []];
    range(420).forEach((i) => cells[i % 3].push(V(rnd(-7, -0.6), rnd(-5, 5), rnd(-1.4, 1.2))));
    ['Acidophils', 'Basophils', 'Chromophobes'].forEach((n, i) => t.many(`Front lobe: ${n}`, ['#d0625a', '#6a6ab8', '#e4c9b8'][i], 0.4, cells[i]));
    range(6).forEach((i) => t.tube('Capillaries', RED, [V(-7.5, -4.5 + i * 1.8, 1.4), V(-4, -3.8 + i * 1.6, 1.6), V(-0.8, -4.6 + i * 1.8, 1.3)], 0.22));
    range(44).forEach((i) => { const y = -5 + (i % 22) * 0.46, z = i < 22 ? -0.6 : 0.6; const pts = [V(2.5, 8, 0), V(1.6 + rnd(0, 1), 5, z * 0.5), V(2 + rnd(0, 2), y + 1, z), V(5 + rnd(-1, 1.5), y, z + rnd(-0.4, 0.4))]; t.tube('Back lobe: nerve fibres', NERVE, pts, 0.07); t.ball('Back lobe: hormone stores (Herring bodies)', '#e08a3c', pts[3], 0.24); });
    t.many('Back lobe: pituicytes', '#8f7ab8', 0.28, scatter(70, [1.2, 7], [-5, 4.5], [-1.2, 1.4]));
  } },

  spinalcord: { title: 'Spinal cord in section', deeper: 'synapse', distance: 17, about: 'A butterfly of grey matter (nerve cell bodies) sits inside white matter (myelinated tracts). Sensory roots enter at the back; motor roots leave from the front.', build: (t) => {
    const grey = (x: number, y: number) => ((Math.abs(x) - 1.7) / 1.1) ** 2 + ((y + 1.5) / 1.9) ** 2 < 1 || ((Math.abs(x) - 1.6) / 0.7) ** 2 + ((y - 1.8) / 2.3) ** 2 < 1 || (Math.abs(x) < 1.6 && Math.abs(y) < 0.6);
    const white: THREE.Vector3[] = [], g: THREE.Vector3[] = [];
    for (let x = -6; x <= 6; x += 0.42) for (let y = -4.6; y <= 4.6; y += 0.42) { if ((x / 6) ** 2 + (y / 4.6) ** 2 > 1 || Math.hypot(x, y) < 0.35 || (Math.abs(x) < 0.16 && y < -1)) continue; if (grey(x, y)) g.push(V(x, y, rnd(-0.1, 0.1))); else white.push(V(x + rnd(-0.08, 0.08), y + rnd(-0.08, 0.08), 0)); }
    white.forEach((p) => { t.tube('White matter: myelinated axons', '#f1e9d6', [p.clone().setZ(-2.6), p.clone().setZ(rnd(-0.2, 0.25))], 0.19, { amp: 0.008 }); t.add('Axon cut ends', '#a86a1c', new THREE.CircleGeometry(0.08, 10).translate(p.x, p.y, 0.27), { amp: 0 }); });
    t.many('Grey matter', '#c99a92', 0.27, g.map((p) => p.clone().setZ(-0.4)));
    g.filter((_, i) => i % 9 === 0).forEach((p) => { t.ball('Nerve cell bodies', '#e2bd66', p.clone().setZ(0.2), 0.25); dirs(5).forEach((d) => t.tube('Dendrites', '#e8cd84', [p.clone().setZ(0.2), p.clone().setZ(0.2).addScaledVector(d, 0.7)], 0.05)); });
    t.add('Central canal', '#7a4fa0', new THREE.TorusGeometry(0.3, 0.1, 10, 28), { amp: 0.02 });
    [-1, 1].forEach((s) => { range(4).forEach((k) => { t.tube('Sensory (dorsal) rootlets', '#d9a23c', [V(s * 1.7, 3.6, -k * 0.35), V(s * 4, 5.6, -k * 0.2), V(s * 7.6, 2.4, 0)], 0.13); t.tube('Motor (ventral) rootlets', '#c9783a', [V(s * 1.9, -2.8, -k * 0.35), V(s * 4, -5.4, -k * 0.2), V(s * 7.6, 1.8, 0)], 0.13); }); t.add('Dorsal root ganglion', '#e2bd66', new THREE.SphereGeometry(0.85, 32, 24).scale(1.4, 1, 1).translate(s * 6.2, 4, 0), { amp: 0.1 }); });
  } },

  uterus: { title: 'Uterus: the endometrium', distance: 18, about: 'The lining has a surface layer, tubular glands and coiled spiral arteries over thick interlacing smooth muscle. It is rebuilt each menstrual cycle.', build: (t) => {
    const top: THREE.Vector3[] = []; for (let x = -7; x <= 7; x += 0.46) for (let z = -3; z <= 1.6; z += 0.46) top.push(V(x, 3 + rnd(-0.05, 0.05), z)); t.many('Surface epithelium', '#e7a89d', 0.3, top, { squash: [1, 1.3, 1] });
    t.add('Stroma', '#e6aeb0', slab(14.5, 5.4, 3).translate(0, 0.2, -1.6), { amp: 0.15, alpha: 0.85 });
    range(9).forEach((i) => { const x = -6 + i * 1.5; t.tube('Uterine glands', '#c9607a', range(11).map((k) => V(x + Math.sin(k * 1.3 + i) * (0.1 + k * 0.035), 3 - k * 0.5, 0.4 + Math.cos(k * 1.1 + i) * 0.2)), 0.27); if (i % 2) t.tube('Spiral arteries', RED, range(46).map((k) => V(x + 0.75 + Math.cos(k * 1.2) * 0.34, -4 + k * 0.14, 0.4 + Math.sin(k * 1.2) * 0.34)), 0.1); });
    range(46).forEach(() => { const a = V(rnd(-7, 7), rnd(-6.8, -3.4), rnd(-2.4, 1)), d = V(rnd(-1, 1), rnd(-0.35, 0.35), rnd(-0.5, 0.5)).normalize().multiplyScalar(2.6); t.tube('Smooth muscle (myometrium)', '#a4453d', [a.clone().sub(d), a.clone().add(V(0, rnd(-0.3, 0.3), 0)), a.clone().add(d)], 0.34); });
  } },

  airway: { title: 'Airway lining: cilia', distance: 16, about: 'Tall ciliated cells beat mucus upward and out; goblet cells make the mucus and basal cells renew the layer.', build: (t) => {
    const cil: THREE.Vector3[][] = [];
    range(8).forEach((i) => range(4).forEach((j) => { const x = -6.3 + i * 1.8, z = -3 + j * 1.8, goblet = (i + j * 3) % 7 === 0;
      t.add(goblet ? 'Goblet cells' : 'Ciliated cells', goblet ? '#efdfc2' : '#e39d96', new THREE.CylinderGeometry(0.85, 0.55, 4.4, 7, 24).translate(x, 0, z), { amp: 0.09, alpha: 0.9 });
      if (goblet) t.many('Mucus granules', '#d7c06a', 0.24, scatter(14, [x - 0.4, x + 0.4], [2, 2.7], [z - 0.4, z + 0.4]));
      else range(38).forEach((k) => { const a = k * 2.4, r = Math.sqrt(k / 38) * 0.72, bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r; cil.push([V(bx, 2.2, bz), V(bx + 0.15, 3, bz), V(bx + 0.55 + Math.sin(x + z) * 0.15, 3.5, bz)]); });
      t.ball('Basal cells', '#b5655e', V(x + 0.9, -1.9, z + 0.9), 0.55); t.ball('Nuclei', NUC, V(x, -0.8 + rnd(-0.5, 0.5), z), 0.42); }));
    cil.forEach((p) => t.tube('Cilia', '#f2c9bd', p, 0.045));
    t.add('Mucus layer', '#d9d27a', slab(15, 0.4, 7.6).translate(0, 4.2, -0.3), { amp: 0.28, alpha: 0.35 });
    t.add('Basement membrane', '#d8c7a0', slab(15, 0.3, 7.6).translate(0, -2.5, -0.3), { amp: 0.04 });
    t.add('Connective tissue', '#e8c9b4', slab(15, 2, 7.6).translate(0, -3.7, -0.3), { amp: 0.18 });
    t.tube('Vessels', RED, [V(-7, -3.8, 3.7), V(-1, -3.3, 3.8), V(7, -3.9, 3.7)], 0.2);
  } },

  breast: { title: 'Breast: glandular tissue', distance: 18, about: 'Lobules of small secretory sacs drain through branching ducts towards the nipple, set in connective and fatty tissue.', build: (t) => {
    const tips = [V(-5, 2.5, 0), V(-4.2, -2.8, 0.4), V(0, 4.4, -0.4), V(0.6, -4.6, 0), V(4.6, 2.8, 0.2), V(5, -2.2, -0.4)];
    tips.forEach((c) => { dirs(34).forEach((d) => t.ball('Lobules (acini)', '#d9808a', c.clone().addScaledVector(d, rnd(0.6, 1.25)), 0.4)); t.tube('Lactiferous ducts', '#e6c98a', [c, c.clone().multiplyScalar(0.5).add(V(rnd(-0.6, 0.6), rnd(-0.6, 0.6), 0.3)), V(0, 0, 1.4)], 0.22); });
    t.tube('Lactiferous sinus and nipple duct', '#d9a85a', [V(0, 0, 1.4), V(0, 0, 3.4), V(0, 0, 5)], 0.5);
    t.many('Fat cells', '#e9cb66', 0.75, scatter(170, [-8, 8], [-6.5, 6.5], [-3.6, -1.4]), {});
    range(8).forEach((i) => t.tube('Suspensory (Cooper) ligaments', '#e4d6c0', [V(-7 + i * 2, -6.5, -2.4), V(-6 + i * 1.7 + rnd(-1, 1), 0, -1), V(-7 + i * 2, 6.5, -2)], 0.09));
    t.tube('Blood vessels', RED, [V(-8, -1, 1), V(-2, 1.6, 0.8), V(2, -1.4, 0.8), V(8, 0.6, 0.6)], 0.18);
  } },
};

/** A stretch of muscle cell: myofibrils with Z discs, mitochondria, reticulum and membrane. */
function fibreInside(t: Tissue, heart: boolean) {
  const mito: THREE.Vector3[] = [];
  range(19).forEach((i) => { const a = i * 2.4, r = Math.sqrt(i / 19) * 3.3, y = Math.cos(a) * r, z = Math.sin(a) * r, end = rnd(3.5, 7);
    range(9).forEach((k) => { const x = -7 + k * 1.6; if (x > end) return; t.tube('Myofibrils: thin (actin) ends', '#d97a6a', [V(x, y, z), V(x + 0.38, y, z)], 0.34); t.tube('Myofibrils: thick (myosin) band', '#8f2a26', [V(x + 0.38, y, z), V(x + 1.18, y, z)], 0.38); t.tube('Myofibrils: thin (actin) ends', '#d97a6a', [V(x + 1.18, y, z), V(x + 1.55, y, z)], 0.34); t.add('Z discs', '#f1e0b0', new THREE.CylinderGeometry(0.42, 0.42, 0.07, 20).rotateZ(Math.PI / 2).translate(x, y, z), { amp: 0.02 }); });
    range(heart ? 9 : 3).forEach(() => mito.push(V(rnd(-6.5, 5), y + 0.45, z + rnd(-0.3, 0.3)))); });
  t.many('Mitochondria', '#e59a3e', 0.24, mito, { squash: [2.4, 0.9, 0.9] });
  range(6).forEach((k) => t.add(heart ? 'T-tubules' : 'Sarcoplasmic reticulum', '#5f9fd0', new THREE.TorusGeometry(3.7, 0.09, 8, 90, Math.PI * 1.3).rotateZ(Math.PI * 0.85).rotateY(Math.PI / 2).translate(-6 + k * 1.9, 0, 0), { amp: 0.06 }));
  t.add('Cell membrane', '#e5a79a', cut(4.1, 13, 1.2).rotateY(Math.PI * 0.75).rotateZ(Math.PI / 2), { amp: 0.15, alpha: 0.4 });
  t.ball('Nucleus', NUC, heart ? V(0, 0, -1) : V(-1, 3.4, -1.4), heart ? 1.2 : 0.8);
}

/** A sheet of mucosa with pits, each a tubular gland lined by bands of cells. */
function glandSheet(t: Tissue, o: { pit: string; cells: [string, string, number, number][] }) {
  const at: THREE.Vector3[][] = o.cells.map(() => []);
  range(7).forEach((i) => range(3).forEach((j) => { const x = -6 + i * 2 + (j % 2), z = -4 + j * 2.4, front = j === 2;
    t.add('Gland walls', '#e4a79c', cut(0.72, 5.2, front ? 1.2 : 2).rotateY(Math.PI * 0.65).translate(x, -2.7, z), { amp: 0.06, alpha: 0.5 });
    t.add(o.pit, '#c96f6a', new THREE.TorusGeometry(0.74, 0.22, 14, 36).rotateX(Math.PI / 2).translate(x, 0, z), { amp: 0.07 });
    o.cells.forEach(([, , top, bottom], k) => { for (let y = top; y > bottom; y -= 0.38) range(9).forEach((s) => { const a = (s / 9) * 6.28 + y * 3; if (front && Math.cos(a) > 0.45) return; at[k].push(V(x + Math.sin(a) * 0.58, y, z + Math.cos(a) * 0.58)); }); }); }));
  o.cells.forEach(([n, c], k) => t.many(n, c, 0.23, at[k]));
  const pits = range(7).flatMap((i) => range(3).map((j) => [-6 + i * 2 + (j % 2), -4 + j * 2.4]));
  const top: THREE.Vector3[] = [];
  for (let x = -7.4; x < 8; x += 0.36) for (let z = -5.2; z < 1.8; z += 0.36) if (pits.every(([px, pz]) => Math.hypot(x - px, z - pz) > 0.92)) top.push(V(x + rnd(-0.06, 0.06), rnd(-0.04, 0.06), z + rnd(-0.06, 0.06)));
  t.many('Surface epithelium', '#e7a89d', 0.24, top, { squash: [1, 0.75, 1] });
  t.add('Connective tissue', '#edc7b8', slab(15.5, 1.2, 8).translate(0, -6.1, -1.6), { amp: 0.15 });
  t.add('Muscle layer', '#a4453d', slab(15.5, 1, 8).translate(0, -7.2, -1.6), { amp: 0.07, bands: 13 });
  t.tube('Blood vessels', RED, [V(-7.5, -6, 2.6), V(-2, -5.5, 2.7), V(3, -6.2, 2.6), V(7.5, -5.7, 2.7)], 0.2);
}
