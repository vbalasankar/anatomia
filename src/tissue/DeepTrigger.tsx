import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../store';
import { registry } from '../scene/registry';
import { ORGAN_SYSTEMS, spotsAt } from './pick';

const NEAR = 0.14; // metres from the orbit point

/** In the body view: when the wheel brings the camera right up to an organ, open its tissue. */
export default function DeepTrigger() {
  const { camera, gl, controls } = useThree();
  const pointer = useRef(new THREE.Vector2());
  useEffect(() => {
    const el = gl.domElement;
    const wheel = (e: WheelEvent) => {
      const st = useStore.getState(), c = controls as unknown as { distance: number; dollyTo: (d: number, t: boolean) => void } | null;
      if (e.deltaY >= 0 || !c || st.quiz || st.deep.length || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
      // fetch the organs before they are needed, even if their layers are switched off
      if (c.distance < 1.2 && !st.probe) st.set({ probe: true });
      if (c.distance > NEAR) return;
      const loaded = new Set([...registry.keys()].map((id) => st.byId.get(id)?.system));
      const all = [...st.byId.values()];
      if (ORGAN_SYSTEMS.some((sys) => !loaded.has(sys) && all.some((x) => x.system === sys))) return; // still loading: the next scroll tries again
      const r = el.getBoundingClientRect();
      pointer.current.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(pointer.current, camera);
      const organ = (sys: string) => (ORGAN_SYSTEMS as readonly string[]).includes(sys);
      // what can be seen, plus organs in switched-off layers; parts cut away with the scalpel stay out
      const meshes = [...registry.values()].filter((m) => {
        const info = st.byId.get(m.userData.id);
        return info && m.visible && (organ(info.system) || (st.visible[info.system] && (m.material as THREE.Material).opacity > 0.3));
      });
      const hits = ray.intersectObjects(meshes, false).map((h) => {
        const info = st.byId.get(h.object.userData.id)!;
        return { s: info, distance: h.distance, seen: !!st.visible[info.system] };
      });
      const { spots, first } = spotsAt(hits);
      if (!first) return;
      c.dollyTo(0.4, false); // so that leaving the tissue view does not re-open it at once
      st.set({ deep: [first], here: spots });
    };
    el.addEventListener('wheel', wheel, { passive: true });
    return () => el.removeEventListener('wheel', wheel);
  }, [camera, gl, controls]);
  return null;
}
