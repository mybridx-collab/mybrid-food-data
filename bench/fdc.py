"""USDA's Branded Foods, made small:  python3 bench/fdc.py branded.zip out.tsv
The newest entry of each barcode, figures for 100 g or ml as published. Public domain (CC0 1.0); USDA asks to be named."""
import csv, io, sys, zipfile
csv.field_size_limit(10**9); z = zipfile.ZipFile(sys.argv[1]); name = lambda e: next(n for n in z.namelist() if n.endswith('/' + e) or n == e)
rows = lambda e: csv.DictReader(io.TextIOWrapper(z.open(name(e)), encoding='utf-8', newline=''))
best = {}
for r in rows('branded_food.csv'):
    g = ''.join(c for c in r['gtin_upc'] if c.isdigit()); d = r.get('modified_date') or r.get('available_date') or ''
    if len(g) < 8 or r.get('discontinued_date'): continue
    if g not in best or (d, int(r['fdc_id'])) > best[g][0]: best[g] = ((d, int(r['fdc_id'])), r['fdc_id'], r.get('brand_name') or r.get('brand_owner') or '', r.get('serving_size') or '', r.get('serving_size_unit') or '', r.get('household_serving_fulltext') or '', r.get('market_country') or '', r.get('branded_food_category') or '', (r.get('ingredients') or '')[:0])
ids = {v[1]: g for g, v in best.items()}; nut = {}; N = {'1008': 0, '1003': 1, '1005': 2, '1004': 3, '1079': 4, '1086': 5, '2000': 6, '1018': 7}
for r in rows('food_nutrient.csv'):
    k = N.get(r['nutrient_id'])
    if k is not None and r['fdc_id'] in ids: nut.setdefault(r['fdc_id'], [''] * 8)[k] = r['amount']
desc = {r['fdc_id']: r['description'] for r in rows('food.csv') if r['fdc_id'] in ids}
with open(sys.argv[2], 'w', encoding='utf-8') as f:
    for g, v in best.items(): f.write('\t'.join(str(x).replace('\t', ' ').replace('\n', ' ') for x in [g, desc.get(v[1], ''), v[2], *nut.get(v[1], [''] * 8), v[3], v[4], v[5], v[6], v[7], v[0][0]]) + '\n')
print(len(best), 'barcodes')
