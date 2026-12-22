"""Makes world2.json, the shapes of the footprint map on Home, from Natural Earth's 1:10m data.
Not part of the app: run it only to change the map, then run build.py.

  python3 src/mkworld.py <folder with the two Natural Earth files> [mapshaper command]

The folder needs ne_10m_admin_1_states_provinces.geojson and ne_10m_admin_0_countries.geojson
(public domain, from github.com/nvkelso/natural-earth-vector, folder geojson). mapshaper is the
npm package of that name (npm i mapshaper); pass its path if `mapshaper` is not on the PATH.

What it writes, all in map units (the map is 4000 wide, Natural Earth projection turned so Singapore is in
the middle; app.js's wmProject() places a city on it with the same numbers):
  units:     [name, country code, label x, label y, size, path]: the regions that light up.
  borders:   one path with the country outlines.
  countries: code -> [name, label x, label y, size].
  q:         points are in steps of 1/q of a map unit (about 1 km), so coastlines and borders stay true
             when zoomed in.
A shape is its outlines, split by spaces. An outline is whole numbers, x and y of its first point, then the
moves from point to point, each number written as in num() below (about half the size of SVG path text).
"""
import json, math, os, re, subprocess, sys, tempfile, unicodedata

SRC = sys.argv[1] if len(sys.argv) > 1 else '.'
MAPSHAPER = sys.argv[2] if len(sys.argv) > 2 else 'mapshaper'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'world2.json')
OLD = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else None

K, T, ROT = 660.8593, [2000, 940], -103.8   # the projection's scale, middle and turn (kept from the first map)
Q = 10                                       # steps per map unit
ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'  # app.js wmNums() reads these
# How far a simplified line may stray, in map units (1 is about 10 km): a share of the region's own size, so
# small regions people zoom into (Tokyo, a Swiss canton) keep their real shape and big empty ones stay light.
FINE, SHARE, COARSE = (float(v) for v in os.environ.get('MK_SIMPLIFY', '0.1,0.035,1.5').split(','))
MIN_ISLAND = float(os.environ.get('MK_ISLAND', 0.3))  # map units²: smaller islands are left out, unless a region has nothing else

# How each country is divided. By default, into its own first-level parts (states, provinces, prefectures,
# cantons...). Small countries stay whole. These are grouped into the regions people know instead:
BY_REGION = {'IT', 'ES', 'FR', 'PH', 'PT', 'HU', 'UG', 'LV', 'AZ'}   # NE's "region" field
BY_NATION = {'GB'}                                                  # England, Scotland, Wales, Northern Ireland
WHOLE = {'SG', 'HK', 'MO', 'IL', 'PS', 'LB', 'KW', 'QA', 'BH', 'CY', 'LU', 'SI', 'MK', 'ME', 'AL', 'AM', 'TL'}
SMALL_KM2 = 30000                                                   # under this a country stays whole
# Bits Natural Earth leaves without a country code, put with the country a traveller would count them in.
ADM0_CC = {'SOL': 'SO', 'CYN': 'CY', 'ESB': 'CY', 'WSB': 'CY', 'KAB': 'KZ', 'USG': 'CU', 'CSI': 'AU', 'CLP': 'FR'}
IOA = {'Christmas Island': 'CX', 'Cocos (Keeling) Islands': 'CC'}

plain = lambda s: unicodedata.normalize('NFD', s or '').encode('ascii', 'ignore').decode().lower().strip()
def tidy(s):
    s = re.sub(r'\s+(Prefecture|Province)$', '', (s or '').strip())
    return s

def sphere_area(geom):  # km², good enough for a size threshold
    R = 6371.0
    def ring(r):
        s = 0
        for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]):
            s += math.radians(x2 - x1) * (2 + math.sin(math.radians(y1)) + math.sin(math.radians(y2)))
        return abs(s * R * R / 2)
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    return sum(ring(p[0]) - sum(ring(h) for h in p[1:]) for p in polys)

def main():
    A = json.load(open(os.path.join(SRC, 'ne_10m_admin_1_states_provinces.geojson'), encoding='utf-8'))
    C = json.load(open(os.path.join(SRC, 'ne_10m_admin_0_countries.geojson'), encoding='utf-8'))
    feats = [f for f in A['features'] if f['geometry']]
    for f in feats:
        p = f['properties']; cc = p['iso_a2']
        if cc in ('-1', '-99', None, ''): cc = ADM0_CC.get(p['adm0_a3']) or IOA.get(p['name']) or IOA.get(p['admin']) or '-1'
        p['_cc'] = cc
    area, count = {}, {}
    for f in feats:
        cc = f['properties']['_cc']; area[cc] = area.get(cc, 0) + sphere_area(f['geometry']); count[cc] = count.get(cc, 0) + 1

    # Names the map used before (read from the current world2.json), kept where a region is the same, so names
    # people saw don't change.
    old_names = {}
    if OLD:
        for u in OLD['units']: old_names.setdefault(u[1], {})[plain(u[0])] = u[0]
    def keep_old(cc, *cands):
        for c in cands:
            hit = old_names.get(cc, {}).get(plain(tidy(c)))
            if hit: return hit
        return None

    names = {}  # cc -> chosen names, to spot two parts given one name
    for f in feats:
        p = f['properties']; cc = p['_cc']
        if cc in WHOLE or cc == '-1' or area[cc] < SMALL_KM2:
            n = None
        elif cc in BY_NATION:
            n = p['geonunit']
        elif cc in BY_REGION and p['region']:
            n = p['region']
        elif cc in BY_REGION or count[cc] <= 90:
            n = keep_old(cc, p['name'], p['name_en']) or tidy(p['name_en'] or p['name'])
        else:
            n = None
        p['_n'] = n
        if n and cc not in BY_REGION and cc not in BY_NATION: names.setdefault(cc, {}).setdefault(n, []).append(p)
    for cc, by in names.items():   # two parts with one English name (Hsinchu county and city): use their own names
        for n, ps in by.items():
            if len(ps) > 1:
                for p in ps: p['_n'] = tidy(p['name'])
    cname = {}
    for f in C['features']:
        p = f['properties']; cc = p['ISO_A2_EH'] if p.get('ISO_A2_EH') not in (None, '-99') else p['ISO_A2']
        cname.setdefault(cc, p['NAME_EN'] or p['NAME'])
    for f in feats:
        p = f['properties']; cc = p['_cc']
        if not p['_n']:
            p['_n'] = (OLD and OLD['countries'].get(cc, [None])[0]) or cname.get(cc) or p['admin']
            if cc == '-1': p['_n'] = p['admin']
        f['properties'] = {'u': cc + '|' + p['_n'], 'cc': cc, 'n': p['_n']}
    # Each region's tolerance, from its area (1 map unit is about 9.6 km).
    ua = {}
    for f in feats: ua[f['properties']['u']] = ua.get(f['properties']['u'], 0) + sphere_area(f['geometry'])
    for f in feats:
        tol = min(COARSE, max(FINE, SHARE * math.sqrt(ua[f['properties']['u']]) / 9.6))
        f['properties']['tol'] = tol / K

    tmp = tempfile.mkdtemp()
    src = os.path.join(tmp, 'parts.geojson'); json.dump({'type': 'FeatureCollection', 'features': feats}, open(src, 'w'))
    subprocess.run([MAPSHAPER, '-i', src, 'name=units', '-clean', '-dissolve', 'u', 'copy-fields=cc,n,tol',
                    '-proj', f'+proj=natearth +lon_0={-ROT} +R=1',
                    '-simplify', 'variable', 'interval=tol', 'planar', 'keep-shapes',
                    '-points', 'inner', '+', 'name=labels',
                    '-dissolve', 'cc', 'target=units', '+', 'name=countries',
                    '-points', 'inner', 'target=countries', '+', 'name=clabels',
                    '-lines', 'target=countries', '+', 'name=borders',
                    '-o', 'target=units,labels,countries,clabels,borders', 'format=geojson', tmp + '/'],
                   check=True)
    rd = lambda n: json.load(open(os.path.join(tmp, n + '.json')))
    units, labels, countries, clabels, borders = rd('units'), rd('labels'), rd('countries'), rd('clabels'), rd('borders')

    to_map = lambda x, y: (round((T[0] + K * x) * Q), round((T[1] - K * y) * Q))
    def rings_of(g):
        if not g: return []
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        return [[to_map(*pt) for pt in ring] for poly in polys for ring in poly]
    def lines_of(g):
        if not g: return []
        ls = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        return [[to_map(*pt) for pt in l] for l in ls]
    def ring_area(r): return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]))) / 2 / Q / Q
    def dedupe(r):
        out = [r[0]]
        for p in r[1:]:
            if p != out[-1]: out.append(p)
        return out
    def num(v):  # one whole number: zigzag, then 5 bits a letter, the last letter from the second half
        v = v * 2 if v >= 0 else -v * 2 - 1
        out = ''
        while v >= 32: out += ABC[v & 31]; v >>= 5
        return out + ABC[32 + v]
    def path(rings, close=True):
        s = []
        for r in rings:
            r = dedupe(r)
            if close and len(r) > 1 and r[-1] == r[0]: r = r[:-1]
            if len(r) < (3 if close else 2): continue
            s.append(num(r[0][0]) + num(r[0][1]) + ''.join(num(x1 - x0) + num(y1 - y0) for (x0, y0), (x1, y1) in zip(r, r[1:])))
        return ' '.join(s)
    def size(rings):  # the width of the biggest piece, for labels and fitting the view
        big = max(rings, key=ring_area)
        xs = [p[0] for p in big]; ys = [p[1] for p in big]
        return round(max(max(xs) - min(xs), max(ys) - min(ys)) / Q)

    lab = {f['properties']['u']: f['geometry']['coordinates'] for f in labels['features'] if f['geometry']}
    out_units = []
    for f in units['features']:
        pr = f['properties']; rs = rings_of(f['geometry'])
        if not rs: continue
        keep = [r for r in rs if ring_area(r) >= MIN_ISLAND] or [max(rs, key=ring_area)]
        lx, ly = to_map(*lab[pr['u']]) if pr['u'] in lab else keep[0][0]
        d = path(keep)
        if not d: print('left out, too small to draw:', pr['u']); continue
        out_units.append([pr['n'], pr['cc'], round(lx / Q), round(ly / Q), size(keep), d])
    out_units.sort(key=lambda u: (u[1], u[0]))

    clab = {f['properties']['cc']: f['geometry']['coordinates'] for f in clabels['features'] if f['geometry']}
    out_c = {}
    for f in countries['features']:
        cc = f['properties']['cc']; rs = rings_of(f['geometry'])
        if not rs: continue
        lx, ly = to_map(*clab[cc]) if cc in clab else rs[0][0]
        nm = (OLD and OLD['countries'].get(cc, [None])[0]) or cname.get(cc) or cc
        out_c[cc] = [nm, round(lx / Q), round(ly / Q), size(rs)]
    blines = [l for f in borders['features'] for l in lines_of(f['geometry'])]
    out = {'vb': [0, 0, 4000, 1880], 'k': K, 't': T, 'rot': ROT, 'q': Q, 'units': out_units,
           'borders': path(blines, close=False), 'countries': out_c}
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(out_units)} regions, {sum(sum(c in ABC[32:] for c in u[5]) // 2 for u in out_units)} points, '
          f'{os.path.getsize(OUT) // 1024} KB -> {OUT}')

main()
