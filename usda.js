/* US branded foods, as a second look-up behind Open Food Facts:  node usda.js fdc.tsv PACKS
   Reads what bench/fdc.py made of USDA's Branded Foods and writes PACKS/usda/NNN.json (by the last three digits of the barcode) and PACKS/usda.json.
   Public domain (CC0 1.0); USDA asks to be named. Kept in files of its own, never mixed into the Open Food Facts packs.
   - Only products the Open Food Facts look-up (PACKS/codes) cannot show.
   - The same checks as every other product. A US label counts fibre inside carbohydrate, so the energy check takes it out once; the figure kept is the label's.
   - Nothing is filled in: a product missing a figure is left out.
   - Where this list shows that an Open Food Facts entry holds a serving's figures as if they were for 100 g, the US entry is used in its place, whole,
     and marked as the USDA's. Those are listed in PACKS/perserving.json, which apppacks.js reads too; --apply puts that list into PACKS/codes. */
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
/* the Open Food Facts figures "for 100 g" are this product's figures for one serving: all four agree, and the calories for 100 g are far apart. Read
   against 56 packs, the first was right once and the second 48 times */
function perServing(a, r) {
  var s = r.serving, p = r.per100, o = { kcal: a[3] || 0, protein: a[4] || 0, carbs: a[5] || 0, fat: a[6] || 0, fibre: a[7] || 0 }, near = function (x, y) { return Math.abs(x - y) <= Math.max(1.2, 0.07 * Math.max(x, y)); };
  if (!s || Math.abs(s.q - 100) < 15 || p.kcal < 20 || Math.abs(p.kcal - o.kcal) <= 0.25 * Math.max(p.kcal, o.kcal)) return false;
  var one = function (k) { return p[k] * s.q / 100; };
  return near(one('kcal'), o.kcal) && near(one('fat'), o.fat) && near(one('protein'), o.protein) && (near(one('carbs'), o.carbs) || near(one('carbs'), o.carbs + o.fibre));
}
/* the US row that stands in for one: how often it is scanned and where it is sold are kept, as they are not nutrition */
function instead(a, r) { var b = B.pack([r])[0].slice(1); while (b.length < 14) b.push(b.length === 10 || b.length === 8 ? 0 : ''); b[9] = 'usda'; b[12] = a[12] || ''; b[13] = a[13] || 0; return b; }
function apply(out) {
  var f = path.join(out, 'perserving.json'), P = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).foods : {}, by = {}, n = 0;
  Object.keys(P).forEach(function (g) { var s = H.name(g); (by[s] = by[s] || []).push(g); });
  Object.keys(by).forEach(function (s) { var c = path.join(out, 'codes', s + '.json'); if (!fs.existsSync(c)) return; var j = JSON.parse(fs.readFileSync(c, 'utf8')); by[s].forEach(function (g) { if (j[g]) { j[g] = P[g]; n++; } }); fs.writeFileSync(c, JSON.stringify(j)); });
  return n;
}
async function build(file, out) {
  var by = new Map(), n = 0, bad = {}, dup = 0, kept = 0;
  for await (var line of rl.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
    if (!line) continue; n++; var x = row(line); if (!x) { bad['no-barcode'] = (bad['no-barcode'] || 0) + 1; continue; }
    var c = usable(x); if (!c.ok) { bad[c.bad[0]] = (bad[c.bad[0]] || 0) + 1; continue; }
    var k = H.usda(x.rec.gtin), m = by.get(k); if (!m) by.set(k, m = new Map()); var was = m.get(x.rec.gtin); if (!was || was.rec.updated < x.rec.updated) m.set(x.rec.gtin, x);
  }
  /* what Open Food Facts can already show stays its own */
  var have = function (g) { try { var f = path.join(out, 'codes', H.name(g) + '.json'); if (!have.c[f]) have.c[f] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; return have.c[f][g] || null; } catch (e) { return null; } }; have.c = {};
  var dir = path.join(out, 'usda'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  var byOff = new Map(); by.forEach(function (m) { m.forEach(function (x, g) { var s = H.name(g), l = byOff.get(s); if (!l) byOff.set(s, l = []); l.push(g); }); });
  var skip = new Set(), swap = {}; Array.from(byOff.keys()).sort().forEach(function (s) { have.c = {}; byOff.get(s).forEach(function (g) { var a = have(g); if (!a) return; skip.add(g); dup++; var r = by.get(H.usda(g)).get(g).rec; if (perServing(a, r)) swap[g] = instead(a, r); }); });
  fs.writeFileSync(path.join(out, 'perserving.json'), JSON.stringify({ made: new Date().toISOString(), source: 'https://fdc.nal.usda.gov', licence: 'CC0 1.0', foods: swap })); apply(out);
  by.forEach(function (m, k) { var o = {}; m.forEach(function (x, g) { if (skip.has(g)) return; o[g] = B.pack([x.rec])[0].slice(1); kept++; }); if (Object.keys(o).length) fs.writeFileSync(path.join(dir, k + '.json'), JSON.stringify(o)); });
  var man = { made: new Date().toISOString(), source: 'https://fdc.nal.usda.gov', licence: 'CC0 1.0', credit: 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central.', read: n, products: kept, alreadyInOpenFoodFacts: dup, perServing: Object.keys(swap).length, refused: bad };
  fs.writeFileSync(path.join(out, 'usda.json'), JSON.stringify(man)); return man;
}
module.exports = { row: row, usable: usable, build: build, perServing: perServing, apply: apply };
if (require.main === module && process.argv[2] === '--apply') console.log(apply(process.argv[3]) + ' put back');
else if (require.main === module) build(process.argv[2], process.argv[3]).then(function (m) { console.log(JSON.stringify(m)); if (m.products < 1000) { console.error('too few products'); process.exit(1); } });
