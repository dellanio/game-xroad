"""The hero car, modelled in Blender: control cage + Catmull-Clark, boolean cuts, normals taken from the uncut shell.

    pip install bpy==5.3.1
    python tools/blender/hero.py [--render out.png avenue|beach|splash|side|front] [--glb out.glb]

Everything is written in the game's axes (x right, y up, nose at -z, metres) and turned into Blender's by B().
"""
import sys, math
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

B = lambda x, y, z: (x, -z, y)
MATS = ['paint', 'glass', 'black', 'lamp', 'grille', 'chrome', 'gloss', 'dark', 'fog', 'plate', 'rubber', 'rim', 'letters', 'head', 'slat', 'carbon']

# ---------------------------------------------------------------- the shell: points the finished surface passes through
ROWS = [2.19, 2.11, 1.92, 1.62, 1.29, 0.95, 0.60, 0.25, -0.10, -0.45, -0.78, -1.05, -1.29, -1.55, -1.80, -2.02, -2.16]
# column by column, for every row from tail to nose: (x, y)
C0 = [(0, y) for y in (.800, .806, .800, .838, .905, .975, 1.040, 1.078, 1.080, 1.025, .868, .742, .690, .645, .590, .525, .460)]
C1 = [(.26, y) for y in (.800, .806, .800, .838, .903, .972, 1.036, 1.073, 1.075, 1.020, .862, .737, .686, .641, .586, .521, .456)]
C2 = [(.60, .797), (.615, .803), (.62, .802), (.60, .840), (.57, .898), (.55, .960), (.53, 1.015), (.51, 1.050), (.50, 1.052), (.505, .990), (.55, .832), (.555, .722), (.54, .678), (.50, .634), (.45, .580), (.40, .515), (.36, .450)]
C3 = [(.71, .794), (.715, .799), (.715, .796), (.695, .820), (.675, .855), (.665, .897), (.655, .930), (.648, .950), (.645, .950), (.652, .900), (.67, .795), (.645, .733), (.62, .712), (.58, .672), (.53, .610), (.46, .536), (.41, .461)]
C4 = [(.79, .789), (.795, .794), (.795, .797), (.785, .818), (.775, .834), (.785, .820), (.790, .790), (.785, .772), (.782, .765), (.778, .757), (.758, .772), (.735, .795), (.715, .792), (.675, .745), (.61, .660), (.52, .565), (.46, .472)]
C5 = [(.87, .775), (.878, .784), (.888, .808), (.900, .848), (.908, .868), (.905, .846), (.892, .806), (.880, .778), (.876, .764), (.876, .764), (.876, .798), (.868, .842), (.860, .848), (.828, .812), (.756, .728), (.650, .618), (.552, .490)]
C6 = [(.935, .735), (.950, .738), (.985, .752), (1.018, .782), (1.032, .795), (1.018, .776), (.985, .748), (.962, .728), (.952, .718), (.952, .718), (.962, .744), (.978, .778), (.984, .782), (.962, .750), (.905, .670), (.802, .568), (.690, .452)]
# the flank: levels under the edge column
S1 = [(.955, .640), (.972, .642), (1.010, .652), (1.042, .665), (1.055, .670), (1.040, .655), (1.005, .632), (.980, .615), (.970, .605), (.970, .605), (.982, .618), (1.000, .640), (1.008, .642), (.992, .618), (.940, .556), (.842, .474), (.728, .390)]
S2 = [(.945, .505), (.965, .505), (1.005, .507), (1.036, .510), (1.046, .510), (1.026, .505), (.975, .488), (.945, .472), (.938, .466), (.942, .466), (.966, .474), (.992, .484), (1.000, .486), (.986, .470), (.940, .430), (.848, .376), (.738, .320)]
S3 = [(.915, .370), (.940, .365), (.980, .355), (1.010, .350), (1.020, .350), (1.000, .345), (.960, .335), (.938, .325), (.932, .322), (.936, .322), (.950, .328), (.966, .332), (.970, .332), (.955, .325), (.912, .305), (.832, .280), (.730, .250)]
S4 = [(.870, .245), (.900, .238), (.945, .225), (.975, .215), (.985, .212), (.970, .208), (.945, .203), (.932, .200), (.930, .200), (.930, .200), (.936, .200), (.942, .200), (.940, .200), (.920, .198), (.878, .192), (.800, .185), (.700, .180)]
S5 = [(.800, .180), (.830, .175), (.870, .165), (.895, .155), (.900, .150), (.890, .148), (.875, .146), (.868, .145), (.866, .145), (.866, .145), (.870, .145), (.872, .145), (.870, .145), (.850, .145), (.810, .145), (.735, .145), (.640, .145)]
TOP, SIDE = [C0, C1, C2, C3, C4, C5, C6], [C6, S1, S2, S3, S4, S5]
# tail and nose faces, level by level: height at the centre, how far the face steps in from the edge row
TAIL_Y, TAIL_Z = [.800, .728, .560, .385, .255, .180], [0, .012, .040, .062, .110, .200]
NOSE_Y, NOSE_Z = [.460, .395, .325, .255, .185, .145], [0, .010, .012, .030, .075, .140]


def tail_curve(x): return 0.205 * (abs(x) / 0.935) ** 2.7
def nose_curve(x): return 0.42 * (abs(x) / 0.72) ** 2.1


def shell_targets():
    """Box topology: top, flanks, tail, nose, floor share their edges. Returns points and quads for the whole car."""
    ni, nj, nk = len(TOP) - 1, len(SIDE) - 1, len(ROWS) - 1
    tw = [1, .92, .62, .25, .05] + [0] * 20; nw = ([1, .86, .55, .25, .08] + [0] * 20)[:nk + 1]
    idx, pts, quads = {}, [], []
    def put(key, p):
        if key not in idx: idx[key] = len(pts); pts.append(p)
        return idx[key]
    def P(i, j, k):  # i across (signed), j level down, k row
        s, a = (-1 if i < 0 else 1), abs(i)
        def zof(x, k): return ROWS[k] - tail_curve(x) * tw[k] + nose_curve(x) * nw[nk - k]
        if j == 0: x, y = TOP[a][k]; return (s * x, y, zof(x, k))
        if a == ni and j <= nj:
            x, y = SIDE[j][k]; z = zof(TOP[ni][k][0], k); step = (TAIL_Z[j] * .55 if k == 0 else 0) - (NOSE_Z[j] * .55 if k == nk else 0); return (s * x, y, z - step)
        if k == 0 or k == nk:
            e = SIDE[j][k]; f = TOP[a][k][0] / TOP[ni][k][0]; x = e[0] * f; w = f ** 3; yc = (TAIL_Y if k == 0 else NOSE_Y)[j]; y = yc + (e[1] - yc) * w + ((TOP[a][k][1] - TOP[0][k][1]) * (1 - w) * (1 - j / nj))
            if j == nj: y = yc + (e[1] - yc) * w
            d = (TAIL_Z if k == 0 else NOSE_Z)[j] * (1 - .45 * w); return (s * x, y, zof(TOP[a][k][0], k) + (-d if k == 0 else d))
        x5, y5 = SIDE[nj][k]; f = TOP[a][k][0] / TOP[ni][k][0]; return (s * x5 * f, y5 - .012 * (1 - f), zof(x5 * f, k))
    def V(i, j, k): return put((i, j, k), P(i, j, k))
    for i in range(-ni, ni):
        for k in range(nk):
            quads.append((V(i, 0, k), V(i + 1, 0, k), V(i + 1, 0, k + 1), V(i, 0, k + 1)))
            quads.append((V(i, nj, k), V(i, nj, k + 1), V(i + 1, nj, k + 1), V(i + 1, nj, k)))
        for j in range(nj):
            quads.append((V(i, j, 0), V(i, j + 1, 0), V(i + 1, j + 1, 0), V(i + 1, j, 0)))
            quads.append((V(i, j, nk), V(i + 1, j, nk), V(i + 1, j + 1, nk), V(i, j + 1, nk)))
    for k in range(nk):
        for j in range(nj):
            quads.append((V(ni, j, k), V(ni, j + 1, k), V(ni, j + 1, k + 1), V(ni, j, k + 1)))
            quads.append((V(-ni, j, k), V(-ni, j, k + 1), V(-ni, j + 1, k + 1), V(-ni, j + 1, k)))
    lip = [(idx[(i, 0, 0)], idx[(i + 1, 0, 0)], 1 - max(abs(i + .5) - 4.2, 0) / 2.4) for i in range(-ni, ni)]
    return np.array(pts), quads, lip


def interpolating_cage(target, quads):
    """Moves the cage until its limit surface goes through the target points."""
    n = len(target); E = [set() for _ in range(n)]; F = [[] for _ in range(n)]
    for q in quads:
        for a in range(4): E[q[a]] |= {q[(a + 1) % 4], q[a - 1]}; F[q[a]].append(q[(a + 2) % 4])
    M = np.zeros((n, n))
    for v in range(n):
        m = len(E[v]); d = m * (m + 5); M[v, v] = m * m / d
        for e in E[v]: M[v, e] += 4 / d
        for f in F[v]: M[v, f] += 1 / d
    cage = target.copy()
    for _ in range(14): cage += .8 * (target - M @ cage)
    return cage


# ---------------------------------------------------------------- Blender helpers
def materials():
    for m in MATS:
        if m not in bpy.data.materials: bpy.data.materials.new(m)
    return [bpy.data.materials[m] for m in MATS]


def obj(name, verts, faces, mat='black', smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata([B(*v) for v in verts], [], faces); me.update()
    for m in materials(): me.materials.append(m)
    me.polygons.foreach_set('material_index', [MATS.index(mat)] * len(me.polygons)); me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def recalc(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o


def apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); old = o.data; o.data = me; bpy.data.meshes.remove(old); return o


def boolean(a, b, op='DIFFERENCE', keep=False):
    m = a.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.object = b; m.solver = 'MANIFOLD'; apply(a)
    if not keep: bpy.data.objects.remove(b)
    return a


def copy(o, name, scale=(1, 1, 1), move=(0, 0, 0), about=(0, .5, 0)):
    c = bpy.data.objects.new(name, o.data.copy()); bpy.context.scene.collection.objects.link(c); a = Vector(B(*about))
    s = Matrix.Diagonal((scale[0], scale[2], scale[1], 1)); c.data.transform(Matrix.Translation(Vector(B(*move)) + a) @ s @ Matrix.Translation(-a)); return c


def spline(points, per=10, closed=True):
    """Rounded outline through corner points: (u, v) or (u, v, r) with r the corner radius."""
    out = []; n = len(points)
    for i, p in enumerate(points):
        r = p[2] if len(p) > 2 else 0; q = np.array(p[:2], float)
        if not r: out.append(tuple(q)); continue
        a, b = np.array(points[i - 1][:2], float) - q, np.array(points[(i + 1) % n][:2], float) - q; la, lb = np.linalg.norm(a), np.linalg.norm(b); r = min(r, la * .49, lb * .49); s, e = q + a / la * r, q + b / lb * r
        for t in np.linspace(0, 1, per): out.append(tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * q + t * t * e))
    return out


def dense(outline, step=.02):
    out = []
    for i, p in enumerate(outline):
        q = outline[(i + 1) % len(outline)]; n = max(1, int(math.dist(p, q) / step))
        for t in range(n): out.append((p[0] + (q[0] - p[0]) * t / n, p[1] + (q[1] - p[1]) * t / n))
    return out


def prism(outline, a, b, axis, mat='black'):
    """Solid from an outline. axis z: (x, y) extruded in z; axis x: (z, y) in x; axis y: (x, z) in y."""
    put = {'z': lambda u, v, w: (u, v, w), 'x': lambda u, v, w: (w, v, u), 'y': lambda u, v, w: (u, w, v)}[axis]; n = len(outline)
    vs = [put(u, v, a) for u, v in outline] + [put(u, v, b) for u, v in outline]
    fs = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return recalc(obj('prism', vs, fs, mat))


def paint_faces(o, mat): o.data.polygons.foreach_set('material_index', [MATS.index(mat)] * len(o.data.polygons)); return o


def recess(body, shell, outline, a, b, axis, floor, wall='black', scale=(1, 1, 1), move=(0, 0, 0)):
    """Sinks an area of the body: the bottom keeps the curve of the shell."""
    inner = paint_faces(copy(shell, 'inner', scale, move), floor); c = prism(dense(outline), a, b, axis, wall); boolean(c, inner); boolean(body, c)


def both(fn):
    for s in (1, -1): fn(s)


def lathe(profile, centre, seg=40, mat='chrome', axis='z'):
    """(radius, along) turned around an axis."""
    vs, fs = [], []; n = len(profile)
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for r, h in profile:
            u, v = math.cos(a) * r, math.sin(a) * r; p = {'z': (u, v, h), 'x': (h, u, v)}[axis]; vs.append((p[0] + centre[0], p[1] + centre[1], p[2] + centre[2]))
    for i in range(seg):
        for k in range(n - 1): a, b = i * n + k, ((i + 1) % seg) * n + k; fs.append((a, b, b + 1, a + 1))
    return recalc(obj('lathe', vs, fs, mat, True))


def rounded_box(size, centre, r, mat, rot=(0, 0, 0), seg=3):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); w, h, d = size
    for v in bm.verts: v.co = Vector((v.co.x * w, v.co.y * d, v.co.z * h))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    me = bpy.data.meshes.new('box'); R = Matrix.Rotation(rot[1], 4, 'Z') @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(-rot[2], 4, 'Y'); bm.transform(Matrix.Translation(Vector(B(*centre))) @ R); bm.to_mesh(me); bm.free()
    for m in materials(): me.materials.append(m)
    me.polygons.foreach_set('material_index', [MATS.index(mat)] * len(me.polygons)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new('box', me); bpy.context.scene.collection.objects.link(o); return o


def ray(tree, o, d):
    hit = tree.ray_cast(Vector(B(*o)), Vector(B(*d))); return None if hit[0] is None else (hit[0].x, hit[0].z, -hit[0].y)


# ---------------------------------------------------------------- build
R_TYRE, FRONT, REAR = .345, -1.29, 1.29

def lower_edge(x): return .318 + min(.198 * (abs(x) / .885) ** 7.5, .215)
def grille_low(x): return lower_edge(x) + .017
def grille_top(x): return .512 + .050 * (abs(x) / .88) ** 2.2


def build(level=3):
    bpy.ops.wm.read_factory_settings(use_empty=True); materials()
    target, quads, lip = shell_targets(); cage = interpolating_cage(target, quads); shell = recalc(obj('shell', cage, quads, 'paint', True))
    me = shell.data; at = me.attributes.new('crease_edge', 'FLOAT', 'EDGE'); look = {tuple(sorted((a, b))): w for a, b, w in lip}
    for e in me.edges: at.data[e.index].value = .55 * look.get(tuple(sorted(e.vertices)), 0)
    m = shell.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = level; m.use_limit_surface = True; apply(shell)
    tree = BVHTree.FromObject(shell, bpy.context.evaluated_depsgraph_get()); body = copy(shell, 'body')

    # wheel arches
    for zc in (FRONT, REAR):
        for s in (1, -1):
            r, x0 = (.374, .67) if zc < 0 else (.388, .58)
            c = lathe([(0, s * x0), (r, s * x0), (r, s * 1.3), (0, s * 1.3)], (0, .352, zc), 72, 'dark', 'x'); bm = bmesh.new(); bm.from_mesh(c.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(c.data); bm.free(); boolean(body, c)

    X = np.linspace(-1.12, 1.12, 113)
    # black valance under a red lip, all around the tail
    recess(body, shell, [(x, lower_edge(x)) for x in X] + [(1.12, .05), (-1.12, .05)], 1.78, 2.6, 'z', 'black', 'black', (.975, 1, 1), (0, 0, -.022))
    # open corners: the tyres show from behind
    for s in (1, -1): boolean(body, prism(dense([(s * .705, .05), (s * 1.3, .05), (s * 1.3, .512)] + [(s * x, lower_edge(x) - .020) for x in np.linspace(.95, .705, 14)]), 1.50, 2.6, 'z', 'black'))
    # honeycomb: a wide smile
    G = [x for x in np.linspace(-.893, .893, 90)]
    recess(body, shell, [(x, min(grille_low(x), grille_top(x) - .004)) for x in G] + [(x, grille_top(x)) for x in reversed(G)], 1.7, 2.6, 'z', 'grille', 'black', (1, 1, 1), (0, 0, -.045))
    # one lamp from corner to corner: tall ends, slim middle
    lampy = lambda x: .012 * (x / .9) ** 2 * -1
    L = [(-.912, .614, .012), (-.66, .616, .006), (-.625, .640, .008), (.625, .640, .008), (.66, .616, .006), (.912, .614, .012), (.920, .702, .014), (.70, .708), (-.70, .708), (-.920, .702, .014)]
    recess(body, shell, [(u, v + lampy(u)) for u, v in dense(spline(L), .03)], 1.6, 2.6, 'z', 'lamp', 'black', (1, 1, 1), (0, 0, -.012))
    # rear window
    recess(body, shell, spline([(-.402, .50, .035), (.402, .50, .035), (.402, 1.86, .03), (-.402, 1.86, .03)]), .55, 1.3, 'y', 'dark', 'black', (1, 1, 1), (0, -.050, 0))
    # windscreen and side windows
    recess(body, shell, spline([(-.47, -.335, .05), (0, -.375, .2), (.47, -.335, .05), (.615, -.80, .06), (0, -.985, .3), (-.615, -.80, .06)]), .6, 1.3, 'y', 'glass', 'black', (1, 1, 1), (0, -.007, 0))
    for s in (1, -1): recess(body, shell, spline([(-.70, .800, .03), (-.335, .995, .08), (.20, 1.012, .10), (.50, .945, .05), (.44, .802, .04)]), s * .45, s * 1.2, 'x', 'glass', 'black', (1, 1, 1), (-s * .009, 0, 0))
    # air intake behind the door, sills
    for s in (1, -1):
        recess(body, shell, spline([(.40, .625, .02), (.80, .680, .05), (.815, .40, .05), (.62, .34, .05)]), s * .7, s * 1.3, 'x', 'dark', 'black', (1, 1, 1), (-s * .07, 0, 0))
        recess(body, shell, [(-.93, .255), (.93, .275), (.93, .05), (-.93, .05)], s * .6, s * 1.3, 'x', 'black', 'black', (1, 1, 1), (-s * .012, 0, 0))
    # nose: mouth, lamps
    recess(body, shell, spline([(-.62, .335, .05), (.62, .335, .05), (.52, .215, .05), (-.52, .215, .05)]), -2.6, -1.7, 'z', 'dark', 'black', (1, 1, 1), (0, 0, .07))
    for s in (1, -1): recess(body, shell, spline([(s * .44, -1.985, .03), (s * .70, -1.80, .03), (s * .76, -1.60, .02), (s * .56, -1.80, .04)]), .4, 1, 'y', 'glass', 'black', (1, 1, 1), (0, -.010, 0))
    finish(body, shell, tree)
    body.data.polygons.foreach_get('material_index', (mi := np.zeros(len(body.data.polygons), int))); cs = np.array([(f.center.z, f.normal.z) for f in body.data.polygons]); zs = np.array([-f.center.y for f in body.data.polygons]); mi[(mi == 0) & (((cs[:, 0] < .235) & (cs[:, 1] < -.15)) | (cs[:, 0] < .205) | ((cs[:, 0] < .30) & (zs > 1.5)))] = MATS.index('black'); body.data.polygons.foreach_set('material_index', mi)
    parts = [body] + details(tree)
    return body, parts, shell


def finish(o, shell, tree):
    """Drops the floor and gives painted and glazed areas the normals of the uncut shell: cuts then leave no trace in the reflections."""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.93 and f.calc_center_median().z < .2], context='FACES'); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    sm = shell.data; tris = sm.loop_triangles; sm.calc_loop_triangles(); vn = [v.normal.copy() for v in sm.vertices]; co = [v.co for v in sm.vertices]; T = BVHTree.FromPolygons(co, [tuple(t.vertices) for t in sm.loop_triangles]); TV = [tuple(t.vertices) for t in sm.loop_triangles]
    from mathutils.geometry import barycentric_transform
    ex, ey, ez = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)); cache = {}; normals = [None] * len(me.loops); soft = {MATS.index(m) for m in ('paint', 'glass', 'lamp', 'grille', 'black', 'dark', 'head')}
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); vsm = [v.normal.copy() for v in me.vertices]
    def at(v):
        if v not in cache:
            p, n, t, d = T.find_nearest(me.vertices[v].co); a, b, c = TV[t]; w = barycentric_transform(p, co[a], co[b], co[c], ex, ey, ez); cache[v] = ((vn[a] * w.x + vn[b] * w.y + vn[c] * w.z).normalized(), d)
        return cache[v]
    for f in me.polygons:
        for l in f.loop_indices:
            n, d = at(me.loops[l].vertex_index); normals[l] = n if (f.material_index in soft and f.normal.dot(n) > .80) else f.normal.copy()
    me.normals_split_custom_set(normals)


def details(tree):
    out = []; tail = lambda x, y: ray(tree, (x, y, 3), (0, 0, -1)); top = lambda x, z: ray(tree, (x, 2, z), (0, -1, 0))
    # louvres
    N = 11; z0, z1 = .53, 1.83
    for i in range(N):
        z = z0 + (z1 - z0) * (i + .5) / N; w = .392; cs = []; steps = 12; dz = (z1 - z0) / N
        slope = math.atan2(top(0, z - .05)[1] - top(0, z + .05)[1], .1); a = slope - .10
        prof = [(-dz * .37, .003), (-dz * .31, .0075), (dz * .31, .0075), (dz * .36, .003), (dz * .36, -.004), (-dz * .37, -.004)]
        vs, fs = [], []
        for s in range(steps + 1):
            x = w * (2 * s / steps - 1); h = top(x, z); y = h[1] - .012
            for u, v in prof: vs.append((x, y - math.sin(a) * u + math.cos(a) * v, z + math.cos(a) * u + math.sin(a) * v))
        n = len(prof)
        for s in range(steps):
            for q in range(n): r = (q + 1) % n; fs.append((s * n + q, s * n + r, (s + 1) * n + r, (s + 1) * n + q))
        out.append(recalc(obj('slat', vs, fs, 'slat')))
    for x0 in (-.135, .135): out.append(strip_along([(x0 * (1 + .05 * t), top(x0, .52 + 1.31 * t)[1] - .004, .52 + 1.31 * t) for t in np.linspace(0, 1, 14)], .006, .010, 'black'))
    for s in (1, -1): out.append(strip_along([(s * (.393), top(s * .40, .50 + 1.34 * t)[1] - .002, .50 + 1.34 * t) for t in np.linspace(0, 1, 16)], .010, .014, 'black'))
    # exhausts
    for s in (1, -1):
        x, y = s * .327, .408; z = tail(x, y)[2]
        out.append(lathe([(.086, -.06), (.088, .000), (.082, .010), (.070, .010), (.070, -.02)], (x, y, z - .004), 44, 'black'))
        out.append(lathe([(.066, -.08), (.0675, .030), (.0665, .038), (.0625, .041), (.058, .038), (.056, .030), (.054, -.036)], (x, y, z), 44, 'chrome'))
        out.append(lathe([(.0535, -.015), (.052, -.036), (0, -.036)], (x, y, z), 32, 'dark'))
    # plate and its frame
    z = tail(0, .43)[2]; out.append(rounded_box((.346, .182, .03), (0, .413, z - .012), .008, 'black')); q = .1625
    P = [(-q, .332, z + .0055), (q, .332, z + .0055), (q, .494, z + .0055), (-q, .494, z + .0055)]; p = obj('plate', P, [(0, 1, 2, 3)], 'plate'); recalc_to(p, (0, 0, 1)); uv(p, [(0, 0), (1, 0), (1, 1), (0, 1)]); out.append(p)
    # letters: a strip on the red band
    xs = np.linspace(-.19, .19, 13); vs = [(x, y, tail(x, y)[2] + .0015) for x in xs for y in (.538, .588)]; fs = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(12)]; o = obj('letters', vs, fs, 'letters', True); recalc_to(o, (0, 0, 1)); uv(o, None, lambda v: ((v[0] + .19) / .38, (v[1] - .538) / .05)); out.append(o)
    # diffuser
    prof = [(2.095, .330), (2.10, .300), (2.03, .235), (1.90, .185), (1.62, .150)]; vs, fs = [], []; xs = np.linspace(-.66, .66, 15)
    for x in xs:
        for z, y in prof: vs.append((x, y + .03 * (abs(x) / .7) ** 4, z - .05 * (abs(x) / .7) ** 3))
    n = len(prof)
    for i in range(14):
        for k in range(n - 1): fs.append((i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k))
    o = obj('diffuser', vs, fs, 'carbon', True); recalc_to(o, (0, -.3, 1)); out.append(o)
    for x in (-.60, -.40, -.20, 0, .20, .40, .60):
        if x == 0: continue
        z = -.05 * (abs(x) / .7) ** 3; out.append(prism(spline([(2.125 + z, .318, .01), (2.135 + z, .262, .01), (2.09 + z, .168, .02), (1.75 + z, .118, .02), (1.70 + z, .30)]), x - .007, x + .007, 'x', 'carbon'))
    out.append(rounded_box((.078, .070, .05), (0, .236, 2.045), .008, 'black')); out.append(rounded_box((.056, .048, .03), (0, .236, 2.066), .006, 'fog'))
    # mirrors
    for s in (1, -1):
        out.append(mirror(s))
        out.append(strip_along([(s * .80, .775, -.50), (s * .90, .800, -.485), (s * 1.02, .850, -.465)], .012, .024, 'gloss'))
        g = rounded_box((.198, .092, .010), (s * 1.095, .872, -.3985), .004, 'slat', (.05, s * -.10, 0)); out.append(g)
    # light strip in the headlamps
    for s in (1, -1):
        pts = [(s * (.50 + .20 * t), -1.90 + .20 * t + .05 * math.sin(t * 3.1)) for t in np.linspace(0, 1, 9)]; out.append(strip_along([(x, top(x, z)[1] - .005, z) for x, z in pts], .006, .006, 'head'))
    return out


def recalc_to(o, d):
    bm = bmesh.new(); bm.from_mesh(o.data); D = Vector(B(*d))
    for f in bm.faces:
        if f.normal.dot(D) < 0: f.normal_flip()
    bm.to_mesh(o.data); bm.free()


def uv(o, corners=None, fn=None):
    L = o.data.uv_layers.new(name='UVMap')
    for f in o.data.polygons:
        for l in f.loop_indices: v = o.data.loops[l].vertex_index; c = o.data.vertices[v].co; L.data[l].uv = corners[v] if corners else fn((c.x, c.z, -c.y))


def strip_along(path, w, h, mat):
    """Bar with a rectangular section along a path."""
    vs, fs = [], []; n = len(path)
    for i, p in enumerate(path):
        a, b = np.array(path[max(i - 1, 0)]), np.array(path[min(i + 1, n - 1)]); t = (b - a) / np.linalg.norm(b - a); side = np.cross(t, (0, 1, 0)); side /= np.linalg.norm(side); up = np.cross(side, t); p = np.array(p)
        for u, v in ((-1, -1), (1, -1), (1, .6), (.5, 1), (-.5, 1), (-1, .6)): vs.append(tuple(p + side * u * w + up * v * h * .5))
    m = 6
    for i in range(n - 1):
        for k in range(m): fs.append((i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k))
    fs += [tuple(range(m)), tuple(range((n - 1) * m, n * m))]; return recalc(obj('strip', vs, fs, mat))


def mirror(s):
    """Superellipsoid housing, flat towards the driver."""
    vs, fs = [], []; U, V = 28, 14; sg = lambda c, e: math.copysign(abs(c) ** e, c)
    for j in range(V + 1):
        a = -math.pi / 2 + math.pi * j / V
        for i in range(U):
            b = 2 * math.pi * i / U; x, y, z = .128 * sg(math.cos(b), .62) * sg(math.cos(a), .7), .066 * sg(math.sin(b), .62) * sg(math.cos(a), .7), .075 * sg(math.sin(a), 1)
            if z > .02: z = .02 + (z - .02) * .15
            x *= 1 - .25 * max(-z / .075, 0) ** 2; y *= 1 - .25 * max(-z / .075, 0) ** 2; vs.append((s * 1.095 + x * 1.0 + s * .02 * y, .872 + y, -.425 + z * 1.25 - s * x * .10))
    for j in range(V):
        for i in range(U): fs.append((j * U + i, j * U + (i + 1) % U, (j + 1) * U + (i + 1) % U, (j + 1) * U + i))
    o = recalc(obj('mirror', vs, fs, 'gloss', True)); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free(); return o


def wheel(width=.30, r=R_TYRE):
    """One wheel around x, outside at +x: tyre with four grooves, dished rim, five split spokes."""
    h = width / 2; g = .011; t = [(.245, h * .80), (.262, h * .93), (.300, h * 1.0), (.325, h * .97), (r - .006, h * .86), (r, h * .74)]
    for a, b in ((.52, .44), (.19, .10), (-.10, -.19), (-.44, -.52)): t += [(r, h * a), (r - g, h * a - .001), (r - g, h * b + .001), (r, h * b)]
    t += [(r, -h * .74), (r - .006, -h * .86), (.325, -h * .97), (.300, -h), (.245, -h * .80)]
    parts = [lathe(t, (0, 0, 0), 72, 'rubber', 'x')]
    parts.append(lathe([(.225, -h * .7), (.232, h * .66), (.247, h * .74), (.252, h * .83), (.247, h * .86), (.238, h * .82), (.226, h * .55), (.214, h * .2), (.210, -h * .6)], (0, 0, 0), 72, 'rim', 'x'))
    parts.append(lathe([(0, h * .1), (.20, h * .08), (.215, -h * .2)], (0, 0, 0), 40, 'dark', 'x'))
    parts.append(lathe([(0, h * .60), (.030, h * .60), (.036, h * .56), (.060, h * .50), (.066, h * .2)], (0, 0, 0), 30, 'rim', 'x'))
    for k in range(5):
        for d in (-1, 1):
            a0 = 2 * math.pi * k / 5; vs, fs = [], []; n = 8
            for i in range(n + 1):
                q = i / n; rr = .040 + (.232 - .040) * q; a = a0 + d * (.16 + .13 * q); w = .021 - .005 * q; x = h * (.50 + .10 * q + .12 * q * q)
                c, s = math.cos(a), math.sin(a); tx, ty = -s, c
                for u, v in ((-1, -.030), (-1, -.004), (-.55, .004), (.55, .004), (1, -.004), (1, -.030)): vs.append((x + v, c * rr + tx * u * w, s * rr + ty * u * w))
            for i in range(n):
                for e in range(6): f = (e + 1) % 6; fs.append((i * 6 + e, i * 6 + f, (i + 1) * 6 + f, (i + 1) * 6 + e))
            parts.append(recalc(obj('spoke', vs, fs, 'rim')))
    return parts


# ---------------------------------------------------------------- pictures, to compare with the references
def look():
    def m(name, color, rough, metal=0, coat=0, emit=None):
        t = bpy.data.materials[name]; t.use_nodes = True; b = next(n for n in t.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .03
        if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1
    m('paint', (.42, .004, .004), .38, .25, 1); m('glass', (.01, .013, .016), .04, 0, 1); m('black', (.012, .012, .013), .5); m('dark', (.004, .004, .004), .9); m('lamp', (.10, .002, .003), .15, 0, 1, (.55, .03, .02)); m('grille', (.02, .02, .022), .5); m('chrome', (.7, .72, .74), .12, 1); m('gloss', (.008, .008, .009), .12, 0, 1); m('fog', (.5, .01, .01), .3, 0, 0, (.9, .03, .02)); m('plate', (.7, .72, .66), .4); m('rubber', (.02, .02, .021), .85); m('rim', (.32, .33, .35), .25, 1); m('letters', (.7, .7, .72), .3, .5); m('head', (.5, .52, .55), .06, .3, 1); m('slat', (.05, .06, .075), .22, .5); m('carbon', (.022, .023, .025), .45)


VIEWS = {  # camera, target, vertical field of view, size
    'avenue': ((-.09, 1.50, 6.46), (-.09, 1.25, 0.2), 0, (960, 560)), 'beach': ((.55, 1.42, 6.45), (.10, .62, 0), 21, (960, 560)), 'splash': ((-2.0, 2.0, 6.0), (0, .55, .3), 22, (960, 560)),
    'side': ((9, 1.1, .8), (0, .55, 0), 20, (1100, 420)), 'front': ((3.4, 1.5, -5.6), (0, .5, -.2), 26, (960, 560)), 'top': ((-3.2, 3.0, 4.6), (0, .6, .5), 26, (960, 560)), 'close': ((1.5, 1.05, 4.3), (.25, .55, 1.7), 24, (960, 560))}


def render(path, view, samples=48):
    look(); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    if 'cam' not in bpy.data.objects:
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; sky = nt.nodes.new('ShaderNodeTexSky'); sky.sun_elevation = math.radians(52); sky.sun_rotation = math.radians(215); sky.sun_size = math.radians(1.5); bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); bg.inputs[1].default_value = .075; nt.links.new(sky.outputs[0], bg.inputs[0])
        g = obj('ground', [(-60, 0, 60), (60, 0, 60), (60, 0, -60), (-60, 0, -60)], [(0, 1, 2, 3)], 'black'); t = bpy.data.materials.new('ground'); t.use_nodes = True; next(n for n in t.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.10, .10, .105, 1); g.data.materials.clear(); g.data.materials.append(t)
        for i in range(9):  # something for the paint to mirror
            for s in (-1, 1):
                h = 7 + (i * 7 % 5) * 1.6; o = rounded_box((8, h, 11), (s * 17, h / 2, 40 - i * 12), .05, 'black'); t = bpy.data.materials.new('wall'); t.use_nodes = True; next(n for n in t.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = ((.75, .55, .42, 1), (.45, .68, .6, 1), (.75, .66, .4, 1))[i % 3] if s < 0 else (.07, .13, .04, 1); o.data.materials.clear(); o.data.materials.append(t)
        c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); sc.collection.objects.link(o); sc.camera = o
    cam = bpy.data.objects['cam']; p, q, fov, size = VIEWS[view]; sc.render.resolution_x, sc.render.resolution_y = size; cam.location = B(*p)
    if view == 'avenue':  # the same lens and crop as the first reference
        f = 984 * 2; cam.data.sensor_width = 36; cam.data.lens = f / 960 * 36; cam.rotation_euler = (math.pi / 2, 0, 0); cam.data.shift_y = -((700 - 510) * 2 / 960); cam.data.shift_x = 0
    else: cam.data.shift_x = cam.data.shift_y = 0; cam.rotation_euler = (Vector(B(*q)) - Vector(B(*p))).to_track_quat('-Z', 'Y').to_euler(); cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 24; cam.data.lens = 12 / math.tan(math.radians(fov) / 2)
    if view == 'avenue': cam.data.sensor_fit = 'HORIZONTAL'
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)


def occlusion(objects, rays=72, reach=.45):
    """How open every corner is, 0 to 1, from rays: seams, recesses and wheel wells get dark without a texture."""
    vs, fs = [], []
    for o in objects: n = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [tuple(n + i for i in f.vertices) for f in o.data.polygons]
    T = BVHTree.FromPolygons(vs, fs); g = (1 + 5 ** .5) / 2; D = []
    for i in range(rays): z = math.sqrt((i + .5) / rays); a = 2 * math.pi * i / g; r = math.sqrt(1 - z * z); D.append((r * math.cos(a), r * math.sin(a), z))
    def at(p, n):
        t = n.orthogonal().normalized(); b = n.cross(t); q = p + n * .004; hit = 0
        for x, y, z in D:
            d = T.ray_cast(q, t * x + b * y + n * z, reach)[3]
            if d is not None: hit += 1 - (d / reach) ** 1.0
        return 1 - hit / rays
    return at


def corners(o, at, table):
    """Collects position, normal, uv and openness per material."""
    me = o.data
    if not me.has_custom_normals: me.set_sharp_from_angle(angle=math.radians(38))
    me.calc_loop_triangles(); N = me.corner_normals; U = me.uv_layers[0].data if me.uv_layers else None; seen = {}
    for t in me.loop_triangles:
        row = table.setdefault(MATS[t.material_index], [])
        for l in t.loops:
            v = me.loops[l].vertex_index; n = N[l].vector; key = (v, round(n.x, 2), round(n.y, 2), round(n.z, 2)); co = me.vertices[v].co
            if key not in seen: seen[key] = at(co, n)
            uvw = U[l].uv if U else (0, 0); row.append((co.x, co.z, -co.y, n.x, n.z, -n.y, uvw[0], 1 - uvw[1], seen[key]))


def write_glb(path, nodes):
    """nodes: {name: {material: rows}}. Small writer, so that the normals and the openness arrive untouched."""
    import json, struct
    blob, views, acc, meshes, scene, mats = b'', [], [], [], [], []
    def push(a, target, kind, comp, norm=False, box=False):
        nonlocal blob
        d = a.tobytes(); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(d), 'target': target}); blob += d + b'\0' * (-len(d) % 4); e = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a), 'type': kind}
        if norm: e['normalized'] = True
        if box: e['min'], e['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(e); return len(acc) - 1
    for name, table in nodes.items():
        prims = []
        for m, rows in table.items():
            r = np.array(rows, np.float32); q = np.round(r * [2e4, 2e4, 2e4, 400, 400, 400, 1e4, 1e4, 255]).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); v = r[first]; idx = inv.reshape(-1, 3).astype(np.uint32); idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
            if m not in mats: mats.append(m)
            n = v[:, 3:6] / np.linalg.norm(v[:, 3:6], axis=1, keepdims=True); c = np.repeat(np.clip(v[:, 8:9], 0, 1), 4, 1); c[:, 3] = 1; at = {'POSITION': push(v[:, :3], 34962, 'VEC3', 5126, box=True), 'NORMAL': push(n.astype(np.float32), 34962, 'VEC3', 5126), 'COLOR_0': push((c * 255).round().astype(np.uint8), 34962, 'VEC4', 5121, True)}
            if v[:, 6:8].any(): at['TEXCOORD_0'] = push(v[:, 6:8], 34962, 'VEC2', 5126)
            prims.append({'attributes': at, 'indices': push(idx.reshape(-1), 34963, 'SCALAR', 5125), 'material': mats.index(m)}); print(f'  {name:6} {m:8} {len(idx):6} triangles {len(v):6} vertices')
        meshes.append({'name': name, 'primitives': prims}); scene.append({'name': name, 'mesh': len(meshes) - 1})
    doc = {'asset': {'version': '2.0', 'generator': 'tools/blender'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(scene)))}], 'nodes': scene, 'meshes': meshes, 'materials': [{'name': m} for m in mats], 'buffers': [{'byteLength': len(blob)}], 'bufferViews': views, 'accessors': acc}
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)


def export(path, parts):
    at = occlusion(parts); car = {}
    for o in parts: corners(o, at, car)
    w = wheel(.30); at = occlusion(w, 48, .12); one = {}
    for o in w: corners(o, at, one)
    write_glb(path, {'body': car, 'wheel': one})


def place_wheels():
    for z, track, w in ((FRONT, .850, .255), (REAR, .862, .315)):
        for s in (1, -1):
            for o in wheel(w): o.data.transform(Matrix.Translation(B(s * track, R_TYRE, z)) @ (Matrix.Identity(4) if s > 0 else Matrix.Rotation(math.pi, 4, 'Z')))


if __name__ == '__main__':
    body, parts, shell = build(); shell.hide_render = True; print('body triangles', len(body.data.polygons), 'parts', sum(len(p.data.polygons) for p in parts[1:]), {MATS[i]: int(c) for i, c in enumerate(np.bincount([f.material_index for f in body.data.polygons], minlength=len(MATS))) if c})
    a = sys.argv
    if '--glb' in a: export(a[a.index('--glb') + 1], parts)
    if '--render' in a:
        place_wheels(); i = a.index('--render')
        for v in a[i + 2].split(','): render(a[i + 1] + v + '.png', v)
