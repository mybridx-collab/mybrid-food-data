/* Questions for the full file that the weekly update does not ask:  node bench/probe.js FILE|- --gz --codes codes.json --out DIR
   sweet.jsonl  products whose calories are lower than their macros hold, and products naming a sweetener, with what the pack says
   sport.jsonl  gels, chews, drink mixes and recovery products, by name and brand, because few carry a category
   codes.out.json  for each barcode seen on a real shelf: usable, listed but refused (and why), or absent */
'use strict';
var fs = require('fs'), path = require('path'), zlib = require('zlib'), rl = require('readline'), L = require('../lib.js'), O = require('../off.js'), B = require('../bench/basket.js');
var BRAND = /\b(sis|science[ -]in[ -]sport|maurten|high ?5|gu energy|gu|torq|precision (fuel|hydration)|ote|veloforte|clif|huma|spring energy|styrkr|etixx|powerbar|nduranz|226ers|neversecond|honey stinger|skratch|tailwind|hammer( nutrition)?|carbs fuel|science in sport|overstim'?s?|aptonia|decathlon|isostar|sponser|enervit|squeezy|dextro energy|nutrend|crown sport|amacx|born|secret training|mulebar|kendal mint|voom|xact|untapped|gatorade|lucozade|powerade|nuun|liquid i\.?v|lmnt)\b/i, KIND = /\b(energy gels?|gels? (\w+ )?(energy|isotonic|carb)|isotonic gel|running gel|endurance gel|hydro ?gel|gel [ée]nerg[ée]tique|energie ?gel|geles? energ|energy chews?|chews|blo(c|k)s|energy gummies|carb(ohydrate)? (drink|mix)|drink mix|electrolyte|recovery (drink|shake)|isotonic)\b/i;
(async function () {
  var a = process.argv.slice(2), opt = function (k) { return a[a.indexOf('--' + k) + 1]; }, out = opt('out'), want = JSON.parse(fs.readFileSync(opt('codes'), 'utf8')), seen = {}, need = {}; fs.mkdirSync(out, { recursive: true });
  Object.keys(want).forEach(function (m) { want[m] = want[m].map(L.gtin).filter(function (c, i, l) { return c && l.indexOf(c) === i; }); want[m].forEach(function (c) { need[c] = 1; }); });
  /* label photographs to read by hand, a fair draw of what the sweetener rule lets in and of sports products */
  var pick = {}, sd = 20261228, rnd = function () { sd = (sd * 1103515245 + 12345) % 2147483648; return sd / 2147483648; }, draw = function (g, x) { var o = pick[g] = pick[g] || { of: 0, pick: [] }; if (!x.photo) return; o.of++; if (o.pick.length < 60) o.pick.push(x); else { var i = Math.floor(rnd() * o.of); if (i < 60) o.pick[i] = x; } };
  var sw = fs.createWriteStream(path.join(out, 'sweet.jsonl')), sp = fs.createWriteStream(path.join(out, 'sport.jsonl')), n = { low: 0, lowSweet: 0, saved: 0, okSweet: 0, sport: 0, sportOk: 0, all: 0 }, byCat = {};
  var raw = a[0] === '-' ? process.stdin : fs.createReadStream(a[0]);
  for await (var line of rl.createInterface({ input: a.indexOf('--gz') > 0 ? raw.pipe(zlib.createGunzip()) : raw, crlfDelay: Infinity })) {
    var p; try { p = JSON.parse(line); } catch (e) { continue; } n.all++;
    var y = O.offRow(p), r = y.rec, c = L.check(r, y.extra), code = r.gtin, cats = y.cats.join(','), ex = y.extra;
    if (code && need[code]) { var was = seen[code]; if (!was || c.ok) seen[code] = c.ok ? 'usable' : c.bad[0]; }
    var bare = Object.assign({}, ex, { sweet: '' }), before = ex.sweet ? L.check(r, bare) : c, low = before.bad.length === 1 && before.bad[0] === 'energy-macros-disagree' && r.per100.kcal < L.atwater(r.per100, bare);
    var kind = /protein-bars/.test(cats) ? 'protein bars' : /chewing-gum/.test(cats) ? 'gum' : /sugar-free|no-added-sugar|without-sugar/.test(cats + ',' + (p.labels_tags || [])) ? 'sugar-free' : /cand|confection|sweets/.test(cats) ? 'sweets' : /chocolate/.test(cats) ? 'chocolate' : /bars/.test(cats) ? 'bars' : 'other';
    var row = function () { return JSON.stringify({ code: p.code, name: r.name, brand: r.brand, m: r.markets, kind: kind, p: r.per100, x: ex, ok: c.ok, was: before.ok, unit: r.unit, pop: r.pop, photo: B.photo(p), sv: r.serving }) + '\n'; };
    if (low || ex.sweet) { var b = byCat[kind] = byCat[kind] || { products: 0, before: 0, after: 0 }; b.products++; if (before.ok) b.before++; if (c.ok) b.after++; }
    if (low) { n.low++; if (ex.sweet) n.lowSweet++; if (c.ok) { n.saved++; draw('sweetened ' + (kind === 'protein bars' ? 'bars' : 'other'), { code: p.code, name: r.name, brand: r.brand, ok: true, per100: r.per100, serving: r.serving, photo: B.photo(p) }); } if (ex.sweet || n.low % 5 === 0) sw.write(row()); } else if (ex.sweet && before.ok && ++n.okSweet % 4 === 0) sw.write(row());
    var nm = r.name + ' ' + (p.product_name || ''), gelish = KIND.test(nm) || /\bgels?\b/i.test(nm) && BRAND.test(r.brand + ' ' + nm); if (gelish && !/shower|douche|dusch|hair|cheveux|hand ?gel|gelatin|jelly|toothpaste|dentifrice|cleans|antibac|aloe/i.test(nm + cats)) { n.sport++; if (c.ok) { n.sportOk++; draw('sports', { code: p.code, name: r.name, brand: r.brand, ok: true, per100: r.per100, serving: r.serving, photo: B.photo(p) }); } sp.write(JSON.stringify({ code: r.gtin || p.code, name: r.name, brand: r.brand, m: r.markets, p: r.per100, sv: r.serving, unit: r.unit, ok: c.ok, why: c.bad[0] || '', pop: r.pop, cats: y.cats.slice(-2) }) + '\n'); }
  }
  sw.end(); sp.end(); var res = {}; Object.keys(want).forEach(function (m) { var o = res[m] = { of: want[m].length }; want[m].forEach(function (c) { var k = seen[c] || 'absent'; o[k] = (o[k] || 0) + 1; }); });
  fs.writeFileSync(path.join(out, 'pick.json'), JSON.stringify(pick)); fs.writeFileSync(path.join(out, 'codes.out.json'), JSON.stringify({ totals: n, byKind: byCat, shelf: res, codes: seen })); console.log(JSON.stringify({ totals: n, byKind: byCat, shelf: res }, null, 1));
})();
