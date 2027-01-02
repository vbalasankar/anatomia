import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { CameraControls, OrthographicCamera, PerspectiveCamera, useProgress } from '@react-three/drei';
import { EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SYSTEMS } from '../data/catalog';
import { useStore, type View } from '../store';
import SystemModel, { BODY_CENTER } from './SystemModel';
import { registry } from './registry';
import Animator from './Animator';
import { SpotSquare } from './Spot';
import DeepTrigger from '../tissue/DeepTrigger';
import { ORGAN_SYSTEMS } from '../tissue/pick';

const DIR: Record<View, [number, number, number]> = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0], top: [0, 1, 0.001] };

/** Image-based lighting from a procedurally generated studio room (no external HDR download). */
function Studio() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.42;
    return () => { env.dispose(); pm.dispose(); scene.environment = null; };
  }, [gl, scene]);
  return null;
}

function Rig() {
  const ref = useRef<CameraControls>(null);
  const ortho = useStore((s) => s.ortho);
  const command = useStore((s) => s.command);
  const { camera, size } = useThree();
  const last = useRef({ pos: new THREE.Vector3(0, 0.95, 3.6), target: BODY_CENTER.clone() });
  const zoomFor = () => size.height / 2.0;

  // keep the same viewpoint when switching projection
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const { pos, target } = last.current;
    c.setLookAt(pos.x, pos.y, pos.z, target.x, target.y, target.z, false);
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) c.zoomTo(zoomFor() * 3.6 / pos.distanceTo(target), false);
    return () => { c.getPosition(last.current.pos); c.getTarget(last.current.target); };
  }, [camera]);

  useEffect(() => {
    const c = ref.current;
    if (!c || !command) return;
    const isO = (camera as THREE.OrthographicCamera).isOrthographicCamera;
    if (command.kind === 'fit') {
      // whole-body skin: framing the mesh would zoom out, so zoom to the clicked spot instead
      if (command.at) { c.fitToSphere(new THREE.Sphere(new THREE.Vector3(...command.at), command.r ?? 0.22), true); return; }
      const box = new THREE.Box3();
      useStore.getState().selected.forEach((id) => { const m = registry.get(id); if (m) box.expandByObject(m); });
      if (box.isEmpty()) return;
      const s = box.getBoundingSphere(new THREE.Sphere());
      // during a quiz keep surrounding anatomy in frame so the structure can be located
      s.radius = useStore.getState().quiz ? Math.max(s.radius * 1.8, 0.16) : Math.max(s.radius * 2, 0.14); // a little context around the part
      c.fitToSphere(s, true);
      return;
    }
    const t = command.kind === 'view' ? c.getTarget(new THREE.Vector3()) : BODY_CENTER;
    const d = command.kind === 'view' ? c.distance : 3.6;
    const v = new THREE.Vector3(...DIR[command.kind === 'view' ? command.view : 'front']).multiplyScalar(d).add(t);
    c.setLookAt(v.x, v.y, v.z, t.x, t.y, t.z, true);
    if (isO && command.kind === 'reset') c.zoomTo(zoomFor(), true);
  }, [command?.n]);

  return (
    <>
      {ortho
        ? <OrthographicCamera makeDefault near={-10} far={50} />
        : <PerspectiveCamera makeDefault fov={32} near={0.01} far={50} />}
      <CameraControls ref={ref} makeDefault minDistance={0.08} maxDistance={8} dollyToCursor />
    </>
  );
}

function Effects() {
  const ao = useStore((s) => s.ao);
  const ortho = useStore((s) => s.ortho);
  return (
    <EffectComposer multisampling={0} key={`${ao}${ortho}`}>
      {ao && !ortho ? <N8AO aoRadius={0.04} distanceFalloff={0.4} intensity={2.2} halfRes /> : <></>}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <SMAA />
    </EffectComposer>
  );
}

function Loading() {
  const { active, progress } = useProgress();
  return active ? <div className="absolute left-1/2 top-3 -translate-x-1/2 pill px-3 py-1">Loading anatomy… {Math.round(progress)}%</div> : null;
}

export default function Viewer() {
  const visible = useStore((s) => s.visible);
  const motion = useStore((s) => s.motion);
  const selected = useStore((s) => s.selected);
  const byId = useStore((s) => s.byId);
  const sex = useStore((s) => s.sex);
  const probe = useStore((s) => s.probe);
  const [wanted, setWanted] = useState<Set<string>>(new Set());
  // lazy loading: a system is fetched the first time it is shown, then kept
  useEffect(() => {
    const next = new Set(wanted);
    SYSTEMS.forEach((s) => visible[s.id] && next.add(s.id));
    if (motion === 'breath') next.add('muscular'); // for the diaphragm
    if (probe) ORGAN_SYSTEMS.forEach((s) => next.add(s));
    if (sex === 'male' && selected.some((id) => byId.get(id)?.system === 'muscular')) next.add('attachments');
    if (next.size !== wanted.size) setWanted(next);
  }, [visible, selected, byId, wanted, sex, motion, probe]);
  useEffect(() => { setWanted((w) => (sex === 'female' && w.has('attachments') ? new Set([...w].filter((x) => x !== 'attachments')) : w)); }, [sex]);

  return (
    <div className="relative h-full w-full">
      <Canvas frameloop="demand" dpr={[1, 1.75]} gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
        onPointerMissed={(e) => { if (e.type === 'click' && !useStore.getState().quiz) useStore.getState().select(null); }}>
        <Studio />
        <directionalLight position={[2.5, 3, 3]} intensity={2.1} color="#fff0e2" />
        <directionalLight position={[-3, 1, 1.5]} intensity={0.5} color="#b9ccff" />
        <directionalLight position={[-1, 2.5, -3.5]} intensity={1.8} color="#ffd2c0" />
        <Rig />
        {byId.size > 0 && SYSTEMS.map((s) => s.id).concat('attachments').filter((id) => wanted.has(id) && [...byId.values()].some((x) => x.system === id)).map((id) => (
          <Suspense key={`${sex}-${id}`} fallback={null}><SystemModel system={id} sex={sex} /></Suspense>
        ))}
        <Animator />
        <SpotSquare />
        <DeepTrigger />
        <Effects />
      </Canvas>
      <Loading />
    </div>
  );
}
