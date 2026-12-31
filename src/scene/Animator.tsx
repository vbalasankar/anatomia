import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../store';
import { uniforms } from './motion';
import { registry } from './registry';

/** Places the heart, chest and head from the loaded body, and keeps frames coming while a motion plays. */
export default function Animator() {
  const motion = useStore((s) => s.motion);
  const byId = useStore((s) => s.byId);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const find = (re: RegExp) => {
      const box = new THREE.Box3();
      for (const s of byId.values()) if (re.test(s.name) && !s.attachment) {
        const m = registry.get(s.id);
        if (m) box.union(m.userData.box);
      }
      return box;
    };
    const place = () => {
      const heart = find(/^(Left|Right) (ventricle|atrium)$/), ribs = find(/rib|sternum/i), dome = find(/^Diaphragm$/), skull = find(/frontal bone|occipital bone|^skull/i);
      if (!heart.isEmpty()) heart.getCenter(uniforms.uHeart.value);
      if (!ribs.isEmpty()) ribs.getCenter(uniforms.uChest.value);
      if (!dome.isEmpty()) uniforms.uDome.value.set(dome.min.y, dome.max.y);
      if (!skull.isEmpty()) skull.getCenter(uniforms.uHead.value);
    };
    place();
    invalidate();
    return useStore.subscribe(place); // meshes arrive as each system loads
  }, [byId, motion, invalidate]);

  useFrame((_, dt) => {
    if (!motion) return;
    uniforms.uTime.value += Math.min(dt, 0.1);
    invalidate();
  });
  return null;
}
