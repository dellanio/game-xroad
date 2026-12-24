"""Shared tools for the Blender scripts: subdivision cages that go through given points, boolean cuts, baked openness, a small GLB writer.

Everything is written in the game's axes (x right, y up, nose at -z, metres) and turned into Blender's by B().
"""
import json, math, struct
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

B = lambda x, y, z: (x, -z, y)
MATS = ['paint', 'glass', 'black', 'lamp', 'grille', 'chrome', 'gloss', 'dark', 'fog', 'plate', 'rubber', 'rim', 'letters', 'head', 'slat', 'carbon', 'amber', 'bed']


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


def finish(o, shell, low=.2):
    """Drops the floor and gives painted and glazed areas the normals of the uncut shell: cuts then leave no trace in the reflections."""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.93 and f.calc_center_median().z < low], context='FACES'); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    sm = shell.data; tris = sm.loop_triangles; sm.calc_loop_triangles(); vn = [v.normal.copy() for v in sm.vertices]; co = [v.co for v in sm.vertices]; T = BVHTree.FromPolygons(co, [tuple(t.vertices) for t in sm.loop_triangles]); TV = [tuple(t.vertices) for t in sm.loop_triangles]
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
