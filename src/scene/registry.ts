import type * as THREE from 'three';
/** id -> loaded mesh, so camera code can frame structures without walking the scene graph. */
export const registry = new Map<string, THREE.Mesh>();
