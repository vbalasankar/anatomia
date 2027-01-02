import * as THREE from 'three';
import type { Structure } from '../data/catalog';
import { animate, type Kind } from './motion';
import { surface, type Detail } from './detail';

/** Tissue colours follow atlas convention (arteries red, veins blue, nerves yellow); they are not photographic textures. */
interface Look { color: string; rough: number; coat: number }
export function lookFor(s: Structure): Look {
  const m = s.material, n = s.name.toLowerCase();
  if (s.color) return { color: s.color, rough: 0.45, coat: 0.3 };
  if (s.attachment) return { color: s.attachment === 'origin' ? '#e0463a' : '#2f7de1', rough: 0.6, coat: 0 };
  // schematic microscopic units and kidney interior: separate colours so each part can be told apart
  const micro: [RegExp, string][] = [
    [/glomerulus|afferent arteriole|hepatic artery/, '#c4342b'], [/efferent arteriole/, '#8e3a8c'], [/bowman/, '#e8d9b0'],
    [/proximal convoluted/, '#e08a2e'], [/descending limb/, '#3f8fd0'], [/ascending limb/, '#2f5f9e'], [/distal convoluted/, '#3f9e6a'],
    [/collecting duct|calyx|renal pelvis|^ureter/, '#d9b43c'], [/renal pyramid/, '#9a3b3b'], [/renal papilla/, '#cc7a66'], [/renal column|cortex/, '#b4664f'],
    [/central vein|portal vein|capillaries/, '#3b56a0'], [/bile ductules|lacteal/, '#5f9a3a'], [/hepatocyte/, '#8a3f2c'],
    [/parietal cells/, '#d0524a'], [/chief cells/, '#5a6fc0'], [/mucous cells/, '#d9c27a'], [/anal sphincter/, '#97342d'],
  ];
  if (s.system === 'urinary' || s.system === 'digestive') { const hit = micro.find(([re]) => re.test(n)); if (hit) return { color: hit[1], rough: 0.45, coat: 0.3 }; }
  if (/^Artery/.test(m)) return { color: '#b3261e', rough: 0.38, coat: 0.3 };
  if (/^Pulmonary artery/.test(m)) return { color: '#4b62a8', rough: 0.38, coat: 0.3 };
  if (/^Vein/.test(m)) return { color: '#35518f', rough: 0.4, coat: 0.3 };
  if (/^Nerve/.test(m)) return { color: '#d8b64c', rough: 0.55, coat: 0.1 };
  if (/Teeth|Dentine/.test(m)) return { color: '#e9e4d4', rough: 0.25, coat: 0.5 };
  if (/^Bone/.test(m)) return { color: '#d6c7a4', rough: 0.68, coat: 0.05 };
  if (/Cartilage/.test(m)) return { color: '#b9cbc6', rough: 0.4, coat: 0.3 };
  if (/Ligament|capsule/.test(m)) return { color: '#cfc9b4', rough: 0.45, coat: 0.25 };
  if (/Fascia/.test(m)) return { color: '#c9b9a6', rough: 0.45, coat: 0.2 };
  if (/Bursa/.test(m)) return { color: '#8fb8c9', rough: 0.3, coat: 0.4 };
  if (/^Skin/.test(m) || s.system === 'surface') return { color: '#bd8b72', rough: 0.55, coat: 0.12 };
  if (s.system === 'muscular') return /tendon|aponeurosis/.test(n) ? { color: '#d5cbb6', rough: 0.4, coat: 0.3 } : { color: '#97342d', rough: 0.5, coat: 0.2 };
  if (s.system === 'cardiovascular') return { color: '#86302c', rough: 0.45, coat: 0.3 };
  if (s.system === 'lymphoid') return { color: '#6f8f5a', rough: 0.45, coat: 0.25 };
  if (s.system === 'nervous') return /LCR/.test(m) ? { color: '#6f9fc4', rough: 0.3, coat: 0.3 } : { color: '#c2a298', rough: 0.55, coat: 0.2 };
  if (n.includes('lung') || s.system === 'respiratory') return { color: '#bd7f7b', rough: 0.55, coat: 0.2 };
  if (n.includes('liver') || s.path.includes('Liver')) return { color: '#6b2b22', rough: 0.38, coat: 0.4 };
  if (n.includes('gallbladder') || n.includes('bile')) return { color: '#4f6b32', rough: 0.35, coat: 0.4 };
  if (s.system === 'urinary') return { color: '#7f352c', rough: 0.4, coat: 0.35 };
  if (s.system === 'endocrine') return { color: '#a5653f', rough: 0.45, coat: 0.3 };
  return { color: '#b96f66', rough: 0.45, coat: 0.3 };
}

/** Which procedural surface texture a structure gets. */
export function detailFor(s: Structure): Detail {
  const m = s.material, n = s.name.toLowerCase();
  if (s.attachment || s.color) return '';
  if (/Teeth|Dentine/.test(m)) return '';
  if (/^Bone/.test(m)) return 'bone';
  if (/Ligament|capsule|Fascia|Cartilage/.test(m) || (s.system === 'muscular' && /tendon|aponeurosis/.test(n))) return 'tendon';
  if (/^(Artery|Pulmonary artery|Vein|Nerve)/.test(m)) return 'vessel';
  if (/^Skin/.test(m) || s.system === 'surface') return 'skin';
  if (s.system === 'muscular') return 'muscle';
  if (s.system === 'nervous') return /LCR/.test(m) ? '' : 'brain';
  return 'organ';
}

const cache = new Map<string, THREE.Material>();
export function material(look: Look, opacity: number, highlight: 0 | 1 | 2, phong: boolean, kind: Kind = '', detail: Detail = ''): THREE.Material {
  const key = `${look.color}|${look.rough}|${opacity.toFixed(2)}|${highlight}|${phong}|${kind}|${detail}`;
  let m = cache.get(key);
  if (m) return m;
  const emissive = highlight === 2 ? '#0062ff' : highlight === 1 ? '#5aa9ff' : '#000000';
  const base = {
    color: look.color, emissive, emissiveIntensity: highlight === 2 ? 0.6 : 0.25,
    transparent: opacity < 0.99, opacity,
    // attachment patches lie on the bone surface: pull them forward so they do not z-fight with it
    polygonOffset: look.color === '#e0463a' || look.color === '#2f7de1', polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: opacity > 0.5, side: THREE.DoubleSide,
  };
  m = phong
    ? new THREE.MeshPhongMaterial({ ...base, shininess: (1 - look.rough) * 90, specular: '#333333' })
    : new THREE.MeshPhysicalMaterial({
      ...base, roughness: look.rough, metalness: 0, clearcoat: look.coat, clearcoatRoughness: 0.22,
      // soft grazing-angle glow, as on moist tissue
      sheen: detail === 'bone' || detail === '' ? 0 : 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(look.color).lerp(new THREE.Color('#ffb0a0'), 0.4),
    });
  m.onBeforeCompile = (shader) => { surface(shader, detail); if (kind) animate(shader, kind); };
  m.customProgramCacheKey = () => `tissue-${kind}-${detail}`;
  cache.set(key, m);
  return m;
}
