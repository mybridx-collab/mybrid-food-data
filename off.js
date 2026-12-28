/* Open Food Facts' products read into Mybrid's food records. Shared by the importer and the app, so a barcode looked up live and the same
   product in a pack always read the same. */
'use strict';
var L = require('./lib.js');
/* the state is read from the name only when the name says so */
function stateOf(n) {
  n = ' ' + n.toLowerCase() + ' ';
  if (/\bdr(y|ied)\b[^,]*, (boiled|cooked)|\b(boiled|cooked|grilled|roasted?|fried|pan-fried|baked|steamed|poached|braised|stewed|toasted|microwaved|scrambled|barbecued|casseroled|simmered)\b/.test(n) && !/\b(uncooked|not cooked|to be cooked|pre-?cooked)\b/.test(n)) return 'cooked';
  if (/\b(raw|uncooked)\b/.test(n)) return 'raw';
  if (/\b(dry|dried|dehydrated)\b/.test(n)) return 'dry';
  return '';
}
/* names typed all in capitals or with none are set like the rest; anything mixed is as somebody meant it */
function tidy(n) { n = String(n || '').replace(/\s+/g, ' ').trim(); if (n.length > 4 && n === n.toUpperCase() && /[A-Z]{4}/.test(n)) n = n.toLowerCase(); return n.charAt(0).toUpperCase() + n.slice(1); }
function rec(o) { return Object.assign({ brand: '', gtin: '', unit: 'g', state: stateOf(o.name), serving: null, markets: [], group: '', updated: '', lt: [] }, o); }
/* Open Food Facts, one JSON product a line (or one product from its API). Typed in by volunteers from the pack. Kept in a database of its
   own: its licence asks that anything merged with it is given away on the same terms */
var OFF_MARKET = { 'en:united-kingdom': 'gb', 'en:ireland': 'ie', 'en:united-states': 'us', 'en:canada': 'ca', 'en:australia': 'au', 'en:new-zealand': 'nz', 'en:france': 'fr', 'en:germany': 'de', 'en:spain': 'es', 'en:italy': 'it', 'en:netherlands': 'nl', 'en:belgium': 'be', 'en:luxembourg': 'lu', 'en:austria': 'at', 'en:switzerland': 'ch', 'en:portugal': 'pt', 'en:sweden': 'se', 'en:denmark': 'dk', 'en:finland': 'fi', 'en:norway': 'no', 'en:poland': 'pl', 'en:czech-republic': 'cz', 'en:slovakia': 'sk', 'en:hungary': 'hu', 'en:romania': 'ro', 'en:bulgaria': 'bg', 'en:greece': 'gr', 'en:croatia': 'hr', 'en:slovenia': 'si', 'en:estonia': 'ee', 'en:latvia': 'lv', 'en:lithuania': 'lt', 'en:cyprus': 'cy', 'en:malta': 'mt' };
/* sweeteners that are carbohydrate on a label and hold less energy than sugar: 2.4 kcal a gram, erythritol none. Few contributors type their amount in, but
   the pack names them, as an additive number or in words */
var POLYOL = /^en:(e4(20|21|22)(i|ii)?|e953|e96[4-7](i|ii)?|sorbitol|mannitol|glycerol|glycerin|isomalt|maltitol|maltitol-syrup|lactitol|xylitol|polyglycitol|polyglycitol-syrup)$/, ERYTH = /^en:(e968|erythritol)$/;
function sweet(p) {
  var t = [].concat(p.additives_tags || [], p.ingredients_tags || []); if (typeof p.additives_tags === 'string' || typeof p.ingredients_tags === 'string') t = String([p.additives_tags, p.ingredients_tags]).split(',');
  return t.some(function (x) { return ERYTH.test(x); }) ? 'erythritol' : t.some(function (x) { return POLYOL.test(x); }) ? 'polyol' : '';
}
/* reads a product in any of its three shapes: the nested nutrition of API 3.5 and the nightly JSON file, the older flat "nutriments", and
   a row of the CSV file. Only the first says where a figure came from, and a figure Open Food Facts worked out itself from the ingredients
   or the category is not on any label, so basis is 'estimate' and it is never packed or shown as the product's own */
function offRow(p) {
  var set = p.nutrition && (p.nutrition.aggregated_set || {}), nu = p.nutriments || (p['energy-kcal_100g'] !== undefined || p.proteins_100g !== undefined ? p : {}), src = {}, comp = false;
  var sq = 0, fromEst = {};
  var num = function (v) { v = typeof v === 'string' ? (v.trim() === '' ? NaN : +v) : v; return typeof v === 'number' && isFinite(v) ? v : null; };
  var g = function (k) { if (set) { /* figures for a serving of unknown size cannot be turned into figures for 100 g */ if (set.per === 'serving') return null; var o = (set.nutrients || {})[k]; if (!o) return null; if (o.source === 'estimate') fromEst[k] = 1; else if (o.source) src[o.source] = 1; if (o.value == null && k === 'energy-kcal' && o.value_computed != null) comp = true; return num(o.value == null ? o.value_computed : o.value); } var h = num(nu[k + '_100g']); if (h != null || !(sq > 0)) return h; /* only a serving's figures, and its weight is known: the same figures for 100 g */ h = num(nu[k + '_serving']); return h == null ? null : h * 100 / sq; };
  sq = num(p.serving_quantity) || (String(p.serving_size || '').match(/(\d+(?:[.,]\d+)?)\s*(?:g|ml)\b/i) || [])[1] || 0; sq = +String(sq).replace(',', '.');
  var qty = String(p.quantity || ''), ml = set ? set.per === '100ml' : (nu.nutrition_data_per || p.nutrition_data_per) === '100ml' || /\d\s*(ml|cl|dl|l|litres?|fl\.? ?oz)\b/i.test(qty) && !/\d\s*(g|kg|oz)\b/i.test(qty);
  var tags = Array.isArray(p.countries_tags) ? p.countries_tags : String(p.countries_tags || '').split(','), mk = tags.map(function (t) { return OFF_MARKET[t]; }).filter(Boolean);
  var kj = g('energy-kj'), kcal = g('energy-kcal'); if (kcal == null && kj != null) kcal = kj / 4.184;
  /* only an energy that was typed in can disagree with the other: Open Food Facts works out a missing kJ from the macros,
     marking the older ones ~. That knows nothing of sweeteners, and the macros are held against the calories themselves in any case */
  var kjo = set && (set.nutrients || {})['energy-kj'] || {}, kjSaid = !set ? kj : kjo.modifier === '~' ? null : num(kjo.value);
  var protein = g('proteins'), fat = g('fat'), fi = g('fiber'), cb = g('carbohydrates'), total = set ? g('carbohydrates-total') : null;
  /* a pack sold only in the US or Canada is typed in with its label's carbohydrate, which counts fibre */
  var na = mk.length > 0 && mk.every(function (m) { return m === 'us' || m === 'ca'; });
  /* an amount from the label, not one worked out from the recipe */
  var said = function (k) { if (!set) return g(k); var o = (set.nutrients || {})[k]; return o && o.source !== 'estimate' && o.modifier !== '~' ? g(k) : null; };
  /* a fibre that was only estimated is not known, and says nothing against the figures that were read from the label */
  if (fromEst.fiber) fi = null;
  if (total != null && cb == null) { cb = total; na = true; }
  var naNoFibre = na && fi == null && cb != null; if (na && cb != null && fi != null) cb = Math.max(0, cb - fi);
  var cats = Array.isArray(p.categories_tags) ? p.categories_tags : String(p.categories_tags || '').split(',').filter(Boolean), brand = p.brands || p.brands_en || (Array.isArray(p.brands_tags) ? p.brands_tags[0] || '' : p.brands_tags || '');
  /* a serving larger than the whole pack is a mistake: it is left out, and the figures for 100 g stand */
  var all = num(p.product_quantity), pq = String(p.quantity || '').match(/^\s*(\d+(?:[.,]\d+)?)\s*(g|kg|ml|cl|l)\s*(?:e|\u212e)?\s*$/i); if (!(all > 0) && pq) all = +pq[1].replace(',', '.') * { g: 1, kg: 1000, ml: 1, cl: 10, l: 1000 }[pq[2].toLowerCase()];
  if (all > 0 && sq > 1.05 * all) sq = 0;
  var basis = Object.keys(fromEst).some(function (k) { return /^(energy|proteins|fat|carbohydrates)/.test(k); }) ? 'estimate' : src.packaging || src.manufacturer || !set ? 'label' : src.usda ? 'label' : 'estimate';
  return { cats: cats, rec: rec({ id: 'off:' + p.code, src: 'off', basis: basis, name: tidy(p.product_name_en || p.product_name), brand: String(brand).split(',')[0].replace(/^[a-z]{2}:/, '').trim(), gtin: L.gtin(p.code), unit: ml ? 'ml' : 'g', per100: { kcal: kcal, protein: protein, carbs: cb, fat: fat, fibre: fi }, serving: sq > 0 ? { q: sq, label: String(p.serving_size || '').trim() } : null, markets: mk, group: cats.slice(-1)[0] || '', updated: +p.last_modified_t ? new Date(p.last_modified_t * 1000).toISOString().slice(0, 10) : '', pop: +p.unique_scans_n || 0, note: [naNoFibre ? 'carbs-may-include-fibre' : '', set && set.preparation === 'prepared' ? 'as-prepared' : '', comp ? 'energy-from-macros' : ''].filter(Boolean).join(' ') }), extra: { kj: kjSaid, polyols: said('polyols'), sugars: said('sugars'), sweet: sweet(p), alcohol: ml ? (g('alcohol') || num(nu.alcohol_100g) || 0) * 0.789 : null } };
}
module.exports = { tidy: tidy, rec: rec, stateOf: stateOf, offRow: offRow, OFF_MARKET: OFF_MARKET };
