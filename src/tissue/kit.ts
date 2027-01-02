// Procedural building blocks for the tissue views. Everything here is generated, not scanned.
import * as THREE from 'three';
import { surface } from '../scene/detail';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Deterministic random numbers, so a tissue looks the same every visit. */
let seed = 1;
export const reseed = (s: number) => { seed = s; };
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((seed - 1) / 2147483646) * (b - a); };

const hash = (x: number, y: number, z: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
/** Trilinear value noise in [-1, 1]. */
export function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), L = THREE.MathUtils.lerp;
  const q = (a: number, b: number, c: number) => hash(i + a, j + b, k + c);
  return 2 * L(L(L(q(0, 0, 0), q(1, 0, 0), u), L(q(0, 1, 0), q(1, 1, 0), u), v), L(L(q(0, 0, 1), q(1, 0, 1), u), L(q(0, 1, 1), q(1, 1, 1), u), v), w) - 1;
}

/** Lumpy, mottled, living-looking surface: displace along normals by noise and vary the shade per vertex. */
export function organic(g: THREE.BufferGeometry, amp: number, freq: number, bands = 0) {
  g.deleteAttribute('uv');
  const m = g.index ? g : mergeVertices(g);
  m.computeVertexNormals();
  const p = m.attributes.position, n = m.attributes.normal, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = (noise(x * freq, y * freq, z * freq) + 0.4 * noise(x * freq * 3, y * freq * 3, z * freq * 3)) * amp;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
    const stripe = bands ? (Math.sin(y * bands) > 0.2 ? 0.78 : 1.06) : 1;
    const shade = stripe * (0.92 + 0.14 * noise(x * freq * 2.3 + 9, y * freq * 2.3, z * freq * 2.3) + 0.05 * noise(x * 9, y * 9, z * 9));
    col.set([shade, shade, shade], i * 3);
  }
  m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  m.computeVertexNormals();
  return m;
}

export interface Opts { amp?: number; freq?: number; bands?: number; alpha?: number }
const material = (color: string, alpha = 1) => {
  const m = new THREE.MeshPhysicalMaterial({
  color, vertexColors: true, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2, sheen: 0.5, sheenColor: new THREE.Color(color),
  transparent: alpha < 1, opacity: alpha, depthWrite: alpha >= 0.6, side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (shader) => surface(shader, 'cell', true);
  m.customProgramCacheKey = () => 'cell';
  return m;
};

/** One tissue scene: meshes grouped under named parts so the legend can highlight them. */
export class Tissue {
  group = new THREE.Group();
  parts: { name: string; color: string }[] = [];
  private mats = new Map<string, THREE.MeshPhysicalMaterial>();
  private mat(part: string, color: string, alpha = 1) {
    if (!this.mats.has(part)) { this.mats.set(part, material(color, alpha)); this.parts.push({ name: part, color }); }
    return this.mats.get(part)!;
  }
  private put(part: string, mesh: THREE.Mesh) { mesh.userData.part = part; this.group.add(mesh); return mesh; }
  /** Join the separate pieces of each part into one mesh, so a scene costs a few dozen draw calls instead of a thousand. */
  finish() {
    const by = new Map<string, THREE.Mesh[]>();
    this.group.children.forEach((o) => { if (!(o as THREE.InstancedMesh).isInstancedMesh) by.set(o.userData.part, [...(by.get(o.userData.part) ?? []), o as THREE.Mesh]); });
    by.forEach((meshes, part) => {
      if (meshes.length < 2) return;
      const merged = mergeGeometries(meshes.map((m) => m.geometry));
      if (!merged) return;
      meshes.forEach((m) => { this.group.remove(m); m.geometry.dispose(); });
      this.put(part, new THREE.Mesh(merged, meshes[0].material));
    });
    return this;
  }
  add(part: string, color: string, g: THREE.BufferGeometry, o: Opts = {}) {
    return this.put(part, new THREE.Mesh(organic(g, o.amp ?? 0.03, o.freq ?? 2.5, o.bands), this.mat(part, color, o.alpha)));
  }
  tube(part: string, color: string, pts: THREE.Vector3[], r: number, o: Opts = {}) {
    const curve = new THREE.CatmullRomCurve3(pts), long = Math.max(12, Math.min(300, Math.round(curve.getLength() * 14)));
    this.add(part, color, new THREE.TubeGeometry(curve, long, r, r > 0.25 ? 20 : 8, false), { amp: r * 0.12, ...o });
  }
  ball(part: string, color: string, at: THREE.Vector3, r: number, o: Opts = {}) {
    return this.add(part, color, new THREE.IcosahedronGeometry(r, r > 0.5 ? 5 : 3).translate(at.x, at.y, at.z), { amp: r * 0.1, freq: 2 / r, ...o });
  }
  /** Thousands of small cells at almost no cost: one geometry, many placements. */
  many(part: string, color: string, r: number, at: THREE.Vector3[], o: Opts & { squash?: [number, number, number] } = {}) {
    const g = organic(new THREE.IcosahedronGeometry(r, 2), r * 0.18, 2 / r);
    const mesh = new THREE.InstancedMesh(g, this.mat(part, color, o.alpha), at.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    at.forEach((p, i) => {
      q.setFromEuler(e.set(rnd(-1, 1), rnd(-3, 3), rnd(-1, 1)));
      const k = rnd(0.85, 1.15), s = o.squash ?? [1, 1, 1];
      mesh.setMatrixAt(i, m.compose(p, q, V(s[0] * k, s[1] * k, s[2] * k)));
      mesh.setColorAt(i, c.setScalar(rnd(0.88, 1.08)));
    });
    this.put(part, mesh);
  }
}

export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** A wandering coil, used for tubules, capillary tufts and sweat glands. */
export const coil = (c: THREE.Vector3, r: number, n = 40) => { let a = rnd(0, 6), b = rnd(0, 6); return range(n).map(() => { a += rnd(0.5, 1.2); b += rnd(0.4, 1.1); return c.clone().add(V(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(r * rnd(0.6, 1))); }); };
/** Evenly spread directions on a sphere. */
export const dirs = (n: number) => range(n).map((i) => { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return V(Math.cos(a) * r, y, Math.sin(a) * r); });
