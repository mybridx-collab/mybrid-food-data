/* The race list, checked before it is published:  node races/check.js candidates.json published.json out.json [--today 2026-12-29]
   candidates.json is what the weekly research found: { events: [{ name, city, country, date, end?, kind, status?, source? }] } (or the bare list).
   published.json is what phones have now. out.json is what they get next, with a report of what changed and what was held back.

   - A race is known by its name, kind and year. One listed twice is published once; two entries that disagree are held back.
   - A date marked "tbc", or a change of date with no source, is held back and reported: what phones have stays.
   - A race that was published is never dropped, so a plan that names it can always find it.
   - If too much changes at once, nothing is published: the research went wrong, not the calendar.
   Exits 1 when nothing may be published, 0 otherwise. */
'use strict';
var fs = require('fs');
/* the kinds the app's race search knows */
var KINDS = { hyrox: 1, marathon: 1, half: 1, '10k': 1 };
function day(v) { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; var d = new Date(v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === v; }
function valid(e) {
  return !!e && typeof e.name === 'string' && e.name.trim().length > 0 && e.name.length <= 80 && day(e.date) && KINDS[e.kind] === 1 &&
    typeof e.city === 'string' && e.city.length <= 60 && typeof e.country === 'string' && e.country.length > 0 && e.country.length <= 60 && (e.end == null || (day(e.end) && e.end >= e.date));
}
function key(e) { return e.name.trim().toLowerCase().replace(/\s+/g, ' ') + '|' + e.kind + '|' + e.date.slice(0, 4); }
function slim(e) { var o = { name: e.name.trim(), city: e.city, country: e.country, date: e.date }; if (e.end) o.end = e.end; o.kind = e.kind; return o; }
function list(j) { return Array.isArray(j) ? j : j && Array.isArray(j.events) ? j.events : null; }
function addDays(iso, n) { var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

function check(cand, last, today) {
  var rep = { added: [], moved: [], flagged: [], kept: 0, dropped: [] }, out = {}, seen = {}, was = {};
  var C = list(cand), L = list(last) || [];
  if (!C) return { ok: false, why: 'the candidates are not a list', report: rep };
  L.forEach(function (e) { if (valid(e)) was[key(e)] = slim(e); });
  var flag = function (e, why) { rep.flagged.push({ name: e && e.name, date: e && e.date, why: why }); };
  C.forEach(function (e) {
    if (!valid(e)) return flag(e, 'not a valid race');
    var k = key(e), s = slim(e), old = was[k];
    if (seen[k]) { if (seen[k].date !== s.date || (seen[k].end || '') !== (s.end || '') || seen[k].city !== s.city || seen[k].country !== s.country) { flag(e, 'listed twice with different details'); delete out[k]; } return; }
    seen[k] = s;
    if (e.status === 'tbc') return flag(e, 'date not confirmed');
    if (e.date > addDays(today, 365 * 3)) return flag(e, 'more than three years away');
    if (!old) { if (e.date < today) return flag(e, 'already past'); rep.added.push(s); out[k] = s; return; }
    if (old.date !== s.date || (old.end || '') !== (s.end || '')) {
      if (old.date < today) return flag(e, 'a past race cannot move');
      if (typeof e.source !== 'string' || !/^https:\/\//.test(e.source)) return flag(e, 'date changed from ' + old.date + ' with no source');
      rep.moved.push({ name: s.name, kind: s.kind, from: old.date, to: s.date, source: e.source });
    }
    out[k] = s;
  });
  /* what phones have and the research did not confirm stays exactly as it was */
  Object.keys(was).forEach(function (k) { if (!out[k]) { out[k] = was[k]; rep.kept++; if (!seen[k] && was[k].date >= today) rep.dropped.push(was[k].name + ' ' + was[k].date); } });
  var events = Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.name < b.name ? -1 : 1; });
  var ahead = L.filter(function (e) { return valid(e) && e.date >= today; }).length;
  if (!events.length) return { ok: false, why: 'no races', report: rep };
  if (ahead >= 20 && rep.moved.length > ahead * 0.1) return { ok: false, why: rep.moved.length + ' of ' + ahead + ' coming races changed date at once', report: rep };
  if (ahead >= 20 && rep.dropped.length > ahead * 0.3) return { ok: false, why: rep.dropped.length + ' of ' + ahead + ' coming races were missing from the research', report: rep };
  if (L.length >= 20 && rep.added.length > L.length) return { ok: false, why: 'the list would more than double', report: rep };
  return { ok: true, events: events, report: rep, changed: JSON.stringify(events) !== JSON.stringify(L.filter(valid).map(slim).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.name < b.name ? -1 : 1; })) };
}
module.exports = { check: check, valid: valid, key: key };

if (require.main === module) {
  var a = process.argv, ti = a.indexOf('--today'), today = ti < 0 ? new Date().toISOString().slice(0, 10) : a[ti + 1];
  var read = function (f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
  var r = check(read(a[2]), read(a[3]), today), rep = r.report;
  console.log((r.ok ? (r.changed ? 'Publish' : 'No change') : 'HELD: ' + r.why) + '. Added ' + rep.added.length + ', moved ' + rep.moved.length + ', flagged ' + rep.flagged.length + ', kept as they were ' + rep.kept + '.');
  rep.moved.forEach(function (m) { console.log('  moved: ' + m.name + ' ' + m.from + ' to ' + m.to + ' (' + m.source + ')'); });
  rep.flagged.forEach(function (f) { console.log('  flagged: ' + f.name + ' ' + f.date + ': ' + f.why); });
  if (r.ok) fs.writeFileSync(a[4], JSON.stringify({ made: today, events: r.events, report: { added: rep.added.length, moved: rep.moved, flagged: rep.flagged } }));
  process.exit(r.ok ? 0 : 1);
}
