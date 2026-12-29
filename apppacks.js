/* The product files the app carries:  node dev/food/apppacks.js PACKS_DIR [--size 12000] [--big 20000] [--world 8000] [--sport 8000] [--out DIR]
   PACKS_DIR is what update.js wrote (the "measured" branch of the public repository, or a weekly run). Writes www/packs/<country>.json with the products
   scanned most there, and world.json with the best known of every country for when a customer's own has no answer. They are Open Food Facts' products, in files of
   their own, so its licence covers these files and nothing else in the app; where PACKS_DIR/perserving.json has the US government's entry for one entered wrongly
   (usda.js), that one is used, marked, and in the public domain. app.json lists them, with what a download is checked against. */
'use strict';
/* a longer list where one of 12,000 leaves out most of what is scanned */
var BIG = ['gb', 'us', 'fr', 'de'];
var fs = require('fs'), path = require('path'), P = require('./pack.js'), O = require('./off.js');
/* a name somebody could look for: some letters, not a stand-in, not the barcode again */
function named(n) { return /[a-z\u00c0-\u024f]{3}/i.test(n) && n.length <= 80 && !/^(unknown|n\/?a|test|product|no name|sans nom|xxx+)$/i.test(n.trim()); }
/* the same product under two barcodes is one line in a list of results: the one scanned most stays. Each still answers to its barcode online */
function thin(foods, size) { var seen = {}, out = []; for (var i = 0; i < foods.length && out.length < size; i++) { var a = foods[i], k = ((a[2] || '') + '|' + a[1]).toLowerCase().replace(/\s+/g, ' '); if (seen[k] || !named(a[1]) || / unusual/.test(' ' + (a[16] || ''))) continue; seen[k] = 1; out.push(a); } return out; }
/* what the app does not read is left out: the id (it is the barcode), the country the file is for, the usual state */
function slim(a, sport) { var b = a.slice(0, 15); b[1] = O.tidy(b[1]); b[0] = ''; if (!sport) b[13] = '';
  /* a gel or a sachet is never this much: the tub was entered as one serving */
  if (sport && !b[9] && b[11] > 120) { b[11] = 0; b[12] = ''; } while (b.length && (b[b.length - 1] === '' || b[b.length - 1] === 0)) b.pop(); return b; }
module.exports = { thin: thin, slim: slim, named: named };
if (require.main === module) {
  var a = process.argv.slice(2), opt = function (k, d) { var i = a.indexOf('--' + k); return i < 0 ? d : +a[i + 1]; }, dir = a[0], oi = a.indexOf('--out'), out = oi < 0 ? path.join(__dirname, '../../www/packs') : a[oi + 1], man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')), by = {}, app = { made: man.made.slice(0, 10), licence: man.licence, credit: man.credit, packs: {} };
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  var write = function (k, foods) { var j = JSON.stringify({ market: k, made: man.made.slice(0, 10), licence: man.licence, credit: man.credit, foods: foods.map(function (a) { return slim(a, k === 'sport'); }) }); fs.writeFileSync(path.join(out, k + '.json'), j); app.packs[k] = { products: foods.length, bytes: Buffer.byteLength(j), sha256: require('crypto').createHash('sha256').update(j).digest('hex') }; console.log(k, foods.length, Math.round(j.length / 1024) + ' KB', Math.round(require('zlib').gzipSync(j).length / 1024) + ' KB compressed'); };
  var ps = path.join(dir, 'perserving.json'), US = fs.existsSync(ps) ? JSON.parse(fs.readFileSync(ps, 'utf8')).foods : {};
  Object.keys(man.packs).forEach(function (k) { var f = JSON.parse(fs.readFileSync(path.join(dir, man.packs[k].file), 'utf8')).foods.map(function (x) { var u = US[x[3]]; return u ? [x[0]].concat(u.slice(0, 12), [x[13] || '', x[14] || 0]) : x; });
    /* sold in any country, so each keeps where; one called only "Energy gel" with no maker is no use to anybody searching */
    if (k === 'sport') return write(k, thin(f.filter(function (x) { return x[2] || x[1].split(' ').length > 3; }), opt('sport', 8000)));
    f.forEach(function (x) { var o = by[x[3]]; if (!o || (x[14] || 0) > (o[14] || 0)) by[x[3]] = x; }); write(k, thin(f, BIG.indexOf(k) >= 0 ? opt('big', 20000) : opt('size', 12000))); });
  write('world', thin(Object.keys(by).map(function (c) { return by[c]; }).sort(function (x, y) { return (y[14] || 0) - (x[14] || 0) || (x[3] < y[3] ? -1 : 1); }), opt('world', 8000)));
  fs.writeFileSync(path.join(out, 'app.json'), JSON.stringify(app));
}
