# Architecture

Static single-page app, no backend. A backend only becomes useful for cross-device progress sync (phase 8); start with localStorage/IndexedDB.

```
Startup.blend --export_zanatomy.py--> per-system GLB + JSON --optimize.mjs--> public/models (meshopt)
                                                          --build_data.py--> public/data
src/store.ts          single source of UI state (zustand)
src/scene/Viewer      canvas, lighting, camera rig, post-processing, lazy system loading
src/scene/SystemModel one GLB: BVH build, visibility/material resolution, picking
src/scene/materials   tissue looks, shared material cache, noise shader
src/quiz/engine       pure quiz, scheduling and stats logic (tested)
src/data/relations    anatomical direction words from mesh bounds (tested)
src/ui                layer panel, search, details panel
src/data/catalog      types and section parsing
```

- One mesh per structure keeps picking and hiding trivial; the cost is draw calls. Next optimisation: `BatchedMesh` per system.
- `frameloop="demand"`: the GPU idles when nothing changes.
- Not done from the brief: KTX2 (there are no textures), LOD levels.

## Plan for the remaining phases
- **Radiology:** needs a real, licensed volume whose licence allows redistribution (candidates to verify: Visible Human Project, TotalSegmentator dataset).
  It is a different body from this mesh model, so 3D-to-slice linking needs per-structure segmentation labels and will be approximate. Decide the dataset first.
- **Relationships and cases:** hand-authored JSON keyed by structure name, every statement carrying a textbook citation, reviewed by someone who knows anatomy.
- **Clinical MCQs:** need authored, reviewed content; identification quizzes are already built.
