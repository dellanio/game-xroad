"""The town's traffic, modelled in Blender with the hero's tools: sedan, SUV, pickup, van, convertible, and one road wheel.

    python tools/blender/fleet.py [--glb out.glb] [--render prefix sedan,suv,...]

A car is a set of curves along z (height of the roof line, width of the belt, ...). They give a cage whose smooth surface goes
through them; windows, lamps, grilles and wheel arches are then cut with outlines seen from the side, the front or above.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import hero as H


def keyed(keys, z):
    """Curve through uneven keys, without overshoot."""
    k = sorted(keys); x = np.array([a for a, _ in k]); y = np.array([b for _, b in k]); 
    if z <= x[0]: return float(y[0])
    if z >= x[-1]: return float(y[-1])
    h = np.diff(x); s = np.diff(y) / h; m = np.zeros(len(x)); m[0], m[-1] = s[0], s[-1]
    for i in range(1, len(x) - 1): m[i] = 0 if s[i - 1] * s[i] <= 0 else 2 * s[i - 1] * s[i] / (s[i - 1] + s[i])
    i = int(np.searchsorted(x, z)) - 1; t = (z - x[i]) / h[i]; return float((2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * h[i] * m[i] + (3 * t ** 2 - 2 * t ** 3) * y[i + 1] + (t ** 3 - t ** 2) * h[i] * m[i + 1])


class Car:
    def __init__(self, name, top, **c):
        self.name, self.top, self.c = name, top, c; self.rows = sorted((z for z, _ in top), reverse=True)
    def at(self, k, z): v = self.c[k]; return keyed(v, z) if isinstance(v, list) else v
    def profile(self, z):
        g = lambda k: self.at(k, z); T = keyed(self.top, z); xr, d, cut = g('xr'), g('drop'), g('cut'); W, ym, xs, ys = g('W'), g('ym'), g('xs'), g('ys')
        rx, ry, xb, yb = xr + .02, T - d - cut, g('xb'), g('yb'); bulge = .22 * min(cut, .06)
        across = [(0, T), (xr * .52, T - d * .28), (xr - .09, T - d * .80 - cut * .10), (rx, ry), (rx + (xb - rx) * .46 + bulge, ry + (yb - ry) * .5), (xb, yb), (xs, ys)]
        down = [(xs, ys), (W - (W - xs) * .22, ym + (ys - ym) * .52), (W, ym), (W - g('tuck') * .35, g('yl')), (W - g('tuck'), g('sill')), (W - g('tuck') - .07, g('floor'))]
        return across, down
    def bow(self, x, z): return self.at('bow', z) * (abs(x) / .9) ** 2.3
    def targets(self):
        R = self.rows; prof = [self.profile(z) for z in R]; ni, nj, nk = 6, 5, len(R) - 1; idx, pts, quads = {}, [], []
        def put(key, p):
            if key not in idx: idx[key] = len(pts); pts.append(p)
            return idx[key]
        def P(i, j, k):
            s, a = (-1 if i < 0 else 1), abs(i); across, down = prof[k]
            if j == 0: x, y = across[a]; return (s * x, y, R[k] + self.bow(x, R[k]))
            if a == ni:
                x, y = down[j]; z = R[k] + self.bow(across[ni][0], R[k])
                if k == 0: z += self.c['tail'][j][1] * .8
                if k == nk: z += self.c['nose'][j][1] * .8
                return (s * x, y, z)
            fx, fy = down[nj]; u = across[a][0] / across[ni][0]
            if k in (0, nk):
                face = self.c['tail' if k == 0 else 'nose']; v = (face[0][0] - face[j][0]) / (face[0][0] - face[nj][0]); A = lambda *p: np.array(p, float); zz = lambda x: R[k] + self.bow(x, R[k])
                C = A(0, face[j][0], R[k] + face[j][1]); S = A(*P(ni, j, k)); T = A(*P(a, 0, k)); T0 = A(0, across[0][1], R[k]); Tn = A(*P(ni, 0, k)); Bn = A(*P(ni, nj, k)); B0 = A(0, face[nj][0], R[k] + face[nj][1]); F = A(fx * u, B0[1] + (Bn[1] - B0[1]) * u, B0[2] + (Bn[2] - B0[2]) * u ** 2.3)
                p = (1 - u) * C + u * S + (1 - v) * T + v * F - ((1 - u) * (1 - v) * T0 + u * (1 - v) * Tn + (1 - u) * v * B0 + u * v * Bn); return (s * p[0], p[1], p[2])
            return (s * fx * u, fy, R[k] + self.bow(fx * u, R[k]))
        V = lambda i, j, k: put((i, j, k), P(i, j, k))
        for i in range(-ni, ni):
            for k in range(nk): quads += [(V(i, 0, k), V(i + 1, 0, k), V(i + 1, 0, k + 1), V(i, 0, k + 1)), (V(i, nj, k), V(i, nj, k + 1), V(i + 1, nj, k + 1), V(i + 1, nj, k))]
            for j in range(nj): quads += [(V(i, j, 0), V(i, j + 1, 0), V(i + 1, j + 1, 0), V(i + 1, j, 0)), (V(i, j, nk), V(i + 1, j, nk), V(i + 1, j + 1, nk), V(i, j + 1, nk))]
        for k in range(nk):
            for j in range(nj): quads += [(V(ni, j, k), V(ni, j + 1, k), V(ni, j + 1, k + 1), V(ni, j, k + 1)), (V(-ni, j, k), V(-ni, j, k + 1), V(-ni, j + 1, k + 1), V(-ni, j + 1, k))]
        return np.array(pts), quads

    def build(self, level=2):
        target, quads = self.targets(); self.shell = recalc(obj('shell', interpolating_cage(target, quads), quads, 'paint', True)); m = self.shell.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = level; m.use_limit_surface = True; apply(self.shell)
        self.body = copy(self.shell, 'body'); self.tree = BVHTree.FromObject(self.shell, bpy.context.evaluated_depsgraph_get()); self.parts = []; return self
    # -------- cuts and additions
    def sink(self, outline, a, b, axis, floor, depth=.01, wall='black', step=.05):
        """Recess whose bottom follows the surface. `depth` is taken along the axis of the outline."""
        d = {'z': (0, 0, -math.copysign(depth, a + b)), 'x': (-math.copysign(depth, a + b), 0, 0), 'y': (0, -depth, 0)}[axis]; inner = paint_faces(copy(self.shell, 'inner', (1, 1, 1), d), floor); c = prism(dense(outline, step), a, b, axis, wall); boolean(c, inner); boolean(self.body, c)
    def sides(self, outline, a, b, floor, depth=.01, wall='black', step=.05):
        for s in (1, -1): self.sink(outline, s * a, s * b, 'x', floor, depth, wall, step)
    def ends(self, outline, a, b, floor, depth=.01, wall='black', step=.05):
        """The same shape left and right on the nose or the tail."""
        for s in (1, -1): self.sink([(s * p[0], *p[1:]) for p in outline] if len(outline[0]) > 2 else [(s * x, y) for x, y in outline], a, b, 'z', floor, depth, wall, step)
    def arches(self, zs, r, y, x0, seg=40):
        for z in zs:
            for s in (1, -1): c = lathe([(0, s * x0), (r, s * x0), (r, s * 1.4), (0, s * 1.4)], (0, y, z), seg, 'dark', 'x'); weld(c); boolean(self.body, c)
    def add(self, *o): self.parts += [x for x in o if x]
    def x_at(self, y, z): h = ray(self.tree, (3, y, z), (-1, 0, 0)); return h[0] if h else None
    def z_at(self, x, y, d=1): h = ray(self.tree, (x, y, 4 * d), (0, 0, -d)); return h[2] if h else None
    def on_side(self, path, w, h, mat, lift=.003):
        for s in (1, -1): self.add(strip_side([(s * (self.x_at(y, z) + lift), y, z) for z, y in path], w, h, mat, s))
    def done(self, target):
        finish(self.body, self.shell, .42); o = self.body; n = len(o.data.polygons)
        if n > target: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / n; m.use_collapse_triangulate = True; o.data.free_normals_split() if hasattr(o.data, 'free_normals_split') else None; apply(o); finish(o, self.shell, .42)
        return [o] + self.parts


def weld(o): bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o


def strip_side(path, w, h, mat, s):
    """Flat moulding on a flank: w is its height, h how far it stands out."""
    vs, fs = [], []; n = len(path)
    for i, p in enumerate(path):
        a, b = np.array(path[max(i - 1, 0)]), np.array(path[min(i + 1, n - 1)]); t = (b - a) / np.linalg.norm(b - a); up = np.cross((s, 0, 0), t); up /= np.linalg.norm(up); p = np.array(p); out = np.array((s, 0, 0))
        for u, v in ((-1, -1), (-.8, 1), (.8, 1), (1, -1)): vs.append(tuple(p + up * u * w / 2 + out * v * h))
    for i in range(n - 1):
        for k in range(3): fs.append((i * 4 + k, i * 4 + k + 1, (i + 1) * 4 + k + 1, (i + 1) * 4 + k))
    fs += [(0, 1, 2, 3), tuple((n - 1) * 4 + k for k in (3, 2, 1, 0))]; o = obj('strip', vs, fs, mat)
    recalc(o); f = max(o.data.polygons, key=lambda f: abs(f.normal.x)); 
    if f.normal.x * s < 0: o.data.flip_normals()
    return o


def mirrors(c, x, y, z, size=(.21, .135, .10), mat='paint', arm=True):
    for s in (1, -1):
        c.add(rounded_box(size, (s * (x + .10), y, z), .038, mat, (0, s * -.10, 0), 2), rounded_box((size[0] - .045, size[1] - .04, .012), (s * (x + .098), y, z + size[2] / 2 - .002), .004, 'slat', (0, s * -.10, 0), 1))
        if arm: c.add(rounded_box((.12, .035, .05), (s * (x - .02), y - .05, z + .005), .01, 'black', (0, 0, s * .3), 1))


def handles(c, spots, y, mat='chrome'):
    for z in spots:
        for s in (1, -1): x = c.x_at(y, z); c.add(rounded_box((.028, .026, .17), (s * (x + .010), y, z), .010, mat, (0, 0, 0), 1), rounded_box((.012, .040, .11), (s * (x - .002), y - .004, z), .003, 'black', (0, 0, 0), 1))


def plate(c, y, d=1, w=.32, h=.155):
    z = max(c.z_at(x, q, d) * d for x in (0, w / 2) for q in (y - h / 2, y, y + h / 2)) * d; c.add(rounded_box((w + .03, h + .03, .05), (0, y, z - d * .015), .006, 'black', seg=1)); zf = z + d * .0125; o = obj('plate', [(-w / 2, y - h / 2, zf), (w / 2, y - h / 2, zf), (w / 2, y + h / 2, zf), (-w / 2, y + h / 2, zf)], [(0, 1, 2, 3)], 'plate'); recalc_to(o, (0, 0, d)); uv(o, [(0, 0), (1, 0), (1, 1), (0, 1)]); c.add(o)


def light(c, x, y, r, d=-1, mat='head', seg=14, off=-.012):
    """Round lens in a lamp, both sides."""
    for s in (1, -1): z = c.z_at(s * x, y, d); c.add(lathe([(0, d * .012), (r * .7, d * .010), (r, 0), (r * 1.16, d * .006), (r * 1.22, -d * .01)], (s * x, y, z + d * off), seg, mat))


def glow(c, path, w, h, d=-1, mat='head', off=-.004):
    """Light strip on nose or tail along (x, y) points, both sides."""
    for s in (1, -1): c.add(strip_along([(s * x, y, c.z_at(s * x, y, d) + d * off) for x, y in path], h / 2, w, mat))


def exhaust(c, x, y, r=.034, z=None):
    for s in (1, -1): zz = z if z is not None else c.z_at(s * x, y) or 2; c.add(lathe([(r * .8, -.10), (r, -.10), (r, .02), (r * .82, .02), (r * .8, -.06)], (s * x, y, zz), 14, 'chrome'))


# ---------------------------------------------------------------- the cars
def sedan():
    c = Car('sedan', [(2.22, .985), (2.12, 1.002), (1.92, 1.010), (1.68, 1.040), (1.40, 1.165), (1.06, 1.315), (.70, 1.400), (.30, 1.432), (-.05, 1.420), (-.32, 1.350), (-.62, 1.165), (-.92, .985), (-1.12, .940), (-1.40, .902), (-1.75, .842), (-2.02, .765), (-2.15, .695)],
        drop=[(2.22, .020), (1.68, .018), (1.4, .030), (.7, .036), (-.05, .036), (-.62, .022), (-.92, .012), (-2.15, .010)], cut=[(2.22, .004), (1.68, .012), (1.40, .035), (1.06, .055), (-.32, .055), (-.62, .035), (-.92, .008), (-2.15, .006)],
        xr=[(2.22, .56), (1.92, .60), (1.68, .62), (1.40, .59), (1.06, .555), (.30, .560), (-.32, .575), (-.62, .640), (-.92, .705), (-1.12, .695), (-1.75, .60), (-2.15, .48)], xb=[(2.22, .70), (1.68, .775), (1.40, .795), (.30, .812), (-.62, .805), (-.92, .79), (-1.12, .775), (-1.75, .705), (-2.15, .56)],
        yb=[(2.22, .955), (1.68, .985), (1.40, .985), (.30, .950), (-.62, .925), (-.92, .915), (-1.12, .900), (-1.75, .812), (-2.02, .735), (-2.15, .672)], xs=[(2.22, .79), (1.92, .855), (1.40, .895), (.30, .884), (-.62, .880), (-1.40, .882), (-1.75, .85), (-2.02, .775), (-2.15, .665)],
        ys=[(2.22, .895), (1.40, .915), (.30, .872), (-.62, .852), (-1.12, .840), (-1.40, .828), (-1.75, .765), (-2.02, .695), (-2.15, .630)], W=[(2.22, .845), (1.92, .900), (1.38, .930), (.30, .914), (-.62, .914), (-1.38, .926), (-1.75, .905), (-2.02, .84), (-2.15, .73)],
        ym=[(2.22, .66), (1.38, .66), (.30, .61), (-1.38, .61), (-2.15, .50)], yl=[(2.22, .42), (1.4, .36), (-1.4, .35), (-2.15, .33)], tuck=[(2.22, .09), (.3, .055), (-2.15, .08)], sill=[(2.22, .27), (1.6, .21), (-1.6, .20), (-2.15, .23)], floor=.17,
        bow=[(2.22, -.22), (1.40, -.12), (1.06, -.07), (.30, 0), (-.32, .07), (-.92, .17), (-1.40, .18), (-2.15, .42)], nose=[(.695, 0), (.625, -.075), (.505, -.115), (.375, -.120), (.265, -.080), (.180, .030)], tail=[(.985, 0), (.905, .055), (.74, .070), (.53, .115), (.35, .095), (.20, -.03)]).build()
    c.arches((-1.38, 1.38), .392, .345, .62)
    c.sink(spline([(-.66, 1.005, .05), (0, .990, .2), (.66, 1.005, .05), (.530, 1.348, .05), (0, 1.385, .2), (-.530, 1.348, .05)]), -1.5, .05, 'z', 'glass', .012)
    c.sink(spline([(-.585, 1.075, .05), (.585, 1.075, .05), (.490, 1.318, .05), (0, 1.345, .2), (-.490, 1.318, .05)]), .7, 1.95, 'z', 'glass', .012)
    c.sides(spline([(-.73, .950, .02), (-.20, 1.275, .10), (.35, 1.338, .15), (.95, 1.262, .14), (1.40, 1.060, .06), (1.34, .995, .03), (.3, .966)]), .4, 1.1, 'glass', .012)
    c.on_side([(.395, .962), (.400, 1.33)], .075, .004, 'gloss', -.006); c.on_side([(1.08, .985), (1.02, 1.235)], .040, .004, 'gloss', -.006)
    c.on_side([(z, keyed([(-.73, .944), (.3, .957), (1.36, .988)], z)) for z in np.linspace(-.72, 1.36, 9)], .016, .005, 'chrome')
    for q, (o, m, d) in enumerate([([(-.375, .610, .03), (.375, .610, .03), (.425, .520, .05), (.315, .405, .04), (-.315, .405, .04), (-.425, .520, .05)], 'chrome', .008), ([(-.355, .592, .025), (.355, .592, .025), (.400, .518, .04), (.302, .422, .03), (-.302, .422, .03), (-.400, .518, .04)], 'grille', .045)]): c.sink(spline(o), -2.7, -1.9, 'z', m, d)
    c.sink(spline([(-.60, .345, .03), (.60, .345, .03), (.52, .240, .03), (-.52, .240, .03)]), -2.7, -1.8, 'z', 'dark', .06)
    c.ends(spline([(.585, .470, .02), (.655, .490, .02), (.655, .350, .03), (.600, .350, .02)]), -2.7, -1.6, 'dark', .05)
    c.ends(spline([(.435, .600, .015), (.66, .660, .06), (.90, .735, .02), (.90, .680, .02), (.66, .588, .06), (.470, .560, .015)]), -2.7, -1.72, 'gloss', .014); glow(c, [(.455, .588), (.53, .600), (.62, .622), (.70, .650), (.77, .680)], .010, .022); light(c, .56, .588, .017); light(c, .635, .610, .017)
    c.ends(spline([(.30, .800, .015), (.62, .815, .05), (.95, .830, .02), (.95, .700, .02), (.62, .700, .05), (.42, .735, .02)]), 1.75, 2.7, 'lamp', .012); c.sink([(-.31, .792), (.31, .792), (.31, .770), (-.31, .770)], 2.0, 2.7, 'z', 'chrome', .006)
    c.sink(spline([(-.95, .20), (-.95, .40, .05), (-.60, .345, .05), (.60, .345, .05), (.95, .40, .05), (.95, .20)]), 1.95, 2.8, 'z', 'black', .010); plate(c, .585); exhaust(c, .52, .275)
    c.sides([(-.93, .255), (.93, .262), (.93, .1), (-.93, .1)], .6, 1.2, 'black', .010); mirrors(c, .84, .985, -.60); handles(c, (.20, 1.08), .795); return c


def suv():
    c = Car('suv', [(2.20, 1.62), (2.08, 1.690), (1.80, 1.735), (1.30, 1.760), (.70, 1.775), (.15, 1.772), (-.18, 1.735), (-.42, 1.610), (-.68, 1.370), (-.92, 1.165), (-1.10, 1.130), (-1.42, 1.105), (-1.80, 1.070), (-2.08, 1.020), (-2.20, .955)],
        drop=[(2.20, .03), (.7, .036), (-.18, .036), (-.68, .022), (-.92, .012), (-2.20, .012)], cut=[(2.20, .045), (1.3, .055), (-.18, .055), (-.68, .035), (-.92, .008), (-2.20, .006)],
        xr=[(2.20, .615), (1.80, .645), (.70, .655), (-.18, .655), (-.42, .680), (-.68, .725), (-.92, .77), (-1.42, .75), (-2.20, .66)], xb=[(2.20, .800), (1.80, .845), (.70, .868), (-.68, .866), (-.92, .855), (-1.42, .84), (-2.08, .80), (-2.20, .74)],
        yb=[(2.20, 1.115), (.7, 1.095), (-.68, 1.080), (-.92, 1.075), (-1.42, 1.055), (-2.08, .975), (-2.20, .925)], xs=[(2.20, .865), (1.80, .925), (.7, .932), (-.92, .930), (-1.80, .925), (-2.08, .885), (-2.20, .800)],
        ys=[(2.20, 1.045), (.7, 1.020), (-.92, 1.005), (-1.80, .975), (-2.20, .875)], W=[(2.20, .900), (1.80, .955), (1.42, .972), (.3, .962), (-1.42, .970), (-1.80, .960), (-2.08, .920), (-2.20, .830)],
        ym=[(2.20, .80), (.3, .74), (-2.20, .70)], yl=[(2.20, .52), (1.4, .46), (-1.4, .46), (-2.20, .46)], tuck=[(2.20, .08), (.3, .05), (-2.20, .07)], sill=[(2.20, .38), (1.6, .30), (-1.6, .30), (-2.20, .34)], floor=.27,
        bow=[(2.20, -.13), (1.30, -.04), (.3, 0), (-.18, .05), (-.92, .13), (-1.42, .10), (-2.20, .24)], nose=[(.955, 0), (.855, -.060), (.70, -.085), (.54, -.100), (.40, -.085), (.29, .02)], tail=[(1.62, 0), (1.24, .100), (.92, .135), (.66, .175), (.46, .160), (.30, .03)]).build()
    c.arches((-1.42, 1.42), .440, .385, .64)
    c.sink(spline([(-.735, 1.195, .04), (0, 1.175, .2), (.735, 1.195, .04), (.625, 1.655, .05), (0, 1.695, .2), (-.625, 1.655, .05)]), -1.4, .1, 'z', 'glass', .012)
    c.sink(spline([(-.70, 1.20, .05), (.70, 1.20, .05), (.585, 1.560, .05), (-.585, 1.560, .05)]), 1.9, 2.8, 'z', 'glass', .012)
    c.sides(spline([(-.755, 1.110, .02), (-.30, 1.565, .08), (-.10, 1.645, .08), (1.95, 1.615, .06), (2.02, 1.140, .05), (.3, 1.122)]), .4, 1.2, 'glass', .012)
    for z in (.31, 1.30): c.on_side([(z, 1.118), (z + .015, 1.64)], .10, .004, 'gloss', -.006)
    c.sink(spline([(-.56, .860, .03), (.56, .860, .03), (.53, .640, .04), (-.53, .640, .04)]), -2.7, -1.8, 'z', 'chrome', .008); c.sink(spline([(-.54, .842, .025), (.54, .842, .025), (.512, .658, .03), (-.512, .658, .03)]), -2.7, -1.8, 'z', 'grille', .045)
    c.sink(spline([(-.70, .500, .04), (.70, .500, .04), (.62, .375, .04), (-.62, .375, .04)]), -2.7, -1.7, 'z', 'dark', .05)
    c.ends(spline([(.595, .880, .03), (.93, .900, .03), (.93, .770, .03), (.595, .745, .03)]), -2.7, -1.80, 'gloss', .016); glow(c, [(.615, .862), (.70, .864), (.78, .866)], .010, .018); light(c, .66, .805, .034); light(c, .745, .810, .030)
    c.ends(spline([(.705, 1.10, .03), (1.0, 1.10, .02), (1.0, .800, .03), (.735, .800, .04)]), 1.86, 2.8, 'lamp', .012)
    c.sink([(-1.05, .28), (-1.05, .58), (1.05, .58), (1.05, .28)], 1.95, 2.8, 'z', 'black', .010); c.sink([(-1.05, .28), (-1.05, .52), (1.05, .52), (1.05, .28)], -2.8, -2.02, 'z', 'black', .008); plate(c, .865); exhaust(c, .60, .345)
    c.sides([(-.96, .395), (.96, .395), (.96, .2), (-.96, .2)], .6, 1.2, 'black', .010); mirrors(c, .90, 1.215, -.63, (.21, .165, .11)); handles(c, (.12, 1.12), .955)
    for s in (1, -1): c.add(strip_along([(s * .60, ray(c.tree, (s * .60, 3, -.05 + 1.75 * t), (0, -1, 0))[1] + .012, -.05 + 1.75 * t) for t in np.linspace(0, 1, 9)], .014, .03, 'black'))
    return c


def van():
    c = Car('van', [(2.44, 2.10), (2.30, 2.165), (1.90, 2.190), (.90, 2.205), (-.10, 2.200), (-.80, 2.165), (-1.12, 2.060), (-1.40, 1.780), (-1.68, 1.440), (-1.92, 1.175), (-2.10, 1.100), (-2.34, 1.000), (-2.46, .900)],
        drop=[(2.44, .03), (.9, .04), (-.80, .04), (-1.40, .03), (-1.92, .015), (-2.46, .012)], cut=[(2.44, .06), (.9, .07), (-.8, .07), (-1.40, .05), (-1.92, .010), (-2.46, .006)],
        xr=[(2.44, .745), (1.90, .775), (-.10, .775), (-.80, .765), (-1.40, .770), (-1.92, .790), (-2.10, .74), (-2.46, .60)], xb=[(2.44, .895), (1.90, .930), (-.10, .932), (-1.40, .915), (-1.92, .885), (-2.10, .85), (-2.34, .78), (-2.46, .69)],
        yb=[(2.44, 1.20), (-.10, 1.20), (-1.40, 1.145), (-1.92, 1.070), (-2.10, 1.020), (-2.46, .865)], xs=[(2.44, .930), (1.90, .968), (-.10, .970), (-1.40, .960), (-1.92, .945), (-2.10, .925), (-2.34, .865), (-2.46, .77)],
        ys=[(2.44, 1.10), (-.10, 1.10), (-1.40, 1.040), (-1.92, .960), (-2.46, .805)], W=[(2.44, .945), (1.90, .985), (-.10, .990), (-1.72, .990), (-2.10, .955), (-2.34, .900), (-2.46, .80)],
        ym=[(2.44, .82), (-.1, .78), (-2.46, .66)], yl=[(2.44, .50), (1.5, .44), (-1.6, .42), (-2.46, .44)], tuck=[(2.44, .06), (0, .035), (-2.46, .07)], sill=[(2.44, .36), (1.7, .28), (-1.7, .27), (-2.46, .30)], floor=.24,
        bow=[(2.44, -.10), (1.6, 0), (-.10, 0), (-.80, .07), (-1.40, .14), (-1.92, .17), (-2.46, .34)], nose=[(.90, 0), (.80, -.055), (.66, -.080), (.50, -.100), (.37, -.085), (.26, .02)], tail=[(2.10, 0), (1.62, .055), (1.15, .080), (.75, .095), (.46, .110), (.28, .02)]).build()
    c.arches((-1.72, 1.55), .415, .365, .66)
    c.sink(spline([(-.790, 1.215, .05), (0, 1.190, .2), (.790, 1.215, .05), (.735, 1.955, .07), (0, 2.015, .2), (-.735, 1.955, .07)]), -2.3, -.7, 'z', 'glass', .012)
    c.ends(spline([(.045, 1.90, .05), (.745, 1.875, .06), (.800, 1.330, .06), (.045, 1.330, .05)]), 2.1, 2.9, 'glass', .012)
    c.sides(spline([(-1.63, 1.165, .03), (-1.06, 1.840, .09), (-.42, 1.885, .06), (-.42, 1.205, .05), (-1.2, 1.180)]), .4, 1.2, 'glass', .012)
    c.on_side([(-1.36, 1.19), (-1.36, 1.50)], .035, .004, 'gloss', -.006)
    c.sink(spline([(-.52, .815, .04), (.52, .815, .04), (.46, .600, .05), (-.46, .600, .05)]), -3, -2.1, 'z', 'grille', .040); c.sink(spline([(-.66, .480, .04), (.66, .480, .04), (.58, .340, .04), (-.58, .340, .04)]), -3, -2, 'z', 'dark', .05)
    c.ends(spline([(.56, .840, .03), (.80, .965, .05), (.99, .985, .03), (.99, .830, .04), (.80, .760, .05), (.58, .720, .03)]), -3, -1.98, 'gloss', .016); light(c, .655, .800, .036); light(c, .745, .845, .032); glow(c, [(.585, .748), (.66, .755), (.74, .785)], .010, .016, mat='amber')
    c.ends(spline([(.865, 1.42, .02), (1.05, 1.42, .02), (1.05, .700, .02), (.865, .700, .02)]), 2.24, 2.9, 'lamp', .012)
    c.sink([(-1.05, .28), (-1.05, .53), (1.05, .53), (1.05, .28)], 2.2, 3, 'z', 'black', .010); c.sink([(-1.05, .25), (-1.05, .56), (-.62, .50), (.62, .50), (1.05, .56), (1.05, .25)], -3, -2.2, 'z', 'black', .008); plate(c, .72); exhaust(c, .60, .300)
    c.sides([(-1.28, .345), (1.11, .345), (1.11, .15), (-1.28, .15)], .6, 1.2, 'black', .010); c.on_side([(z, .62) for z in np.linspace(-1.26, 1.10, 5)], .075, .008, 'black'); mirrors(c, .93, 1.36, -1.50, (.20, .27, .12), 'black'); handles(c, (-.50,), 1.02, 'black')
    for s in (1, -1): c.add(rounded_box((.02, .16, .028), (s * .05, .98, c.z_at(.05, .98) + .012), .006, 'black', seg=1))
    c.add(strip_side([(c.x_at(1.10, z) + .005, 1.10, z) for z in np.linspace(.50, 2.05, 8)], .022, .008, 'black', 1))
    # signwriting: a sheet on each flank and one over the plate, lettered by the game
    for s in (1, -1):
        zs, ys = np.linspace(-.16, 1.96, 9), np.linspace(1.24, 1.80, 5); vs = [(s * (c.x_at(y, z) + .003), y, z) for z in zs for y in ys]; o = obj('sign', vs, [(i * 5 + k, i * 5 + k + 1, i * 5 + k + 6, i * 5 + k + 5) for i in range(8) for k in range(4)], 'letters', True); recalc_to(o, (s, 0, 0)); uv(o, None, lambda v: (((1.96 - v[2]) if s > 0 else (v[2] + .16)) / 2.12, (v[1] - 1.24) / .56 * .5 + .5)); c.add(o)
    xs, ys = np.linspace(-.52, .52, 7), (1.13, 1.27); vs = [(x, y, c.z_at(x, y) + .003) for x in xs for y in ys]; o = obj('sign', vs, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(6)], 'letters', True); recalc_to(o, (0, 0, 1)); uv(o, None, lambda v: ((v[0] + .52) / 1.04, (v[1] - 1.13) / .14 * .25 + .2)); c.add(o); return c


def pickup():
    c = Car('pickup', [(2.52, 1.155), (2.42, 1.165), (1.90, 1.165), (1.30, 1.165), (.98, 1.175), (.84, 1.330), (.72, 1.690), (.58, 1.800), (.15, 1.835), (-.30, 1.822), (-.55, 1.720), (-.82, 1.465), (-1.06, 1.215), (-1.24, 1.170), (-1.60, 1.150), (-2.10, 1.125), (-2.42, 1.080), (-2.52, 1.020)],
        drop=[(2.52, .014), (1.0, .014), (.72, .034), (-.30, .036), (-.82, .022), (-1.06, .012), (-2.52, .012)], cut=[(2.52, .004), (.98, .006), (.72, .055), (-.30, .055), (-.82, .035), (-1.06, .008), (-2.52, .006)],
        xr=[(2.52, .74), (.98, .74), (.72, .690), (.15, .680), (-.30, .685), (-.82, .745), (-1.06, .79), (-1.60, .77), (-2.52, .70)], xb=[(2.52, .85), (.98, .878), (.15, .882), (-.82, .880), (-1.06, .875), (-1.60, .86), (-2.42, .84), (-2.52, .79)],
        yb=[(2.52, 1.138), (.98, 1.142), (.15, 1.135), (-1.06, 1.120), (-1.60, 1.105), (-2.42, 1.045), (-2.52, .995)], xs=[(2.52, .90), (2.0, .938), (.15, .938), (-1.60, .940), (-2.42, .920), (-2.52, .86)],
        ys=[(2.52, 1.075), (.15, 1.055), (-1.60, 1.030), (-2.52, .945)], W=[(2.52, .925), (1.62, .978), (.15, .965), (-1.62, .978), (-2.10, .968), (-2.42, .945), (-2.52, .88)],
        ym=[(2.52, .84), (.15, .78), (-2.52, .74)], yl=[(2.52, .54), (0, .48), (-2.52, .52)], tuck=[(2.52, .05), (0, .045), (-2.52, .06)], sill=[(2.52, .44), (1.7, .36), (-1.7, .36), (-2.52, .42)], floor=.33,
        bow=[(2.52, -.05), (1.0, -.02), (.15, 0), (-.55, .06), (-1.06, .11), (-1.60, .08), (-2.52, .16)], nose=[(1.02, 0), (.92, -.040), (.76, -.055), (.60, -.080), (.46, -.075), (.35, .02)], tail=[(1.155, 0), (1.05, .030), (.86, .035), (.66, .050), (.52, .040), (.40, -.02)]).build()
    c.arches((-1.62, 1.62), .462, .395, .64)
    boolean(c.body, prism(spline([(-.80, .96, .04), (.80, .96, .04), (.80, 2.44, .04), (-.80, 2.44, .04)], 4), .62, 1.5, 'y', 'bed'))
    c.sink(spline([(-.755, 1.245, .04), (0, 1.225, .2), (.755, 1.245, .04), (.655, 1.700, .05), (0, 1.745, .2), (-.655, 1.700, .05)]), -1.6, 0, 'z', 'glass', .012)
    c.sink(spline([(-.655, 1.265, .05), (.655, 1.265, .05), (.605, 1.665, .05), (-.605, 1.665, .05)]), .5, 1.2, 'z', 'glass', .012)
    c.sides(spline([(-.885, 1.165, .02), (-.42, 1.615, .08), (-.22, 1.690, .08), (.50, 1.690, .07), (.70, 1.560, .06), (.76, 1.185, .04), (0, 1.172)]), .4, 1.2, 'glass', .012); c.on_side([(.06, 1.168), (.075, 1.688)], .10, .004, 'gloss', -.006)
    c.sink(spline([(-.60, .965, .05), (.60, .965, .05), (.60, .665, .06), (-.60, .665, .06)]), -3, -2.2, 'z', 'chrome', .010); c.sink(spline([(-.575, .940, .04), (.575, .940, .04), (.575, .690, .05), (-.575, .690, .05)]), -3, -2.2, 'z', 'grille', .055)
    c.sink(spline([(-.56, .560, .04), (.56, .560, .04), (.50, .450, .04), (-.50, .450, .04)]), -3, -2.1, 'z', 'dark', .05)
    c.ends(spline([(.635, .965, .03), (.98, .965, .03), (.98, .745, .04), (.635, .745, .03)]), -3, -2.20, 'gloss', .018); light(c, .705, .895, .036); light(c, .790, .895, .034); glow(c, [(.655, .800), (.72, .800), (.79, .800)], .010, .030); glow(c, [(.835, .940), (.840, .87), (.842, .775)], .016, .010, mat='amber')
    c.ends(spline([(.805, 1.085, .02), (1.0, 1.085, .02), (1.0, .720, .02), (.805, .720, .02)]), 2.30, 3, 'lamp', .012)
    c.sink([(-1.05, .36), (-1.05, .620), (1.05, .620), (1.05, .36)], 2.2, 3, 'z', 'chrome', .006); c.sink([(-1.05, .36), (-1.05, .645), (1.05, .645), (1.05, .36)], -3, -2.36, 'z', 'black', .008); plate(c, .555); exhaust(c, .62, .42)
    c.sides([(-1.12, .445), (1.12, .445), (1.12, .25), (-1.12, .25)], .6, 1.2, 'black', .010); mirrors(c, .92, 1.285, -.80, (.22, .20, .12)); handles(c, (-.06, .62), .985)
    for s in (1, -1): c.add(strip_along([(s * .845, 1.165, z) for z in np.linspace(1.0, 2.46, 6)], .050, .018, 'black'))
    for z in (-1.62, 1.62):
        for s in (1, -1): n = 26; vs = [(s * (c.x_at(max(.5, .395 + r * math.sin(a)), z + r * math.cos(a)) + q), .395 + r * math.sin(a), z + r * math.cos(a)) for a in np.linspace(.05, math.pi - .05, n) for r, q in ((.452, .012), (.512, .012), (.518, -.004))]; c.add(recalc_to(o := obj('flare', vs, [(i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3) for i in range(n - 1) for k in range(2)], 'black', True), (s, .2, 0)) or o)
    return c


def convertible():
    c = Car('convertible', [(2.12, .905), (2.02, .925), (1.75, .940), (1.35, .950), (.95, .955), (.55, .950), (.10, .945), (-.35, .940), (-.70, .930), (-.98, .905), (-1.32, .865), (-1.65, .805), (-1.92, .730), (-2.05, .660)],
        drop=[(2.12, .014), (.1, .012), (-2.05, .010)], cut=.004, xr=[(2.12, .52), (1.35, .60), (.1, .62), (-.98, .62), (-1.65, .54), (-2.05, .44)], xb=[(2.12, .68), (1.35, .775), (.1, .795), (-.98, .765), (-1.65, .69), (-2.05, .54)],
        yb=[(2.12, .882), (1.35, .930), (.1, .925), (-.98, .885), (-1.65, .785), (-2.05, .635)], xs=[(2.12, .775), (1.75, .850), (1.32, .885), (.1, .868), (-.7, .868), (-1.32, .880), (-1.65, .845), (-1.92, .765), (-2.05, .650)],
        ys=[(2.12, .825), (1.35, .865), (.1, .840), (-.98, .815), (-1.32, .800), (-1.65, .735), (-2.05, .590)], W=[(2.12, .83), (1.75, .895), (1.32, .928), (.1, .900), (-.7, .902), (-1.32, .926), (-1.65, .900), (-1.92, .825), (-2.05, .71)],
        ym=[(2.12, .60), (1.32, .61), (.1, .56), (-1.32, .57), (-2.05, .46)], yl=[(2.12, .39), (0, .33), (-2.05, .31)], tuck=[(2.12, .09), (0, .06), (-2.05, .08)], sill=[(2.12, .25), (1.5, .19), (-1.5, .18), (-2.05, .21)], floor=.155,
        bow=[(2.12, -.26), (1.32, -.12), (.1, 0), (-.7, .10), (-1.32, .16), (-2.05, .44)], nose=[(.66, 0), (.59, -.070), (.47, -.105), (.35, -.110), (.245, -.070), (.165, .030)], tail=[(.905, 0), (.83, .060), (.69, .080), (.50, .110), (.33, .085), (.18, -.03)]).build()
    c.arches((-1.32, 1.32), .384, .335, .62)
    boolean(c.body, prism(spline([(-.695, -.50, .10), (0, -.60, .3), (.695, -.50, .10), (.715, .30, .4), (.690, .98, .16), (0, 1.06, .4), (-.690, .98, .16), (-.715, .30, .4)], 6), .36, 1.5, 'y', 'bed'))
    c.sink(spline([(-.42, .465, .04), (.42, .465, .04), (.36, .340, .04), (-.36, .340, .04)]), -2.7, -1.7, 'z', 'chrome', .008); c.sink(spline([(-.405, .452, .035), (.405, .452, .035), (.348, .353, .035), (-.348, .353, .035)]), -2.7, -1.7, 'z', 'grille', .045)
    c.sink(spline([(-.56, .285, .03), (.56, .285, .03), (.50, .215, .03), (-.50, .215, .03)]), -2.7, -1.7, 'z', 'dark', .05)
    c.ends(spline([(.430, .560, .015), (.66, .625, .06), (.88, .700, .02), (.88, .645, .02), (.66, .552, .06), (.460, .520, .015)]), -2.7, -1.62, 'gloss', .014); glow(c, [(.450, .548), (.53, .562), (.62, .588), (.70, .620)], .010, .022); light(c, .555, .550, .017); light(c, .630, .574, .017)
    c.ends(spline([(.36, .745, .02), (.66, .755, .05), (.95, .770, .02), (.95, .665, .02), (.66, .655, .05), (.40, .665, .02)]), 1.65, 2.7, 'lamp', .012); c.sink(spline([(-.95, .18), (-.95, .37, .05), (-.60, .315, .05), (.60, .315, .05), (.95, .37, .05), (.95, .18)]), 1.85, 2.8, 'z', 'black', .010); plate(c, .515); exhaust(c, .50, .250)
    c.sides([(-.87, .232), (.87, .238), (.87, .1), (-.87, .1)], .6, 1.2, 'black', .010); mirrors(c, .82, .985, -.42); handles(c, (.32,), .765)
    # windscreen: frame and pane
    foot = lambda t: (t * .715, .925 + .012 * (1 - t * t), -.64 + .13 * t * t); head = lambda t: (t * .565, 1.265 + .022 * (1 - t * t), -.22 + .06 * t * t); T = np.linspace(-1, 1, 11)
    c.add(strip_along([head(t) for t in T], .016, .026, 'paint'), strip_along([foot(t) for t in T], .016, .024, 'black'))
    for s in (1, -1): c.add(strip_along([tuple(np.array(foot(s)) * (1 - t) + np.array(head(s)) * t) for t in (0, .5, 1)], .018, .026, 'paint'))
    vs = [p for t in T for p in (foot(t), head(t))]; o = obj('pane', vs, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(10)], 'glass', True); recalc_to(o, (0, .5, -1)); c.add(o); return c


CARS = {'sedan': sedan, 'suv': suv, 'van': van, 'pickup': pickup, 'convertible': convertible}


def road_wheel(seg=30):
    """Radius 1, width 0.62, outside at +x: tyre, rim and ten spokes, for cars seen from the road."""
    h = .31; t = [(.66, h * .84), (.72, h * .98), (.86, h), (.95, h * .92), (1, h * .70), (1, h * .12), (.975, h * .10), (.975, -h * .10), (1, -h * .12), (1, -h * .70), (.95, -h * .92), (.72, -h), (.66, -h * .8)]
    parts = [lathe(t, (0, 0, 0), seg, 'rubber', 'x'), lathe([(.60, -h * .5), (.62, h * .60), (.665, h * .74), (.68, h * .88), (.64, h * .86), (.60, h * .3)], (0, 0, 0), seg, 'rim', 'x'), lathe([(0, h * .1), (.61, h * .05)], (0, 0, 0), 16, 'dark', 'x'), lathe([(0, h * .66), (.09, h * .66), (.16, h * .54), (.17, h * .2)], (0, 0, 0), 12, 'rim', 'x')]
    for k in range(10):
        a = 2 * math.pi * k / 10 + (.10 if k % 2 else -.10); vs, fs = [], []
        for i in range(4):
            q = i / 3; r = .10 + .53 * q; w = .062 - .018 * q; x = h * (.52 + .24 * q); c, s = math.cos(a), math.sin(a)
            for u, v in ((-1, -.06), (-.6, .012), (.6, .012), (1, -.06)): vs.append((x + v, c * r - s * u * w, s * r + c * u * w))
        for i in range(3):
            for e in range(3): fs.append((i * 4 + e, i * 4 + e + 1, (i + 1) * 4 + e + 1, (i + 1) * 4 + e))
        o = obj('spoke', vs, fs, 'rim'); recalc_to(o, (1, 0, 0)); parts.append(o)
    return parts


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True); materials()


def small(o): c = [v.co for v in o.data.vertices]; return max((max(v[k] for v in c) - min(v[k] for v in c)) for k in range(3)) < .24 and o.name.split('.')[0] != 'plate'


def export(path, near=13000, far=2300):
    """Two versions of everything: one for the cars around the player, one for the rest of the avenue."""
    out = {}
    for n, make in CARS.items():
        for tag, count in (('', near), ('-far', far)):
            fresh(); parts = make().done(count); 
            if tag: parts = [o for o in parts if o is parts[0] or not small(o)]
            at = occlusion(parts, 48 if not tag else 32, .55); table = {}
            for o in parts: corners(o, at, table)
            out[n + tag] = table
    for tag, seg in (('', 30), ('-far', 14)):
        fresh(); w = road_wheel(seg); at = occlusion(w, 32, .4); table = {}
        for o in w: corners(o, at, table)
        out['wheel' + tag] = table
    write_glb(path, out)


if __name__ == '__main__':
    a = sys.argv
    if '--glb' in a: export(a[a.index('--glb') + 1])
    if '--render' in a:
        H.VIEWS.update({'f': ((-3.7, 1.55, -5.4), (0, .72, 0), 30, (800, 450)), 'r': ((4.2, 1.7, 5.4), (0, .72, 0), 30, (800, 450))}); i = a.index('--render')
        for n in a[i + 2].split(','):
            H.PAINT = {'sedan': (.16, .42, .58), 'suv': (.02, .05, .16), 'van': (.75, .74, .70), 'pickup': (.22, .27, .27), 'convertible': (.80, .32, .38)}[n]; r, t, z0, z1 = {'sedan': (.34, .80, -1.38, 1.38), 'suv': (.38, .83, -1.42, 1.42), 'van': (.36, .86, -1.72, 1.55), 'pickup': (.39, .83, -1.62, 1.62), 'convertible': (.33, .80, -1.32, 1.32)}[n]
            for v in 'fr':
                fresh(); c = CARS[n](); parts = c.done(13000); c.shell.hide_render = True; print(n, len(parts[0].data.polygons), sum(len(p.data.polygons) for p in parts[1:]))
                for z in (z0, z1):
                    for s in (1, -1):
                        for o in road_wheel(): o.data.transform(Matrix.Translation(B(s * t, r, z)) @ (Matrix.Identity(4) if s > 0 else Matrix.Rotation(math.pi, 4, 'Z')) @ Matrix.Diagonal((.36, r, r, 1)))
                H.render(a[i + 1] + n + '-' + v + '.png', v, 14)
