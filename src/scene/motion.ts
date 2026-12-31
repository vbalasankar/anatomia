import * as THREE from 'three';
import type { Structure, SystemId } from '../data/catalog';

/** Illustrative animations, done in the vertex and fragment shaders. Timing and amplitude are chosen to be readable, not measured. */
export type Motion = 'heart' | 'breath' | 'nerve';
export type Kind = '' | 'atrium' | 'ventricle' | 'vessel' | 'lung' | 'rib' | 'diaphragm' | 'nerve';

export const MOTIONS: { id: Motion; label: string; show: SystemId[] }[] = [
  { id: 'heart', label: 'Heartbeat', show: ['cardiovascular'] },
  { id: 'breath', label: 'Breathing', show: ['skeletal', 'respiratory'] },
  { id: 'nerve', label: 'Nerve signals', show: ['skeletal', 'nervous'] },
];

export const uniforms = {
  uTime: { value: 0 },
  uHeart: { value: new THREE.Vector3(0, 1.3, 0) },
  uChest: { value: new THREE.Vector3(0, 1.25, 0) },
  uDome: { value: new THREE.Vector2(1.1, 1.22) }, // bottom and top of the diaphragm
  uHead: { value: new THREE.Vector3(0, 1.65, 0) },
};

const HEART = /atrium|ventricle|auric(?!ular vein)|papillary|leaflet|valve|coronary|cardiac|interventricular|interatrial/i;

/** What a structure does in a given motion. `centre` is the middle of its bounding box. */
export function kindOf(motion: Motion, s: Structure, centre: THREE.Vector3, size: number): Kind {
  const n = s.name;
  if (motion === 'heart') {
    if (s.system !== 'cardiovascular') return '';
    if (HEART.test(n) && size < 0.2 && centre.distanceTo(uniforms.uHeart.value) < 0.1) return /atri(um|al)|auric/i.test(n) && !/atrioventricular/i.test(n) ? 'atrium' : 'ventricle';
    return /^(Artery|Pulmonary artery)/.test(s.material) || /arter|aorta|trunk/i.test(n) ? 'vessel' : '';
  }
  if (motion === 'breath') {
    if (/^Diaphragm(atic fascia)?$/.test(n)) return 'diaphragm';
    if (s.system === 'respiratory') return centre.y > uniforms.uDome.value.x - 0.05 && centre.y < uniforms.uChest.value.y + 0.17 ? 'lung' : '';
    return /\brib\b|ribs|costal|sternum|manubrium|xiphoid|intercostal/i.test(n) ? 'rib' : '';
  }
  return s.system === 'nervous' ? 'nerve' : '';
}

const COMMON = `
uniform float uTime; uniform vec3 uHeart; uniform vec3 uChest; uniform vec2 uDome; uniform vec3 uHead;
float beat(float t, float at, float len) { float x = fract(t - at) / len; return x < 1.0 ? pow(sin(3.14159265 * x), 2.0) : 0.0; }
float breath() { return 0.5 - 0.5 * cos(uTime * 6.2831853 / 4.0); }
`;
// one heart cycle is 1 s: atria first, ventricles 0.16 s later, then the pulse runs out along the arteries
const MOVE: Record<Kind, string> = {
  '': '',
  atrium: 'wp.xyz = uHeart + (wp.xyz - uHeart) * (1.0 - 0.13 * beat(uTime, 0.0, 0.22));',
  ventricle: 'wp.xyz = uHeart + (wp.xyz - uHeart) * (1.0 - 0.16 * beat(uTime, 0.16, 0.34));',
  vessel: 'wp.xyz += normalize(mat3(modelMatrix) * objectNormal) * 0.0022 * beat(uTime - distance(wp.xyz, uHeart) * 0.6, 0.22, 0.3);',
  lung: `{ float b = breath(); wp.x *= 1.0 + 0.09 * b; wp.z = uChest.z + (wp.z - uChest.z) * (1.0 + 0.12 * b);
    wp.y -= 0.022 * b * (1.0 - smoothstep(uDome.x, uDome.x + 0.2, wp.y)); }`,
  rib: `{ float b = breath(); float k = smoothstep(0.0, 0.06, abs(wp.x) + max(wp.z - uChest.z, 0.0));
    wp.x *= 1.0 + 0.055 * b; wp.z = uChest.z + (wp.z - uChest.z) * (1.0 + 0.08 * b); wp.y += 0.009 * b * k; }`,
  diaphragm: 'wp.y -= 0.028 * breath() * smoothstep(uDome.x, uDome.y, wp.y);',
  nerve: 'wp.xyz += normalize(mat3(modelMatrix) * objectNormal) * 0.0014;', // thickened so the signal can be seen
};
const GLOW: Partial<Record<Kind, string>> = {
  atrium: 'totalEmissiveRadiance += vec3(0.5, 0.05, 0.02) * beat(uTime, 0.0, 0.22);',
  ventricle: 'totalEmissiveRadiance += vec3(0.5, 0.05, 0.02) * beat(uTime, 0.16, 0.34);',
  vessel: 'totalEmissiveRadiance += vec3(0.45, 0.06, 0.03) * beat(uTime - distance(vW, uHeart) * 0.6, 0.22, 0.2);',
  nerve: 'totalEmissiveRadiance += vec3(1.0, 0.85, 0.25) * 1.6 * beat(uTime * 0.7 - distance(vW, uHead) * 1.8, 0.0, 0.16);',
};

/** Adds one kind of movement to a three.js standard shader that already declares `vW` (world position). */
export function animate(shader: THREE.WebGLProgramParametersWithUniforms, kind: Kind) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>${COMMON}`)
    .replace('#include <project_vertex>', `
      vec4 wp = modelMatrix * vec4(transformed, 1.0);
      vW = wp.xyz;
      ${MOVE[kind]}
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>${COMMON}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GLOW[kind] ?? ''}`);
}
