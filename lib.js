/* Shared rules for food records: reading numbers, barcodes, and whether figures can be true. No figure is ever filled in or corrected
   here: a record is accepted, accepted with a warning, or refused with the reason.
   Record: { id, src, name, brand, gtin, unit: 'g'|'ml', per100: { kcal, protein, carbs, fat, fibre }, state: 'raw'|'cooked'|'dry'|'',
             serving: { q, label } | null, markets: ['gb'], group, updated, lt: ['fat'], warn: [] }
   per100 values are numbers or null (not known). carbs are always available carbohydrate, fibre not included, as on UK labels. */
'use strict';
var MACROS = ['kcal', 'protein', 'carbs', 'fat', 'fibre'];

/* "4,41" "< 0,5" "traces" "Tr" "N" "-": a missing value stays null and never becomes nought. A "less than" figure is taken as nought and
   named in lt, because that is how labels are totalled and the amount is too small to matter */
function readNum(s) {
  var t = String(s == null ? '' : s).trim(), m;
  if (t === '' || t === '-' || /^n$/i.test(t) || /^n\/a$/i.test(t)) return { v: null };
  if (/^(tr|trace|traces)$/i.test(t)) return { v: 0, lt: true };
  if ((m = t.match(/^<\s*([\d.,]+)$/))) return { v: 0, lt: true };
  t = t.replace(/^\((.*)\)$/, '$1').replace(',', '.');
  return /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(t) ? { v: +t } : { v: null };
}

/* ---------- barcodes ---------- */
function digitOk(d) { var s = 0, i; for (i = d.length - 2; i >= 0; i--) s += +d[i] * ((d.length - 2 - i) % 2 ? 1 : 3); return (10 - s % 10) % 10 === +d[d.length - 1]; }
/* UPC-E, the short code on small US and Canadian packs, stands for a full UPC-A */
function upcE(c) {
  if (!/^[01]\d{7}$/.test(c)) return '';
  var n = c[0], x = c.slice(1, 7), k = c[7], l = x[5], a;
  if (l <= '2') a = x.slice(0, 2) + l + '0000' + x.slice(2, 5);
  else if (l === '3') a = x.slice(0, 3) + '00000' + x.slice(3, 5);
  else if (l === '4') a = x.slice(0, 4) + '00000' + x[4];
  else a = x.slice(0, 5) + '0000' + l;
  a = n + a + k; return digitOk(a) ? a : '';
}
/* every barcode is kept as 13 digits, or 8 for an EAN-8, so the same product read as UPC-A and as EAN-13 is one product. Eight digits are
   kept as they are whatever they start with: Lidl and Marks & Spencer print their own-label packs that way. '' when it is not a barcode,
   or is one a shop prints for a weighed item, which holds its price or weight and names no product */
function gtin(raw) {
  var c = String(raw == null ? '' : raw).replace(/\D/g, '');
  if (c.length === 14 && c[0] === '0') c = c.slice(1);
  if (c.length === 13 && /^00000/.test(c) && digitOk(c.slice(5))) c = c.slice(5);
  if (c.length === 8) { if (digitOk(c)) return c; c = upcE(c); return c ? '0' + c : ''; }
  if (c.length === 12) c = '0' + c;
  if (c.length !== 13 || !digitOk(c)) return '';
  return /^(02|2)/.test(c) ? '' : c;
}
/* what to look up for a scan, best first: eight digits can be an EAN-8 or a UPC-E, and some codes are right as both */
function gtinTry(raw) { var c = String(raw || '').replace(/\D/g, ''), a = gtin(c), e = c.length === 8 ? upcE(c) : ''; return [a, e ? '0' + e : ''].filter(function (x, i, l) { return x && l.indexOf(x) === i; }); }

/* ---------- can the figures be true? ---------- */
/* energy the macros hold, by the UK and EU label factors: fibre 2, polyols 2.4, alcohol 7 */
function atwater(p, extra) { extra = extra || {};
  /* CoFID writes carbohydrate as sugar and counts it at 3.75, and its energy leaves fibre out */
  if (extra.mono) return 4 * (p.protein || 0) + 3.75 * (p.carbs || 0) + 9 * (p.fat || 0) + 7 * (extra.alcohol || 0);
  return 4 * (p.protein || 0) + 4 * ((p.carbs || 0) - (extra.polyols || 0)) + 9 * (p.fat || 0) + 2 * (p.fibre || 0) + 2.4 * (extra.polyols || 0) + 7 * (extra.alcohol || 0) + 3 * (extra.acids || 0); }
/* calories lower than the macros hold, explained by the pack itself: it names a sweetener that holds less energy than sugar, and the amount it would
   take to make up the difference is no more than the carbohydrate that is not sugar. Without both, the figures disagree and are refused */
function sweetened(p, extra, e) {
  if (!extra || !extra.sweet || extra.polyols != null || extra.sugars == null || p.carbs == null) return false;
  var room = p.carbs - extra.sugars, need = (e - p.kcal) / (extra.sweet === 'erythritol' ? 4 : 1.6); return room > 0 && need <= room + 1;
}
function check(r, extra) {
  var p = r.per100, bad = [], warn = [];
  if (!r.name || !String(r.name).trim()) bad.push('no-name');
  if (p.kcal == null) bad.push('no-energy');
  ['protein', 'carbs', 'fat'].forEach(function (k) { if (p[k] == null) bad.push('no-' + k); });
  MACROS.forEach(function (k) { if (p[k] != null && (p[k] < 0 || !isFinite(p[k]))) bad.push('negative-' + k); });
  if (p.kcal > 905) bad.push('energy-over-pure-fat');
  ['protein', 'carbs', 'fat', 'fibre'].forEach(function (k) { if (p[k] > 100.5) bad.push('over-100g-' + k); });
  var sum = (p.protein || 0) + (p.carbs || 0) + (p.fat || 0) + (p.fibre || 0);
  if (sum > 105 && r.unit !== 'ml') bad.push('macros-over-100g');
  /* a label prints both; when they are not the same energy one was mistyped, and nothing says which */
  if (p.kcal != null && extra && extra.kj != null && Math.abs(extra.kj / 4.184 - p.kcal) > Math.max(5, 0.06 * Math.max(p.kcal, extra.kj / 4.184))) bad.push('kj-kcal-disagree');
  if (r.basis === 'estimate') bad.push('estimate-not-label');
  if (!bad.length) {
    var e = atwater(p, extra), k = p.kcal;
    /* what a true label can be out by: each figure rounded, and the food's own factors a little off the standard ones. Fibre that is not
       listed, or energy from something else in it (polyols, alcohol), can only make the energy read higher than the macros hold */
    var give = Math.max(12, 0.1 * Math.max(k, e)), over = give + (p.fibre == null ? 16 : 0);
    if (Math.abs(k / 4.184 - e) < Math.max(12, 0.12 * e) && k > e + over) bad.push('kj-as-kcal');
    else if (k > e + over || k < e - give && !sweetened(p, extra, e)) bad.push('energy-macros-disagree');
  }
  return { ok: !bad.length, bad: bad, warn: warn };
}
/* figures someone is typing in from a pack, for g grams or ml of it (0: a serving of unknown weight). Says what looks wrong and changes nothing:
   which figure is the wrong one is theirs to see. 'over' and 'energy' cannot be true of any food; the rest can, so they may be kept
     over: more than g grams of macros in g grams   energy: more energy than pure fat   kj: the calories fit as kilojoules
     macros: calories and macros disagree   serving: a serving no pack would call one */
function doubt(x) {
  var P = x.protein, C = x.carbs, F = x.fat, fi = x.fibre || 0, k = x.kcal, g = x.g, all = P != null && C != null && F != null;
  if (g > 0 && k > 9.05 * g + 1 && !(all && Math.abs(k / 4.184 - (4 * P + 4 * C + 9 * F)) < 0.12 * k / 4.184 + 5)) return 'energy';
  /* 100 ml of the heaviest syrup weighs 145 g */
  if (g > 0 && (P || 0) + (C || 0) + (F || 0) > (x.unit === 'ml' ? 1.45 : 1.05) * g + 1) return 'over';
  if (x.q > 1500) return 'serving';
  if (!all || k == null) return '';
  /* a North American label counts fibre inside carbohydrate and others count it apart: either way round is right */
  var hi = 4 * P + 4 * C + 9 * F + 2 * fi, lo = Math.max(0, hi - 4 * fi), give = Math.max(12, 0.12 * Math.max(k, hi));
  if (k >= lo - give && k <= hi + give) return '';
  var j = k / 4.184; return j >= lo - Math.max(5, 0.1 * hi) && j <= hi + Math.max(5, 0.1 * hi) && k > 60 ? 'kj' : 'macros';
}
function round(v) { return v == null ? null : Math.round(v * 10) / 10; }
/* what a customer is told a figure is: 'label' from the product's own pack, 'table' a published average for that food, 'estimate' anything else.
   Only the first two are ever called sourced */
function kindOf(src, basis) { return basis === 'estimate' ? 'estimate' : /^(off|fdc-branded|mine)$/.test(src) ? 'label' : /^(cofid|ciqual|fdc)$/.test(src) ? 'table' : 'estimate'; }
module.exports = { kindOf: kindOf, doubt: doubt, gtinTry: gtinTry, MACROS: MACROS, readNum: readNum, gtin: gtin, upcE: upcE, digitOk: digitOk, atwater: atwater, check: check, round: round };
