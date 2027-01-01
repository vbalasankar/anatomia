import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../store';
import { registry } from '../scene/registry';
import { tissueFor } from './pick';

const NEAR = 0.14; // metres from the orbit point

/** In the body view: when the wheel brings the camera right up to an organ, open its tissue. */
export default function DeepTrigger() {
  const { camera, gl, controls } = useThree();
  const pointer = useRef(new THREE.Vector2());
  useEffect(() => {
    const el = gl.domElement;
    const wheel = (e: WheelEvent) => {
      const st = useStore.getState(), c = controls as unknown as { distance: number; dollyTo: (d: number, t: boolean) => void } | null;
      if (e.deltaY >= 0 || !c || st.quiz || st.deep.length || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera || c.distance > NEAR) return;
      const r = el.getBoundingClientRect();
      pointer.current.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(pointer.current, camera);
      const meshes = [...registry.values()].filter((m) => m.visible && (m.material as THREE.Material).opacity > 0.3);
      const hit = ray.intersectObjects(meshes, false)[0];
      const info = hit && st.byId.get(hit.object.userData.id);
      const tissue = info && tissueFor(info);
      if (!tissue) return;
      c.dollyTo(0.4, false); // so that leaving the tissue view does not re-open it at once
      st.goDeep(tissue);
    };
    el.addEventListener('wheel', wheel, { passive: true });
    return () => el.removeEventListener('wheel', wheel);
  }, [camera, gl, controls]);
  return null;
}
