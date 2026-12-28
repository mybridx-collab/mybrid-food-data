/* What foods of one kind usually hold, learned from the products themselves, so a figure that adds up and is still wrong can be noticed: two
   macros swapped, or a whole serving entered as 100 g. An unusual product may be a true one, so it is only pointed out, never refused or changed.
   A kind is one category (Open Food Facts' own, or a published table's group) with enough products to know. */
'use strict';
var K = ['kcal', 'protein', 'carbs', 'fat'], ROOM = { kcal: 25, protein: 3, carbs: 5, fat: 3 }, LEAST = 20, WIDE = 1.1;
function at(l, p) { return l[Math.min(l.length - 1, Math.max(0, Math.round(p * (l.length - 1))))]; }
/* rows: [[category, per100]] or a Map of category to a list of per100. The middle 90% of each figure, and a little room */
function learn(m) {
  var out = {}; m.forEach(function (l, c) { if (l.length < LEAST) return;
    out[c] = K.map(function (k) { var v = l.map(function (p) { return p[k]; }).filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; }); return [Math.max(0, Math.floor(at(v, 0.05) / WIDE - ROOM[k])), Math.ceil(at(v, 0.95) * WIDE + ROOM[k])]; }); });
  return out;
}
/* the figures outside what is usual, by the narrowest category known (they are listed broadest first): [] when all are usual or nothing is known */
function odd(p, cats, know) {
  for (var i = (cats || []).length - 1; i >= 0; i--) { var w = know[cats[i]]; if (w) return K.filter(function (k, j) { return p[k] != null && (p[k] < w[j][0] || p[k] > w[j][1]); }); }
  return [];
}
module.exports = { learn: learn, odd: odd, K: K, LEAST: LEAST };
