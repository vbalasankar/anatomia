import { useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../store';

/** True while the square should be on screen. */
const useActive = () => useStore((s) => (s.spot && !s.quiz && !s.cases && !s.motion && s.selected.length ? s.spot : null));

/** The square around the clicked place. It follows the camera, so it stays on the same piece of anatomy. */
export function SpotSquare() {
  const spot = useActive();
  const box = useRef<HTMLDivElement>(null);
  useFrame(({ camera, size }) => {
    if (!spot || !box.current) return;
    const o = camera as THREE.OrthographicCamera;
    const p = camera as THREE.PerspectiveCamera;
    const pxPerUnit = o.isOrthographicCamera
      ? o.zoom
      : size.height / (2 * camera.position.distanceTo(new THREE.Vector3(...spot.center)) * Math.tan(THREE.MathUtils.degToRad(p.fov / 2)));
    const side = `${Math.max(36, Math.min(2 * spot.half * pxPerUnit, size.height * 0.9))}px`;
    box.current.style.width = box.current.style.height = side;
  });
  if (!spot) return null;
  return (
    <Html position={spot.center} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
      <div ref={box} className="spot" data-testid="spot" />
    </Html>
  );
}
