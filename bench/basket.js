/* The test basket, drawn from the full Open Food Facts file:  node dev/food/bench/basket.js products.jsonl.gz [--n 25]
   Each group takes a random sample (fixed seed) from every product of its kind, usable or not, so what comes out is a fair share of what a customer would
   scan. It prints how many of the group have figures that pass the checks, and writes the sample with each product's label photograph address, to
   be compared with the label itself: that comparison is the accuracy figure, and only it. */
'use strict';
var fs = require('fs'), path = require('path'), zlib = require('zlib'), rl = require('readline'), L = require('../lib.js'), O = require('../off.js');
var brand = function (re) { return function (x) { return re.test(x.brands); }; }, inn = function (m, f) { return function (x) { return x.r.markets.indexOf(m) >= 0 && f(x); }; }, cat = function (re) { return function (x) { return re.test(x.cats); }; };
var G = {
  'UK Tesco': inn('gb', brand(/\btesco/)), 'UK Asda': inn('gb', brand(/\basda|just-essentials/)), 'UK Sainsbury\u2019s': inn('gb', brand(/sainsbury/)), 'UK Aldi': inn('gb', brand(/\baldi|specially-selected|village-bakery|harvest-morn/)),
  'UK Lidl': inn('gb', brand(/\blidl|deluxe|milbona|rowan-hill/)), 'UK Morrisons': inn('gb', brand(/morrisons/)), 'UK M&S': inn('gb', brand(/marks-(and-)?spencer|\bm-s\b|m-s-food/)),
  'UK big brands': inn('gb', brand(/heinz|kellogg|warburtons|coca-cola|cadbury|walkers|mcvitie|hovis|weetabix|nestle|birds-eye|muller/)),
  'Protein powders': cat(/protein-powders|whey-protein/), 'Energy gels': cat(/energy-gels/), 'Sports drinks': cat(/sports-drinks|isotonic|energy-drinks/), 'Protein bars': cat(/protein-bars/),
  'France own label': inn('fr', brand(/carrefour|auchan|leclerc|marque-repere|u\b|casino|intermarche|monoprix/)), 'Germany own label': inn('de', brand(/rewe|edeka|gut-gunstig|ja\b|k-classic|penny|dm\b/)), 'Spain own label': inn('es', brand(/hacendado|mercadona|dia\b|eroski|carrefour/)),
  'Italy own label': inn('it', brand(/coop|esselunga|conad|carrefour/)), 'Netherlands, Belgium own label': function (x) { return /nl|be/.test(x.r.markets.join()) && /\bah\b|albert-heijn|jumbo|delhaize|colruyt|boni/.test(x.brands); }, 'Sweden, Poland own label': function (x) { return /se|pl/.test(x.r.markets.join()) && /\bica\b|coop|garant|biedronka/.test(x.brands); },
  'US own label': inn('us', brand(/great-value|kroger|trader-joe|good-gather|kirkland|365/)), 'Canada own label': inn('ca', brand(/president-s-choice|no-name|compliments|selection|great-value/)), 'Australia own label': inn('au', brand(/woolworths|coles|aldi/)), 'New Zealand own label': inn('nz', brand(/pams|countdown|woolworths|value/)), 'Ireland own label': inn('ie', brand(/supervalu|dunnes|tesco|aldi|lidl/)),
  'Eight-digit codes': function (x) { return String(x.r.code8).length === 8; }, 'Leading noughts': function (x) { return /^00/.test(x.r.gtin); }, 'Multipacks': function (x) { return /\d\s*[x\u00d7*]\s*\d/i.test(x.qty); }, 'Imported': function (x) { return x.r.markets.length === 1 && x.r.markets[0] === 'gb' && !/^50/.test(x.r.gtin) && x.r.gtin.length === 13; }, 'Per serving only': function (x) { return x.perServing; }
};
/* the label's own photograph: the file names its version, not its address */
function photo(p) {
  if (p.image_nutrition_url) return p.image_nutrition_url;
  var I = p.images || {}, sel = I.selected && I.selected.nutrition, l = p.lang || p.lc || 'en', c = String(p.code || ''), k, rev;
  if (sel) { k = sel[l] ? l : Object.keys(sel)[0]; rev = k && sel[k].rev; } else { k = I['nutrition_' + l] ? l : (Object.keys(I).filter(function (x) { return /^nutrition_[a-z]{2}$/.test(x); })[0] || '').slice(10); rev = k && I['nutrition_' + k].rev; }
  if (!rev || !/^\d+$/.test(c)) return '';
  if (c.length > 8) { c = ('0000000000000' + c).slice(-Math.max(13, c.length)); c = c.slice(0, 3) + '/' + c.slice(3, 6) + '/' + c.slice(6, 9) + '/' + c.slice(9); }
  return 'https://images.openfoodfacts.org/images/products/' + c + '/nutrition_' + k + '.' + rev + '.full.jpg';
}
/* with a list of barcodes, one group only: the products on that list that pass the checks and have a label photograph, to read one source against another */
async function run(input, n, codes) {
  if (codes) { var CS = {}; codes.forEach(function (c) { var g = L.gtin(c); if (g) CS[g] = 1; }); G = { 'In both sources': function (x) { return !!(x.ok && x.photo && x.r.gtin && CS[x.r.gtin] === 1); } }; }
  var sd = 20261227, rnd = function () { sd = (sd * 1103515245 + 12345) % 2147483648; return sd / 2147483648; }, out = {}; Object.keys(G).forEach(function (k) { out[k] = { of: 0, usable: 0, why: {}, pick: [] }; });
  for await (var line of rl.createInterface({ input: input, crlfDelay: Infinity })) {
    var p; try { p = JSON.parse(line); } catch (e) { continue; }
    var y = O.offRow(p), r = y.rec, c = L.check(r, y.extra), j = function (v) { return (Array.isArray(v) ? v.join(',') : String(v || '')).toLowerCase(); }; r.code8 = p.code;
    var set = p.nutrition && p.nutrition.aggregated_set, x = { r: r, brands: j(p.brands_tags || p.brands), cats: j(p.categories_tags), qty: String(p.quantity || ''), perServing: !!(set && set.per === 'serving'), ok: c.ok, photo: photo(p) };
    Object.keys(G).forEach(function (k) { if (!G[k](x)) return; var o = out[k]; o.of++; if (c.ok) o.usable++; else o.why[c.bad[0]] = (o.why[c.bad[0]] || 0) + 1;
      var s = { code: p.code, name: r.name, brand: r.brand, ok: c.ok, per100: r.per100, serving: r.serving, photo: photo(p) }; if (o.pick.length < n) o.pick.push(s); else { var i = Math.floor(rnd() * o.of); if (i < n) o.pick[i] = s; } });
  }
  return out;
}
module.exports = { run: run, G: G, photo: photo };
if (require.main === module) (async function () {
  var a = process.argv.slice(2), i = a.indexOf('--n'), raw = a[0] === '-' ? process.stdin : fs.createReadStream(a[0]), o = await run(/\.gz$/.test(a[0]) || a.indexOf('--gz') > 0 ? raw.pipe(zlib.createGunzip()) : raw, i < 0 ? 25 : +a[i + 1], a.indexOf('--codes') < 0 ? null : JSON.parse(fs.readFileSync(a[a.indexOf('--codes') + 1], 'utf8')));
  Object.keys(o).forEach(function (k) { var g = o[k]; console.log(k.padEnd(32), String(g.of).padStart(8), g.of ? Math.round(g.usable / g.of * 100) + '% usable' : '', JSON.stringify(g.why)); }); var w = a.indexOf('--out'); fs.writeFileSync(w < 0 ? path.join(__dirname, '../out/basket.json') : a[w + 1], JSON.stringify(o, null, 1));
})();
