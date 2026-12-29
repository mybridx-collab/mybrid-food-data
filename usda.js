/* US branded foods, as a second look-up behind Open Food Facts:  node usda.js fdc.tsv PACKS
   Reads what bench/fdc.py made of USDA's Branded Foods and writes PACKS/usda/NNN.json (by the last three digits of the barcode) and PACKS/usda.json.
   Public domain (CC0 1.0); USDA asks to be named. Kept in files of its own, never mixed into the Open Food Facts packs.
   - Only products the Open Food Facts look-up (PACKS/codes) cannot show.
   - The same checks as every other product. A US label counts fibre inside carbohydrate, so the energy check takes it out once; the figure kept is the label's.
   - Nothing is filled in: a product missing a figure is left out. */
'use strict';
var fs = require('fs'), path = require('path'), rl = require('readline'), L = require('./lib.js'), B = require('./pack.js'), O = require('./off.js'), H = require('./shard.js');
/* USDA repeats the flavour after a comma: "Danish twist, wild berry, wild berry" */
function name(n) { var p = String(n || '').split(/\s*,\s*/), seen = {}; return O.tidy(p.filter(function (w, i) { var k = w.toLowerCase(); if (!k || seen[k] || (i && p.slice(0, i).join(' ').toLowerCase().indexOf(k) >= 0)) return false; seen[k] = 1; return true; }).join(', ')).slice(0, 80); }
function row(line) {
  var a = line.split('\t'), g = L.gtin(a[0]), v = function (i) { return a[i] === '' || a[i] == null || !isFinite(+a[i]) ? null : +a[i]; }; if (!g) return null;
  var u = /^(ml|mlt)$/i.test(a[12] || '') ? 'ml' : /^(g|grm)$/i.test(a[12] || '') ? 'g' : '', q = v(11), hh = String(a[13] || '').replace(/\s+/g, ' ').trim().toLowerCase(); if (/^[\d.\/ ]+(grm|g|ml|mlt|onz|oz)\b/.test(hh) || !/[a-z]/.test(hh)) hh = '';
  var r = { id: 'fdc:' + g, src: 'fdc-branded', basis: 'label', name: name(a[1]), brand: O.tidy(a[2]), gtin: g, unit: u || 'g', state: '', group: '', markets: ['us'], pop: 0, updated: a[16] || '',
    per100: { kcal: v(3), protein: v(4), carbs: v(5), fat: v(6), fibre: v(7) }, serving: u && q >= 1 && q <= 1000 ? { q: Math.round(q * 10) / 10, label: (hh && hh.length <= 24 ? hh + ' (' : '') + Math.round(q * 10) / 10 + ' ' + u + (hh && hh.length <= 24 ? ')' : '') } : null };
  return { rec: r, extra: { polyols: v(8), sugars: v(9), alcohol: v(10) } };
}
function usable(x) {
  var p = x.rec.per100, t = Object.assign({}, p); if (t.carbs != null && t.fibre != null) t.carbs = Math.max(0, t.carbs - t.fibre);
  var c = L.check(Object.assign({}, x.rec, { per100: t }), x.extra); if (c.ok && !x.rec.serving && p.kcal === 0 && !p.protein && !p.carbs && !p.fat) return { ok: true, bad: [] };
  return c;
}
async function build(file, out) {
  var by = new Map(), n = 0, bad = {}, dup = 0, kept = 0;
  for await (var line of rl.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
    if (!line) continue; n++; var x = row(line); if (!x) { bad['no-barcode'] = (bad['no-barcode'] || 0) + 1; continue; }
    var c = usable(x); if (!c.ok) { bad[c.bad[0]] = (bad[c.bad[0]] || 0) + 1; continue; }
    var k = H.usda(x.rec.gtin), m = by.get(k); if (!m) by.set(k, m = new Map()); var was = m.get(x.rec.gtin); if (!was || was.rec.updated < x.rec.updated) m.set(x.rec.gtin, x);
  }
  /* what Open Food Facts can already show stays its own */
  var have = function (g) { try { var f = path.join(out, 'codes', H.name(g) + '.json'); if (!have.c[f]) have.c[f] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; return !!have.c[f][g]; } catch (e) { return false; } }; have.c = {};
  var dir = path.join(out, 'usda'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  var byOff = new Map(); by.forEach(function (m) { m.forEach(function (x, g) { var s = H.name(g), l = byOff.get(s); if (!l) byOff.set(s, l = []); l.push(g); }); });
  var skip = new Set(); Array.from(byOff.keys()).sort().forEach(function (s) { have.c = {}; byOff.get(s).forEach(function (g) { if (have(g)) { skip.add(g); dup++; } }); });
  by.forEach(function (m, k) { var o = {}; m.forEach(function (x, g) { if (skip.has(g)) return; o[g] = B.pack([x.rec])[0].slice(1); kept++; }); if (Object.keys(o).length) fs.writeFileSync(path.join(dir, k + '.json'), JSON.stringify(o)); });
  var man = { made: new Date().toISOString(), source: 'https://fdc.nal.usda.gov', licence: 'CC0 1.0', credit: 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central.', read: n, products: kept, alreadyInOpenFoodFacts: dup, refused: bad };
  fs.writeFileSync(path.join(out, 'usda.json'), JSON.stringify(man)); return man;
}
module.exports = { row: row, usable: usable, build: build };
if (require.main === module) build(process.argv[2], process.argv[3]).then(function (m) { console.log(JSON.stringify(m)); if (m.products < 1000) { console.error('too few products'); process.exit(1); } });
