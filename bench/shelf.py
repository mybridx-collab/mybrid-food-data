"""Coverage as a customer meets it:  python3 bench/shelf.py prices.parquet CODES_DIR out.json
Open Prices lists barcodes people photographed on real shelves and receipts, whether or not anyone had entered the product.
Prints how many of them the look-up holds with usable figures, by currency. Only counts are written, nothing about who added them."""
import collections, json, os, sys
import pyarrow.parquet as pq
f = pq.ParquetFile(sys.argv[1]); names = f.schema_arrow.names; print('columns:', names)
want = [c for c in ('product_code', 'currency', 'location_osm_address_country_code', 'location_osm_name', 'location_osm_brand') if c in names]
rows = f.read(columns=want).to_pylist(); shards = {}
def usable(c):
    k = c[-4:]
    if k not in shards:
        p = os.path.join(sys.argv[2], k + '.json'); shards[k] = json.load(open(p)) if os.path.exists(p) else {}
    return c in shards[k]
seen = collections.defaultdict(dict)
for r in rows:
    c = ''.join(ch for ch in str(r.get('product_code') or '') if ch.isdigit()).lstrip('0')
    if len(c) < 7: continue
    ok = any(usable(c.rjust(n, '0')) for n in (8, 12, 13, 14) if len(c) <= n)
    for g in {'currency ' + str(r.get('currency')), 'country ' + str(r.get('location_osm_address_country_code'))} | ({'shop ' + str(r.get('location_osm_brand') or r.get('location_osm_name'))} if r.get('currency') == 'GBP' else set()): seen[g][c] = ok
out = {g: {'products': len(m), 'usable': sum(m.values())} for g, m in seen.items() if len(m) >= 20}
json.dump(out, open(sys.argv[3], 'w'), indent=1)
for g, v in sorted(out.items(), key=lambda e: -e[1]['products'])[:60]: print(g, v['products'], str(round(100 * v['usable'] / v['products'])) + '%')
