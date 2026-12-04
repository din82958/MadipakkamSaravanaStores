"""Build the "Shop photos" search: light WebP copies of the store photos + one small search index.

Usage:
    python tools/build_shop_photos.py            # builds missing images, rewrites data/shop-photos.js
    python tools/build_shop_photos.py --force    # rebuild every image

Inputs (kept in tools/shop-photos/):
    tags.json        one entry per photo: where the (with-logo) photo is, the floor, what is in it
    dictionary.txt   product types in English / Tamil / Tanglish with search aliases
Outputs:
    images/shop/t/<id>.webp   520 px   cards
    images/shop/l/<id>.webp  1000 px   photo viewer
    data/shop-photos.js      compact index read by js/shop-photos.js (a script, so the page also works when opened from disk)

Photos showing people or blurry shots are left out. After running this, run  python tools/build_pages.py
to refresh the sitemap. Needs Pillow:  pip install pillow
"""
import collections
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image, ImageOps

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(SITE)                       # folder that holds the "Medavakkam shop …" photo folders
TOOLS = os.path.join(SITE, 'tools', 'shop-photos')
OUT_T = os.path.join(SITE, 'images', 'shop', 't')
OUT_L = os.path.join(SITE, 'images', 'shop', 'l')
SIZES = [(OUT_T, 520, 66), (OUT_L, 1000, 62)]      # (folder, longest side px, WebP quality)
LEFT_OUT = {'person_visible', 'blurry'}   # a hand holding a plate is fine, a face is not
CAT_ORDER = ['steel', 'cookware', 'brass', 'pooja', 'appliances', 'bottles', 'storage', 'home', 'toys', 'other']
CONF = {'low': 0, 'med': 1, 'high': 2}
FLOORS = {'G': 0, '1': 1, '2': 2}
NOT_BRANDS = {'oxford', 'rolex', 'kaushal'}   # names that must never be shown as brand tags (add more here)
FORCE = '--force' in sys.argv


def make_images(job):
    src, pid = job
    made = 0
    with Image.open(os.path.join(ROOT, src)) as im:
        im = ImageOps.exif_transpose(im).convert('RGB')
        for folder, side, quality in SIZES:
            out = os.path.join(folder, f'{pid}.webp')
            if os.path.exists(out) and not FORCE:
                continue
            c = im.copy()
            c.thumbnail((side, side), Image.LANCZOS)
            c.save(out, 'WEBP', quality=quality, method=6)
            made += 1
    return made


def main():
    dic = {}
    for line in open(os.path.join(TOOLS, 'dictionary.txt'), encoding='utf-8').read().strip().split('\n')[1:]:
        k, en, ta, tg, al, cat = line.split('|')
        dic[k] = dict(en=en, ta=ta, tg=tg, al=al, cat=cat)
    by_en = {v['en'].lower(): k for k, v in dic.items()}

    tags_path = os.path.join(TOOLS, 'tags.json')
    entries = json.load(open(tags_path, encoding='utf-8'))
    nxt = max([e.get('id', 0) for e in entries] + [0]) + 1
    for e in entries:                                # ids never change once given, so photo links stay valid
        if not e.get('id'):
            e['id'] = nxt
            nxt += 1
    json.dump(entries, open(tags_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)

    # Product types used by kept photos (new types from the AI pass are merged by English name)
    types, tindex = [], {}

    def type_of(p):
        if p['id'] != 'NEW':
            key = p['id']
            d = dic.get(key)
            if not d:
                return None
        else:
            key = by_en.get(p.get('en', '').lower()) or 'new:' + p.get('en', '').lower()
            d = dic.get(key) or dict(en=p.get('en', ''), ta=p.get('ta', ''), tg=p.get('tg', ''), al='', cat='other')
            if not d['en']:
                return None
        if key not in tindex:
            tindex[key] = len(types)
            types.append(dict(d, key=key))
        return tindex[key]

    brand_count = collections.Counter()
    brand_names = collections.defaultdict(collections.Counter)
    for e in entries:
        e['brands'] = [b for b in e['brands'] if b.lower().strip() not in NOT_BRANDS]
        for b in e['brands']:
            k = b.lower().replace(' ', '')
            brand_count[k] += 1
            brand_names[k][b] += 1
    brand_ids, brands = {}, []

    kept = []
    for e in entries:
        if LEFT_OUT & set(e.get('flags', [])):
            continue
        best = {}
        main = None
        for p in e['products']:
            t = type_of(p)
            if t is None:
                continue
            best[t] = max(best.get(t, -1), CONF.get(p.get('confidence'), 0))
            if p.get('main') and main is None:
                main = t
        if not best:
            continue
        if main is None:
            main = max(best, key=best.get)
        bl = []
        for b in e['brands']:
            k = b.lower().replace(' ', '')
            if k not in brand_ids:
                brand_ids[k] = len(brands)
                brands.append(brand_names[k].most_common(1)[0][0])
            if brand_ids[k] not in bl:
                bl.append(brand_ids[k])
        kept.append(dict(e=e, main=main, tags=best, br=bl))

    # Browse order: grouped by product category (same order as CAT_ORDER); display shelves first, floor stock piles last
    def sort_key(k):
        stock = 'storage_not_display' in k['e'].get('flags', [])
        cat = types[k['main']]['cat']
        return (CAT_ORDER.index(cat) if cat in CAT_ORDER else 99, stock, -sum(1 for v in k['tags'].values() if v == 2), -len(k['tags']), k['e']['id'])
    order = sorted(kept, key=sort_key)

    photos = []
    for k in order:
        e = k['e']
        tags = [t * 4 + c for t, c in sorted(k['tags'].items(), key=lambda x: (x[0] != k['main'], -x[1]))]
        with Image.open(os.path.join(ROOT, e['src'])) as im:
            portrait = 1 if im.height > im.width else 0
        photos.append([e['id'], FLOORS[e['floor']], k['main'], tags, k['br'], portrait])

    os.makedirs(OUT_T, exist_ok=True)
    os.makedirs(OUT_L, exist_ok=True)
    os.makedirs(os.path.join(SITE, 'data'), exist_ok=True)
    jobs = [(k['e']['src'], k['e']['id']) for k in order]
    with ProcessPoolExecutor() as ex:
        made = sum(ex.map(make_images, jobs, chunksize=8))

    data = {'v': 1, 'types': [[t['en'], t['ta'], t['tg'], t['al'], CAT_ORDER.index(t['cat']) if t['cat'] in CAT_ORDER else 9] for t in types], 'brands': brands, 'photos': photos}
    path = os.path.join(SITE, 'data', 'shop-photos.js')
    open(path, 'w', encoding='utf-8').write('window.SHOP_PHOTOS=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';')

    def size(folder):
        return sum(os.path.getsize(os.path.join(folder, f)) for f in os.listdir(folder)) / 1024 / 1024
    print(f'{len(photos)} photos kept of {len(entries)} ({len(entries) - len(photos)} left out), {len(types)} product types, {len(brands)} brands')
    print(f'New image files written: {made}. Cards {size(OUT_T):.1f} MB, viewer {size(OUT_L):.1f} MB, index {os.path.getsize(path) / 1024:.0f} KB')


if __name__ == '__main__':
    main()
