import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useStore } from '../store';
import { reseed, Tissue } from './kit';
import { SCENES } from './scenes';

function Lights() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl), env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = 0.28;
    return () => { env.dispose(); pm.dispose(); };
  }, [gl, scene]);
  return (
    <>
      <directionalLight position={[8, 12, 9]} intensity={2.8} color="#fff1e6" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}
        shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={14} shadow-camera-bottom={-14} shadow-camera-near={1} shadow-camera-far={45} />
      <directionalLight position={[-9, 2, -6]} intensity={1.4} color="#ff8f7a" />
      <hemisphereLight args={['#ffd9d0', '#2a0d10', 0.5]} />
    </>
  );
}

function Model({ tissue, part, onHover }: { tissue: Tissue; part: string | null; onHover: (p: string | null) => void }) {
  const { invalidate } = useThree();
  useEffect(() => () => tissue.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }), [tissue]);
  useEffect(() => {
    tissue.group.children.forEach((o) => { const m = (o as THREE.Mesh).material as THREE.Material; o.castShadow = m.opacity >= 0.7; o.receiveShadow = true; });
  }, [tissue]);
  // the picked part glows; the rest is dimmed
  useEffect(() => {
    tissue.group.children.forEach((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
      m.userData.base ??= { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite };
      const dim = part !== null && o.userData.part !== part;
      m.transparent = dim || m.userData.base.transparent;
      m.opacity = dim ? 0.1 : m.userData.base.opacity;
      m.depthWrite = dim ? false : m.userData.base.depthWrite;
      m.emissive.set(part === o.userData.part ? m.color : '#000000'); m.emissiveIntensity = part ? 0.28 : 0;
      m.needsUpdate = true;
    });
    invalidate();
  }, [part, tissue, invalidate]);
  return (
    <primitive object={tissue.group} onPointerMove={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover(e.object.userData.part); }} onPointerOut={() => onHover(null)} />
  );
}

/** Full-window tissue / cell view, opened by zooming into an organ. */
export default function DeepView() {
  const deep = useStore((s) => s.deep);
  const here = useStore((s) => s.here);
  const [part, setPart] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const id = deep[deep.length - 1];
  const scene = id ? SCENES[id] : undefined;
  const tissue = useMemo(() => { if (!id) return null; reseed(11); const t = new Tissue(); SCENES[id].build(t); return t.finish(); }, [id]);
  const opened = useRef(0);
  useEffect(() => {
    setPart(null); setHover(null); opened.current = Date.now();
  }, [id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && useStore.getState().deep.length) { e.stopImmediatePropagation(); useStore.getState().leaveDeep(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);
  if (!scene || !tissue) return null;
  const d = scene.distance ?? 17;

  /** Scrolling past the closest point goes a level deeper; past the farthest, back out. */
  const wheel = (e: React.WheelEvent, cam?: number) => {
    if (cam === undefined || Date.now() - opened.current < 900) return;
    const st = useStore.getState();
    if (e.deltaY < 0 && cam <= d * 0.42 && scene.deeper) st.goDeep(scene.deeper);
    if (e.deltaY > 0 && cam >= d * 2.1) st.leaveDeep();
  };

  return (
    <Wrapper wheel={wheel}>
      {(setCamera) => (
        <>
          <Canvas key={id} shadows="soft" frameloop="demand" dpr={[1, 1.5]} camera={{ fov: 38, position: [d * 0.28, d * 0.36, d * 1.2], near: 0.1, far: 200 }}
            gl={{ antialias: false, powerPreference: 'high-performance' }} onCreated={({ camera }) => setCamera(camera)}>
            <color attach="background" args={['#1b0a0d']} />
            <fog attach="fog" args={['#1b0a0d', d * 1.35, d * 3]} />
            <Lights />
            <Model tissue={tissue} part={part} onHover={setHover} />
            <OrbitControls makeDefault minDistance={d * 0.35} maxDistance={d * 2.2} />
            <EffectComposer multisampling={0}>
              <N8AO aoRadius={0.9} distanceFalloff={1} intensity={2.6} halfRes />
              <DepthOfField target={[0, 0, 0]} worldFocusRange={d * 0.75} bokehScale={2.2} />
              <Vignette darkness={0.55} offset={0.25} />
              <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
              <SMAA />
            </EffectComposer>
          </Canvas>
          <div className="pointer-events-none absolute left-3 top-3 max-w-[min(24rem,55%)] rounded-lg bg-black/60 p-3 text-white">
            <div className="text-base font-semibold">{scene.title}</div>
            <div className="mt-1 hidden text-xs leading-relaxed opacity-85 sm:block">{scene.about}</div>
            <div className="mt-1 text-[11px] opacity-60">Computer-generated illustration, not a scan and not to scale.</div>
          </div>
          <div className="absolute right-3 top-3 max-h-[70%] w-52 max-w-[40%] overflow-auto rounded-lg bg-black/60 p-2 text-white">
            {tissue.parts.map((p) => (
              <button key={p.name} className={`flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs ${part === p.name || hover === p.name ? 'bg-white/20' : ''}`} onClick={() => setPart(part === p.name ? null : p.name)}>
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: p.color }} />{p.name}
              </button>
            ))}
          </div>
          {here.length > 1 && deep.length === 1 && (
            <div className="absolute bottom-14 left-1/2 flex w-[90%] -translate-x-1/2 flex-wrap justify-center gap-1">
              <span className="self-center text-xs text-white/70">At this spot:</span>
              {here.map((h) => <button key={h.tissue} className={`btn pill ${h.tissue === id ? 'on' : ''}`} title={SCENES[h.tissue].title} onClick={() => useStore.getState().set({ deep: [h.tissue] })}>{h.label}</button>)}
            </div>
          )}
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap">
            <button className="btn pill" onClick={() => useStore.getState().leaveDeep()}>← {deep.length > 1 ? 'Up one level' : 'Back to body'}</button>
            {scene.deeper && <button className="btn pill" onClick={() => useStore.getState().goDeep(scene.deeper!)}>Go deeper → {SCENES[scene.deeper].title}</button>}
          </div>
          {hover && <div className="pointer-events-none absolute bottom-32 left-1/2 -translate-x-1/2 whitespace-nowrap pill px-3 py-1">{hover}</div>}
        </>
      )}
    </Wrapper>
  );
}

function Wrapper({ wheel, children }: { wheel: (e: React.WheelEvent, distance?: number) => void; children: (setCamera: (c: THREE.Camera) => void) => React.ReactNode }) {
  const camera = useRef<THREE.Camera | null>(null);
  return (
    <div className="absolute inset-0 z-20" onWheel={(e) => wheel(e, camera.current?.position.length())}>
      {children((c) => { camera.current = c; })}
    </div>
  );
}
