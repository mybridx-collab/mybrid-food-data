/* Food records into packs: which of two records of one food is kept, the compact form a phone reads, and what changed since the last pack.
   Kept apart from the search, which is Mybrid's own, because the weekly update publishes this and never that. */
'use strict';
var L = require('./lib.js'), TIER = { cofid: 1, bls: 2, ciqual: 2, sr: 3, fdc: 3, 'fdc-branded': 4, off: 5 };
function words(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean).sort().join(' '); }
/* how a food is usually weighed when it is logged: decides which of raw and cooked is offered first, never which figures are used */
function want(r) {
  var g = (r.group + ' ' + r.name).toLowerCase();
  if (/\b(pasta|rice|noodle|lentil|quinoa|couscous|bulgur|legumes?|kidney bean|chickpea|meat|chicken|turkey|beef|pork|lamb|fish|potato|egg)/.test(g)) return 'cooked';
  return /fruit|salad|nuts/.test(g) ? 'raw' : '';
}
function dedupe(list) {
  var by = {}, out = [], dropped = [];
  /* the better source first; within a source, the record changed last */
  list.sort(function (a, b) { return TIER[a.src] - TIER[b.src] || (a.updated < b.updated ? 1 : a.updated > b.updated ? -1 : 0); });
  list.forEach(function (r) {
    var k = r.gtin ? 'g' + r.gtin : 'n' + words(r.name) + '|' + r.brand.toLowerCase() + '|' + r.state + '|' + r.unit;
    if (by[k]) { by[k].markets = by[k].markets.concat(r.markets).filter(function (m, i, l) { return l.indexOf(m) === i; }); dropped.push([r.id, by[k].id]); return; }
    by[k] = r; out.push(r);
  });
  return { rows: out, dropped: dropped };
}
/* one array a food, figures to one decimal, so a pack is small and quick to read:
   [id, name, brand, barcode, kcal, protein, carbs, fat, fibre, unit ml?, state, serving, serving label, markets, how scanned, usual state, note] */
function pack(rows) {
  return rows.map(function (r) { var p = r.per100, a = [r.id, r.name, r.brand, r.gtin, Math.round(p.kcal), L.round(p.protein), L.round(p.carbs), L.round(p.fat), L.round(p.fibre), r.unit === 'ml' ? 1 : 0, r.state, r.serving ? r.serving.q : 0, r.serving ? r.serving.label : '', r.markets.join(' '), r.pop || 0, want(r), r.note || '']; while (a.length && (a[a.length - 1] === '' || a[a.length - 1] === 0)) a.pop(); return a; });
}
function changes(prev, next) {
  var was = {}, lost = 0, moved = []; prev.forEach(function (a) { was[a[0]] = a; }); var now = {}; next.forEach(function (a) { now[a[0]] = 1; var o = was[a[0]]; if (o && Math.abs(o[4] - a[4]) > Math.max(20, 0.15 * o[4])) moved.push([a[0], a[1], o[4], a[4]]); });
  prev.forEach(function (a) { if (!now[a[0]]) lost++; });
  return { before: prev.length, after: next.length, lost: lost, moved: moved };
}
/* one product back from its compact form, as a record */
/* one marked "usda" where its state would be is the US government's entry, standing in for one entered wrongly */
function unpack(a, code) { var n = function (i) { return a[i] === undefined ? (i === 8 ? null : 0) : a[i]; }, us = a[10] === 'usda'; return { id: a[0], src: us ? 'fdc-branded' : 'off', from: us ? 'usda' : undefined, kind: 'label', name: a[1], brand: a[2] || '', gtin: code || a[3], unit: a[9] ? 'ml' : 'g', per100: { kcal: n(4), protein: n(5), carbs: n(6), fat: n(7), fibre: n(8) }, serving: a[11] > 0 ? { q: a[11], label: a[12] || '' } : null, odd: / unusual/.test(' ' + (a[16] || '')) }; }
module.exports = { unpack: unpack, want: want, dedupe: dedupe, pack: pack, changes: changes };
