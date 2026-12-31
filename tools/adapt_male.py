"""Fills what the female body lacks with structures ADAPTED FROM THE MALE model, fitted bone by bone onto her skeleton.
They are not female anatomy. Her own scanned parts are never touched or replaced.
Usage: python3 -I tools/adapt_male.py MALE_DUMP_DIR BONES_DIR HUMAN_ATLAS/public/models FEMALE_STRUCTURES FEMALE_GLB_DUMP OUT_DIR"""
import sys, os, json, re
import numpy as np
from scipy.spatial import cKDTree
MALE, BONES, HA, OUT = sys.argv[1:]

def load(meta, buf):
    v = np.frombuffer(buf, np.float32, meta["vertexCount"] * 3, meta["positions"]).reshape(-1, 3).astype(float)
    i = np.frombuffer(buf, np.uint32, meta["indexCount"], meta["indices"]).reshape(-1, 3)
    return v, i
M = json.load(open(f"{MALE}/male.json")); MB = open(f"{MALE}/male.bin", "rb").read()
A = json.load(open(f"{HA}/atlas-female.json"))
chunks = [open(f"{HA}/{c['url'].split('/')[-1]}", "rb").read() for c in A["chunks"]]
F = [(p["name"], p["system"], load(p, chunks[p["chunk"]])) for p in A["parts"] if p["system"] != "donor-muscle"]
CTB = open(f"{BONES}/bones.bin", "rb").read()
F += [(p["name"], "skeletal", load(p, CTB)) for p in json.load(open(f"{BONES}/bones.json"))]
FN = {n.lower(): g[0] for n, _, g in F}

def sample(v, n=1500):
    return v if len(v) <= n else v[np.linspace(0, len(v) - 1, n).astype(int)]

# ---------- bone pairs: (female point cloud, male point cloud), parents before children ----------
def mbones(pattern, side=None):
    r = re.compile(pattern, re.I)
    got = [load(m, MB)[0] for m in M if m["system"] == "skeletal" and r.fullmatch(m["name"]) and (side is None or m["side"] == side)]
    return np.vstack(got) if got else None
def fem(*names):
    got = [FN[n.lower()] for n in names if n.lower() in FN]
    return np.vstack(got) if got else None
ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"]
PAIRS = []  # (key, female, male, parent)
def pair(key, f, m, parent=None):
    if f is not None and m is not None: PAIRS.append((key, sample(f), sample(m), parent))
    else: print("  no pair for", key)
pair("sacrum", fem("Sacrum"), mbones("Sacrum"))
for letter, word, count in (("L", "Lumbar", 5), ("T", "Thoracic", 12), ("C", "Cervical", 7)):
    for k in range(count, 0, -1):
        male = {"C1": r"Atlas \(C1\)", "C2": r"Axis \(C2\)"}.get(f"{letter}{k}", f"Vertebra {letter}{k}")
        pair(f"{letter}{k}", fem(f"{word} vertebra {k}"), mbones(male))
CRANIAL = r"(Parietal|Frontal|Occipital|Sphenoid|Temporal|Ethmoid|Lacrimal|Nasal|Palatine|Zygomatic) bone|Maxilla|Inferior nasal concha bone"
pair("skull", fem("Cranium and maxilla"), mbones(CRANIAL), "C1")
pair("jaw", fem("Mandible"), mbones("Mandible"), "skull")
pair("sternum", fem("Sternum", "Manubrium"), mbones("Manubrium of sternum|Body of sternum|Xiphoid process"), "T6")
for side, s in (("left", "l"), ("right", "r")):
    n = lambda x: f"{x} ({side})"
    pair("hip" + s, fem(*[n(f"{b} compact bone") for b in ("Ilium", "Pubis", "Ischium")]), mbones("Hip bone", s), "sacrum")
    for k in range(12): pair(f"rib{k + 1}{s}", fem(n(f"{ORD[k]} rib")), mbones(f"{ORD[k]} rib", s), f"T{k + 1}")
    pair("clav" + s, fem(n("Clavicle")), mbones("Clavicle", s), "sternum")
    pair("scap" + s, fem(n("Scapula")), mbones("Scapula", s), "T3")
    for key, name, parent in (("hum", "Humerus", "scap"), ("rad", "Radius", "hum"), ("uln", "Ulna", "hum"), ("fem", "Femur", "hip"), ("tib", "Tibia", "fem"), ("fib", "Fibula", "tib"), ("pat", "Patella", "fem")):
        pair(key + s, fem(n(name)), mbones(name, s), parent + s)
    for name in ("Capitate", "Hamate", "Lunate", "Pisiform", "Scaphoid", "Trapezium", "Trapezoid", "Triquetrum"):
        pair(name + s, fem(n(f"{name} bone")), mbones(f"{name}( bone)?", s), "rad" + s)
    for name in ("Calcaneus", "Talus", "Navicular bone", "Cuboid bone", "Medial cuneiform bone", "Intermediate cuneiform bone", "Lateral cuneiform bone"):
        pair(name + s, fem(n(name)), mbones(name.replace(" bone", "( bone)?"), s), "tib" + s)
    for k in range(5):
        pair(f"mc{k}{s}", fem(n(f"{ORD[k]} metacarpal bone")), mbones(f"{ORD[k]} metacarpal( bone)?", s), "rad" + s)
        pair(f"mt{k}{s}", fem(n(f"{ORD[k]} metatarsal bone")), mbones(f"{ORD[k]} metatarsal( bone)?", s), "tib" + s)
        pair(f"ph{k}{s}", fem(n(f"Phalanges of {ORD[k]} finger of hand")), mbones(f"(Proximal|Middle|Distal) phalanx of {ORD[k]} finger of hand", s), f"mc{k}{s}")
        pair(f"pf{k}{s}", fem(n(f"Phalanges of {ORD[k]} finger of foot")), mbones(f"(Proximal|Middle|Distal) phalanx of {ORD[k]} finger of foot", s), f"mt{k}{s}")

# ---------- similarity fit per bone (iterative closest point, started from the parent bone's rotation) ----------
def umeyama(a, b):
    ca, cb = a.mean(0), b.mean(0); x, y = a - ca, b - cb
    u, d, vt = np.linalg.svd(x.T @ y)
    fix = np.diag([1, 1, np.sign(np.linalg.det(u @ vt))])
    r = u @ fix @ vt
    s = np.sum(d * np.diag(fix)) / np.sum(x * x)
    return s, r, cb - s * ca @ r
def rot(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); x, c = np.cross(a, b), a @ b
    K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])
    return (np.eye(3) + K + K @ K / (1 + c)).T
def axis(v, ref):
    w, vec = np.linalg.eigh(np.cov((v - v.mean(0)).T)); a = vec[:, -1]
    return (a if a @ ref > 0 else -a), w[-1] / w[-2]
def icp(m, f, R0, s0):
    s, R, t = s0, R0, f.mean(0) - s0 * m.mean(0) @ R0
    ft = cKDTree(f)
    for _ in range(40):
        cur = s * m @ R + t
        d1, j = ft.query(cur); d2, k = cKDTree(cur).query(f)
        a = np.vstack([m[d1 <= np.quantile(d1, 0.95)], m[k[d2 <= np.quantile(d2, 0.95)]]])
        b = np.vstack([f[j[d1 <= np.quantile(d1, 0.95)]], f[d2 <= np.quantile(d2, 0.95)]])
        s, R, t = umeyama(a, b); s = float(np.clip(s, 0.82 * s0, 1.15 * s0))
        t = b.mean(0) - s * a.mean(0) @ R
    cur = s * m @ R + t
    err = (ft.query(cur)[0].mean() + cKDTree(cur).query(f)[0].mean()) / 2
    return s, R, t, err
size = lambda v: np.sqrt(((v - v.mean(0)) ** 2).sum(1).mean())
FIT, errs = {}, {}
for key, f, m, parent in PAIRS:
    Rp = FIT[parent][1] if parent in FIT else np.eye(3)
    s0 = size(f) / size(m)
    starts = [np.eye(3), Rp]
    am, em = axis(m, np.array([0, 1.0, 0])); af, ef = axis(f, am @ Rp)
    if em > 4 and ef > 4: starts.append(Rp @ rot(am @ Rp, af))  # long bones: line the shafts up first
    best = min((icp(m, f, R0, s0) for R0 in starts), key=lambda r: r[3])
    # never accept a fit that flips a bone over relative to the bone it hangs from
    if np.trace(best[1] @ Rp.T) < 0.0: best = icp(m, f, starts[-1], s0)
    FIT[key] = best[:3]; errs[key] = best[3]
print("bone pairs", len(FIT), "median error %.1f mm" % (1000 * np.median(list(errs.values()))))
print("  worst:", ", ".join(f"{k} {1000 * e:.0f}" for k, e in sorted(errs.items(), key=lambda x: -x[1])[:10]))

# ---------- move a male point cloud: blend the transforms of the nearest male bones ----------
keys = [p[0] for p in PAIRS]
trees = [cKDTree(p[2]) for p in PAIRS]
def warp(v):
    D = np.stack([t.query(v)[0] for t in trees], 1)
    idx = np.argsort(D, 1)[:, :6]
    d = np.take_along_axis(D, idx, 1)
    w = 1 / (d + 0.006) ** 4
    # her fingers are spread wider than his: a finger follows only its own bones
    ray = np.array([int(k[2]) if re.fullmatch(r"(mc|ph)\d[lr]", k) else -1 for k in keys])
    finger = np.array([bool(re.fullmatch(r"ph\d[lr]", k)) for k in keys])
    near = idx[:, 0]
    w[finger[near][:, None] & (ray[idx] != ray[near][:, None])] = 0
    w[~finger[near][:, None] & finger[idx] & (ray[idx] != ray[near][:, None])] = 0
    w /= w.sum(1, keepdims=True)
    out = np.zeros_like(v)
    for k, key in enumerate(keys):
        for c in range(idx.shape[1]):
            sel = idx[:, c] == k
            if not sel.any(): continue
            s, R, t = FIT[key]
            out[sel] += w[sel, c, None] * (s * v[sel] @ R + t)
    return out

# ---------- hands: the whole male hand, shaped to her fingers as one unit, so muscles stay on their bones ----------
HANDS = json.load(open(f"{BONES}/hands.json"))
unit = lambda v: v / np.linalg.norm(v)
ORDH = ["first", "second", "third", "fourth", "fifth"]
def frame(a, b, normal):
    x = unit(b - a); z = unit(normal - x * (normal @ x)); return np.stack([x, np.cross(z, x), z])
def seg_dist(p, a, b):
    d = b - a; t = np.clip((p - a) @ d / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1)
HAND = {}
for side, sign in (("l", 1), ("r", -1)):
    H = {k: np.array(v) for k, v in HANDS[side].items()}
    mb = lambda pat: mbones(pat, side)
    W = mb("(Capitate|Hamate|Lunate|Scaphoid|Trapezium|Trapezoid|Triquetrum|Pisiform)( bone)?").mean(0)
    ulna = mb("Ulna"); elbow = ulna[ulna[:, 1] > np.quantile(ulna[:, 1], .95)].mean(0)
    far = lambda v, a: v[np.argsort(np.linalg.norm(v - a, axis=1))[-max(3, len(v) // 25):]].mean(0)
    near = lambda v, a: v[np.argsort(np.linalg.norm(v - a, axis=1))[:max(3, len(v) // 25)]].mean(0)
    B, K, T = [], [], []
    for o in ORDH:
        mc = mb(f"{o} metacarpal( bone)?"); base = near(mc, W); head = far(mc, base)
        tip = far(mb(f"Distal phalanx of {o} finger of hand"), head)
        B.append(base); K.append(head); T.append(tip)
    W2, T2, L2 = H["wrist"], H["tips"], H["lines"]
    scale = np.linalg.norm(T2[2] - W2) / np.linalg.norm(T[2] - W)
    K2 = [T2[f] - L2[f] * np.linalg.norm(T[f] - K[f]) * scale for f in range(5)]
    # palm normal from wrist, index knuckle and little finger knuckle, on both hands
    n1 = unit(np.cross(K[1] - W, K[4] - W)); n2 = unit(np.cross(K2[1] - W2, K2[4] - W2))
    segs = []
    for f in range(5):
        for a, b, a2, b2, ray in ((W, K[f], W2, K2[f], -1), (K[f], T[f], K2[f], T2[f], f)):
            segs.append((a, b, a2, frame(a, b, n1), frame(a2, b2, n2), np.linalg.norm(b2 - a2) / np.linalg.norm(b - a), ray, f))
    HAND[side] = dict(sign=sign, W=W, axis=unit(W - elbow), segs=segs, scale=scale)
    print("hand", side, "size vs male %.2f" % scale)

def hand_warp(v):
    """Returns the hand-shaped position of each male point and how much of it to use (0 outside the hands)."""
    out, use = np.zeros_like(v), np.zeros(len(v))
    for h in HAND.values():
        sel = np.nonzero((v[:, 0] * h["sign"] > 0.17) & (np.linalg.norm(v - h["W"], axis=1) < 0.25))[0]
        if not len(sel): continue
        p = v[sel]; D = np.stack([seg_dist(p, s[0], s[1]) for s in h["segs"]], 1)
        W8 = 1 / (D + 0.003) ** 6
        ray = np.array([s[6] for s in h["segs"]]); finger = np.array([s[7] for s in h["segs"]])
        near = np.argmin(D, 1)
        W8[(ray[near] >= 0)[:, None] & (finger[None, :] != finger[near][:, None])] = 0  # a finger moves only with itself
        W8[(ray[near] < 0)[:, None] & (ray[None, :] >= 0) & (finger[None, :] != finger[near][:, None])] = 0
        W8 /= W8.sum(1, keepdims=True)
        q = np.zeros_like(p)
        for k, (a, b, a2, F1, F2, along, _, _) in enumerate(h["segs"]):
            local = (p - a) @ F1.T * np.array([along, h["scale"] * 0.95, h["scale"] * 0.95])
            q += W8[:, k, None] * (a2 + local @ F2)
        t = np.clip(((p - h["W"]) @ h["axis"] + 0.045) / 0.05, 0, 1)
        close = np.clip((0.06 - D.min(1)) / 0.015, 0, 1)
        out[sel] = q; use[sel] = t * t * (3 - 2 * t) * close
    return out, use

# ---------- feet: likewise the whole male foot, sized and placed by one fit to her scanned foot bones ----------
FOOTBONE = re.compile(r"of foot|of .* finger of foot|metatarsal|calcaneus|talus|navicular|cuboid|cuneiform", re.I)
CTLIST = json.load(open(f"{BONES}/bones.json"))
FEET = []
for side, s, sign in (("left", "l", 1), ("right", "r", -1)):
    f = np.vstack([load(p, CTB)[0] for p in CTLIST if FOOTBONE.search(p["name"]) and p["name"].endswith(f"({side})")])
    m = np.vstack([load(x, MB)[0] for x in M if x["system"] == "skeletal" and x["side"] == s and FOOTBONE.search(x["name"])])
    talus = mbones("Talus", s)
    fit = icp(sample(m, 4000), sample(f, 4000), np.eye(3), size(f) / size(m))
    FEET.append((sign, talus[:, 1].max(), fit))
    print("foot", s, "size vs male %.2f, fit %.1f mm" % (fit[0], 1000 * fit[3]))

def foot_warp(v):
    out, use = np.zeros_like(v), np.zeros(len(v))
    for sign, top, (s, R, t, _) in FEET:
        sel = np.nonzero((v[:, 0] * sign > 0) & (v[:, 1] < top + 0.05))[0]
        if not len(sel): continue
        x = np.clip((top + 0.05 - v[sel, 1]) / 0.05, 0, 1)
        out[sel] = s * v[sel] @ R + t; use[sel] = x * x * (3 - 2 * x)
    return out, use

# ---------- keep everything under her skin ----------
def normals(v, i):
    n = np.zeros_like(v); f = np.cross(v[i[:, 1]] - v[i[:, 0]], v[i[:, 2]] - v[i[:, 0]])
    for k in range(3): np.add.at(n, i[:, k], f)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return n if np.einsum("ij,ij->i", v[i[:, 0]] - v.mean(0), f).sum() > 0 else -n
SKIN, SKINI = next(g for nm, _, g in F if nm == "Skin")
SKINN = normals(SKIN, SKINI); SKINT = cKDTree(SKIN)
def under_skin(v):
    v = v.copy()
    for _ in range(2):
        d, k = SKINT.query(v); s = np.einsum("ij,ij->i", v - SKIN[k], SKINN[k])
        m = (s > -0.001) & (d < 0.05)
        v[m] -= SKINN[k[m]] * (s[m] + 0.001)[:, None]
    return v

# ---------- pick what she lacks ----------
norm = lambda n: re.sub(r"\b(bone|muscle|of|the)\b|\(.*?\)|[^a-z0-9 ]", " ", n.lower()).split()
key_of = lambda n: " ".join(sorted(norm(n)))
have_names = set()
F = [x for x in F if not (x[1] == "skeletal" and FOOTBONE.search(x[0]))]  # replaced by the male foot
for nm, _, _ in F:
    side = "l" if "(left)" in nm.lower() else "r" if "(right)" in nm.lower() else ""
    have_names.add((key_of(nm), side))
FSYS = {"muscle": "muscular", "donor-muscle": "muscular", "connective": "joints", "cardiac": "cardiovascular", "vascular": "cardiovascular"}
have_space = {}
for nm, sysname, (v, _) in F:
    have_space.setdefault(FSYS.get(sysname, sysname), []).append(v)
have_space = {k: cKDTree(np.vstack(v)) for k, v in have_space.items()}
MALE_ONLY = re.compile(r"prostat|testi|penis|scrot|spermat|deferens|epididym|seminal|ejaculat|cremaster|dartos|cavernos|spongios|glans|foreskin|prepuce", re.I)
FILL = {"muscular", "joints", "cardiovascular", "nervous", "lymphoid", "digestive", "respiratory", "endocrine", "skeletal"}
# confirmed missing on her by name, although her own tissue lies close by: always include
MISSING = re.compile(r"^(pleura|oropharynx|nasopharynx|uvula of palate|accessory parotid gland|parotid duct|submandibular duct|spinal dura|vagus nerve \(x\)|central canal'?|.*(spinothalamic|corticospinal|reticulospinal|vestibulospinal|spinocerebellar|rubrospinal|tectospinal|spinotectal) tract|.*fasciculus( proprius)?|.*horn of spinal cord|white matter of spinal cord|.*intermedi.* (nucleus|substance)|nucleus proprius|spinal reticular process)$", re.I)
parts, blob, skipped = [], bytearray(), {"male only": 0, "she has it": 0}
for m in M:
    if m["system"] not in FILL: continue
    name, side = m["name"], m["side"]
    if MALE_ONLY.search(name + " " + " ".join(m["path"])): skipped["male only"] += 1; continue
    forced = bool(MISSING.match(name))
    if (key_of(name), side) in have_names: skipped["she has it"] += 1; continue
    v, i = load(m, MB)
    q, u = hand_warp(v)
    qf, uf = foot_warp(v)
    q = np.where((uf > 0)[:, None], qf, q); u = np.maximum(u, uf)
    w = warp(v)
    w = np.where((u > 0.5)[:, None], w, under_skin(w))
    w += (q - w) * u[:, None]
    # same place already filled by one of her own scans (different naming): leave hers alone
    t = None if np.mean(u > 0.5) > 0.5 else have_space.get(m["system"])
    limit = {"muscular": 0.006, "skeletal": 0.004, "joints": 0.004, "cardiovascular": 0.004, "nervous": 0.004}.get(m["system"], 0.012)
    if not forced and t is not None and np.mean(t.query(w)[0] < limit) > 0.6: skipped["she has it"] += 1; continue
    w = w.astype(np.float32)
    # in the hands, a face pulled far out of shape would hang as a sheet between two fingers: leave it out
    hand = u > 0.5
    if hand.any():
        ea = np.linalg.norm(v[i] - v[np.roll(i, 1, 1)], axis=2); eb = np.linalg.norm(w[i] - w[np.roll(i, 1, 1)], axis=2)
        sheet = ((eb > 2.2 * ea + 0.004).any(1)) & hand[i].all(1)
        i = i[~sheet]
    at = len(blob); blob += w.tobytes(); ix = len(blob); blob += i.astype(np.uint32).tobytes()
    parts.append(dict(name=name + {"l": " (left)", "r": " (right)"}.get(side, ""), system=m["system"], origin="adapted", chunk=0, positions=at, indices=ix,
                      vertexCount=len(w), indexCount=int(i.size), bounds=[w.min(0).tolist(), w.max(0).tolist()],
                      path=m["path"], def_=m.get("def"), latin=m.get("latin"), ta2=m.get("ta2"), material=m.get("material")))
# the female urethra is nothing like the male one, so it is drawn: a short tube from the bladder neck to below the pubis
neck = FN.get("urinary bladder neck smooth muscle")
if neck is not None:
    pubis = FN["pubis compact bone (left)"]; mid = pubis[np.abs(pubis[:, 0]) < np.quantile(np.abs(pubis[:, 0]), 0.1)]
    a = np.array([neck[:, 0].mean(), neck[:, 1].min(), neck[:, 2].mean()])
    b = np.array([a[0], mid[:, 1].min() - 0.006, a[2] + 0.012])
    n, m = 16, 14; ang = np.linspace(0, 2 * np.pi, m, endpoint=False); v = []
    u = (b - a) / np.linalg.norm(b - a); e = np.cross(u, [1, 0, 0]); e /= np.linalg.norm(e); h = np.cross(u, e)
    for k in range(n): v += list(a + (b - a) * k / (n - 1) + 0.0035 * (np.outer(np.cos(ang), e) + np.outer(np.sin(ang), h)))
    f = []
    for k in range(n - 1):
        for j in range(m):
            p0, p1, p2, p3 = k * m + j, k * m + (j + 1) % m, (k + 1) * m + j, (k + 1) * m + (j + 1) % m
            f += [(p0, p1, p2), (p1, p3, p2)]
    v = np.array(v, np.float32); f = np.array(f, np.uint32)
    at = len(blob); blob += v.tobytes(); ix = len(blob); blob += f.tobytes()
    male = next(x for x in M if x["name"] == "Urethra")
    parts.append(dict(name="Urethra", system="urinary", origin="drawn", chunk=0, positions=at, indices=ix, vertexCount=len(v), indexCount=int(f.size),
                      bounds=[v.min(0).tolist(), v.max(0).tolist()], path=male["path"], def_=None, latin=male.get("latin"), ta2=male.get("ta2"), material=male.get("material")))
os.makedirs(OUT, exist_ok=True)
open(f"{OUT}/bones.bin", "wb").write(blob); json.dump(parts, open(f"{OUT}/bones.json", "w"))
count = {}
for p in parts: count[p["system"]] = count.get(p["system"], 0) + 1
print("adapted", len(parts), count, "skipped", skipped)
