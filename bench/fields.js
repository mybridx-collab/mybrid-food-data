/* What Open Food Facts itself records about a few products, to see what tells a stale entry from a current one:
   node bench/fields.js - --gz --codes codes.json --out fields.json */
'use strict';
var fs = require('fs'), zlib = require('zlib'), rl = require('readline');
(async function () {
  var a = process.argv.slice(2), opt = function (k) { var i = a.indexOf('--' + k); return i < 0 ? null : a[i + 1]; }, want = new Set(JSON.parse(fs.readFileSync(opt('codes'), 'utf8'))), out = {};
  var raw = a[0] === '-' ? process.stdin : fs.createReadStream(a[0]), input = a.indexOf('--gz') >= 0 ? raw.pipe(zlib.createGunzip()) : raw;
  for await (var line of rl.createInterface({ input: input, crlfDelay: Infinity })) {
    var m = /"code":"(\d+)"/.exec(line.slice(0, 400)) || /"code":"(\d+)"/.exec(line); if (!m || !want.has(m[1])) continue;
    var p; try { p = JSON.parse(line); } catch (e) { continue; }
    var im = p.images || {}, nut = Object.keys(im).filter(function (k) { return /^nutrition/.test(k); }).map(function (k) { var x = im[k], src = im[x.imgid] || {}; return { key: k, rev: x.rev, imgid: x.imgid, uploaded: src.uploaded_t || null }; });
    out[p.code] = { created: p.created_t, modified: p.last_modified_t, lastImage: p.last_image_t, lastUpdated: p.last_updated_t, nutritionPhotos: nut, photos: Object.keys(im).filter(function (k) { return /^\d+$/.test(k); }).length,
      states: p.states_tags, quality: { warnings: p.data_quality_warnings_tags, errors: p.data_quality_errors_tags, info: (p.data_quality_info_tags || []).slice(0, 40) }, completeness: p.completeness, editors: (p.editors_tags || []).length, lastEditor: p.last_editor, creator: p.creator,
      per: p.nutrition_data_per, serving: p.serving_size, sets: p.nutrition && p.nutrition.input_sets ? p.nutrition.input_sets.map(function (s) { return { source: s.source, per: s.per, preparation: s.preparation, t: s.last_updated_t || s.source_description || null }; }) : null, misc: p.misc_tags, checked: p.checked, obsolete: p.obsolete };
    if (Object.keys(out).length === want.size) break;
  }
  fs.writeFileSync(opt('out'), JSON.stringify(out)); console.log(Object.keys(out).length + ' of ' + want.size);
})();
