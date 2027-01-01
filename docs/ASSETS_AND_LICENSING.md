# Asset evaluation and licensing

| Source | Segmentation / labels | Licence | Decision |
|---|---|---|---|
| Z-Anatomy (`Z-Anatomy/Models-of-human-anatomy`, Startup.blend) | Thousands of named meshes, hierarchy, origin/insertion patches, TA2 table, text entries | CC BY-SA 4.0 (repo README) | **Used** |
| BodyParts3D (DBCLS) | FMA-named OBJ parts | Current archive: CC BY 4.0; Z-Anatomy credits the earlier CC BY-SA 2.1 JP release | Used indirectly (Z-Anatomy derives from it) |
| HuBMAP Human Reference Atlas, female united GLB v1.10, via github.com/slorksmo/Human-Atlas (Visible Human Female) | Named organ meshes | CC BY 4.0 | **Used** (female body; placenta excluded) |
| Open3DModel (anatomytool.org) | Curated derivative of Z-Anatomy, partial body | CC BY-SA | Worth comparing for limb accuracy; not used |

## Obligations
- **Attribution** (keep the on-screen credit): "BodyParts3D, The Database Center for Life Science, CC BY-SA 2.1 Japan"; "Z-Anatomy, The libre 3D atlas of anatomy, CC BY-SA 4.0"; definitions: Wikipedia, CC BY-SA 3.0.
- **Female body:** credit "HuBMAP Human Reference Atlas, Visible Human Female, CC BY 4.0". Meshes were simplified, moved and recompressed.
- **ShareAlike:** the converted GLB and JSON files in `public/` are derivative works and must be distributed under CC BY-SA 4.0.
- **Non-commercial parts:** Z-Anatomy's attribution list includes a kidney model (Lissie Cowley, CC BY-NC 4.0) and an inner-ear model (University of Dundee, CC BY-NC-SA 4.0) as "used as reference/included and adapted".
  It does not say which meshes. Treat this build as **non-commercial** until the kidneys and inner ear are replaced or their origin is confirmed.
- Also credited upstream: Brainder / white matter (University of Washington); cranial nerves and foramina (University of Dundee, CC BY 4.0).
- `License.txt` in the Z-Anatomy repo points to an external licence document. Read it before any public or commercial release; it was not reviewed here.

## Rebuilding the assets
```bash
pip install bpy                      # Blender as a Python module
# clone Z-Anatomy/Models-of-human-anatomy, unzip Z-Anatomy.zip
for s in surface skeletal joints muscular cardiovascular nervous lymphoid visceral attachments; do
  python3 tools/export_zanatomy.py Z-Anatomy/Startup.blend TA2.csv export $s   # one process per system: avoids running out of RAM
done
node tools/optimize.mjs export/raw public/models
python3 tools/build_data.py export/data public/data
```

Female body:
```bash
# clone github.com/slorksmo/Human-Atlas (CC BY 4.0; see its public/ATTRIBUTION.md)
python3 tools/female_notes.py
node tools/convert_atlas.mjs Human-Atlas/public/models TA2.csv
node tools/audit.mjs   # mesh, side and description check
```
Run `python3 tools/fix_male.py` after `build_data.py` and before the converter.
Credits for the female body: HuBMAP Human Reference Atlas 3D Reference Organ Set for Female v1.10 (Browne and Schlehlein, CC BY 4.0); Andreassen et al., Scientific Data 10, 34 (2023), CC BY 4.0.

## Female CT skeleton
Alavi, S. H., & Asseln, M. (2026). visible-human-3d-models. CC BY 4.0. Obtained via github.com/BoneHub/Educational-Atlas. Changes made: repositioned to the standing body by rigid movements, right forearm and hand replaced by a mirror image of the left, meshes simplified.

## Female structures adapted from the male model
Z-Anatomy geometry (CC BY-SA 4.0), moved and scaled bone by bone onto the female skeleton by tools/adapt_male.py. Changes must be shared under the same licence. Not female anatomy.

## Fitting the female structures inside her skin
Her skin, skeleton and leg muscles come from different people, so `tools/fit_to_skin.py` alters shapes to make them agree:
her scanned hand bones did not match her skin's finger positions, so both hands (bones and soft tissue) are now the male hand (CC BY-SA 4.0) shaped to her wrists and fingertips by `tools/pose_hands.py` and `tools/adapt_male.py`, feet are turned, shifted and slightly shrunk, and remaining vertices outside the skin are moved just under it. Positions and sizes in those regions are therefore not accurate anatomy.

The Andreassen et al. leg muscles are no longer used: all female muscles, and both feet (bones included), are adapted from the male model (CC BY-SA 4.0).
