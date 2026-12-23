"""Makes world2.json, the shapes of the footprint map on Home, from Natural Earth's 1:10m data.
Not part of the app: run it only to change the map, then run build.py.

  python3 src/mkworld.py <folder with the two Natural Earth files> [mapshaper command]

The folder needs ne_10m_admin_1_states_provinces.geojson and ne_10m_admin_0_countries.geojson
(public domain, from github.com/nvkelso/natural-earth-vector, folder geojson). mapshaper is the
npm package of that name (npm i mapshaper); pass its path if `mapshaper` is not on the PATH.

What it writes. Shapes are in degrees of longitude and latitude (steps of 1/qd degree, about 1 km), so the app
can draw them in any projection: the whole world in Natural Earth turned so Singapore is in the middle, and
a zoomed-in area in a projection centred on that area, so it is never drawn slanted.
  units:     [name, country code, label longitude, label latitude, size, shape]: the regions that light up.
  borders:   the country outlines, as lines.
  countries: code -> [name, label longitude, label latitude, size].
  size is the width of the biggest piece in world-map units (the world is 4000 wide; k, t and rot are that
  projection's scale, middle and turn, used by app.js's wmProject()).
A shape is its outlines, split by spaces. An outline is whole numbers, longitude and latitude of its first
point, then the moves from point to point, each number written as in num() below (about half the size of
SVG path text).
"""
import json, math, os, re, subprocess, sys, tempfile, unicodedata

SRC = sys.argv[1] if len(sys.argv) > 1 else '.'
MAPSHAPER = sys.argv[2] if len(sys.argv) > 2 else 'mapshaper'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'world2.json')
OLD = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else None

K, T, ROT = 660.8593, [2000, 940], -103.8   # the projection's scale, middle and turn (kept from the first map)
QD = 100                                     # steps per degree
ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'  # app.js wmNums() reads these
# How far a simplified line may stray, in world-map units (1 is about 9.6 km): a share of the region's own size, so
# small regions people zoom into (Tokyo, a Swiss canton) keep their real shape and big empty ones stay light.
FINE, SHARE, COARSE = (float(v) for v in os.environ.get('MK_SIMPLIFY', '0.1,0.035,0.5').split(','))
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

# Vietnam joined its 63 provinces into 34 on 1 July 2025 (National Assembly resolution of 12 June 2025).
# Natural Earth still has the 63; each new province is the old ones it was made from.
VN_2025 = {
    'Hà Nội': ['ha noi'], 'Huế': ['thua thien hue'], 'Lai Châu': ['lai chau'], 'Điện Biên': ['dien bien'],
    'Sơn La': ['son la'], 'Lạng Sơn': ['lang son'], 'Quảng Ninh': ['quang ninh'], 'Thanh Hóa': ['thanh hoa'],
    'Nghệ An': ['nghe an'], 'Hà Tĩnh': ['ha tinh'], 'Cao Bằng': ['cao bang'],
    'Tuyên Quang': ['tuyen quang', 'ha giang'], 'Lào Cai': ['lao cai', 'yen bai'], 'Thái Nguyên': ['thai nguyen', 'bac kan'],
    'Phú Thọ': ['phu tho', 'vinh phuc', 'hoa binh'], 'Bắc Ninh': ['bac ninh', 'bac giang'], 'Hưng Yên': ['hung yen', 'thai binh'],
    'Hải Phòng': ['hai phong', 'hai duong'], 'Ninh Bình': ['ninh binh', 'ha nam', 'nam dinh'],
    'Quảng Trị': ['quang tri', 'quang binh'], 'Đà Nẵng': ['da nang', 'quang nam'], 'Quảng Ngãi': ['quang ngai', 'kon tum'],
    'Gia Lai': ['gia lai', 'binh dinh'], 'Khánh Hòa': ['khanh hoa', 'ninh thuan'], 'Lâm Đồng': ['lam dong', 'dak nong', 'binh thuan'],
    'Đắk Lắk': ['dak lak', 'phu yen'], 'Hồ Chí Minh City': ['ho chi minh', 'binh duong', 'ba ria vung tau'],
    'Đồng Nai': ['dong nai', 'binh phuoc'], 'Tây Ninh': ['tay ninh', 'long an'], 'Cần Thơ': ['can tho', 'soc trang', 'hau giang'],
    'Vĩnh Long': ['vinh long', 'ben tre', 'tra vinh'], 'Đồng Tháp': ['dong thap', 'tien giang'], 'Cà Mau': ['ca mau', 'bac lieu'],
    'An Giang': ['an giang', 'kien giang'],
}
def vn_key(s):
    s = re.sub('[ĐđÐð]', 'd', s or '')
    s = plain(s).replace('-', ' ')
    s = re.sub(r'^(tinh|thanh pho) | (city|province)$', '', s)
    return re.sub(r'\s+', ' ', s).strip()
VN_OF = {old: new for new, olds in VN_2025.items() for old in olds}
def vn_2025(p):
    # Natural Earth labels three provinces with region names (Đông Bắc is Bắc Kạn); gn_name has their own.
    for c in (p['gn_name'], p['name_en'], p['name']):
        hit = VN_OF.get(vn_key(c))
        if hit: return hit
    raise SystemExit('Vietnam: no 2025 province for ' + str((p['name'], p['name_en'], p['gn_name'])))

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
        elif cc == 'VN':
            n = vn_2025(p)
        elif cc in BY_NATION:
            n = p['geonunit']
        elif cc in BY_REGION and p['region']:
            n = p['region']
        elif cc in BY_REGION or count[cc] <= 90:
            n = keep_old(cc, p['name'], p['name_en']) or tidy(p['name_en'] or p['name'])
        else:
            n = None
        p['_n'] = n
        if n and cc not in BY_REGION and cc not in BY_NATION and cc != 'VN': names.setdefault(cc, {}).setdefault(n, []).append(p)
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
        f['properties']['tol'] = tol * 9600   # metres

    tmp = tempfile.mkdtemp()
    src = os.path.join(tmp, 'parts.geojson'); json.dump({'type': 'FeatureCollection', 'features': feats}, open(src, 'w'))
    subprocess.run([MAPSHAPER, '-i', src, 'name=units', '-clean', '-dissolve', 'u', 'copy-fields=cc,n,tol',
                    '-simplify', 'variable', 'interval=tol', 'keep-shapes',
                    '-points', 'inner', '+', 'name=labels',
                    '-dissolve', 'cc', 'target=units', '+', 'name=countries',
                    '-points', 'inner', 'target=countries', '+', 'name=clabels',
                    '-lines', 'target=countries', '+', 'name=borders',
                    '-o', 'target=units,labels,countries,clabels,borders', 'format=geojson', tmp + '/'],
                   check=True)
    rd = lambda n: json.load(open(os.path.join(tmp, n + '.json')))
    units, labels, countries, clabels, borders = rd('units'), rd('labels'), rd('countries'), rd('clabels'), rd('borders')

    to_ll = lambda lon, lat: (round(lon * QD), round(lat * QD))
    def world(lon, lat, L=None):  # the app's world map (wmProject in app.js), for sizes; L: the turned longitude
        P = math.radians(lat); L = math.radians(((lon + ROT + 540) % 360) - 180 if L is None else L); p2 = P * P; p4 = p2 * p2
        X = L * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)))
        Y = P * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))
        return T[0] + K * X, T[1] - K * Y
    def rings_of(g):
        if not g: return []
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        return [[to_ll(*pt) for pt in ring] for poly in polys for ring in poly]
    def lines_of(g):
        if not g: return []
        ls = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        return [[to_ll(*pt) for pt in l] for l in ls]
    def world_ring(r):  # an outline on the world map, kept in one piece where it crosses the map's cut (New York)
        out, prev = [], None
        for x, y in r:
            L = ((x / QD + ROT + 540) % 360) - 180
            if prev is not None:
                L += 360 * round((prev - L) / 360)
            prev = L; out.append(world(0, y / QD, L))
        return out
    def ring_area(r):  # in world-map units²
        r = world_ring(r)
        return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]))) / 2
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
        big = world_ring(max(rings, key=ring_area))
        xs = [p[0] for p in big]; ys = [p[1] for p in big]
        return round(max(max(xs) - min(xs), max(ys) - min(ys)))

    lab = {f['properties']['u']: f['geometry']['coordinates'] for f in labels['features'] if f['geometry']}
    out_units = []
    for f in units['features']:
        pr = f['properties']; rs = rings_of(f['geometry'])
        if not rs: continue
        keep = [r for r in rs if ring_area(r) >= MIN_ISLAND] or [max(rs, key=ring_area)]
        lx, ly = to_ll(*lab[pr['u']]) if pr['u'] in lab else keep[0][0]
        d = path(keep)
        if not d: print('left out, too small to draw:', pr['u']); continue
        out_units.append([pr['n'], pr['cc'], lx / QD, ly / QD, size(keep), d])
    out_units.sort(key=lambda u: (u[1], u[0]))

    clab = {f['properties']['cc']: f['geometry']['coordinates'] for f in clabels['features'] if f['geometry']}
    out_c = {}
    for f in countries['features']:
        cc = f['properties']['cc']; rs = rings_of(f['geometry'])
        if not rs: continue
        lx, ly = to_ll(*clab[cc]) if cc in clab else rs[0][0]
        nm = (OLD and OLD['countries'].get(cc, [None])[0]) or cname.get(cc) or cc
        out_c[cc] = [nm, lx / QD, ly / QD, size(rs)]
    blines = [l for f in borders['features'] for l in lines_of(f['geometry'])]
    out = {'vb': [0, 0, 4000, 1880], 'k': K, 't': T, 'rot': ROT, 'qd': QD, 'units': out_units,
           'borders': path(blines, close=False), 'countries': out_c}
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(out_units)} regions, {sum(sum(c in ABC[32:] for c in u[5]) // 2 for u in out_units)} points, '
          f'{os.path.getsize(OUT) // 1024} KB -> {OUT}')

main()
