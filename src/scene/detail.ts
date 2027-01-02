// Procedural surface texture. No image textures: grain, fibres, pores and bumps are computed per pixel
// from the 3D position, so they need no UV maps. These are visual texture only, not recorded anatomy.
import * as THREE from 'three';

export type Detail = '' | 'muscle' | 'tendon' | 'bone' | 'skin' | 'organ' | 'vessel' | 'brain' | 'cell';

const NOISE = `
  float dh(vec3 p){ p=fract(p*0.3183099+vec3(0.1,0.2,0.3)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float dn(vec3 x){ vec3 i=mod(floor(x), 289.0), f=fract(x); // wrapped: large values lose precision and streak f=f*f*(3.0-2.0*f);
    return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x), mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x), f.y),
               mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x), mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x), f.y), f.z); }
  // noise that fades to its mean when it gets finer than a pixel, so distant views do not shimmer
  float fine(vec3 p){ float w = length(fwidth(p)); return mix(dn(p), 0.5, clamp(w - 0.5, 0.0, 1.0)); }`;

/** Per detail kind: colour change (writes diffuseColor) and surface height in metres (writes dHeight). */
const LOOK: Record<Exclude<Detail, ''>, string> = {
  muscle: `
    float along = dot(vD, vAxis); vec3 across = vD - vAxis * along;
    vec3 fp = across * 300.0 + vAxis * along * 9.0;
    float f1 = fine(fp), f2 = fine(fp * 2.6 + 7.0), patchy = dn(vD * 38.0);
    float ridge = f1 * 0.65 + f2 * 0.35;
    diffuseColor.rgb *= 0.68 + 0.6 * ridge;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.45, 0.38), smoothstep(0.68, 0.9, f2) * 0.35); // connective tissue between bundles
    diffuseColor.rgb *= 0.9 + 0.2 * patchy;
    dHeight = ridge * 0.0007;`,
  tendon: `
    float along = dot(vD, vAxis); vec3 across = vD - vAxis * along;
    float f = fine(across * 900.0 + vAxis * along * 30.0);
    diffuseColor.rgb *= 0.86 + 0.28 * f;
    dHeight = f * 0.0005;`,
  bone: `
    float big = dn(vD * 28.0), grain = fine(vD * 420.0), pore = smoothstep(0.8, 0.93, fine(vD * 600.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.40, 0.22), smoothstep(0.45, 0.85, big) * 0.3);
    diffuseColor.rgb *= 0.88 + 0.22 * grain - 0.18 * pore;
    dHeight = grain * 0.0004 - pore * 0.0003;`,
  skin: `
    float tone = dn(vD * 22.0), fineT = fine(vD * 260.0), pore = smoothstep(0.76, 0.94, fine(vD * 520.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 0.86, 0.84), smoothstep(0.4, 0.8, tone));
    diffuseColor.rgb *= 0.93 + 0.12 * fineT - 0.05 * pore;
    dHeight = fineT * 0.00025 - pore * 0.00012;`,
  organ: `
    float big = dn(vD * 34.0), lob = fine(vD * 190.0), grain = fine(vD * 620.0);
    float vein = 1.0 - smoothstep(0.0, 0.07, abs(dn(vD * 75.0 + dn(vD * 40.0) * 2.0) - 0.5));
    diffuseColor.rgb *= 0.8 + 0.22 * big + 0.16 * lob + 0.08 * grain;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.28, 0.03, 0.05), vein * 0.3);
    dHeight = lob * 0.0007 + grain * 0.00025 + vein * 0.0003;`,
  vessel: `
    float big = dn(vD * 90.0), grain = fine(vD * 700.0);
    diffuseColor.rgb *= 0.84 + 0.24 * big + 0.08 * grain;
    dHeight = grain * 0.00025;`,
  brain: `
    float big = dn(vD * 60.0), grain = fine(vD * 520.0);
    float vein = 1.0 - smoothstep(0.0, 0.05, abs(dn(vD * 110.0 + dn(vD * 45.0) * 2.5) - 0.5));
    diffuseColor.rgb *= 0.88 + 0.2 * big + 0.08 * grain;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.08, 0.07), vein * 0.42);
    dHeight = grain * 0.00035 + vein * 0.0003;`,
  // tissue views use scene units (about 1 = one cell), not metres
  cell: `
    float big = dn(vD * 1.6), grain = fine(vD * 7.0), dots = smoothstep(0.62, 0.92, fine(vD * 11.0));
    diffuseColor.rgb *= 0.82 + 0.22 * big + 0.2 * grain - 0.07 * dots;
    dHeight = grain * 0.035 + dots * 0.012;`,
};

/** Add the texture to a standard / physical / phong material's shader. `local` uses object space (tissue views). */
export function surface(shader: THREE.WebGLProgramParametersWithUniforms, detail: Detail, local = false) {
  if (!detail) return;
  const axis = detail === 'muscle' || detail === 'tendon';
  const pos = local
    ? `vec4 dp = vec4(position, 1.0);
       #ifdef USE_INSTANCING
       dp = instanceMatrix * dp;
       #endif
       vD = dp.xyz;`
    : 'vD = (modelMatrix * vec4(position, 1.0)).xyz;';
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vD;${axis ? '\nattribute vec3 aAxis;\nvarying vec3 vAxis;' : ''}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${pos}${axis ? '\nvAxis = aAxis;' : ''}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vD;\n${axis ? 'varying vec3 vAxis;\n' : ''}float dHeight = 0.0;\n${NOISE}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n{${LOOK[detail]}\n}`)
    // bump mapping from screen-space derivatives of the height (Mikkelsen 2010)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        vec3 grad = sign(det) * (dFdx(dHeight) * r1 + dFdy(dHeight) * r2);
        normal = normalize(abs(det) * normal - grad);
      }`);
}

/** Store each mesh's long axis on its vertices, so fibres can run along it. */
export function setAxis(mesh: THREE.Mesh) {
  const g = mesh.geometry, p = g.attributes.position;
  if (g.attributes.aAxis) return;
  mesh.updateWorldMatrix(true, false);
  const v = new THREE.Vector3(), mean = new THREE.Vector3(), step = Math.max(1, Math.floor(p.count / 1500)), pts: THREE.Vector3[] = [];
  for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); pts.push(v.clone()); mean.add(v); }
  mean.divideScalar(pts.length);
  // principal direction of the point cloud, by power iteration on its covariance
  const axis = new THREE.Vector3(0.3, 1, 0.2).normalize(), next = new THREE.Vector3();
  for (let k = 0; k < 16; k++) {
    next.set(0, 0, 0);
    for (const q of pts) { v.subVectors(q, mean); next.addScaledVector(v, v.dot(axis)); }
    if (next.lengthSq() < 1e-20) break;
    axis.copy(next).normalize();
  }
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) a.set([axis.x, axis.y, axis.z], i * 3);
  g.setAttribute('aAxis', new THREE.BufferAttribute(a, 3));
}
