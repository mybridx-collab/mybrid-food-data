/* The automatic update:  node dev/food/update.js products.jsonl.gz [--markets gb,ie,us] [--size 25000] [--shards] [--out DIR]   ("-" reads standard input)
   Reads the whole nightly Open Food Facts file a line at a time, so it needs little memory, and writes one pack for each market with the products
   scanned most there, a coverage report measured on every product, and a manifest the app reads to see whether anything is new.
   The whole file rather than its daily changes: those leave out deleted products, and one weekly read is simpler than keeping fourteen days in step.
   Each pack must pass the same guard as build.js against the last one or the old pack stays. */
'use strict';
var fs = require('fs'), path = require('path'), zlib = require('zlib'), rl = require('readline'), crypto = require('crypto'), L = require('./lib.js'), S = require('./off.js'), B = require('./pack.js'), U = require('./usual.js'), H = require('./shard.js'), T = require('./sport.js');
var CREDIT = 'Contains information from Open Food Facts, which is made available here under the Open Database License (ODbL).';
var MARKETS = ['gb', 'ie', 'us', 'ca', 'au', 'nz', 'fr', 'de', 'es', 'it', 'nl', 'be', 'at', 'pt', 'se', 'dk', 'fi', 'pl'];
async function read(input, o) {
  var want = {}, st = {}, keep = {}, lines = 0, broken = 0; o.markets.forEach(function (m) { want[m] = 1; keep[m] = []; st[m] = { products: 0, usable: 0, refused: {}, scans: 0, scansUsable: 0, fibre: 0, serving: 0, since2024: 0 }; });
  /* gels, chews, drink mixes and recovery products, wherever they are sold: too seldom scanned to reach a country's list */
  keep.sport = [];
  var tags = Object.keys(S.OFF_MARKET).filter(function (t) { return want[S.OFF_MARKET[t]]; });
  var order = function (a, b) { return b[1].pop - a[1].pop || (a[1].updated < b[1].updated ? 1 : -1); };
  /* every product with a barcode and figures that hold, whatever its country, in small files (shard.js): any scan is one
     small download from Mybrid's own storage, and Open Food Facts' servers are asked only about what is not there yet */
  /* what each kind of food usually holds is learned on every run and used on the next, so the file is read once. At most 400 of a kind are kept, taken evenly */
  /* a few of each refusal, with what the source said, so a rule that is wrong shows itself */
  var why = {};
  var kinds = new Map(), seen = new Map(), oddN = 0;
  var shard = o.shards ? new Map() : null, all = 0, allOk = 0;
  for await (var line of rl.createInterface({ input: input, crlfDelay: Infinity })) {
    if (!line) continue; lines++;
    /* most of the file is other countries: skipped before the costly parse */
    if (!shard && !tags.some(function (t) { return line.indexOf('"' + t + '"') >= 0; })) continue;
    var x; try { var raw = JSON.parse(line); x = S.offRow(raw); x.src = raw; } catch (e) { broken++; continue; }
    var J = x.src, r = x.rec, c = L.check(r, x.extra), bad = c.bad.slice(); if (!r.gtin) bad.push('no-barcode'); all++;
    if (!bad.length && T.sporty(r)) keep.sport.push(['sport', r]);
    if (!bad.length) {
      x.cats.forEach(function (c) { var l = kinds.get(c), n = (seen.get(c) || 0) + 1; seen.set(c, n); if (!l) kinds.set(c, l = []); if (l.length < 400) l.push(r.per100); else { var at = (n * 2654435761 >>> 0) % n; if (at < 400) l[at] = r.per100; } });
      if (o.know && U.odd(r.per100, x.cats, o.know).length) { r.note = (r.note ? r.note + ' ' : '') + 'unusual'; oddN++; }
      allOk++; if (shard) { var sk = H.name(r.gtin), sl = shard.get(sk); if (!sl) shard.set(sk, sl = new Map()); var was = sl.get(r.gtin); if (!was || was[1] < r.updated) sl.set(r.gtin, [JSON.stringify(B.pack([r])[0].slice(1)), r.updated]); } }
    r.markets.filter(function (m, i, l) { return want[m] && l.indexOf(m) === i; }).forEach(function (m) {
      var s = st[m]; s.products++; s.scans += r.pop; if (bad.length) { var nb = s.refused[bad[0]] = (s.refused[bad[0]] || 0) + 1, wk = m + ' ' + bad[0]; if (nb % 97 === 1 && (why[wk] = why[wk] || []).length < 12) why[wk].push({ code: J.code, name: r.name, brand: r.brand, per100: r.per100, extra: x.extra, said: J.nutrition && J.nutrition.aggregated_set || null }); return; }
      /* measured only, nothing is refused for it: how many usable products the source itself marks as far outside their category's calories */
      if ((J.data_quality_warnings_tags || []).some(function (t) { return /^en:nutrition-value-very-(low|high)-for-category-energy$/.test(t); })) { s.farEnergy = (s.farEnergy || 0) + 1; s.farEnergyScans = (s.farEnergyScans || 0) + r.pop; var fk = m + ' far-energy'; if (s.farEnergy % 23 === 1 && (why[fk] = why[fk] || []).length < 25) why[fk].push({ code: J.code, name: r.name, brand: r.brand, per100: r.per100, cats: x.cats.slice(-2) }); }
      s.usable++; s.scansUsable += r.pop; if (r.per100.fibre != null) s.fibre++; if (r.serving) s.serving++; if (r.updated >= '2024') s.since2024++;
      keep[m].push([m, r]); if (keep[m].length > 3 * o.size) keep[m] = keep[m].sort(order).slice(0, o.size);
    });
  }
  o.markets.concat('sport').forEach(function (m) { keep[m] = B.dedupe(keep[m].sort(order).slice(0, o.size).map(function (k) { return k[1]; })).rows.sort(function (a, b) { return b.pop - a.pop; }); });
  return { lines: lines, broken: broken, stats: st, keep: keep, shard: shard, all: all, usable: allOk, why: why, know: U.learn(kinds), odd: oddN };
}
async function main() {
  var a = process.argv.slice(2), opt = function (k, d) { var i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, out = opt('out', path.join(__dirname, 'out', 'packs')); fs.mkdirSync(out, { recursive: true });
  var raw = a[0] === '-' ? process.stdin : fs.createReadStream(a[0]), input = /\.gz$/.test(a[0]) || a.indexOf('--gz') >= 0 ? raw.pipe(zlib.createGunzip()) : raw;
  var t = Date.now(), R = await read(input, { markets: opt('markets', MARKETS.join(',')).split(','), size: +opt('size', 25000), shards: a.indexOf('--shards') >= 0, know: fs.existsSync(path.join(out, 'usual.json')) ? JSON.parse(fs.readFileSync(path.join(out, 'usual.json'), 'utf8')) : null }), man = { made: new Date().toISOString(), licence: 'ODbL 1.0', credit: CREDIT, source: 'https://world.openfoodfacts.org', packs: {} }, held = [];
  Object.keys(R.keep).forEach(function (m) {
    var f = path.join(out, 'off-' + m + '.json'), foods = B.pack(R.keep[m]), prev = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).foods : null, c = prev && B.changes(prev, foods);
    /* what customers scan shifts from week to week, so products leaving the pack are normal; a pack that shrinks, or figures moving together, is a fault */
    if (c && (c.after < 0.9 * c.before || c.moved.length > 0.02 * c.before)) { held.push(m + ': ' + c.before + ' to ' + c.after + ' products, ' + c.moved.length + ' moved'); foods = prev; }
    else if (foods.length) fs.writeFileSync(f, JSON.stringify({ market: m, licence: man.licence, credit: man.credit, foods: foods }));
    if (foods.length) { var b = fs.readFileSync(f); man.packs[m] = { file: 'off-' + m + '.json', products: foods.length, bytes: b.length, gzip: zlib.gzipSync(b).length, sha256: crypto.createHash('sha256').update(b).digest('hex') }; }
  });
  if (R.shard) {
    var sd = path.join(out, 'codes'), big = 0, tot = 0, n = 0; fs.mkdirSync(sd, { recursive: true });
    R.shard.forEach(function (m, k) { var j = '{' + Array.from(m, function (e) { return JSON.stringify(e[0]) + ':' + e[1][0]; }).join(',') + '}', z = zlib.gzipSync(j, { level: 9 }); fs.writeFileSync(path.join(sd, k + '.json'), j); tot += z.length; big = Math.max(big, z.length); n += m.size; });
    man.codes = { products: n, files: R.shard.size, bytes: tot, largest: big }; console.log('look-up files:', JSON.stringify(man.codes));
  }
  if (held.length) man.held = held;
  fs.writeFileSync(path.join(out, 'usual.json'), JSON.stringify(R.know)); man.kinds = Object.keys(R.know).length; man.unusual = R.odd;
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(man, null, 1)); fs.writeFileSync(path.join(out, 'coverage.json'), JSON.stringify({ lines: R.lines, broken: R.broken, markets: R.stats }, null, 1)); if (a.indexOf('--why') >= 0) fs.writeFileSync(path.join(out, 'why.json'), JSON.stringify(R.why));
  console.log(R.lines + ' lines, ' + R.broken + ' unreadable, ' + Math.round((Date.now() - t) / 1000) + ' s, ' + Math.round(process.resourceUsage().maxRSS / 1024) + ' MB at most');
  Object.keys(R.stats).forEach(function (m) { var s = R.stats[m]; if (s.products) console.log(m, s.products + ' products', Math.round(s.usable / s.products * 100) + '% usable', s.scans ? Math.round(s.scansUsable / s.scans * 100) + '% of scans' : '', JSON.stringify(s.refused)); });
  if (held.length) { console.error('Held back, last pack kept: ' + held.join('; ')); }
}
module.exports = { read: read, MARKETS: MARKETS };
if (require.main === module) main();
