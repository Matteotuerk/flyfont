// Ductus – Python-Quelltexte für das Makro-Panel (Pyodide): Modul GlyphsApp (Skript-Schnittstelle) und GlyphsApp.plugins.
// Werden beim ersten Start von Python in das Pyodide-Dateisystem geschrieben.
export const PY_GLYPHSAPP = String.raw`# Ductus: Python-Schnittstelle nach dem Vorbild der bekannten Schriftprogramm-API (Modulname GlyphsApp,
# damit vorhandene Skripte laufen). Läuft in Pyodide. Glyphen werden erst beim Zugriff aus Ductus geholt
# (js.__ductusPy); Änderungen sammeln sich in _CHANGES und werden nach dem Skript in einem Schritt übernommen
# (ein Rückgängig-Schritt).
import json, math, copy

GSLINE, GSCURVE, GSOFFCURVE, GSQCURVE = 'line', 'curve', 'offcurve', 'qcurve'
GSSHARP, GSSMOOTH = 0, 100
LTR, RTL = 0, 1
GSTopLayer = 'top'

_CHANGES = {}


def _reset():
    _CHANGES.clear()
    _CHANGES.update({'glyphs': {}, 'font': {}, 'newGlyphs': [], 'kerning': None, 'messages': [], 'tabs': [], 'masters': {}})


_reset()


def _bridge():
    import js
    return js.__ductusPy


# ---------- Geometrie ----------
class NSPoint:
    __slots__ = ('x', 'y')

    def __init__(self, x=0, y=0):
        self.x = float(x); self.y = float(y)

    def __iter__(self):
        yield self.x; yield self.y

    def __getitem__(self, i):
        return (self.x, self.y)[i]

    def __repr__(self):
        return '<NSPoint %g %g>' % (self.x, self.y)

    def __eq__(self, o):
        try:
            return abs(self.x - o[0]) < 1e-9 and abs(self.y - o[1]) < 1e-9
        except Exception:
            return False


def NSMakePoint(x, y):
    return NSPoint(x, y)


class NSSize:
    def __init__(self, w=0, h=0):
        self.width = w; self.height = h


class NSRect:
    def __init__(self, x=0, y=0, w=0, h=0):
        self.origin = NSPoint(x, y); self.size = NSSize(w, h)

    def __repr__(self):
        return '<NSRect %g %g %g %g>' % (self.origin.x, self.origin.y, self.size.width, self.size.height)


def NSMakeRect(x, y, w, h):
    return NSRect(x, y, w, h)


def NSMinX(r): return r.origin.x
def NSMaxX(r): return r.origin.x + r.size.width
def NSMinY(r): return r.origin.y
def NSMaxY(r): return r.origin.y + r.size.height
def NSMidX(r): return r.origin.x + r.size.width / 2
def NSMidY(r): return r.origin.y + r.size.height / 2


def _xy(p):
    if isinstance(p, NSPoint):
        return p.x, p.y
    return float(p[0]), float(p[1])


def _tf(t, x, y):
    a, b, c, d, tx, ty = t
    return a * x + c * y + tx, b * x + d * y + ty


# ---------- Knoten und Pfade ----------
class GSNode:
    def __init__(self, pt=(0, 0), type=GSLINE):
        object.__setattr__(self, 'parent', None)
        x, y = _xy(pt)
        object.__setattr__(self, 'x', x); object.__setattr__(self, 'y', y)
        object.__setattr__(self, 'type', type)
        object.__setattr__(self, 'connection', GSSHARP)
        object.__setattr__(self, 'name', None)

    @property
    def position(self):
        return NSPoint(self.x, self.y)

    @position.setter
    def position(self, p):
        x, y = _xy(p); self.x = x; self.y = y

    @property
    def smooth(self):
        return self.connection == GSSMOOTH

    @smooth.setter
    def smooth(self, v):
        self.connection = GSSMOOTH if v else GSSHARP

    @property
    def index(self):
        return self.parent.nodes.index(self) if self.parent else -1

    @property
    def nextNode(self):
        ns = self.parent.nodes; return ns[(self.index + 1) % len(ns)]

    @property
    def prevNode(self):
        ns = self.parent.nodes; return ns[(self.index - 1) % len(ns)]

    def __setattr__(self, k, v):
        object.__setattr__(self, k, v)
        if self.parent is not None and k in ('x', 'y', 'type', 'connection'):
            self.parent._touch()

    def __repr__(self):
        return '<GSNode %g %g %s%s>' % (self.x, self.y, self.type, ' smooth' if self.smooth else '')


class _List(list):
    def __init__(self, owner, items=()):
        super().__init__()
        self._owner = owner
        for it in items:
            list.append(self, self._adopt(it))

    def _adopt(self, it):
        try:
            object.__setattr__(it, 'parent', self._owner)
        except Exception:
            pass
        return it

    def _touch(self):
        if self._owner is not None and hasattr(self._owner, '_touch'):
            self._owner._touch()

    def append(self, it): list.append(self, self._adopt(it)); self._touch()
    def insert(self, i, it): list.insert(self, i, self._adopt(it)); self._touch()
    def remove(self, it): list.remove(self, it); self._touch()
    def extend(self, items):
        for it in items:
            list.append(self, self._adopt(it))
        self._touch()
    def pop(self, i=-1):
        r = list.pop(self, i); self._touch(); return r
    def __delitem__(self, i): list.__delitem__(self, i); self._touch()
    def __setitem__(self, i, v): list.__setitem__(self, i, self._adopt(v)); self._touch()
    def clear(self): list.clear(self); self._touch()


class GSPath:
    def __init__(self):
        object.__setattr__(self, 'parent', None)
        object.__setattr__(self, 'closed', True)
        object.__setattr__(self, 'nodes', _List(self))
        object.__setattr__(self, '_extra', {})

    def __setattr__(self, k, v):
        if k == 'nodes' and not isinstance(v, _List):
            v = _List(self, v)
        object.__setattr__(self, k, v)
        if k in ('closed', 'nodes'):
            self._touch()

    def _touch(self):
        if self.parent is not None and hasattr(self.parent, '_touch'):
            self.parent._touch()

    @property
    def segments(self):
        ns = list(self.nodes); ons = [i for i, n in enumerate(ns) if n.type != GSOFFCURVE]; out = []
        m = len(ons) if self.closed else len(ons) - 1
        for k in range(m):
            i, j = ons[k], ons[(k + 1) % len(ons)]; seg = [ns[i]]; t = (i + 1) % len(ns)
            while t != j:
                seg.append(ns[t]); t = (t + 1) % len(ns)
            seg.append(ns[j]); out.append([n.position for n in seg])
        return out

    @property
    def bounds(self):
        b = _bounds([self._contour()])
        return NSRect(b[0], b[1], b[2] - b[0], b[3] - b[1]) if b else None

    @property
    def direction(self):
        pts = [(n.x, n.y) for n in self.nodes]; a = 0
        for i in range(len(pts)):
            x0, y0 = pts[i]; x1, y1 = pts[(i + 1) % len(pts)]; a += x0 * y1 - x1 * y0
        return -1 if a < 0 else 1

    def reverse(self):
        c = self._contour(); pts = c['pts'][::-1]
        pts = [{'a': q['a'], 'l': q['r'], 'r': q['l'], 'smooth': q.get('smooth', False)} for q in pts]
        if c['closed'] and pts:
            pts.insert(0, pts.pop())  # Startpunkt bleibt derselbe
        np = _path_from({'closed': c['closed'], 'pts': pts})
        list.clear(self.nodes)
        for n in np.nodes:
            object.__setattr__(n, 'parent', self); list.append(self.nodes, n)
        self._touch()

    def applyTransform(self, t):
        for n in self.nodes:
            x, y = _tf(t, n.x, n.y); object.__setattr__(n, 'x', x); object.__setattr__(n, 'y', y)
        self._touch()

    def addNodesAtExtremes(self, force=False):
        np = _path_from(json.loads(_bridge().addExtremes(json.dumps(self._contour()), bool(force))))
        list.clear(self.nodes)
        for n in np.nodes:
            object.__setattr__(n, 'parent', self); list.append(self.nodes, n)
        self._touch()

    def _contour(self):
        return _nodes_to_contour(self)

    def __repr__(self):
        return '<GSPath %d nodes%s>' % (len(self.nodes), '' if self.closed else ' open')


class GSAnchor:
    def __init__(self, name='top', pt=(0, 0)):
        object.__setattr__(self, 'parent', None)
        object.__setattr__(self, 'name', name)
        x, y = _xy(pt)
        object.__setattr__(self, 'x', x); object.__setattr__(self, 'y', y)

    @property
    def position(self):
        return NSPoint(self.x, self.y)

    @position.setter
    def position(self, p):
        x, y = _xy(p); self.x = x; self.y = y

    def __setattr__(self, k, v):
        object.__setattr__(self, k, v)
        if self.parent is not None and k in ('x', 'y', 'name'):
            self.parent._touch()

    def __repr__(self):
        return '<GSAnchor "%s" x=%g y=%g>' % (self.name, self.x, self.y)


class _Anchors(_List):
    def __getitem__(self, k):
        if isinstance(k, str):
            for a in self:
                if a.name == k:
                    return a
            return None
        return list.__getitem__(self, k)

    def __setitem__(self, k, v):
        if isinstance(k, str):
            object.__setattr__(v, 'name', k)
            for i, a in enumerate(self):
                if a.name == k:
                    list.__setitem__(self, i, self._adopt(v)); self._touch(); return
            self.append(v); return
        _List.__setitem__(self, k, v)

    def __delitem__(self, k):
        if isinstance(k, str):
            for i, a in enumerate(self):
                if a.name == k:
                    list.__delitem__(self, i); self._touch(); return
            return
        _List.__delitem__(self, k)

    def __contains__(self, k):
        if isinstance(k, str):
            return any(a.name == k for a in self)
        return list.__contains__(self, k)


class GSComponent:
    def __init__(self, name='', pos=(0, 0), scale=(1, 1), rotation=0):
        object.__setattr__(self, 'parent', None)
        object.__setattr__(self, 'componentName', name.name if isinstance(name, GSGlyph) else name)
        x, y = _xy(pos)
        object.__setattr__(self, 'x', x); object.__setattr__(self, 'y', y)
        object.__setattr__(self, 'scale', tuple(scale) if not isinstance(scale, (int, float)) else (scale, scale))
        object.__setattr__(self, 'rotation', rotation)
        object.__setattr__(self, '_extra', {})

    def __setattr__(self, k, v):
        object.__setattr__(self, k, v)
        if self.parent is not None and k in ('componentName', 'x', 'y', 'scale', 'rotation'):
            self.parent._touch()

    @property
    def name(self):
        return self.componentName

    @name.setter
    def name(self, v):
        self.componentName = v

    @property
    def position(self):
        return NSPoint(self.x, self.y)

    @position.setter
    def position(self, p):
        x, y = _xy(p); self.x = x; self.y = y

    @property
    def component(self):
        f = Glyphs.font
        return f.glyphs[self.componentName] if f else None

    @property
    def transform(self):
        sx, sy = self.scale; r = math.radians(self.rotation or 0); c, s = math.cos(r), math.sin(r)
        return (sx * c, sx * s, -sy * s, sy * c, self.x, self.y)

    def applyTransform(self, t):
        x, y = _tf(t, self.x, self.y); self.x = x; self.y = y

    @property
    def bounds(self):
        m = self.parent.associatedMasterId if self.parent else None
        try:
            b = json.loads(_bridge().bounds(self.componentName, m or ''))
        except Exception:
            b = None
        if not b:
            return None
        pts = [_tf(self.transform, x, y) for x, y in ((b[0], b[1]), (b[2], b[1]), (b[0], b[3]), (b[2], b[3]))]
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        return NSRect(min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys))

    def __repr__(self):
        return '<GSComponent "%s" x=%g y=%g>' % (self.componentName, self.x, self.y)


def _bounds(contours):
    xs, ys = [], []
    for c in contours:
        pts = c['pts']; n = len(pts)
        for i, q in enumerate(pts):
            xs.append(q['a'][0]); ys.append(q['a'][1])
            if i < n - 1 or c.get('closed', True):
                r = q['r']; nx = pts[(i + 1) % n]; l = nx['l']
                if (r != q['a']) or (l != nx['a']):
                    for k in range(1, 16):
                        t = k / 16.0; u = 1 - t
                        xs.append(u*u*u*q['a'][0] + 3*u*u*t*r[0] + 3*u*t*t*l[0] + t*t*t*nx['a'][0])
                        ys.append(u*u*u*q['a'][1] + 3*u*u*t*r[1] + 3*u*t*t*l[1] + t*t*t*nx['a'][1])
    if not xs:
        return None
    return (min(xs), min(ys), max(xs), max(ys))


def _same(u, v):
    return abs(u[0] - v[0]) < 1e-6 and abs(u[1] - v[1]) < 1e-6


def _path_from(d):
    # Ductus-Pfad {closed, pts:[{a,l,r,smooth}]} -> GSPath mit Knoten wie im Glyphs-Format
    p = GSPath(); pts = d.get('pts') or []; n = len(pts); closed = bool(d.get('closed', True))
    object.__setattr__(p, 'closed', closed)
    nodes = []
    def on(q, curve):
        nd = GSNode(q['a'], GSCURVE if curve else GSLINE)
        if q.get('smooth'):
            object.__setattr__(nd, 'connection', GSSMOOTH)
        return nd
    if closed:
        for k in range(1, n + 1):
            prev, q = pts[k - 1], pts[k % n]
            curve = not _same(prev['r'], prev['a']) or not _same(q['l'], q['a'])
            if curve:
                nodes.append(GSNode(prev['r'], GSOFFCURVE)); nodes.append(GSNode(q['l'], GSOFFCURVE))
            nodes.append(on(q, curve))
    elif n:
        nodes.append(on(pts[0], False))
        for k in range(1, n):
            prev, q = pts[k - 1], pts[k]
            curve = not _same(prev['r'], prev['a']) or not _same(q['l'], q['a'])
            if curve:
                nodes.append(GSNode(prev['r'], GSOFFCURVE)); nodes.append(GSNode(q['l'], GSOFFCURVE))
            nodes.append(on(q, curve))
    for nd in nodes:
        object.__setattr__(nd, 'parent', p)
        list.append(p.nodes, nd)
    object.__setattr__(p, '_extra', {k: v for k, v in d.items() if k not in ('pts', 'closed')})
    return p


def _nodes_to_contour(path):
    ns = list(path.nodes)
    ons = [i for i, n in enumerate(ns) if n.type != GSOFFCURVE]
    if not ons:
        return {'closed': path.closed, 'pts': []}
    pts = [{'a': [ns[i].x, ns[i].y], 'l': [ns[i].x, ns[i].y], 'r': [ns[i].x, ns[i].y], 'smooth': ns[i].connection == GSSMOOTH} for i in ons]
    m = len(ons) if path.closed else len(ons) - 1
    for k in range(m):
        i, j = ons[k], ons[(k + 1) % len(ons)]
        offs, t = [], (i + 1) % len(ns)
        while t != j:
            offs.append(ns[t]); t = (t + 1) % len(ns)
        cur, nxt = pts[k], pts[(k + 1) % len(pts)]
        if len(offs) == 2:
            cur['r'] = [offs[0].x, offs[0].y]; nxt['l'] = [offs[1].x, offs[1].y]
        elif len(offs) == 1:  # quadratisch -> kubisch
            q = offs[0]
            cur['r'] = [cur['a'][0] + 2 / 3 * (q.x - cur['a'][0]), cur['a'][1] + 2 / 3 * (q.y - cur['a'][1])]
            nxt['l'] = [nxt['a'][0] + 2 / 3 * (q.x - nxt['a'][0]), nxt['a'][1] + 2 / 3 * (q.y - nxt['a'][1])]
    c = dict(getattr(path, '_extra', {}) or {})
    c['pts'] = pts; c['closed'] = bool(path.closed)
    return c


# ---------- Ebenen ----------
class GSGuide:
    def __init__(self, position=(0, 0), angle=0, _d=None):
        d = dict(_d or {}); object.__setattr__(self, '_rest', {k: v for k, v in d.items() if k not in ('x', 'y', 'angle', 'name', 'locked')})
        x, y = _xy(position) if _d is None else (d.get('x', 0), d.get('y', 0))
        self.x = x; self.y = y; self.angle = d.get('angle', angle) if _d is not None else angle
        self.name = d.get('name'); self.locked = bool(d.get('locked'))

    @property
    def position(self): return NSPoint(self.x, self.y)
    @position.setter
    def position(self, p): self.x, self.y = _xy(p)

    def _d(self):
        d = dict(self._rest); d.update({'x': self.x, 'y': self.y, 'angle': self.angle})
        if self.name: d['name'] = self.name
        if self.locked: d['locked'] = True
        return d

    def __setattr__(self, k, v):
        object.__setattr__(self, k, v)
        L = self.__dict__.get('parent')
        if L is not None and k != 'parent':
            L._touch()

    def __repr__(self):
        return '<GSGuide x=%s y=%s angle=%s>' % (self.x, self.y, self.angle)


class _GuideList(list):
    """Hilfslinien einer Ebene; Änderungen (append, remove, del) werden in die Ebene zurückgeschrieben"""
    def __init__(self, layer, items):
        list.__init__(self, items); self._layer = layer
        for g in items:
            object.__setattr__(g, 'parent', layer)
    def _sync(self):
        for g in self:
            object.__setattr__(g, 'parent', self._layer)
        self._layer._touch()
    def append(self, g): list.append(self, g); self._sync()
    def remove(self, g): list.remove(self, g); self._sync()
    def __delitem__(self, i): list.__delitem__(self, i); self._sync()
    def clear(self): list.clear(self); self._sync()


class GSLayer:
    def __init__(self):
        object.__setattr__(self, '_ready', False)
        self.parent = None
        self.name = 'Regular'
        self.associatedMasterId = None
        self.layerId = None
        self.paths = _List(self)
        self.anchors = _Anchors(self)
        self.components = _List(self)
        self.userData = {}
        self._width = 600
        self._keys = {}
        self._extra = {}
        self.selection = []
        object.__setattr__(self, '_dirty', False)
        object.__setattr__(self, '_ready', True)

    def _touch(self):
        if self._ready:
            object.__setattr__(self, '_dirty', True)
            o = self.__dict__.get('_bgOf')
            if o is not None:
                o._touch()

    def __setattr__(self, k, v):
        if k in ('paths', 'components') and not isinstance(v, _List):
            v = _List(self, v)
        if k == 'anchors' and not isinstance(v, _Anchors):
            v = _Anchors(self, v)
        object.__setattr__(self, k, v)
        if k in ('paths', 'anchors', 'components', '_width'):
            self._touch()

    @property
    def shapes(self):
        return list(self.paths) + list(self.components)

    @shapes.setter
    def shapes(self, items):
        self.paths = [s for s in items if isinstance(s, GSPath)]
        self.components = [s for s in items if isinstance(s, GSComponent)]

    @property
    def glyph(self):
        return self.parent

    @property
    def master(self):
        f = self.parent.parent if self.parent else None
        return f.masters[self.associatedMasterId] if f else None

    @property
    def isMasterLayer(self):
        return self.layerId == self.associatedMasterId

    @property
    def width(self):
        return self._width

    @width.setter
    def width(self, v):
        self._width = float(v)

    @property
    def bounds(self):
        b = _bounds([p._contour() for p in self.paths if p.nodes])
        xs, ys = ([b[0], b[2]], [b[1], b[3]]) if b else ([], [])
        for c in self.components:
            cb = c.bounds
            if cb:
                xs += [NSMinX(cb), NSMaxX(cb)]; ys += [NSMinY(cb), NSMaxY(cb)]
        if not xs:
            return NSRect()
        return NSRect(min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys))

    def _hasShape(self):
        return any(p.nodes for p in self.paths) or bool(self.components)

    @property
    def LSB(self):
        return NSMinX(self.bounds) if self._hasShape() else 0

    @LSB.setter
    def LSB(self, v):
        if not self._hasShape():
            return
        d = float(v) - self.LSB
        self.applyTransform((1, 0, 0, 1, d, 0)); self._width += d

    @property
    def RSB(self):
        return self._width - NSMaxX(self.bounds) if self._hasShape() else self._width

    @RSB.setter
    def RSB(self, v):
        self._width += float(v) - self.RSB

    @property
    def TSB(self):
        m = self.master; return (m.ascender if m else 800) - NSMaxY(self.bounds)

    @property
    def BSB(self):
        m = self.master; return NSMinY(self.bounds) - (m.descender if m else -200)

    @property
    def leftMetricsKey(self): return self._keys.get('lsb')
    @leftMetricsKey.setter
    def leftMetricsKey(self, v): self._keys['lsb'] = v; self._touch()
    @property
    def rightMetricsKey(self): return self._keys.get('rsb')
    @rightMetricsKey.setter
    def rightMetricsKey(self, v): self._keys['rsb'] = v; self._touch()
    @property
    def widthMetricsKey(self): return self._keys.get('width')
    @widthMetricsKey.setter
    def widthMetricsKey(self, v): self._keys['width'] = v; self._touch()

    def applyTransform(self, t):
        for p in self.paths:
            p.applyTransform(t)
        for a in self.anchors:
            x, y = _tf(t, a.x, a.y); object.__setattr__(a, 'x', x); object.__setattr__(a, 'y', y)
        for c in self.components:
            c.applyTransform(t)
        self._touch()

    def roundCoordinates(self, grid=1):
        grid = grid or 1
        for p in self.paths:
            for n in p.nodes:
                object.__setattr__(n, 'x', round(n.x / grid) * grid); object.__setattr__(n, 'y', round(n.y / grid) * grid)
        for a in self.anchors:
            object.__setattr__(a, 'x', round(a.x / grid) * grid); object.__setattr__(a, 'y', round(a.y / grid) * grid)
        self._touch()

    def removeOverlap(self):
        res = json.loads(_bridge().removeOverlap(json.dumps([p._contour() for p in self.paths if p.closed])))
        keep = [p for p in self.paths if not p.closed]
        self.paths = [_path_from(c) for c in res] + keep

    def correctPathDirection(self):
        res = json.loads(_bridge().correctDirection(json.dumps([p._contour() for p in self.paths])))
        self.paths = [_path_from(c) for c in res]

    def decomposeComponents(self):
        for c in list(self.components):
            try:
                d = json.loads(_bridge().flatPaths(c.componentName, self.associatedMasterId or ''))
            except Exception:
                d = []
            for pd in d:
                p = _path_from(pd); p.applyTransform(c.transform); self.paths.append(p)
        self.components = []

    def clear(self):
        self.paths = []; self.anchors = []; self.components = []

    def copy(self):
        L = GSLayer(); object.__setattr__(L, '_ready', False)
        L.paths = [_path_from(p._contour()) for p in self.paths]
        L.anchors = [GSAnchor(a.name, (a.x, a.y)) for a in self.anchors]
        L.components = [GSComponent(c.componentName, (c.x, c.y), c.scale, c.rotation) for c in self.components]
        L._width = self._width; L.name = self.name; L.associatedMasterId = self.associatedMasterId
        object.__setattr__(L, '_ready', True)
        return L

    def copyDecomposedLayer(self):
        L = self.copy(); L.decomposeComponents(); return L

    # Hilfslinien, Hintergrund, Farbe, Änderungsklammern, Metriken (gebräuchliche Glyphs-Aufrufe)
    @property
    def guides(self):
        gl = self.__dict__.get('_gl')
        if gl is None:
            gl = _GuideList(self, [GSGuide(_d=g) for g in self._extra.get('guides') or []]); object.__setattr__(self, '_gl', gl)
        return gl

    @guides.setter
    def guides(self, v):
        object.__setattr__(self, '_gl', _GuideList(self, list(v))); self._touch()

    @property
    def background(self):
        b = self.__dict__.get('_bgL')
        if b is None:
            b = _layer_from(self._extra.get('background') or {}, self.parent, self.layerId, self.associatedMasterId)
            b._width = self._width; object.__setattr__(b, '_bgOf', self); object.__setattr__(self, '_bgL', b)
        return b

    @background.setter
    def background(self, L):
        c = L.copy(); object.__setattr__(c, '_bgOf', self); object.__setattr__(self, '_bgL', c); self._touch()

    @property
    def color(self):
        c = self._extra.get('color')
        return COLORS.index(c) if c in COLORS else None

    @color.setter
    def color(self, v):
        self._extra['color'] = COLORS[v] if isinstance(v, int) and 0 <= v < len(COLORS) else None; self._touch()

    def beginChanges(self): pass
    def endChanges(self): self._touch()

    def syncMetrics(self):
        if self.parent is not None and self.parent.__dict__.get('_orig'):
            _CHANGES['glyphs'].setdefault(self.parent._key(), {}).setdefault('sync', []).append(self.associatedMasterId)

    def addNodesAtExtremes(self, force=False):
        for p in self.paths:
            p.addNodesAtExtremes(force)

    def cleanUpPaths(self):
        self.paths = [p for p in self.paths if len(p.nodes) > 1]

    @property
    def hints(self):
        return list(self._extra.get('hints') or [])

    def _data(self):
        comps = []
        for c in self.components:
            d = dict(c._extra); d.update({'ref': c.componentName, 'x': c.x, 'y': c.y})
            sx, sy = c.scale
            if sx != 1 or sy != 1:
                d['sx'] = sx; d['sy'] = sy
            if c.rotation:
                d['angle'] = c.rotation
            comps.append(d)
        out = dict(self._extra)
        out.update({'width': self._width, 'paths': [p._contour() for p in self.paths], 'anchors': [{'name': a.name, 'x': a.x, 'y': a.y} for a in self.anchors], 'components': comps})
        if self._keys:
            out['keys'] = {k: v for k, v in self._keys.items() if v}
        gl = self.__dict__.get('_gl')
        if gl is not None:
            out['guides'] = [g._d() for g in gl]
        b = self.__dict__.get('_bgL')
        if b is not None:
            bd = b._data(); out['background'] = {'paths': bd['paths'], 'anchors': bd['anchors'], 'components': bd['components']}
        return out

    def __repr__(self):
        return '<GSLayer "%s" (%s)>' % (self.name, self.parent.name if self.parent else '')


def _layer_from(d, glyph, key, master):
    L = GSLayer(); object.__setattr__(L, '_ready', False)
    L.parent = glyph; L.layerId = key; L.associatedMasterId = master; L.name = (d.get('meta') or {}).get('name') or key
    for pd in d.get('paths') or []:
        p = _path_from(pd); object.__setattr__(p, 'parent', L); list.append(L.paths, p)
    for a in d.get('anchors') or []:
        an = GSAnchor(a.get('name', ''), (a.get('x', 0), a.get('y', 0))); object.__setattr__(an, 'parent', L); list.append(L.anchors, an)
    for c in d.get('components') or []:
        gc = GSComponent(c.get('ref', ''), (c.get('x', 0), c.get('y', 0)), (c.get('sx', 1), c.get('sy', 1)), c.get('angle', 0))
        object.__setattr__(gc, '_extra', {k: v for k, v in c.items() if k not in ('ref', 'x', 'y', 'sx', 'sy', 'angle')})
        object.__setattr__(gc, 'parent', L); list.append(L.components, gc)
    L._width = float(d.get('width') or 0)
    L._keys = dict(d.get('keys') or {})
    L._extra = {k: v for k, v in d.items() if k not in ('paths', 'anchors', 'components', 'width', 'keys')}
    object.__setattr__(L, '_ready', True); object.__setattr__(L, '_dirty', False)
    return L


class _Layers(list):
    def __init__(self, glyph):
        super().__init__()
        self._glyph = glyph

    def __getitem__(self, k):
        if isinstance(k, str):
            for L in self:
                if L.layerId == k:
                    return L
            for L in self:
                if L.associatedMasterId == k and L.isMasterLayer:
                    return L
            for L in self:
                if L.name == k:
                    return L
            return None
        return list.__getitem__(self, k)

    def append(self, L):
        L.parent = self._glyph
        if not L.associatedMasterId:
            f = self._glyph.parent; L.associatedMasterId = f.masters[0].id if f and len(f.masters) else 'Regular'
        if not L.layerId:
            L.layerId = L.name if L.name and L.name != L.associatedMasterId else L.associatedMasterId
        list.append(self, L); L._touch()


# ---------- Glyphen ----------
COLORS = ['rot', 'orange', 'braun', 'gelb', 'hellgrün', 'grün', 'hellblau', 'blau', 'lila', 'pink', 'grau', 'dunkelgrau']
_FIELDS = ('unicode', 'category', 'subCategory', 'case', 'script', 'leftKerningGroup', 'rightKerningGroup', 'leftMetricsKey',
           'rightMetricsKey', 'widthMetricsKey', 'export', 'note', 'productionName', 'tags')


class GSGlyph:
    def __init__(self, name=None):
        object.__setattr__(self, '_init', True)
        self.parent = None
        self._name = name or 'newGlyph'
        self._info = {'export': True}
        self._loaded = True
        self._layers = _Layers(self)
        self.userData = {}
        object.__setattr__(self, '_init', False)

    def _changed(self, k, v):
        if self.__dict__.get('_orig'):
            _CHANGES['glyphs'].setdefault(self._key(), {}).setdefault('set', {})[k] = v

    def _key(self):
        return self.__dict__.get('_orig') or self._name

    def __getattr__(self, k):
        if k in _FIELDS:
            return self.__dict__['_info'].get(k)
        raise AttributeError(k)

    def __setattr__(self, k, v):
        if k in _FIELDS and not self.__dict__.get('_init'):
            self._info[k] = v; self._changed(k, v); return
        object.__setattr__(self, k, v)

    def _load(self):
        if self._loaded:
            return
        object.__setattr__(self, '_loaded', True)
        d = json.loads(_bridge().glyph(self._orig))
        for key, ld in (d.get('layers') or {}).items():
            meta = ld.get('meta') or {}
            L = _layer_from(ld, self, key, meta.get('master') or key)
            list.append(self._layers, L)

    @property
    def layers(self):
        self._load(); return self._layers

    @layers.setter
    def layers(self, v):
        self._load(); list.clear(self._layers)
        for L in v:
            self._layers.append(L)

    @property
    def name(self):
        return self._name

    @name.setter
    def name(self, v):
        if v != self._name and self.__dict__.get('_orig'):
            _CHANGES['glyphs'].setdefault(self._key(), {})['rename'] = v
        object.__setattr__(self, '_name', v)

    @property
    def unicodes(self):
        u = self._info.get('unicode'); return [u] if u else []

    @property
    def string(self):
        u = self._info.get('unicode')
        try:
            return chr(int(u, 16)) if u else None
        except Exception:
            return None

    @property
    def color(self):
        c = self._info.get('color')
        return COLORS.index(c) if c in COLORS else None

    @color.setter
    def color(self, v):
        c = COLORS[v] if isinstance(v, int) and 0 <= v < len(COLORS) else None
        self._info['color'] = c; self._changed('color', c)

    @property
    def selected(self):
        return bool(self._info.get('selected'))

    @property
    def mastersCompatible(self):
        self._load()
        sig = lambda L: ([(len(p.nodes), p.closed, tuple(n.type for n in p.nodes)) for p in L.paths], [c.componentName for c in L.components], sorted(a.name for a in L.anchors))
        ms = [sig(L) for L in self._layers if L.isMasterLayer]
        return all(x == ms[0] for x in ms)

    @property
    def isComposite(self):
        self._load()
        ms = [L for L in self._layers if L.isMasterLayer]
        return bool(ms) and all(not L.paths and L.components for L in ms)

    @property
    def glyphInfo(self):
        try:
            return json.loads(_bridge().glyphInfo(self._name))
        except Exception:
            return None

    def duplicate(self, name=None):
        nm = name or (self._name + '.001')
        _CHANGES['glyphs'].setdefault(self._key(), {}).setdefault('duplicate', []).append(nm)
        return nm

    def beginUndo(self): pass
    def endUndo(self): pass

    def __repr__(self):
        return '<GSGlyph "%s" with %d layers>' % (self._name, len(self.layers))


class _Glyphs(list):
    def __init__(self, font):
        super().__init__()
        self._font = font

    def __getitem__(self, k):
        if isinstance(k, str):
            for g in self:
                if g.name == k:
                    return g
            ku = k.upper()
            for g in self:
                if g._info.get('unicode') and str(g._info.get('unicode')).upper() == ku:
                    return g
            if len(k) == 1:
                h = '%04X' % ord(k)
                for g in self:
                    if g._info.get('unicode') and str(g._info.get('unicode')).upper() == h:
                        return g
            return None
        return list.__getitem__(self, k)

    def append(self, g):
        g.parent = self._font
        list.append(self, g)
        _CHANGES['newGlyphs'].append(g)
        for m in self._font.masters:
            if not g.layers[m.id]:
                L = GSLayer(); L.parent = g; L.associatedMasterId = m.id; L.layerId = m.id; L.name = m.name
                list.append(g.layers, L)

    def __delitem__(self, k):
        g = self[k] if isinstance(k, str) else list.__getitem__(self, k)
        if g is None:
            return
        if g.__dict__.get('_orig'):
            _CHANGES['glyphs'].setdefault(g._key(), {})['delete'] = True
        elif g in _CHANGES['newGlyphs']:
            _CHANGES['newGlyphs'].remove(g)
        list.remove(self, g)

    def __contains__(self, k):
        if isinstance(k, str):
            return self[k] is not None
        return list.__contains__(self, k)


# ---------- Master, Instanzen, Schrift ----------
_MASTER_FIELDS = ('ascender', 'descender', 'capHeight', 'xHeight', 'italicAngle')


class GSAlignmentZone:
    def __init__(self, position=0, size=16):
        self.position = position; self.size = size

    def __repr__(self):
        return '<GSAlignmentZone pos %s size %s>' % (self.position, self.size)


class GSFontMaster:
    def __init__(self, d):
        object.__setattr__(self, '_ready', False)
        self.name = d.get('name'); self.id = d.get('name')
        self.axes = list(d.get('locs') or [d.get('loc', 0)])
        for k in _MASTER_FIELDS:
            object.__setattr__(self, k, d.get(k))
        self.customParameters = {c.get('name'): c.get('value') for c in d.get('customParams') or [] if isinstance(c, dict)}
        self.userData = {}
        object.__setattr__(self, '_zones', d.get('zones') or {})
        object.__setattr__(self, '_ready', True)

    def __setattr__(self, k, v):
        object.__setattr__(self, k, v)
        if self._ready and k in _MASTER_FIELDS + ('name',):
            _CHANGES['masters'].setdefault(self.id, {})[k] = v

    @property
    def axesValues(self):
        return self.axes

    @property
    def weightValue(self):
        return self.axes[0] if self.axes else None

    @property
    def alignmentZones(self):
        z = self.__dict__.get('_zones') or {}; out = []
        for k, pos in (('descender', self.descender), ('baseline', 0), ('xHeight', self.xHeight), ('capHeight', self.capHeight), ('ascender', self.ascender)):
            if pos is not None and z.get(k):
                out.append(GSAlignmentZone(pos, z[k]))
        return out

    def __repr__(self):
        return '<GSFontMaster "%s" %s>' % (self.name, self.axes)


class _Masters(list):
    def __getitem__(self, k):
        if isinstance(k, str):
            for m in self:
                if m.id == k or m.name == k:
                    return m
            return None
        return list.__getitem__(self, k)


class GSInstance:
    def __init__(self, d):
        self.name = d.get('name'); self.weightClass = d.get('weightClass', 400); self.widthClass = d.get('widthClass', 5)
        self.axes = list(d.get('locs') or [d.get('loc')]); self.active = d.get('exports') is not False
        self.isBold = bool(d.get('isBold')); self.isItalic = bool(d.get('isItalic'))

    @property
    def axesValues(self):
        return self.axes

    def __repr__(self):
        return '<GSInstance "%s" %s>' % (self.name, self.axes)


class GSAxis:
    def __init__(self, d):
        self.name = d.get('name'); self.axisTag = d.get('tag'); self.hidden = bool(d.get('hidden'))

    def __repr__(self):
        return '<GSAxis "%s" %s>' % (self.name, self.axisTag)


class GSEditViewController:
    def __init__(self, font, text=''):
        self.parent = font; self._text = text

    @property
    def text(self):
        return self._text

    @text.setter
    def text(self, v):
        self._text = v; _CHANGES['tabs'].append({'text': v, 'reuse': True})

    @property
    def layers(self):
        return [g.layers[self.parent.selectedFontMaster.id] for g in (self.parent.glyphs[c] for c in self._text) if g]

    def close(self):
        pass


class GSFeature:
    def __init__(self, name='xxxx', code=''):
        object.__setattr__(self, '_font', None)
        self.name = name; self.code = code; self.automatic = False; self.active = True; self.notes = ''

    def __setattr__(self, k, v):
        object.__setattr__(self, k, v)
        if k in ('name', 'code', 'active') and self.__dict__.get('_font') is not None:
            self._font._feaDirty()

    def update(self): pass

    def __repr__(self):
        return '<GSFeature "%s">' % self.name


class GSClass(GSFeature):
    def __repr__(self):
        return '<GSClass "%s">' % self.name


class GSFeaturePrefix(GSFeature):
    def __repr__(self):
        return '<GSFeaturePrefix "%s">' % self.name


class _FeaList(list):
    """font.features / font.classes / font.featurePrefixes: Zugriff per Name oder Nummer, Änderungen gehen in den Feature-Code"""
    def __init__(self, font, items=()):
        list.__init__(self, items); self._font = font
        for x in self:
            object.__setattr__(x, '_font', font)
    def __getitem__(self, k):
        if isinstance(k, str):
            return next((x for x in self if x.name == k), None)
        return list.__getitem__(self, k)
    def __setitem__(self, k, v):
        object.__setattr__(v, '_font', self._font)
        if isinstance(k, str):
            v.name = k; i = next((i for i, x in enumerate(self) if x.name == k), None)
            if i is None: list.append(self, v)
            else: list.__setitem__(self, i, v)
        else:
            list.__setitem__(self, k, v)
        self._font._feaDirty()
    def __delitem__(self, k):
        if isinstance(k, str):
            k = next((i for i, x in enumerate(self) if x.name == k), None)
            if k is None: return
        list.__delitem__(self, k); self._font._feaDirty()
    def append(self, v):
        object.__setattr__(v, '_font', self._font); list.append(self, v); self._font._feaDirty()
    def remove(self, v):
        list.remove(self, v); self._font._feaDirty()


def _parse_fea(text):
    import re as _re
    feas, classes, rest, pos = [], [], [], 0
    pat = _re.compile(r'(^|\n)[ \t]*(?:feature\s+(\w{4})\s*\{([\s\S]*?)\}\s*\2\s*;|@([\w.\-]+)\s*=\s*\[([^\]]*)\]\s*;)')
    for m in pat.finditer(text or ''):
        rest.append(text[pos:m.start()]); pos = m.end()
        if m.group(2):
            feas.append(GSFeature(m.group(2), m.group(3).strip('\n')))
        else:
            classes.append(GSClass(m.group(4), ' '.join(m.group(5).split())))
    rest.append((text or '')[pos:])
    pre = '\n'.join(x.strip('\n') for x in rest if x.strip())
    return feas, classes, ([GSFeaturePrefix('Prefix', pre)] if pre else [])


class GSFont:
    _ATTRS = ('familyName', 'designer', 'designerURL', 'manufacturer', 'manufacturerURL', 'copyright', 'license', 'versionMajor', 'versionMinor', 'note')

    def __init__(self, data):
        object.__setattr__(self, '_ready', False)
        f = data.get('font', {})
        for k in self._ATTRS:
            object.__setattr__(self, k, f.get(k))
        object.__setattr__(self, 'upm', f.get('unitsPerEm', 1000))
        self.filepath = f.get('fileName'); self.familyName = f.get('familyName')
        self.masters = _Masters(GSFontMaster(m) for m in data.get('masters', []))
        self.instances = [GSInstance(i) for i in data.get('instances', [])]
        self.axes = [GSAxis(a) for a in data.get('axes', [])]
        self.customParameters = {c.get('name'): c.get('value') for c in f.get('customParams') or [] if isinstance(c, dict)}
        self.glyphs = _Glyphs(self)
        self.userData = {}
        self._kern = data.get('kerning', [])
        self._sel = data.get('selection') or []
        self._master = data.get('master')
        self._tabText = data.get('tabText')
        self.tabs = [GSEditViewController(self, self._tabText)] if self._tabText is not None else []
        object.__setattr__(self, '_feaSrc', data.get('features') or '')
        _fe, _cl, _pr = _parse_fea(self._feaSrc)
        self.features = _FeaList(self, _fe); self.classes = _FeaList(self, _cl); self.featurePrefixes = _FeaList(self, _pr)
        for gd in data.get('glyphs', []):
            g = GSGlyph(gd['name'])
            object.__setattr__(g, '_orig', gd['name'])
            object.__setattr__(g, '_info', {k: gd.get(k) for k in _FIELDS + ('color', 'selected')})
            object.__setattr__(g, '_loaded', False)
            g.parent = self
            list.append(self.glyphs, g)
        object.__setattr__(self, '_ready', True)

    def __setattr__(self, k, v):
        object.__setattr__(self, k, v)
        if getattr(self, '_ready', False) and (k in self._ATTRS or k == 'upm'):
            _CHANGES['font']['unitsPerEm' if k == 'upm' else k] = v

    def _feaDirty(self):
        if not getattr(self, '_ready', False):
            return
        parts = ['@%s = [%s];' % (c.name, c.code) for c in self.classes]
        parts += [p.code for p in self.featurePrefixes if p.code]
        parts += ['feature %s {\n%s\n} %s;' % (x.name, x.code, x.name) for x in self.features if x.active is not False]
        _CHANGES['font']['features'] = '\n\n'.join(parts) + '\n'

    def updateFeatures(self):
        pass  # Ductus erzeugt den automatischen Feature-Code bei jedem Export und in der Vorschau neu

    def compileFeatures(self):
        pass

    @property
    def unitsPerEm(self):
        return self.upm

    @unitsPerEm.setter
    def unitsPerEm(self, v):
        self.upm = v

    @property
    def selectedFontMaster(self):
        return self.masters[self._master] or (self.masters[0] if len(self.masters) else None)

    @property
    def masterIndex(self):
        m = self.selectedFontMaster
        return list(self.masters).index(m) if m else 0

    @property
    def selection(self):
        return [g for g in (self.glyphs[n] for n in self._sel) if g]

    @property
    def selectedLayers(self):
        m = self.selectedFontMaster
        return [g.layers[m.id] for g in self.selection if m and g.layers[m.id]]

    @property
    def currentTab(self):
        return self.tabs[-1] if self.tabs else None

    def newTab(self, text=''):
        if isinstance(text, (list, tuple)):
            text = ''.join('/' + (x.name if hasattr(x, 'name') else str(x)) + ' ' for x in text)
        _CHANGES['tabs'].append({'text': text})
        t = GSEditViewController(self, text); self.tabs.append(t); return t

    # Kerning: {masterId: {links: {rechts: wert}}}; Gruppen heißen @MMK_L_name / @MMK_R_name
    @staticmethod
    def _side(s):
        if isinstance(s, str) and s.startswith('@MMK_'):
            return '@' + s[7:]
        return s

    @staticmethod
    def _gl(s, left):
        if isinstance(s, str) and s.startswith('@') and not s.startswith('@MMK_'):
            return ('@MMK_L_' if left else '@MMK_R_') + s[1:]
        return s

    @property
    def kerning(self):
        out = {}
        for m in self.masters:
            d = out.setdefault(m.id, {})
            for k in self._kern:
                v = (k.get('mv') or {}).get(m.id, k.get('value'))
                d.setdefault(self._gl(k['left'], True), {})[self._gl(k['right'], False)] = v
        return out

    def kerningForPair(self, masterId, left, right):
        l, r = self._side(left), self._side(right)
        for k in self._kern:
            if k['left'] == l and k['right'] == r:
                return (k.get('mv') or {}).get(masterId, k.get('value'))
        return None

    def setKerningForPair(self, masterId, left, right, value):
        l, r = self._side(left), self._side(right)
        for k in self._kern:
            if k['left'] == l and k['right'] == r:
                if len(self.masters) > 1:
                    k.setdefault('mv', {})[masterId] = value
                else:
                    k['value'] = value
                break
        else:
            k = {'left': l, 'right': r, 'value': value}
            if len(self.masters) > 1:
                k['mv'] = {masterId: value}
            self._kern.append(k)
        _CHANGES['kerning'] = self._kern

    def removeKerningForPair(self, masterId, left, right):
        l, r = self._side(left), self._side(right)
        self._kern[:] = [k for k in self._kern if not (k['left'] == l and k['right'] == r)]
        _CHANGES['kerning'] = self._kern

    def glyphForCharacter_(self, ch):
        return self.glyphs[chr(ch) if isinstance(ch, int) else ch]

    def disableUpdateInterface(self): pass
    def enableUpdateInterface(self): pass

    def __repr__(self):
        return '<GSFont "%s" with %d masters and %d instances>' % (self.familyName, len(self.masters), len(self.instances))


class _App:
    def __init__(self):
        self.fonts = []
        self.versionNumber = 3.3
        self.buildNumber = 3300
        self.defaults = {}

    @property
    def font(self):
        return self.fonts[0] if self.fonts else None

    @property
    def currentDocument(self):
        return self.font

    def clearLog(self):
        _CHANGES['messages'].append({'clear': True})

    def showMacroWindow(self): pass
    def redraw(self): pass
    def showNotification(self, title, message):
        _CHANGES['messages'].append({'title': title, 'text': str(message), 'toast': True})

    def localize(self, d):
        if isinstance(d, dict):
            return d.get('en') or next(iter(d.values()), '')
        return d

    def glyphInfoForName(self, name):
        try:
            return json.loads(_bridge().glyphInfo(name))
        except Exception:
            return None


Glyphs = _App()


def Message(message='', title='Ductus', OKButton=None):
    _CHANGES['messages'].append({'title': title, 'text': str(message)})


def _load(data_json):
    _reset()
    f = GSFont(json.loads(data_json))
    Glyphs.fonts = [f]
    return f


def _collect():
    f = Glyphs.font
    for g in f.glyphs:
        if not g.__dict__.get('_loaded') and g.__dict__.get('_orig'):
            continue
        for L in g._layers:
            if L._dirty:
                _CHANGES['glyphs'].setdefault(g._key(), {}).setdefault('layers', {})[L.layerId] = dict(L._data(), master=L.associatedMasterId, name=L.name)
    news = []
    for g in _CHANGES['newGlyphs']:
        nd = {'name': g.name, 'set': {k: v for k, v in g._info.items() if v is not None}, 'layers': {}}
        for L in g._layers:
            nd['layers'][L.layerId] = dict(L._data(), master=L.associatedMasterId, name=L.name)
        news.append(nd)
    out = dict(_CHANGES); out['newGlyphs'] = news
    return json.dumps(out)


# ---------- Zeichnen für Reporter-, Werkzeug- und Paletten-Erweiterungen ----------
# Zeichenbefehle werden gesammelt und von Ductus in der Edit-Ansicht ausgegeben (Koordinaten in Font-Einheiten).
_DRAW = []
_PEN = {'fill': 'rgba(0,0,0,1)', 'stroke': 'rgba(0,0,0,1)'}


class NSColor:
    def __init__(self, r=0, g=0, b=0, a=1):
        self.r, self.g, self.b, self.a = float(r), float(g), float(b), float(a)

    def _css(self):
        return 'rgba(%d,%d,%d,%g)' % (round(self.r * 255), round(self.g * 255), round(self.b * 255), self.a)

    @classmethod
    def colorWithRed_green_blue_alpha_(cls, r, g, b, a):
        return cls(r, g, b, a)
    colorWithCalibratedRed_green_blue_alpha_ = colorWithRed_green_blue_alpha_
    colorWithDeviceRed_green_blue_alpha_ = colorWithRed_green_blue_alpha_

    @classmethod
    def colorWithWhite_alpha_(cls, w, a):
        return cls(w, w, w, a)
    colorWithCalibratedWhite_alpha_ = colorWithWhite_alpha_

    def colorWithAlphaComponent_(self, a):
        return NSColor(self.r, self.g, self.b, a)

    def set(self):
        _PEN['fill'] = _PEN['stroke'] = self._css()

    def setFill(self):
        _PEN['fill'] = self._css()

    def setStroke(self):
        _PEN['stroke'] = self._css()


for _n, _c in (('blackColor', (0, 0, 0)), ('whiteColor', (1, 1, 1)), ('grayColor', (.5, .5, .5)), ('lightGrayColor', (.67, .67, .67)), ('redColor', (1, 0, 0)),
               ('greenColor', (0, .7, 0)), ('blueColor', (0, 0, 1)), ('orangeColor', (1, .5, 0)), ('purpleColor', (.5, 0, .5)), ('yellowColor', (1, .85, 0)), ('cyanColor', (0, .8, .9)), ('brownColor', (.6, .4, .2))):
    setattr(NSColor, _n, classmethod(lambda cls, _c=_c: cls(*_c)))


class NSBezierPath:
    def __init__(self):
        self.ops = []
        self.lineWidth = 1.0

    @classmethod
    def bezierPath(cls):
        return cls()

    @classmethod
    def bezierPathWithRect_(cls, r):
        p = cls(); x, y, w, h = r.origin.x, r.origin.y, r.size.width, r.size.height
        p.ops += [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']]
        return p

    @classmethod
    def bezierPathWithOvalInRect_(cls, r):
        p = cls(); p.ops.append(['O', r.origin.x, r.origin.y, r.size.width, r.size.height])
        return p

    def moveToPoint_(self, pt):
        self.ops.append(['M'] + list(_xy(pt)))

    def lineToPoint_(self, pt):
        self.ops.append(['L'] + list(_xy(pt)))

    def curveToPoint_controlPoint1_controlPoint2_(self, pt, c1, c2):
        self.ops.append(['C'] + list(_xy(c1)) + list(_xy(c2)) + list(_xy(pt)))

    def closePath(self):
        self.ops.append(['Z'])

    def appendBezierPath_(self, other):
        self.ops += other.ops

    def setLineWidth_(self, w):
        self.lineWidth = float(w)

    def fill(self):
        _DRAW.append({'t': 'fill', 'ops': self.ops, 'c': _PEN['fill']})

    def stroke(self):
        _DRAW.append({'t': 'stroke', 'ops': self.ops, 'c': _PEN['stroke'], 'w': self.lineWidth})


def _layerBezier(layer):
    p = NSBezierPath()
    for path in layer.paths:
        nodes = list(path.nodes)
        if not nodes:
            continue
        on = [i for i, n in enumerate(nodes) if n.type != GSOFFCURVE]
        if not on:
            continue
        s = on[0]; p.ops.append(['M', nodes[s].x, nodes[s].y]); pend = []
        order = nodes[s + 1:] + nodes[:s + 1] if path.closed else nodes[s + 1:]
        for n in order:
            if n.type == GSOFFCURVE:
                pend.append(n); continue
            if len(pend) == 2:
                p.ops.append(['C', pend[0].x, pend[0].y, pend[1].x, pend[1].y, n.x, n.y])
            else:
                p.ops.append(['L', n.x, n.y])
            pend = []
        if path.closed:
            p.ops.append(['Z'])
    return p


if not hasattr(GSLayer, 'bezierPath'):
    GSLayer.bezierPath = property(lambda self: _layerBezier(self))
    GSLayer.completeBezierPath = property(lambda self: _layerBezier(self))


def _drawText(text, x, y, size=10, color=None, align='bottomleft'):
    _DRAW.append({'t': 'text', 's': str(text), 'x': float(x), 'y': float(y), 'size': float(size), 'c': (color._css() if isinstance(color, NSColor) else _PEN['fill']), 'align': align})


__all__ = ['Glyphs', 'GSFont', 'GSFeature', 'GSClass', 'GSFeaturePrefix', 'GSGuide', 'GSAlignmentZone', 'GSGlyph', 'GSLayer', 'GSPath', 'GSNode', 'GSAnchor', 'GSComponent', 'GSFontMaster', 'GSInstance', 'GSAxis',
           'GSLINE', 'GSCURVE', 'GSOFFCURVE', 'GSQCURVE', 'GSSHARP', 'GSSMOOTH', 'LTR', 'RTL', 'NSPoint', 'NSMakePoint', 'NSRect', 'NSMakeRect',
           'NSMinX', 'NSMaxX', 'NSMinY', 'NSMaxY', 'NSMidX', 'NSMidY', 'Message', 'GSEditViewController', 'NSColor', 'NSBezierPath']
`;
export const PY_PLUGINS = String.raw`# Ductus: Grundklassen für Erweiterungen (Filter, allgemeine Plug-ins) im Stil der bekannten Plug-in-Vorlagen.
# Eine Erweiterung ist eine .py-Datei mit einer Unterklasse; Ductus findet sie über _REGISTRY und hängt sie
# ins passende Menü (Filter bzw. Script). Dialoge beschreibt man mit self.dialogFields statt mit Fenster-Code.
from GlyphsApp import Glyphs

_REGISTRY = []


class _Base:
    menuName = None
    keyboardShortcut = None

    def __init_subclass__(cls, **kw):
        super().__init_subclass__(**kw)
        if not cls.__name__.startswith('_') and cls.__module__ != __name__:
            _REGISTRY.append(cls)

    def settings(self):
        pass

    def start(self):
        pass

    def _info(self):
        self.settings()
        kind = 'filter' if isinstance(self, (FilterWithoutDialog, FilterWithDialog)) else 'general'
        return {'cls': type(self).__name__, 'kind': kind, 'menuName': Glyphs.localize(self.menuName) or type(self).__name__,
                'dialog': isinstance(self, FilterWithDialog), 'fields': [list(f) for f in getattr(self, 'dialogFields', [])]}


class FilterWithoutDialog(_Base):
    def filter(self, layer, inEditView, customParameters):
        raise NotImplementedError


class FilterWithDialog(FilterWithoutDialog):
    # dialogFields: [(schlüssel, beschriftung, standardwert)] – Zahl oder Text; Werte kommen als customParameters an
    dialogFields = []


class GeneralPlugin(_Base):
    def run(self):
        raise NotImplementedError



# ---------- Weitere Erweiterungsarten (Handbuch: Reporter, Werkzeug, Palette, Dateiformat) ----------
# Zeichnen: NSBezierPath/NSColor aus GlyphsApp; Koordinaten in Font-Einheiten. getScale() = Zoom der Edit-Ansicht.
import GlyphsApp as _GA

_SCALE = [1.0]


class _Drawing(_Base):
    def getScale(self):
        return _SCALE[0]

    def drawTextAtPoint(self, text, textPosition, fontSize=10.0, fontColor=None, align='bottomleft'):
        x, y = _GA._xy(textPosition)
        _GA._drawText(text, x, y, fontSize, fontColor, align)

    def foreground(self, layer):
        pass

    def background(self, layer):
        pass


class ReporterPlugin(_Drawing):
    # View-Menü: „Show <menuName>“; foreground/background zeichnen über bzw. unter der aktiven Glyphe,
    # inactiveLayerForeground/inactiveLayerBackground für die übrigen Glyphen der Zeile
    def inactiveLayerForeground(self, layer):
        pass

    def inactiveLayerBackground(self, layer):
        pass


class SelectTool(_Drawing):
    # Werkzeug am Ende der Werkzeugleiste. Maus-Ereignisse kommen mit der aktiven Ebene und der Position in Font-Einheiten.
    toolName = None

    def mouseDown(self, layer, x, y):
        pass

    def mouseDragged(self, layer, x, y):
        pass

    def mouseUp(self, layer, x, y):
        pass


class PalettePlugin(_Base):
    # Abschnitt in der Palette: update(layer) liefert den Text; buttons = [('key', 'Label')] ruft buttonClicked(key, layer)
    buttons = []

    def update(self, layer):
        return ''

    def buttonClicked(self, key, layer):
        pass


class FileFormatPlugin(_Base):
    # File › Export <menuName>… ruft export(font) (Rückgabe str oder bytes); mit read(data, font) auch File › Import
    fileExtension = 'txt'

    def export(self, font):
        raise NotImplementedError


def _instance(name):
    for c in _REGISTRY:
        if c.__name__ == name:
            return c()
    return None
`;
