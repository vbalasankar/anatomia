# Computer graphics concepts and where they live

| Concept | Where |
|---|---|
| Geometric modelling / mesh processing | `tools/export_zanatomy.py` (curve bevel to mesh, subdivision, mirroring), `tools/optimize.mjs` (welding, quadric-error simplification, quantisation) |
| Mesh rendering, real-time rendering | `scene/Viewer.tsx` (WebGL2 via Three.js, render on demand) |
| Scene graph | Canvas > system group (glTF scene) > one mesh per structure |
| Model transformations | Exploded view and dequantisation transforms, `scene/SystemModel.tsx` |
| View transformations, camera manipulation | `Rig` in `Viewer.tsx` (orbit, pan, dolly, preset views, fit to sphere) |
| Perspective and orthographic projection | `Rig` in `Viewer.tsx`, header toggle |
| Lighting | Two directional lights plus prefiltered image-based lighting (`Studio`) |
| Phong shading vs PBR | `scene/materials.ts`, header "Phong" toggle for side-by-side comparison |
| Custom GLSL | Object-space value noise injected with `onBeforeCompile`, `materials.ts` |
| Texture mapping | **Not implemented.** The source meshes have no textures; colour is procedural. Needed if your course requires it |
| Transparency, depth buffering | Opacity sliders; `depthWrite` and `renderOrder` handling; `polygonOffset` for attachment patches |
| Ambient occlusion, tone mapping, anti-aliasing | N8AO, ACES filmic, SMAA (`Effects`). Soft shadow maps are not implemented |
| Raycasting and picking | BVH-accelerated raycast (`three-mesh-bvh`), `SystemModel.tsx` |
