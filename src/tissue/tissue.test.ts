import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { reseed, Tissue } from './kit';
import { SCENES } from './scenes';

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
