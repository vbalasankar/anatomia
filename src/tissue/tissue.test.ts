import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { reseed, Tissue } from './kit';
import { SCENES } from './scenes';
import male from '../../public/data/structures.json';
import female from '../../public/data/structures-female.json';
import { spotsAt, tissueFor } from './pick';
import type { Structure } from '../data/catalog';

describe('tissue views', () => {
  it('builds every scene with named parts and finite geometry', () => {
    for (const [id, scene] of Object.entries(SCENES)) {
      reseed(11);
      const t = new Tissue();
      scene.build(t);
      t.finish();
      expect(t.parts.length, id).toBeGreaterThan(1);
      if (scene.deeper) expect(SCENES[scene.deeper], id).toBeDefined();
      const box = new THREE.Box3().setFromObject(t.group);
      expect(Number.isFinite(box.min.x + box.max.y), id).toBe(true);
    }
  }, 60000);
});

describe('zooming into a spot', () => {
  const s = (system: string, name: string) => ({ system, name, path: [], material: '' }) as unknown as Structure;
  const hit = (system: string, name: string, distance: number, seen = false) => ({ s: s(system, name), distance, seen });
  it('goes to the organ behind bone and muscle', () => {
    const r = spotsAt([hit('muscular', 'Temporalis muscle', 0.1, true), hit('skeletal', 'Parietal bone', 0.11, true), hit('nervous', 'Superior frontal gyrus', 0.13)]);
    expect(r.first).toBe('brain');
    expect(r.spots.map((x) => x.tissue)).toEqual(['muscle', 'bone', 'brain']);
  });
  it('keeps the visible surface when no organ lies behind it', () => {
    const r = spotsAt([hit('nervous', 'Femoral nerve', 0.1), hit('muscular', 'Rectus femoris muscle', 0.12, true)]);
    expect(r.first).toBe('muscle');
  });
  it('ignores what is far behind', () => {
    expect(spotsAt([hit('skeletal', 'Femur', 0.1, true), hit('urinary', 'Kidney', 0.6)]).first).toBe('bone');
  });
});

describe('every structure can be zoomed into', () => {
  it('has a tissue view, on both bodies', () => {
    for (const [file, list] of [['male', male], ['female', female]] as const) {
      const missing = (list as unknown as Structure[]).filter((x: Structure) => !x.attachment && !SCENES[tissueFor(x) ?? '']).map((x: Structure) => x.name);
      expect(missing, file).toEqual([]);
    }
  });
});
