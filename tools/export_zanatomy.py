#!/usr/bin/env python3
"""Z-Anatomy Startup.blend -> one GLB per body system + data/{structures,definitions}.json
Usage: python3 export_zanatomy.py Startup.blend TA2.csv OUT_DIR      (needs: pip install bpy)
"""
import bpy, sys, re, csv, json, os
blend, ta2_path, out, ONLY = sys.argv[-4:]
os.makedirs(f"{out}/raw", exist_ok=True); os.makedirs(f"{out}/data", exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=blend, load_ui=False, use_scripts=False)

COLL = {"1: Skeletal system":"skeletal","2: Muscular insertions":"attachments","3: Joints":"joints",
        "4: Muscular system":"muscular","5: Cardiovascular system":"cardiovascular","6: Lymphoid organs":"lymphoid",
        "7: Nervous system & Sense organs":"nervous","8: Visceral systems":"visceral","9: Regions of human body":"surface"}
VISCERAL = [("Digestive","digestive"),("Respiratory","respiratory"),("Thoracic cavity","respiratory"),
            ("Urinary","urinary"),("Genital","reproductive"),("Endocrine","endocrine"),("Abdominopelvic","digestive")]

def norm(s): return re.sub(r"[^a-z0-9]+"," ",s.lower()).strip()
def clean(n):  # "Femur.l" -> ("Femur","l")
    n = re.sub(r"\.\d{3}$","",n)
    m = re.match(r"^(.*?)\.([oe]\d*)?([lr])?$", n)
    if m and (m.group(2) or m.group(3)): return m.group(1), m.group(3) or "", (m.group(2) or "")[:1]
    n = re.sub(r"\.(g|j|i|t|s|st)$","",n)
    return n, "", ""

ta2 = {}
for row in csv.reader(open(ta2_path, encoding="utf-8-sig")):
    p = row[0].split(";") if len(row)==1 else ";".join(row).split(";")
    if len(p)>2 and p[0].isdigit(): ta2[norm(p[1])] = (int(p[0]), p[2])
texts = {norm(t.name.strip("()")): t.as_string().strip() for t in bpy.data.texts}

# collect first, then link into one fresh visible collection (toggling the original layer collections crashes bpy)
picked=[]; seen=set()
for cname,sysname in [(c,v) for c,v in COLL.items() if v==ONLY]:
    for o in list(bpy.data.collections[cname].all_objects):
        if o is None or o.type not in ("MESH","CURVE") or o.name in seen: continue
        if re.search(r"\.(j|i|g|t|s|st)$", o.name): continue
        seen.add(o.name); picked.append((o,sysname))
for lc in bpy.context.view_layer.layer_collection.children: lc.exclude=True
tmp=bpy.data.collections.new("_eval"); bpy.context.scene.collection.children.link(tmp)
for o,_ in picked: tmp.objects.link(o); o.hide_viewport=False
for o,s in picked:
    for m in o.modifiers:
        if s=="attachments" and m.type in ("SUBSURF","SOLIDIFY"): m.show_viewport=False
        if m.type=="SUBSURF": m.levels=min(m.levels,1)
        if m.type=="SOLIDIFY" and s=="surface": m.show_viewport=False

for c in bpy.data.curves:
    c.resolution_u=min(c.resolution_u,4); c.render_resolution_u=0; c.bevel_resolution=min(c.bevel_resolution,1)
dg = bpy.context.evaluated_depsgraph_get()
records={}; built={}; used_text={}
for o,sysname in picked:
    ev=o.evaluated_get(dg)
    try: me=bpy.data.meshes.new_from_object(ev, depsgraph=dg)
    except RuntimeError: continue
    if not me or len(me.polygons)==0: continue
    mw=ev.matrix_world.copy(); me.transform(mw)
    if mw.determinant()<0: me.flip_normals()
    parents=[]; p=o.parent
    while p: parents.append(clean(p.name)[0]); p=p.parent
    parents=parents[::-1]
    if sysname=="visceral":
        key=" ".join(parents)
        sysname=next((v for k,v in VISCERAL if k in key),"digestive")
    name,side,att = clean(o.name)
    mat = next((m.name for m in me.materials if m), "")
    sid=f"{ONLY[:3]}{len(records):04d}"
    for u in list(me.uv_layers): me.uv_layers.remove(u)
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    me.materials.clear()
    n=bpy.data.objects.new(sid, me); built.setdefault(sysname,[]).append(n)
    key=norm(name.strip("()"))
    rec={"id":sid,"name":(name[1:-1] if name.startswith("(") and name.endswith(")") else name),"side":side,"system":sysname,"material":mat,"path":parents}
    if att: rec["attachment"]="origin" if att=="o" else "insertion"
    if key in ta2: rec["ta2"],rec["latin"]=ta2[key]
    for cand in [key]+[norm(x) for x in parents[::-1]]:
        if cand in texts:
            used_text[cand]=texts[cand]; rec["def"]=cand
            if cand!=key: rec["defInherited"]=True
            break
        if att: break
    records[sid]=rec

manifest=[]
for sysname,objs in built.items():
    col=bpy.data.collections.new("x_"+sysname); bpy.context.scene.collection.children.link(col)
    for n in objs: col.objects.link(n)
    bpy.ops.object.select_all(action="DESELECT")
    for n in objs: n.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f"{out}/raw/{sysname}.glb", export_format="GLB", use_selection=True,
        export_materials="NONE", export_yup=True, export_animations=False, export_texcoords=False, export_apply=False)
    manifest.append((sysname,len(objs)))
json.dump(list(records.values()), open(f"{out}/data/{ONLY}.structures.json","w"), separators=(",",":"))
json.dump(used_text, open(f"{out}/data/{ONLY}.definitions.json","w"), separators=(",",":"))
print("EXPORTED",manifest)
print("latin",sum('latin' in r for r in records.values()),"def",sum('def' in r for r in records.values()),"of",len(records))
