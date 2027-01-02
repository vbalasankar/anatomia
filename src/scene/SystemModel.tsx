import { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { acceleratedRaycast, computeBoundsTree } from 'three-mesh-bvh';
import { isWrapping, type Structure, type SystemId } from '../data/catalog';
import { useStore, type Sex } from '../store';
import { detailFor, lookFor, material } from './materials';
import { setAxis } from './detail';
import { kindOf } from './motion';
import { registry } from './registry';

THREE.Mesh.prototype.raycast = acceleratedRaycast;
(THREE.BufferGeometry.prototype as any).computeBoundsTree = computeBoundsTree;
// outer layers travel further than inner ones, so the exploded view actually separates them
const SPREAD: Partial<Record<SystemId, number>> = { surface: 2.2, muscular: 1.4, lymphoid: 0.9, cardiovascular: 0.75, nervous: 0.75, joints: 0.3, skeletal: 0.15, attachments: 0.15 };
export const BODY_CENTER = new THREE.Vector3(0, 0.95, 0);
const noRaycast = () => {};

export default function SystemModel({ system, sex }: { system: SystemId; sex: Sex }) {
  const gltf = useGLTF(`${import.meta.env.BASE_URL}models/${sex === 'female' ? 'female/' : ''}${system}.glb`);
  const invalidate = useThree((s) => s.invalidate);
  const byId = useStore((s) => s.byId);

  const meshes = useMemo(() => {
    const list: THREE.Mesh[] = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const id = byId.has(m.name) ? m.name : m.parent!.name;
      m.userData.id = id;
      m.userData.home ??= m.position.clone();
      m.userData.box ??= new THREE.Box3().setFromObject(m); // home position, unaffected by the exploded view
      m.userData.center = (m.userData.box as THREE.Box3).getCenter(new THREE.Vector3());
      if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals(); // dropped from the shared zip to keep it small
      (m.geometry as any).computeBoundsTree();
      list.push(m);
    });
    return list;
  }, [gltf, byId]);

  useEffect(() => {
    meshes.forEach((m) => registry.set(m.userData.id, m));
    useStore.setState({}); // let camera logic see newly loaded meshes
    return () => { meshes.forEach((m) => registry.delete(m.userData.id)); };
  }, [meshes]);

  const s = useStore();
  const shown = system === 'attachments' || !!s.visible[system] || (s.motion === 'breath' && system === 'muscular');
  useEffect(() => {
    const sel = new Set(s.selected), removed = new Set(s.removed);
    for (const m of meshes) {
      const info = byId.get(m.userData.id);
      if (!info) continue;
      const isSel = sel.has(info.id);
      let vis = !removed.has(info.id);
      const kind = s.motion && !info.attachment ? kindOf(s.motion, info, m.userData.center, (m.userData.box as THREE.Box3).getSize(new THREE.Vector3()).length()) : '';
      if (info.attachment) {
        // origin/insertion patches appear only for a selected muscle
        vis = s.selected.some((id) => {
          const t = byId.get(id)!;
          return t.system === 'muscular' && t.side === info.side && sameMuscle(t.name, t.path, info.name);
        });
      } else if (s.isolate && sel.size) vis &&= isSel;
      else if (isWrapping(info)) vis &&= s.fascia || isSel;
      if (info.source === 'adapted') vis &&= s.drawn || isSel;
      let opacity = s.opacity[system] ?? 1;
      // heartbeat: everything around the heart fades so the chambers can be watched
      if (s.motion === 'heart' && kind !== 'atrium' && kind !== 'ventricle' && system === 'cardiovascular') opacity = Math.min(opacity, kind === 'vessel' ? 0.28 : 0.16);
      // translucent skin nearly vanishes on a white page
      if (s.theme === 'light' && system === 'surface' && opacity < 1) opacity = Math.min(1, opacity * 2.2);
      // "fade others": keep only a faint skeleton for orientation, so deep structures are not buried under layers of haze
      if (s.ghost && sel.size && !isSel && !info.attachment) {
        if (system === 'skeletal') opacity = Math.min(opacity, s.theme === 'light' ? 0.22 : 0.1);
        else vis = false;
      }
      if (s.motion === 'breath' && system === 'muscular' && !s.visible.muscular) vis = false;
      if (s.motion === 'breath' && /pleura/i.test(info.name)) vis = false; // it would cover the lungs
      // breathing needs the diaphragm, which sits in a layer that would hide the lungs
      if (kind === 'diaphragm' && !removed.has(info.id)) vis = true;
      // a clicked part stands out: its surroundings stay in place but turn faint
      const faded = !!s.spot && !s.cases && !s.quiz && !s.motion && sel.size > 0 && !isSel && !info.attachment;
      if (faded) opacity = Math.min(opacity, system === 'skeletal' ? 0.25 : 0.1);
      m.visible = vis;
      // clinical cases keep tissue colours: artery, vein and nerve must stay distinguishable
      // tinting the single whole-body skin mesh would recolour the entire person
      const hl = info.material === 'Skin' && info.name === 'Skin' ? 0 : isSel && !s.cases ? 2 : s.hovered === info.id ? 1 : 0;
      const seeThrough = isSel && s.attach && system === 'muscular' && hasPatches(info, byId);
      const detail = detailFor(info);
      if (detail === 'muscle' || detail === 'tendon') setAxis(m);
      m.material = material(lookFor(info), seeThrough ? 0.3 : isSel ? 1 : opacity, info.attachment ? 0 : hl, s.phong, kind, detail);
      m.raycast = vis && (isSel || faded || opacity > 0.25) && !info.attachment ? acceleratedRaycast : noRaycast;
      m.renderOrder = opacity < 0.99 ? 1 : 0;
      // exploded view: push each structure radially away from the body axis
      const c: THREE.Vector3 = m.userData.center;
      m.position.copy(m.userData.home).add(new THREE.Vector3((c.x - BODY_CENTER.x) * 1.6, (c.y - BODY_CENTER.y) * 0.45, (c.z - BODY_CENTER.z) * 2.2).multiplyScalar(s.explode * (SPREAD[system] ?? 0.7)));
    }
    invalidate();
  }, [meshes, byId, system, invalidate, s.selected, s.hovered, s.removed, s.isolate, s.ghost, s.explode, s.opacity, s.phong, s.ghost, s.fascia, s.drawn, s.attach, s.cases, s.theme, s.motion, s.visible, s.spot, s.quiz]);

  const pick = (e: ThreeEvent<MouseEvent>) => e.object.userData.id as string;
  return (
    <primitive
      object={gltf.scene}
      visible={shown}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!shown || e.delta > 4) return;
        e.stopPropagation();
        const st = useStore.getState();
        if (st.quiz && !st.quizClick) return; // clicking must not move the highlight mid-question
        if (st.quizClick) { if (st.dissect) st.remove([pick(e)]); else st.quizClick(pick(e)); return; }
        if (st.dissect) st.remove([pick(e)]);
        else {
          const additive = e.shiftKey || e.ctrlKey || e.metaKey;
          st.select(pick(e), additive);
          if (additive || st.cases || st.motion) return;
          // a small part is framed whole; on a large one the square marks the place that was clicked
          const sphere = (e.object.userData.box as THREE.Box3).getBoundingSphere(new THREE.Sphere());
          const whole = sphere.radius <= 0.12;
          const c = whole ? (e.object.userData.box as THREE.Box3).getCenter(new THREE.Vector3()).add(e.object.position).sub(e.object.userData.home) : e.point;
          const half = whole ? Math.max(sphere.radius * 0.8, 0.025) : 0.07;
          const center: [number, number, number] = [c.x, c.y, c.z];
          useStore.setState({ spot: { center, half } });
          if (st.zoomOnClick) st.run({ kind: 'fit', at: center, r: half * 2.4 });
        }
      }}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        if (!shown || e.buttons) return;
        e.stopPropagation();
        if (useStore.getState().hovered !== pick(e)) useStore.setState({ hovered: pick(e) });
      }}
      onPointerOut={() => useStore.setState({ hovered: null })}
    />
  );
}

export function hasPatches(t: Structure, byId: Map<string, Structure>) {
  for (const s of byId.values()) if (s.attachment && s.side === t.side && sameMuscle(t.name, t.path, s.name)) return true;
  return false;
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
/** Attachment patches are named after the muscle, or after the whole muscle when the mesh is one head/part of it. */
export function sameMuscle(name: string, path: string[], patch: string) {
  const p = key(patch);
  return p === key(name) || path.slice(-1).some((g) => key(g) === p);
}
