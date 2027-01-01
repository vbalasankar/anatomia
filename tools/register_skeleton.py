"""Places the Visible Human Female CT skeleton (github.com/BoneHub/Educational-Atlas, CC BY 4.0 dataset by Alavi and Asseln)
onto the standing HuBMAP body. Adds only the bones HuBMAP lacks. Every move is rigid: no bone changes shape.
Usage: python3 -I tools/register_skeleton.py ATLAS_REPO/webpage/Mesh/02_Female HUMAN_ATLAS/public/models OUT_DIR"""
import sys, os, glob, json, struct
import numpy as np
SRC, HA, OUT = sys.argv[1:]
A = json.load(open(f"{HA}/atlas-female.json"))
chunks = [open(f"{HA}/{c['url'].split('/')[-1]}", "rb").read() for c in A["chunks"]]
def hra(name):
    p = next(p for p in A["parts"] if p["name"].lower() == name.lower())
    return np.frombuffer(chunks[p["chunk"]], np.float32, p["vertexCount"] * 3, p["positions"]).reshape(-1, 3).astype(float)
SKIN = hra("Skin")

def stl(path):
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 80)[0]
    if 84 + n * 50 == len(b):
        v = np.frombuffer(b, np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("x", "<u2")]), n, 84)["v"].reshape(-1, 3).astype(float)
    else:
        v = np.array([[float(x) for x in l.split()[1:4]] for l in b.decode("latin1").splitlines() if l.strip().startswith("vertex")])
    u, inv = np.unique(v.round(3), axis=0, return_inverse=True)  # weld the triangle soup
    # CT axes (mm, z up, y towards the back) -> app axes (m, y up, z towards the front, left = +x)
    return np.c_[(u[:, 0] - 238) / 1000, u[:, 2] / 1000, -(u[:, 1] - 270) / 1000], inv.reshape(-1, 3)

bones = {os.path.basename(f)[:-4]: stl(f) for f in glob.glob(f"{SRC}/*/*.stl")}
V = {k: v for k, (v, _) in bones.items()}
# Her right forearm and hand run out of the CT field of view (right ulna 148 mm against 231 mm on the left),
# so they are replaced by a mirror image of her own left side, joined at the right elbow.
MIRRORED = set()
def mirror_right_forearm():
    end = lambda v: v[v[:, 1] <= np.quantile(v[:, 1], 0.06)].mean(0)
    shift = end(V["HUMERUS_RIGHT"]) - end(V["HUMERUS_LEFT"] * [-1, 1, 1])
    for k in [k for k in V if k.endswith("_LEFT") and any(w in k for w in ("RADIUS", "ULNA", "METACARPAL", "PHALANGE_HAND", "CAPITATE", "HAMATE", "LUNATE", "PISIFORM", "SCAPHOID", "TRAPEZ", "TRIQUETRUM"))]:
        other = k[:-4] + "RIGHT"
        V[other] = V[k] * [-1, 1, 1] + shift
        bones[other] = (V[other], bones[k][1][:, ::-1])  # flip winding so normals still face outwards
        MIRRORED.add(other)
box = lambda v: (v.min(0) + v.max(0)) / 2
mirror_right_forearm()
SPINE = {f"VERTEBRA_{a}{i}": f"{w} vertebra {i}" for a, w, n in (("C", "Cervical", 7), ("T", "Thoracic", 12), ("L", "Lumbar", 6)) for i in range(1, n + 1)}
SHARED = dict(SPINE, SACRUM="Sacrum", FEMUR_LEFT="Femur (left)", FEMUR_RIGHT="Femur (right)", TIBIA_LEFT="Tibia (left)", TIBIA_RIGHT="Tibia (right)")

def kabsch(a, b):
    ca, cb = a.mean(0), b.mean(0)
    u, _, vt = np.linalg.svd((a - ca).T @ (b - cb))
    r = u @ np.diag([1, 1, np.sign(np.linalg.det(u @ vt))]) @ vt
    return r, cb - ca @ r
keys = [k for k in SHARED if k in V]
R, t = kabsch(np.array([box(V[k]) for k in keys]), np.array([box(hra(SHARED[k])) for k in keys]))
for k in V: V[k] = V[k] @ R + t
res = {k: box(hra(SHARED[k])) - box(V[k]) for k in keys}
for k in keys:
    if np.linalg.norm(res[k]) > 0.02: print("  residual", k, (res[k] * 1000).round())
print("global fit residual (mm): mean %.0f, max %.0f" % (np.mean([np.linalg.norm(r) for r in res.values()]) * 1000, max(np.linalg.norm(r) for r in res.values()) * 1000))

def rot(a, b):
    """Smallest rotation taking direction a to direction b (row-vector convention)."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    x, c = np.cross(a, b), a @ b
    K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])
    return (np.eye(3) + K + K @ K / (1 + c)).T
def about(axis, ang):
    a = axis / np.linalg.norm(axis)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return (np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K).T
turn = lambda names, r, pivot: [V.__setitem__(n, (V[n] - pivot) @ r + pivot) for n in names]
move = lambda names, d: [V.__setitem__(n, V[n] + d) for n in names]
top = lambda v, f=0.06: v[v[:, 1] >= np.quantile(v[:, 1], 1 - f)].mean(0)
bottom = lambda v, f=0.06: v[v[:, 1] <= np.quantile(v[:, 1], f)].mean(0)

# ribs ride on their own vertebra; skull on the upper neck
for i in range(1, 13):
    for side in ("LEFT", "RIGHT"): move([f"RIB_{i}_{side}"], res[f"VERTEBRA_T{i}"])
move(["SKULL_CRANIAL_MAXILLA", "SKULL_MANDIBLE"], (res["VERTEBRA_C1"] + res["VERTEBRA_C2"]) / 2)

# The donor was scanned with her mouth open: turn the mandible about its two condyles until the front teeth meet.
def close_jaw():
    m, c = V["SKULL_MANDIBLE"], V["SKULL_CRANIAL_MAXILLA"]
    mid = box(c)[0]
    back = m[m[:, 2] < np.median(m[:, 2])]
    pivot = back[back[:, 1] >= np.quantile(back[:, 1], 0.97)].mean(0); pivot[0] = mid
    front = lambda v, d: v[(np.abs(v[:, 0] - mid) < 0.008) & (v[:, 2] > v[:, 2].max() - d)]
    lower = front(m, 0.025); lower = lower[np.argmax(lower[:, 1])]
    upper = front(c, 0.035); upper = upper[np.argmin(upper[:, 1])]
    X = np.array([1.0, 0, 0])
    ang = min(np.radians(np.arange(-35, 35.5, 0.5)), key=lambda a: abs(((lower - pivot) @ about(X, a) + pivot - upper)[1] - 0.008))  # lower teeth overlap the upper by 8 mm
    turn(["SKULL_MANDIBLE"], about(X, ang), pivot)
    print("jaw closed by %.1f deg, front teeth offset %.1f mm" % (np.degrees(abs(ang)), 1000 * np.linalg.norm((lower - pivot) @ about(X, ang) + pivot - upper)))
close_jaw()

for side, s in (("LEFT", 1), ("RIGHT", -1)):
    hand = [k for k in V if k.endswith(side) and any(w in k for w in ("METACARPAL", "PHALANGE_HAND", "CAPITATE", "HAMATE", "LUNATE", "PISIFORM", "SCAPHOID", "TRAPEZ", "TRIQUETRUM"))]
    hum, rad, uln = f"HUMERUS_{side}", f"RADIUS_{side}", f"ULNA_{side}"
    fore = [rad, uln] + hand
    move([f"CLAVICLE_{side}", f"SCAPULA_{side}", hum] + fore, res["VERTEBRA_T2"])
    # the cadaver's shoulders were hunched up: without this the shoulder stands 25 mm proud of this body's skin
    move([f"CLAVICLE_{side}", f"SCAPULA_{side}", hum] + fore, np.array([0, -0.026, 0]))
    # ---- swing the hanging arm out to where this body's skin arm is
    S = top(V[hum])
    skin = SKIN[SKIN[:, 0] * s > 0.15]
    tip = skin[np.argmax(skin[:, 0] * s)]
    u = (tip - S) / np.linalg.norm(tip - S)
    along = (SKIN - S) @ u
    near = np.linalg.norm(SKIN - S - np.outer(along, u), axis=1) < 0.075
    def centre(d):
        m = near & (np.abs(along - d) < 0.012)
        return (SKIN[m].min(0) + SKIN[m].max(0)) / 2
    Lh = np.linalg.norm(bottom(V[hum]) - S)
    turn([hum] + fore, rot(bottom(V[hum]) - S, centre(Lh) - S), S)
    E = bottom(V[hum])
    wrist = lambda: (bottom(V[rad]) + bottom(V[uln])) / 2
    Lf = np.linalg.norm(wrist() - E)
    turn(fore, rot(wrist() - E, centre(np.linalg.norm(E - S) + Lf) - E), E)
    # ---- undo pronation: radius and hand turn about the radius-head to distal-ulna axis, as they do in life
    axis = wrist() - E; axis /= np.linalg.norm(axis)
    perp = lambda v: v - (v @ axis) * axis
    head = top(V[rad])
    level = V[uln][np.argsort(np.abs((V[uln] - head) @ axis))[:60]].mean(0)
    want = perp(head - level); want /= np.linalg.norm(want)
    pivot, pron = top(V[rad]), bottom(V[uln]) - top(V[rad])
    def score(a):
        r = about(pron, a)
        d = perp(((bottom(V[rad]) - pivot) @ r + pivot) - bottom(V[uln]))
        return d @ want / np.linalg.norm(d)
    ang = max(np.radians(np.arange(-180, 180, 2)), key=score)
    turn([rad] + hand, about(pron, ang), pivot)
    # ---- roll forearm and hand so the radius (thumb side) is lateral and the palm faces forwards
    d = perp(bottom(V[rad]) - bottom(V[uln])); lateral = perp(np.array([s, 0.0, 0.0]))
    roll = np.arctan2(np.cross(d, lateral) @ axis, d @ lateral)
    turn(fore, about(axis, roll), E)
    # re-centre the forearm in the skin after the rolls
    turn(fore, rot(wrist() - E, centre(np.linalg.norm(E - S) + Lf) - E), E)
    # ---- point the hand at this body's hand
    W = wrist()
    fingers = V[f"PHALANGE_HAND_3_{side}"]
    far = fingers[np.argmax(np.linalg.norm(fingers - W, axis=1))]
    turn(hand, rot(far - W, tip - W), W)
    thumb, little = box(V[f"METACARPAL_1_{side}"]), box(V[f"METACARPAL_5_{side}"])
    turned = lambda a: (thumb - little) @ about(tip - W, a)
    hroll = max(np.radians(np.arange(-180, 180, 2)), key=lambda a: turned(a)[0] * s)
    turn(hand, about(tip - W, hroll), W)
    print(side, "pronation %.0f deg, roll %.0f deg, hand roll %.0f deg" % tuple(np.degrees([ang, roll, hroll])))
    # ---- feet: follow the shin, then point along this body's foot
    foot = [k for k in V if k.endswith(side) and any(w in k for w in ("CALCANEUS", "CUBOID", "CUNEIFORM", "METATARSAL", "PHALANGE_FOOT", "NAVICULAR", "TALUS"))]
    ankle_ct, ankle = bottom(V[f"TIBIA_{side}"]), bottom(hra("Tibia (%s)" % side.lower()))
    move(foot, ankle - ankle_ct)
    heel = box(V[f"CALCANEUS_{side}"]); toe = box(V[f"METATARSAL_2_{side}"])
    f = SKIN[(SKIN[:, 0] * s > 0.02) & (SKIN[:, 1] < 0.09)]
    want_dir = f[np.argmax(f[:, 2])] - f[np.argmin(f[:, 2])]; want_dir[1] = (toe - heel)[1] * 0 - np.linalg.norm(want_dir) * 0.2
    turn(foot, rot(toe - heel, want_dir), ankle)
    low = min(V[n][:, 1].min() for n in foot)
    move(foot, np.array([0, 0.012 - low if low < 0.012 else 0, 0]))

def outside(v):
    """Rough check: share of vertices farther from the skin axis than any skin vertex nearby."""
    from itertools import product
    cell = 0.03
    keys = {tuple(k) for k in np.floor(SKIN / cell).astype(int)}
    lo, hi = {}, {}
    for k in keys:
        yz = (k[1], k[2]); lo[yz] = min(lo.get(yz, k[0]), k[0]); hi[yz] = max(hi.get(yz, k[0]), k[0])
    g = np.floor(v / cell).astype(int)
    return np.mean([not ((x >= lo.get((y, z), 9999) - 0) and (x <= hi.get((y, z), -9999))) for x, y, z in g])

ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"]
def label(key):
    p = key.split("_"); side = ""
    if p[-1] in ("LEFT", "RIGHT"): side = " (%s)" % p.pop().lower()
    n = "_".join(p)
    if n.startswith("RIB_"): name = ORD[int(p[1]) - 1] + " rib"
    elif n.startswith("METACARPAL"): name = ORD[int(p[1]) - 1] + " metacarpal bone"
    elif n.startswith("METATARSAL"): name = ORD[int(p[1]) - 1] + " metatarsal bone"
    elif n.startswith("PHALANGE"): name = "phalanges of %s finger of %s" % (ORD[int(p[2]) - 1], p[1].lower())
    elif n == "SKULL_CRANIAL_MAXILLA": name = "cranium and maxilla"
    elif n == "SKULL_MANDIBLE": name = "mandible"
    elif p[0] in ("CAPITATE", "CUBOID", "HAMATE", "LUNATE", "NAVICULAR", "PISIFORM", "SCAPHOID", "TRAPEZIUM", "TRAPEZOID", "TRIQUETRUM") or n.endswith("CUNEIFORM"):
        name = n.lower().replace("_", " ") + " bone"
    else: name = n.lower()
    return name[0].upper() + name[1:] + side

parts, blob = [], bytearray()
for key in sorted(V):
    if key in SHARED or key.split("_")[0] in ("STERNUM", "HIP", "FIBULA", "PATELLA"): continue
    v, i = V[key].astype(np.float32), bones[key][1].astype(np.uint32)
    at = len(blob); blob += v.tobytes(); ix = len(blob); blob += i.tobytes()
    parts.append(dict(name=label(key), system="skeletal", origin="ct-mirrored" if key in MIRRORED else "ct", chunk=0, positions=at, indices=ix, vertexCount=len(v), indexCount=i.size,
                      bounds=[v.min(0).tolist(), v.max(0).tolist()]))
os.makedirs(OUT, exist_ok=True)
open(f"{OUT}/bones.bin", "wb").write(blob)
json.dump(parts, open(f"{OUT}/bones.json", "w"))
for g in ("SKULL", "RIB", "HUMERUS", "RADIUS", "PHALANGE_HAND", "METATARSAL", "CLAVICLE", "SCAPULA"):
    print(g, "outside skin: %.0f%%" % (100 * np.mean([outside(V[k]) for k in V if k.startswith(g)])))
print("added bones", len(parts))
