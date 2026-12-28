/* The label photographs of the basket, for reading each figure off the pack:  node bench/labels.js basket.json DIR [--each 8]
   One picture a second and a couple of hundred in all, from the products that would be shown to a customer. Photographs by Open Food Facts contributors, CC BY-SA. */
'use strict';
var fs = require('fs'), path = require('path');
(async function () {
  var B = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), dir = process.argv[3], i = process.argv.indexOf('--each'), each = i < 0 ? 8 : +process.argv[i + 1], out = [], got = {}; fs.mkdirSync(dir, { recursive: true });
  for (var g of Object.keys(B)) { var n = 0;
    for (var x of B[g].pick) { if (n >= each) break; if (!x.ok || !x.photo || !/^\d+$/.test(x.code) || !/^https:\/\/images\.openfoodfacts\.org\//.test(x.photo)) continue;
      if (!got[x.code]) { await new Promise(function (r) { setTimeout(r, 1000); });
        try { var r = await fetch(x.photo, { headers: { 'User-Agent': 'Mybrid-food-packs/1.0' }, signal: AbortSignal.timeout(15000) }); if (!r.ok) continue; fs.writeFileSync(path.join(dir, x.code + '.jpg'), Buffer.from(await r.arrayBuffer())); got[x.code] = 1; } catch (e) { continue; } }
      n++; out.push({ group: g, code: x.code, name: x.name, brand: x.brand, per100: x.per100, serving: x.serving, page: 'https://world.openfoodfacts.org/product/' + x.code }); } }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(out, null, 1)); console.log(Object.keys(got).length + ' label photographs');
})();
