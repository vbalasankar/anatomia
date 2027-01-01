"""Brings every internal female structure inside her skin. The skeleton and skin come from different people.
 1. Each foot is moved as one unit (rotate, shift, slightly shrink) until its bones sit inside the skin.
 2. Any vertex still outside is moved to just under the skin.
Usage: python3 -I tools/fit_to_skin.py DUMP_DIR   (reads male.bin/male.json written from the female models, writes fitted.bin)"""
import json, sys, numpy as np
from scipy import ndimage
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation

d = sys.argv[1]
meta = json.load(open(d + '/male.json'))
buf = open(d + '/male.bin', 'rb').read()
V = {r['id']: np.frombuffer(buf, np.float32, r['vertexCount'] * 3, r['positions']).reshape(-1, 3).astype(float) for r in meta}
skin = next(r for r in meta if r['name'] == 'Skin')
faces = np.frombuffer(buf, np.uint32, skin['indexCount'], skin['indices']).reshape(-1, 3)

H, MARGIN = 0.002, 0.003
v = V[skin['id']]
lo = v.min(0) - 0.05
shape = np.ceil((v.max(0) + 0.05 - lo) / H).astype(int)
vox = np.zeros(shape, bool)
a, b, c = v[faces[:, 0]], v[faces[:, 1]], v[faces[:, 2]]
steps = np.clip(np.ceil(np.maximum(np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1)) / (H * .5)).astype(int), 1, 100)
for s in np.unique(steps):
    m = steps == s
    u, w = np.meshgrid(np.arange(s + 1), np.arange(s + 1)); k = u + w <= s; u, w = u[k] / s, w[k] / s
    p = a[m, None] + (b - a)[m, None] * u[None, :, None] + (c - a)[m, None] * w[None, :, None]
    vox[tuple(((p.reshape(-1, 3) - lo) / H).astype(int).T)] = True
solid = ndimage.binary_fill_holes(vox)
depth = (ndimage.distance_transform_edt(solid, sampling=H) - ndimage.distance_transform_edt(~solid, sampling=H)).astype(np.float32)
deep = depth >= MARGIN + 2 * H
nearest = ndimage.distance_transform_edt(~deep, return_distances=False, return_indices=True)
near_skin = ndimage.distance_transform_edt(~(depth >= .0015), return_distances=False, return_indices=True)

def sd(p):  # signed depth under the skin, positive inside
    return ndimage.map_coordinates(depth, ((p - lo) / H - .5).T, order=1, mode='nearest')

def outside():
    bad = {r['id']: int((sd(V[r['id']]) < 0).sum()) for r in meta if r['system'] != 'surface'}
    return sum(1 for n in bad.values() if n), sum(bad.values())

def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

inner = [r for r in meta if r['system'] != 'surface']
def find(name, side): return V[next(r['id'] for r in inner if r['name'] == name and r['side'] == side)]
print('before: structures / vertices outside skin', outside())

# 1. feet (hands are posed earlier, by pose_hands.py)
for side, sign in (('l', 1), ('r', -1)):
    ulna, talus = find('Ulna', side), find('Talus', side)
    carpal = np.concatenate([find(n, side) for n in ('Lunate bone', 'Capitate bone', 'Scaphoid bone')])
    wrist = carpal.mean(0); elbow = ulna[ulna[:, 1] > np.percentile(ulna[:, 1], 95)].mean(0)
    axis = (wrist - elbow) / np.linalg.norm(wrist - elbow)
    ankle = talus.mean(0)
    limbs = {
        'foot': (ankle, lambda p: smooth(p[:, 1], ankle[1] + .06, ankle[1] + .01) * (p[:, 0] * sign > 0)),
    }
    for limb, (pivot, weight) in limbs.items():
        bones = [V[r['id']] for r in inner if r['system'] == 'skeletal']
        pts = np.concatenate([p[weight(p) > .99] for p in bones])
        pts = pts[::max(1, len(pts) // 5000)]
        def move(p, x):
            return (Rotation.from_rotvec(x[:3]).apply(p - pivot) * x[6]) + pivot + x[3:6]
        def cost(x):
            miss = np.maximum(0, MARGIN - sd(move(pts, x))) / .005 / np.sqrt(len(pts))
            return np.concatenate([miss, x[:3] * .35, x[3:6] * 8, [(1 - x[6]) * 2]])
        x0 = np.array([0, 0, 0, 0, 0, 0, 1.])
        bounds = ([-.6, -.6, -.6, -.04, -.04, -.04, .84], [.6, .6, .6, .04, .04, .04, 1.02])
        x = least_squares(cost, x0, bounds=bounds, diff_step=1e-3, max_nfev=200).x
        print(limb, side, 'turn', np.degrees(np.linalg.norm(x[:3])).round(1), 'shift mm', (x[3:6] * 1000).round(), 'scale', x[6].round(3),
              'bone points outside %d%% -> %d%%' % (100 * (sd(pts) < 0).mean(), 100 * (sd(move(pts, x)) < 0).mean()))
        for r in inner:
            p = V[r['id']]; w = weight(p)
            if w.any(): V[r['id']] = p + (move(p, x) - p) * w[:, None]

print('after fitting', outside())

# 3. whatever is left goes just under the skin
# fingers and toes are too thin for the usual depth, so they get gentler rules; everywhere else is strict
palms = [V[r['id']].mean(0) for r in inner if r['name'] == 'Capitate bone']
def thin_part(p):
    d = np.min([np.linalg.norm(p - c, axis=1) for c in palms], 0)
    below = np.min([p[:, 1] - c[1] for c in palms], 0) < 0
    return ((d > .05) & (d < .22) & below & (np.min([np.linalg.norm(p[:, [0]] - c[[0]], axis=1) for c in palms], 0) < .14)) | (p[:, 1] < .06)
for r in inner:
    p = V[r['id']]; bad = sd(p) < .0035
    if not bad.any(): continue
    q = np.clip(((p[bad] - lo) / H).astype(int), 0, shape - 1)
    to = lo + (nearest[:, q[:, 0], q[:, 1], q[:, 2]].T + .5) * H
    # a fingertip or toe is too thin to have anything that deep: there, stay just under its own skin
    far = (np.linalg.norm(to - p[bad], axis=1) > .007) & thin_part(p[bad])
    if far.any():
        thin = lo + (near_skin[:, q[far, 0], q[far, 1], q[far, 2]].T + .5) * H
        keep = sd(p[bad][far]) >= .001
        to[far] = np.where(keep[:, None], p[bad][far], thin)
    p = p.copy(); p[bad] = to
    V[r['id']] = p
print('after clamp', outside())

# 4. a face can still cross a fold (armpit, between the toes) with all its corners inside: ease those corners deeper
grad = [g.astype(np.float32) for g in np.gradient(depth, H)]
W = np.array([[1/3, 1/3, 1/3], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [.7, .15, .15], [.15, .7, .15], [.15, .15, .7]])
left = 0
for r in inner:
    p = V[r['id']]; start = p
    f = np.frombuffer(buf, np.uint32, r['indexCount'], r['indices']).reshape(-1, 3)
    for step in range(12):
        bad = (sd((W @ p[f]).reshape(-1, 3)) < np.repeat(np.where(thin_part(p[f].mean(1)), 0, .0025), len(W))).reshape(len(f), len(W)).any(1)
        if not bad.any(): break
        i = np.unique(f[bad]); c = ((p[i] - lo) / H - .5).T
        g = np.stack([ndimage.map_coordinates(a, c, order=1, mode='nearest') for a in grad], 1)
        p = p.copy(); p[i] += g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6) * .0015
        moved = p - start; n = np.linalg.norm(moved, axis=1, keepdims=True)
        p = start + moved * np.minimum(1, np.where(thin_part(start), .006, .03)[:, None] / np.maximum(n, 1e-9))  # never drag a point far, fingers are thin
    V[r['id']] = p; left += int(bad.sum())
print('faces still crossing the skin', left, outside())
open(d + '/fitted.bin', 'wb').write(b''.join(V[r['id']].astype(np.float32).tobytes() for r in meta))
