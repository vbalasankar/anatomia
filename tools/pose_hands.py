"""Finds where her skin's wrists and fingertips are, so adapt_male.py can shape the male hand to them.
Her scanned hand bones were held in a different finger position from her skin, so they are dropped.
Runs after register_skeleton.py and before adapt_male.py.
Usage: python3 -I tools/pose_hands.py BONES_DIR HUMAN_ATLAS/public/models"""
import sys, json
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra

BONES, HA = sys.argv[1:]
A = json.load(open(f"{HA}/atlas-female.json"))
chunks = [open(f"{HA}/{c['url'].split('/')[-1]}", "rb").read() for c in A["chunks"]]
skin = next(p for p in A["parts"] if p["name"] == "Skin")
SK = np.frombuffer(chunks[skin["chunk"]], np.float32, skin["vertexCount"] * 3, skin["positions"]).reshape(-1, 3).astype(float)
SF = np.frombuffer(chunks[skin["chunk"]], np.uint32, skin["indexCount"], skin["indices"]).reshape(-1, 3)
# weld, so distances can travel across mesh seams
_, first, back = np.unique(np.round(SK * 5000).astype(int), axis=0, return_index=True, return_inverse=True)
SK, SF = SK[first], back.reshape(-1)[SF]
meta = json.load(open(f"{BONES}/bones.json"))
blob = bytearray(open(f"{BONES}/bones.bin", "rb").read())
def get(name):
    m = next(m for m in meta if m["name"] == name)
    return m, np.frombuffer(bytes(blob), np.float32, m["vertexCount"] * 3, m["positions"]).reshape(-1, 3).astype(float)
def put(m, v):
    v = v.astype(np.float32); blob[m["positions"]:m["positions"] + v.nbytes] = v.tobytes()
    m["bounds"] = [v.min(0).tolist(), v.max(0).tolist()]
unit = lambda v: v / np.linalg.norm(v)
def rot(a, b):
    a, b = unit(a), unit(b); x, c = np.cross(a, b), a @ b
    K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
def ends(v, near):
    """The two ends of a long bone along its main axis, the one closer to `near` first."""
    c = v.mean(0); a = np.linalg.eigh(np.cov((v - c).T))[1][:, -1]; t = (v - c) @ a
    e = [v[t <= np.quantile(t, .06)].mean(0), v[t >= np.quantile(t, .94)].mean(0)]
    return e if np.linalg.norm(e[0] - near) < np.linalg.norm(e[1] - near) else e[::-1]
def segment(v, a, b, a2, b2):
    """Carries segment a-b onto a2-b2, changing length along the bone only."""
    d = unit(b - a); k = np.linalg.norm(b2 - a2) / np.linalg.norm(b - a)
    x = v - a; x = x + np.outer(x @ d, d) * (k - 1)
    return x @ rot(d, b2 - a2).T + a2

hands = {}
ORD = ["First", "Second", "Third", "Fourth", "Fifth"]
CARPALS = ["Capitate", "Hamate", "Lunate", "Pisiform", "Scaphoid", "Trapezium", "Trapezoid", "Triquetrum"]
for side, sign in (("left", 1), ("right", -1)):
    n = lambda x: f"{x} ({side})"
    carpals = [get(n(c + " bone")) for c in CARPALS]
    wrist = np.concatenate([v for _, v in carpals]).mean(0)
    ulna = get(n("Ulna"))[1]; elbow = ulna[ulna[:, 1] > np.quantile(ulna[:, 1], .95)].mean(0)
    axis = unit(wrist - elbow)
    hand = ((SK - wrist) @ axis > -.012) & (np.linalg.norm(SK - wrist, axis=1) < .25) & (SK[:, 0] * sign > 0)
    ids = np.nonzero(hand)[0]; local = -np.ones(len(SK), int); local[ids] = np.arange(len(ids))
    E = np.concatenate([SF[:, [0, 1]], SF[:, [1, 2]], SF[:, [2, 0]]]); E = E[hand[E].all(1)]
    w = np.linalg.norm(SK[E[:, 0]] - SK[E[:, 1]], axis=1) + 1e-9
    G = csr_matrix((w, (local[E[:, 0]], local[E[:, 1]])), (len(ids), len(ids)))
    P = SK[ids]; t = (P - wrist) @ axis
    # the hand hangs beside the hip: keep only the skin joined to the wrist
    cuff = np.nonzero((t < 0) & (np.linalg.norm(P - wrist - np.outer(t, axis), axis=1) < .055))[0]
    joined = np.isfinite(dijkstra(G, directed=False, indices=cuff, min_only=True))
    ids = ids[joined]; G = G[joined][:, joined]; P = SK[ids]; t = (P - wrist) @ axis
    cuff = np.nonzero((t < 0) & (np.linalg.norm(P - wrist - np.outer(t, axis), axis=1) < .055))[0]
    # the skin's wrist and the scanned wrist rarely coincide: move the whole hand across, fading out up the forearm
    centre = (P[cuff].max(0) + P[cuff].min(0)) / 2
    shift = centre - wrist; shift -= axis * (shift @ axis)
    from_wrist = dijkstra(G, directed=False, indices=cuff, min_only=True)
    far = np.where(np.isfinite(from_wrist), from_wrist, -1)
    tips, fields = [], []
    for _ in range(5):
        k = int(np.argmax(far)); tips.append(k)
        d = dijkstra(G, directed=False, indices=k); fields.append(d)
        far = np.where(np.isfinite(from_wrist), np.minimum(far, d), -1)
    pts = P[tips]
    thumb = int(np.argmax([np.linalg.norm(pts[i] - np.delete(pts, i, 0).mean(0)) for i in range(5)]))
    index = min((i for i in range(5) if i != thumb), key=lambda i: np.linalg.norm(pts[i] - pts[thumb]))
    # ring and little fingertips can be equally far from the thumb, so count outwards from the index finger
    order = [thumb] + sorted((i for i in range(5) if i != thumb), key=lambda i: np.linalg.norm(pts[i] - pts[index]))

    for m, v in carpals: put(m, v + shift)
    for name in ("Radius", "Ulna"):
        m, v = get(n(name)); s = np.clip(1 - ((wrist - v) @ axis) / .2, 0, 1)
        ease = (s * s * (3 - 2 * s))[:, None]
        # tuck the wrist ends of the two forearm bones in, so their knobs stay under the adapted tendons
        out = v - wrist; out -= np.outer(out @ axis, axis)
        put(m, v + shift * ease - out * ease * .34)
    wrist = wrist + shift
    stretch = []
    for f, i in enumerate(order):
        d = fields[i]
        rings = np.array([P[(d >= a) & (d < a + .008)].mean(0) for a in np.arange(.012, .045 if f == 0 else .06, .006)])
        c = rings.mean(0); line = np.linalg.svd(rings - c)[2][0]
        if line @ (P[tips[i]] - c) < 0: line = -line
        tip = c + line * ((P[tips[i]] - c) @ line - .004)
        mm, mv = get(n(f"{ORD[f]} metacarpal bone")); pm, pv = get(n(f"Phalanges of {ORD[f].lower()} finger of hand"))
        mv, pv = mv + shift, pv + shift
        base, head = ends(mv, wrist); pbase, ptip = ends(pv, head)
        lp, lm, gap = np.linalg.norm(ptip - pbase), np.linalg.norm(head - base), np.linalg.norm(pbase - head)
        # share the wrist-to-fingertip length in the bone's own proportions
        knuckle = tip - line * (lp + gap)
        k = np.clip(np.linalg.norm(knuckle - base) / lm, .82, 1.12)
        knuckle = base + unit(knuckle - base) * lm * k
        start = knuckle + unit(tip - knuckle) * gap
        put(mm, segment(mv, base, head, base, knuckle)); put(pm, segment(pv, pbase, ptip, start, tip))
        stretch.append((tip.tolist(), line.tolist()))
    hands[side[0]] = dict(wrist=wrist.tolist(), elbow=elbow.tolist(), tips=[t for t, _ in stretch], lines=[l for _, l in stretch])
    print("hand", side, "wrist moved", (shift * 1000).round(), "mm")
hand_bone = lambda n: "of hand" in n or "metacarpal" in n or any(n.startswith(c + " bone") for c in CARPALS)
open(f"{BONES}/bones.bin", "wb").write(blob); json.dump([m for m in meta if not hand_bone(m["name"])], open(f"{BONES}/bones.json", "w"))
json.dump(hands, open(f"{BONES}/hands.json", "w"))
