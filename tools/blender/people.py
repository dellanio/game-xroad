"""The people of the town: a man, a woman, and both sitting at the wheel.

    python tools/blender/people.py [--glb out.glb] [--render prefix man,woman,driver]

Bodies and clothes are distance fields: bones, muscles and cloth are soft unions of simple solids, turned into a mesh and thinned
out in Blender. Every vertex knows its bone and how much of it follows that bone rather than the one before (uv = bone / 16, weight).
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from skimage.measure import marching_cubes

STEP = .0065
A = lambda *p: np.array(p, np.float32)


def capsule(P, a, b, ra, rb):
    a, b = A(*a), A(*b); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def ball(P, c, r):
    q = (P - A(*c)); r = A(*(r if isinstance(r, tuple) else (r, r, r))); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return np.where(k1 > 1e-6, k0 * (k0 - 1) / np.maximum(k1, 1e-6), -r.min())
def join(k, *d):
    out = d[0]
    for e in d[1:]: h = np.clip(.5 + .5 * (e - out) / k, 0, 1); out = e + (out - e) * h - k * h * (1 - h)
    return out
def ramp(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- anatomy; the right half, x is mirrored. Joints: hip .88, knee .475, shoulder 1.40, elbow 1.125
def body(P, woman):
    w = 1 if woman else 0; m = 1 - w; s = .90 if woman else 1
    torso = join(.05, ball(P, (0, .925, .004), (.166 + .012 * w, .125, .112 + .006 * w)), ball(P, (0, 1.075, -.002), (.146 - .026 * w, .15, .100 - .012 * w)), ball(P, (0, 1.265, .008), (.163 - .020 * w, .17, .114 - .012 * w)))
    torso = join(.03, torso, ball(P, (.078, .905, .055), (.082 + .006 * w, .085, .068 + .010 * w)), capsule(P, (.03, 1.475, .022), (.165 * s, 1.405, .012), .040, .038 - .004 * w))
    torso = join(.022, torso, ball(P, (.072, 1.325, -.052), (.085, .058, .034)) if m else ball(P, (.068, 1.262, -.078), (.060, .062, .062)))
    X = lambda v: v * s
    arm = join(.02, ball(P, (X(.188), 1.383, .004), (.058 - .008 * w, .062, .056 - .008 * w)), capsule(P, (X(.194), 1.37, .002), (X(.236), 1.125, .002), .047 - .008 * w, .037 - .006 * w), ball(P, (X(.212), 1.265, -.010), (.040 - .008 * w, .080, .044 - .009 * w)))
    fore = join(.016, capsule(P, (X(.236), 1.13, .002), (X(.246), .885, -.018), .037 - .006 * w, .0245 - .003 * w), ball(P, (X(.241), 1.060, .000), (.040 - .008 * w, .080, .039 - .007 * w)))
    hand = join(.012, ball(P, (X(.247), .843, -.024), (.018, .050, .038)), *[capsule(P, (X(.248), .812, z), (X(.241), y, z - .004), .0098, .0080) for z, y in ((-.050, .752), (-.031, .738), (-.012, .742), (.006, .760))], capsule(P, (X(.243), .858, -.050), (X(.230), .800, -.074), .0125, .0095))
    arm = join(.018, arm, fore); arm = join(.010, arm, hand)
    leg = join(.03, capsule(P, (.088, .90, .0), (.097, .49, .002), .086 + .002 * w, .052 - .004 * w), ball(P, (.093, .73, -.016), (.068, .17, .066)), ball(P, (.097, .478, -.010), (.047 - .004 * w, .052, .047 - .004 * w)))
    leg = join(.022, leg, capsule(P, (.097, .47, .004), (.100, .085, .014), .047 - .004 * w, .033 - .003 * w), ball(P, (.100, .345, .030), (.046 - .004 * w, .115, .043)))
    foot = join(.02, capsule(P, (.101, .044, .038), (.108, .034, -.105), .036, .027), ball(P, (.107, .026, -.120), (.040, .022, .050)), ball(P, (.101, .040, .045), (.032, .038, .034))); foot = np.maximum(foot, .006 - P[..., 1])
    neck = capsule(P, (0, 1.42, .026), (0, 1.575, .004), .057 - .011 * w, .050 - .009 * w)
    f = .94 if woman else 1
    head = join(.022, ball(P, (0, 1.690, .012), (.075, .087, .094)), ball(P, (0, 1.705, -.030), (.056, .050, .053)), ball(P, (0, 1.622, -.024), (.058 * f, .076, .058)), ball(P, (0, 1.561, -.064), (.023 * f, .018, .022)), ball(P, (.046 * f, 1.592, -.008), (.020 * f, .030, .038)))
    head = join(.014, head, ball(P, (.036, 1.637, -.053), (.026, .021, .026))); head = join(.010, head, ball(P, (.026, 1.6815, -.0725), (.022, .0065, .0105 - .003 * w)))
    head = -join(.010, -head, ball(P, (.0325, 1.6635, -.100), (.021, .0125, .024))); head = join(.004, head, ball(P, (.0325, 1.6625, -.0695), (.0135, .0125, .0125)))
    head = join(.008, head, capsule(P, (0, 1.671, -.080), (0, 1.627, -.100 + .003 * w), .0058, .0095 - .001 * w)); head = join(.005, head, ball(P, (0, 1.6225, -.1005 + .003 * w), (.0115 - .001 * w, .0095, .0115)), ball(P, (.0125, 1.6185, -.091), (.0072, .0065, .0090)))
    head = join(.004, head, ball(P, (0, 1.5965, -.0835), (.0225, .0052, .0100)), ball(P, (0, 1.5865, -.0820), (.0195, .0060 + .001 * w, .0105))); head = -join(.002, -head, capsule(P, (0, 1.5915, -.0945), (.024, 1.5915, -.0830), .0012, .0008))
    ear = np.maximum(ball(P, (.080, 1.648, .014), (.012, .031, .019)), -ball(P, (.090, 1.650, .010), (.010, .018, .010))); head = join(.005, head, ear)
    return dict(torso=torso, arm=arm, leg=leg, foot=foot, neck=neck, head=head)

def whole(g): return join(.012, join(.030, join(.028, g['torso'], g['arm']), g['leg'], join(.03, g['neck'], g['head'])), g['foot'])


def folds(P, seed, size=1):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; a = np.arctan2(x, -z); return size * (.0030 * np.sin(a * 5 + y * 21 + seed) * np.sin(y * 17 + a * 2 + seed * 2) + .0022 * np.sin(a * 9 - y * 34 + seed * 3) + .0016 * np.sin(y * 62 + np.sin(a * 4 + seed) * 2.2))


def shirt(P, g, woman):
    y = P[..., 1]; s = .90 if woman else 1; loose = .009 + (.012 if not woman else .004) * ramp(y, 1.20, .93)
    core = join(.03, g['torso'], g['neck'])
    t = join(.05, core, ball(P, (0, 1.10, -.004), (.158, .24, .108)) if not woman else core + .02) - loose + folds(P, 1.3 if woman else .4, ramp(y, 1.40, 1.15) * .8 + .2); ax, dr = A(.190 * s, 1.385, .002), A(.176, -.984, 0); along = (P - ax) @ dr; length = .165 if not woman else .105
    sleeve = capsule(P, (.186 * s, 1.385, .004), (.228 * s, 1.150, .000), .062 - .010 * (s < 1), .062 - .014 * (s < 1)) + .0025 * np.sin(along * 95 + P[..., 2] * 30); sleeve = np.maximum(join(.02, sleeve, g['arm'] - .008), along - length)
    t = np.maximum(t, (.925 if not woman else 1.00) + .006 * np.sin(np.arctan2(P[..., 0], P[..., 2]) * 3) - y); d = join(.022, t, sleeve); z = P[..., 2]; x = P[..., 0]
    neckline = 1.462 + .42 * (z - .02) if not woman else 1.452 + .48 * (z - .02) - .050 * np.exp(-(x / .058) ** 2) * ramp(z, .03, -.08); return np.maximum(d, y - neckline - .30 * ramp(x, .07, .14))


def shorts(P, g, woman):
    y = P[..., 1]; hem = .555 if not woman else .690; flare = .010 + (.022 if not woman else .012) * ramp(y, .86, hem); leg = join(.03, g['leg'], capsule(P, (.092, .88, .002), (.104, .52, .004), .088, .070 if not woman else .064)); d = join(.035, g['torso'] - .008, leg - flare + folds(P * A(2.2, 1, 2.2), 2.1, .9)); return np.maximum(np.maximum(d, hem - y), y - (1.005 if not woman else 1.03))


def skirt(P, g, woman):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; r = np.interp(y, [.60, .72, .84, .93, 1.0, 1.04], [.266, .240, .210, .188, .150, .130]); a = np.arctan2(x, z); r = r + ramp(y, 1.0, .62) * (.014 * np.sin(a * 11) + .006 * np.sin(a * 23 + 1))
    return np.maximum(np.maximum(join(.02, (np.sqrt(x * x + (z / .84) ** 2) - r) * .8, g['torso'] - .011), .615 - y), y - 1.018)


def hairline(P, line):
    """Height over the edge of the hair; line runs from the forehead round the ear to the nape."""
    a = np.arctan2(P[..., 0], -(P[..., 2] - .012)); return P[..., 1] - np.interp(a, [0, .35, .62, .95, 1.25, 1.45, 1.80, 2.15, 2.5, 3.15], line)


def hair(P, g, woman):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; a = np.arctan2(x, -(z - .012)); lock = np.sin(a * 13 + y * 70) * .5 + np.sin(a * 29 - y * 40 + np.sin(y * 90)) * .5
    skull = join(.02, ball(P, (0, 1.690, .012), (.075, .087, .094)), ball(P, (0, 1.705, -.030), (.056, .050, .053)), ball(P, (0, 1.622, .010), (.066, .080, .070)))
    if woman:
        h = hairline(P, [1.742, 1.738, 1.722, 1.690, 1.655, 1.625, 1.600, 1.575, 1.555, 1.548]); part = .0035 * ramp(np.abs(x - .018), .010, .0) * ramp(z, .06, -.02); t = .0165 * ramp(h, -.006, .036) + .010 * ramp(z, .0, .09) * ramp(y, 1.70, 1.60) - part; d = skull - t - .0016 * lock
    else:
        h = hairline(P, [1.748, 1.750, 1.742, 1.712, 1.662, 1.640, 1.688, 1.625, 1.575, 1.560]); t = .0085 * ramp(h, -.004, .034) + .009 * ramp(y, 1.725, 1.765) * ramp(z, .07, -.03); d = skull - t - (.0014 + .0022 * ramp(y, 1.72, 1.76)) * lock
    return np.maximum(d, -(h + .0022 * np.sin(a * 41)) * .8)


def long_hair(P, g, woman):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; wave = .010 * np.sin(y * 34) * ramp(y, 1.62, 1.45); d = join(.03, ball(P, (0, 1.625, .058), (.086, .105, .050)), ball(P, (0, 1.475, .082), (.092, .140, .034)), capsule(P, (.076, 1.675, .022), (.092, 1.420, .018), .020, .015)); a = np.arctan2(x, z - .02)
    return d + .0040 * np.sin((x + wave) * 170 + np.sin(y * 24) * 1.2) + .0022 * np.sin((x + wave) * 390 + y * 30) + .003 * np.sin(y * 40 + x * 20)


def shoe(P, g, woman): d = join(.015, g['foot'] - .009, ball(P, (.102, .062, .034), (.040, .040, .050))); return np.maximum(np.maximum(d, .003 - P[..., 1]), P[..., 1] - .088)


ZONES = {'skin': (None, 6200, 900), 'top': (shirt, 2000, 260), 'low': (shorts, 1400, 200), 'hair': (hair, 700, 90), 'shoe': (shoe, 700, 90), 'long': (long_hair, 600, 80), 'skirt': (skirt, 900, 110)}


def axis(*spans): return np.concatenate([np.arange(a, b - step * .5, step) for a, b, step in spans] + [[spans[-1][1]]])
FINE = (axis((-.36, -.285, .0065), (-.285, -.20, .0042), (-.20, -.088, .0065), (-.088, .088, .0035), (.088, .20, .0065), (.20, .285, .0042), (.285, .36, .0065)), axis((-.02, .725, .0065), (.725, .905, .0042), (.905, 1.53, .0065), (1.53, 1.82, .0034)), axis((-.21, -.13, .0065), (-.13, .12, .0040), (.12, .21, .0065)))  # faces and hands
ROUGH = tuple(axis((a, b, STEP)) for a, b in ((-.36, .36), (-.02, 1.56), (-.22, .24))); HEAD = tuple(axis((a, b, .0040)) for a, b in ((-.13, .13), (1.28, 1.86), (-.13, .16)))


def field(fn, woman, grid):
    xs, ys, zs = grid; out = np.empty((len(xs), len(ys), len(zs)), np.float32)
    for i in range(0, len(ys), 24): Y, X, Z = np.meshgrid(ys[i:i + 24], xs, zs, indexing='ij'); P = np.stack([np.abs(X), Y, Z], -1).astype(np.float32); g = body(P, woman); out[:, i:i + 24] = np.moveaxis(whole(g) if fn is None else fn(P, g, woman), 0, 1)
    v, f, *_ = marching_cubes(out, 0); return np.stack([np.interp(v[:, k], np.arange(len(a)), a) for k, a in enumerate(grid)], 1), f


def weights(v, woman=False, arms=True):
    """Bone and share for points of the standing body."""
    x, y = abs(v[0]), v[1]; r = v[0] > 0
    if y > 1.44: return 1, float(ramp(y, 1.47, 1.56))
    edge = np.interp(y, [.99, 1.0, 1.1, 1.2, 1.3], [.190, .184, .166, .152, .142] if woman else [.208, .198, .188, .170, .156])
    if arms and y > .68 and x > edge - .016:
        if y < 1.17: 
            if x > edge: return (5 if r else 3), float(ramp(y, 1.17, 1.08))
        else: return (4 if r else 2), float(ramp(x, .140, .182) if y > 1.30 else ramp(x, edge - .016, edge + .016))
    if y < .53: return (9 if r else 7), float(ramp(y, .53, .42))
    if y < .98: return (8 if r else 6), float(ramp(y, .97, .79) * (.5 + .5 * ramp(x, 0, .045))) if arms or y > .80 else float(.72 + .28 * ramp(x, 0, .045))
    return 0, 1.


def smooth_normals(o):
    T = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); return T, [v.normal.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons], [v.co.copy() for v in o.data.vertices]


def thin(o, count, detail=False):
    """Fewer triangles, normals of the full mesh."""
    T, vn, tris, co = smooth_normals(o); n = len(o.data.polygons)
    if n > count:
        if detail:  # faces and hands keep more of their triangles
            g = o.vertex_groups.new(name='keep')
            for v in o.data.vertices: x, y, z = abs(v.co.x), v.co.z, v.co.y; g.add([v.index], .96 if y > 1.54 and y < 1.705 and z > .035 and x < .06 else .5 if y > 1.52 else .6 if x > .20 and y < .86 else .06, 'REPLACE')
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = count / n
        if detail: m.vertex_group = 'keep'; m.invert_vertex_group = True; m.vertex_group_factor = 2
        apply(o)
    ex, ey, ez = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)); N = []
    for v in o.data.vertices: p, _, t, _ = T.find_nearest(v.co); a, b, c = tris[t]; w = barycentric_transform(p, co[a], co[b], co[c], ex, ey, ez); n = (vn[a] * w.x + vn[b] * w.y + vn[c] * w.z).normalized(); N.append(n if n.dot(v.normal) > .55 else v.normal.copy())
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.normals_split_custom_set_from_vertices(N); return o


def relax(o, times=2):
    bm = bmesh.new(); bm.from_mesh(o.data)
    for _ in range(times): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(o.data); bm.free(); return o


CACHE = {}
def mesh_of(zone, woman, count):
    if (zone, woman) not in CACHE: CACHE[zone, woman] = field(ZONES[zone][0], woman, FINE if zone == 'skin' else HEAD if zone in ('hair', 'long') else ROUGH)
    v, f = CACHE[zone, woman]; f = f[~(v[f][:, :, 1] < .6155).all(1)] if zone == 'skirt' else f; o = obj(zone, [tuple(p) for p in v.tolist()], [tuple(t) for t in f.tolist()], 'black', True); recalc(o); relax(o, {'skin': 1, 'hair': 1, 'long': 1}.get(zone, 3)); return [thin(o, count, zone == 'skin')]


def turned(profile, seg, squash=1, tilt=0, at=(0, 0, 0), name='hat'):
    """Turned around the vertical axis."""
    vs, fs = [], []; n = len(profile); c, s = math.cos(tilt), math.sin(tilt)
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for r, h in profile: x, y, z = math.sin(a) * r, h, math.cos(a) * r * squash; vs.append((x + at[0], y * c - z * s + at[1], y * s + z * c + at[2]))
    for i in range(seg):
        for k in range(n - 1): a, b = i * n + k, ((i + 1) % seg) * n + k; fs.append((a, b, b + 1, a + 1))
    return recalc(obj(name, vs, fs, 'black', True))


def person(woman, far):
    fresh(); k = 2 if far else 1; out = {}
    for z, spec in ZONES.items():
        if z in ('long', 'skirt') and not woman: continue
        out[z] = mesh_of(z, woman, spec[k])
    out['hat'] = [turned([(0, .090), (.050, .088), (.078, .070), (.092, .014), (.097, .004), (.150, -.008), (.205, .006), (.206, .001), (.150, -.014), (.090, -.004)], 12 if far else 24, 1.10, .10, (0, 1.725, .018))]
    out['glasses'] = glasses(1 if far else 3)
    out['bag'] = [rounded_box((.085, .26, .30), (.262, .92, .03), .03, 'bed', seg=1 if far else 2), strip_along([(.225 - .02 * math.sin(t * math.pi), 1.03 + .40 * math.sin(t * math.pi), .03 + .12 * math.cos(t * math.pi)) for t in np.linspace(0, 1, 6 if far else 12)], .014, .008, 'bed')]
    return out


def glasses(seg):
    g = []
    for s in (1, -1): g += [rounded_box((.046, .034, .006), (s * .0315, 1.662, -.0985), .014, 'gloss', (.05, s * -.22, 0), seg), rounded_box((.004, .006, .110), (s * .0735, 1.670, -.040), .001, 'gloss', (0, s * -.10, 0), 1)]
    return g + [rounded_box((.020, .005, .005), (0, 1.669, -.1025), .002, 'gloss', seg=1)]


def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True); materials()


# ---------------------------------------------------------------- sitting at the wheel: the game's bones, done once
def turn(p, about, a): c, s = math.cos(a), math.sin(a); y, z = p[1] - about[0], p[2] - about[1]; return A(p[0], y * c + z * s + about[0], -y * s + z * c + about[1])  # positive: towards the front


def seated(p, b, steer=True):
    side = 1 if b in (4, 5, 8, 9) else -1
    if b in (7, 9): p = turn(p, (.475, 0), -1.15)
    if b >= 6: return turn(p, (.88, 0), 1.42)
    if b in (3, 5): p = turn(p, (1.125, 0), .95)
    if b >= 2: p = turn(p, (1.40, 0), .62); x, z = p[0] - side * .19, p[2]; a = -side * .24; p = A(x * math.cos(a) + z * math.sin(a) + side * .19, p[1], z * math.cos(a) - x * math.sin(a))
    if b == 1: p = turn(p, (1.46, .01), .12)
    return turn(p, (.88, 0), -.16)


def pose(o, woman=False):
    P = {1: 0, 2: 0, 4: 0, 6: 0, 8: 0, 3: 2, 5: 4, 7: 6, 9: 8, 0: 0}; keep = [v.normal.copy() for v in o.data.vertices]
    for v in o.data.vertices: p = A(v.co.x, v.co.z, -v.co.y); b, w = weights(p, woman, o.name[:3] != 'low'); q = seated(p, b) * w + seated(p, P[b]) * (1 - w); v.co = B(*[float(t) for t in q])
    o.data.update(); o.data.normals_split_custom_set_from_vertices([v.normal.copy() for v in o.data.vertices]); return o


def rows(objects, occl, zone, table, bones=True, woman=False):
    for o in objects:
        me = o.data
        if not me.has_custom_normals: me.set_sharp_from_angle(angle=math.radians(40))
        me.calc_loop_triangles(); N = me.corner_normals; row = table.setdefault(zone, []); seen = {}
        for t in me.loop_triangles:
            for l in t.loops:
                i = me.loops[l].vertex_index; n = N[l].vector; key = (i, round(n.x, 2), round(n.y, 2), round(n.z, 2)); c = me.vertices[i].co
                if key not in seen: p = (c.x, c.z, -c.y); b, w = ((1, 1.) if zone in ('hat', 'glasses', 'hair', 'long') else (0, 1.) if zone in ('bag', 'skirt') else weights(p, woman, zone != 'low')) if bones else (0, 1.); seen[key] = (*p, n.x, n.z, -n.y, b / 16, w, occl(c, n))
                row.append(seen[key])


def export(path):
    out = {}
    for woman in (False, True):
        for far in (False, True):
            parts = person(woman, far); solid = [o for z in ('skin', 'hair') for o in parts[z]]; at = occlusion(solid, 32, .28); table = {}
            for z, list_ in parts.items(): rows(list_, at, z, table, True, woman)
            out[('woman' if woman else 'man') + ('-far' if far else '')] = table
        ZN = {'skin': 1500, 'top': 520, 'low': 260, 'hair': 200, 'shoe': 120, 'long': 160}; fresh(); parts = {z: [pose(o, woman) for o in mesh_of(z, woman, n)] for z, n in ZN.items() if woman or z != 'long'}; parts['glasses'] = [pose(o, woman) for o in glasses(1)]; at = occlusion([o for l in parts.values() for o in l], 32, .28); table = {}
        for z, list_ in parts.items(): rows(list_, at, z, table, False)
        out['driver-' + ('woman' if woman else 'man')] = table
    write_glb(path, out)


if __name__ == '__main__':
    a = sys.argv
    if '--glb' in a: export(a[a.index('--glb') + 1])
    if '--render' in a:
        import hero as H
        i = a.index('--render')
        for n in a[i + 2].split(','):
            woman = 'woman' in n; far = 'far' in n
            if 'driver' in n: fresh(); parts = {z: [pose(o, woman) for o in mesh_of(z, woman, c)] for z, c in {'skin': 1500, 'top': 520, 'low': 260, 'hair': 200, 'shoe': 120}.items()}
            else: parts = person(woman, far)
            H.look(); C = {'skin': (.60, .33, .20), 'top': (.75, .74, .68), 'low': (.06, .16, .32), 'hair': (.03, .018, .010), 'long': (.03, .018, .010), 'shoe': (.6, .6, .58), 'skirt': (.6, .10, .08), 'hat': (.5, .35, .17), 'glasses': (.01, .01, .01), 'bag': (.4, .25, .12)}
            for z, l in parts.items():
                t = bpy.data.materials.new(z); t.use_nodes = True; b = next(q for q in t.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*C[z], 1); b.inputs['Roughness'].default_value = .6
                for o in l:
                    o.data.materials.clear(); o.data.materials.append(t); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
                    if z in ('hat', 'bag', 'long') and 'full' not in n: o.hide_render = True
                    if z == 'low' and 'full' in n: o.hide_render = True
                    if z in ('skirt', 'glasses'): o.hide_render = 'full' not in n
            print(n, {z: sum(len(o.data.polygons) for o in l) for z, l in parts.items()})
            H.VIEWS.update({'pf': ((1.3, 1.35, -3.0), (0, .92, 0), 34, (500, 900)), 'pr': ((-1.4, 1.3, 2.9), (0, .92, 0), 34, (500, 900)), 'ph': ((.42, 1.68, -.95), (0, 1.60, 0), 26, (500, 900))}); H.render(a[i + 1] + n + '-pf.png', 'pf', 16); H.render(a[i + 1] + n + '-pr.png', 'pr', 16); H.render(a[i + 1] + n + '-ph.png', 'ph', 16)
