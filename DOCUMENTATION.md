# ANATOMIA: detailed documentation

## 1. What it is
A static web app for studying human anatomy in 3D, also built as a Computer Graphics academic project. No server, database or login. **Educational supplement only: it gives no diagnosis and must not be used for measurement or clinical decisions.**

| | Male | Female |
|---|---|---|
| Meshes | 3,874 (3,169 structures plus attachment patches) | 3,494 |
| Stored triangles, all systems | about 3.13 million | about 3.66 million |
| Main source | Z-Anatomy / BodyParts3D | HuBMAP, Visible Human Female CT, and adapted male structures |

Not everything is drawn at once. Muscular and skeletal load first; other systems load when first shown.

## 2. Technology
| Part | Choice |
|---|---|
| UI | React 18, TypeScript, Tailwind CSS 4 |
| 3D | Three.js 0.170 through React Three Fiber and Drei |
| Effects | postprocessing, N8AO |
| Picking | three-mesh-bvh |
| State | Zustand |
| Build and test | Vite 6, Vitest |
| Model format | glTF binary (`.glb`) with meshopt compression |

## 3. Code layout
| Path | Contents |
|---|---|
| `src/scene/Viewer.tsx` | Canvas, lights, cameras, camera controls, post-processing |
| `src/scene/SystemModel.tsx` | Model loading, visibility, fading, highlighting, picking, exploded view |
| `src/scene/materials.ts` | Tissue colours, PBR and Phong materials, noise shader |
| `src/scene/motion.ts`, `Animator.tsx` | Motion shaders and their per-frame driver |
| `src/scene/Spot.tsx` | Selection square |
| `src/ui/` | Panels: layers, details, about card, reader, quiz, clinical cases |
| `src/store.ts` | Application state |
| `src/data/` | Structure catalogue and position comparison |
| `src/quiz/`, `src/cases/` | Quiz engine, clinical case data, tests |
| `public/models`, `public/data` | Meshes and structure records |
| `tools/` | Offline data pipeline (not needed to run the app) |
| `docs/` | Architecture, licensing, course concept map |

## 4. Rendering pipeline
1. **Load.** A system's `.glb` is fetched and decoded. Each structure stays a separate mesh so it can be picked, hidden and faded on its own. Missing normals are computed, and a BVH is built per geometry.
2. **State.** Each mesh gets its visibility, opacity, highlight and offset from the store (layers, selection, isolate, fade, exploded view).
3. **Draw on demand.** The canvas uses `frameloop="demand"`: a frame is drawn only when something changes, or continuously while a motion plays. This saves battery when idle.
4. **Vertex stage.** Model, view and projection transforms, plus displacement while a motion plays.
5. **Fragment stage.** PBR (or Blinn-Phong) lighting with two directional lights; PBR materials also use the environment map. Noise varies the colour.
6. **Post-processing.** Ambient occlusion (perspective view only), ACES tone mapping, SMAA.

Pixel ratio is capped at 1.75 to limit GPU load on high-density screens.

### 4.1 Lighting model
The default material is `MeshPhysicalMaterial` with metalness 0 and a roughness set per tissue, plus a clearcoat layer for a wet surface look. The environment map is generated in the browser from a procedural room and prefiltered with PMREM, so no image file is downloaded. The Phong button swaps to `MeshPhongMaterial` (shininess derived from roughness). It does not use the environment map, so part of the visible difference comes from lighting, not only the reflection formula.

### 4.2 Noise shader
Injected into the standard material with `onBeforeCompile`. It hashes integer lattice points, interpolates eight of them with a smoothstep curve, and combines two frequencies:

    colour *= 0.86 + 0.18 * noise(p * 90) + 0.10 * noise(p * 320)

`p` is the world position, so no UV coordinates are needed. It is decoration, not tissue detail.

### 4.3 Transparency
Faded meshes are alpha-blended, stop writing depth below 0.5 opacity, and use a later render order. They are not sorted per pixel, so overlapping translucent parts can look slightly wrong.

### 4.4 Motion
| Motion | Method | Timing |
|---|---|---|
| Heartbeat | Atria, then ventricles, shrink about the heart centre; vessels swell along their normals with a delay that grows with distance | 1 s cycle |
| Breathing | Lungs and ribs scale and shift; diaphragm moves down | 4 s cycle |
| Nerve signals | Glow and slight thickening travel outward from the head | looping |

Centres come from the bounding boxes of named structures. The motions are illustrations, not simulations or measurements. Real nerves carry signals in both directions.

### 4.5 Picking and focus
A ray is cast from the camera through the pointer. The BVH rejects most triangles early. On click, a structure with a bounding-sphere radius of 0.12 scene units or less is framed whole; a larger one is zoomed at the clicked point. A square marks the place, other structures fade, and a card shows the name and first section of its article.

## 5. Features and controls
| Action | Control |
|---|---|
| Rotate / pan / zoom | Drag / right-drag / mouse wheel |
| Select / add to selection | Click / Shift or Ctrl + click |
| Focus / clear | `F` / `Esc` |
| Layers and opacity | Layers panel |
| Details, isolate, fade others, hide | Details panel |
| Full article | "Read full article" |
| Body, theme, orthographic, Phong, ambient occlusion | Header |
| Motion | Motion buttons |
| Quiz and flashcards | Quiz panel |
| Clinical cases | "Clinical cases" (switches to the male body) |

**Quizzes:** name it, find it, flashcards and timed exam. Questions are shuffled with Fisher-Yates; review timing follows a Leitner system (1 minute, then 1, 3, 7, 16 and 35 days). Wrong options come from the same anatomical group first. Progress is stored in the browser only.

**Clinical cases:** 72 cases. They are written from online sources (mostly StatPearls search excerpts) and have **not been reviewed by a clinician**. They include no imaging.

## 6. Data pipeline
**Male:** `export_zanatomy.py` (Blender export) → `optimize.mjs` (weld, simplify, compress) → `build_data.py` (names, hierarchy, descriptions).

**Female:**
1. `register_skeleton.py`: rigidly registers CT bones to the standing body.
2. `dump_male.mjs` → `adapt_male.py`: fits male structures she lacks onto her skeleton (ICP per bone pair, then distance-weighted blending).
3. `pose_hands.py`: poses the hands.
4. `fit_to_skin.py`: voxelises the skin at 2 mm, fits each foot inside it by least squares, and moves stray vertices inwards.
5. `convert_atlas.mjs`: simplifies, recomputes normals, compresses, writes records.

Simplification keeps 20% of muscle triangles, 30% of nerve, 50% of vessel and bone, 45% of joint and 70% of other male meshes, within an error bound. Female meshes are simplified to a triangle budget per system.

## 7. Testing
`npm test` runs 83 tests: quiz logic, position comparison and clinical case data integrity. `npm run build` type-checks and builds.

**Not tested:** real-GPU frame rate (only headless Chrome on Linux with software rendering), Windows and macOS, and the hosting options. There are no automated tests of the rendered image.

## 8. Known limits
- **Female body is partly not female anatomy.** Skin, organs, spine, sternum, pelvis and leg bones are from HuBMAP; skull, ribs, shoulder girdle and arm bones are from female CT. Muscles, feet, ligaments, most vessels and nerves, lymph nodes, teeth and cartilages are **adapted from the male model**. Both hands are the male hand reshaped, and the right forearm is a mirrored left one. These are marked `adapted` in `structures-female.json`; the app shows no note about it.
- CT bones were repositioned from a lying scan, so joint contact is approximate.
- Meshes are simplified. Do not measure from them.
- Some female structures have no text or only their parent's. Uterus, ovary, uterine tube, breast and uterine ligament summaries are AI-written from StatPearls pages and not expert-reviewed.
- Descriptions are an old Wikipedia snapshot; some are wrong or belong to the parent group.
- Position comparisons come from bounding boxes, not from textbook relations.
- Radiology is not implemented. There is no authored superficial-to-deep dissection order.
- Quiz questions cover every named structure, so some are obscure.

## 9. Sources and licences
| Data | Licence |
|---|---|
| Z-Anatomy / BodyParts3D | CC BY-SA 4.0 |
| HuBMAP female reference organs v1.10 | CC BY 4.0 |
| Visible Human Female CT skeleton (Alavi and Asseln, BoneHub) | CC BY 4.0 |

Keep the attributions if you share or host the app. Details: `docs/ASSETS_AND_LICENSING.md`.
