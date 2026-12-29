/* node races/test.js : the race check, on made-up lists and on the list phones have now */
'use strict';
var R = require('./check.js'), fs = require('fs'), path = require('path'), n = 0, bad = 0;
function ok(c, m) { n++; if (!c) { bad++; console.log('FAIL ' + m); } }
var T = '2027-01-10', mk = function (name, date, o) { return Object.assign({ name: name, city: 'Town', country: 'UK', date: date, kind: 'marathon' }, o || {}); };
var base = []; for (var i = 0; i < 30; i++) base.push(mk('Race ' + i, '2027-0' + (2 + i % 8) + '-1' + (i % 9)));
var run = function (c, l) { return R.check(c, l === undefined ? base : l, T); }, names = function (r) { return r.events.map(function (e) { return e.name; }); };

var r = run(base); ok(r.ok && !r.changed && r.events.length === 30, 'the same list again changes nothing');
r = run(base.concat(mk('New One', '2027-09-05'))); ok(r.ok && r.changed && r.report.added.length === 1 && names(r).indexOf('New One') >= 0, 'a new confirmed race is added');
r = run(base.concat(mk('New One', '2027-09-05'), mk('new  one', '2027-09-05'))); ok(r.ok && r.events.length === 31, 'the same race listed twice is published once');
r = run(base.concat(mk('New One', '2027-09-05'), mk('New One', '2027-09-12'))); ok(r.ok && r.events.length === 30 && r.report.flagged.length === 1, 'two entries that disagree are both held back');
r = run(base.concat(mk('Maybe', '2027-10-03', { status: 'tbc' }))); ok(r.ok && names(r).indexOf('Maybe') < 0 && r.report.flagged[0].why === 'date not confirmed', 'an unconfirmed date is flagged, not published');
var moved = base.map(function (e, i) { return i === 3 ? Object.assign({}, e, { date: '2027-05-20' }) : e; });
r = run(moved); ok(r.ok && r.events.filter(function (e) { return e.name === 'Race 3'; })[0].date === base[3].date && /no source/.test(r.report.flagged[0].why), 'a changed date with no source keeps the published date');
moved[3].source = 'https://example.org/race3'; r = run(moved); ok(r.ok && r.report.moved.length === 1 && r.report.moved[0].from === base[3].date && r.events.filter(function (e) { return e.name === 'Race 3'; })[0].date === '2027-05-20', 'with a source the new date is published and reported');
r = run(base.slice(0, 25)); ok(r.ok && r.events.length === 30 && r.report.dropped.length === 5, 'a race the research missed stays published');
r = run(base.slice(0, 10)); ok(!r.ok && /missing/.test(r.why), 'most of the list missing: nothing is published');
r = run(base.map(function (e) { return Object.assign({}, e, { date: e.date.replace('2027-0', '2027-1').replace('2027-18', '2027-11').replace('2027-19', '2027-12'), source: 'https://x.org' }); })); ok(!r.ok, 'most dates changing at once: nothing is published');
var past = [mk('Old Race', '2026-04-26')].concat(base); r = run(base, past); ok(r.ok && names(r).indexOf('Old Race') >= 0, 'a past race stays, so a plan that names it can find it');
r = run(base.concat(mk('Old Race', '2026-05-03', { source: 'https://x.org' })), past); ok(r.events.filter(function (e) { return e.name === 'Old Race'; })[0].date === '2026-04-26', 'and it cannot be moved');
r = run(base.concat(mk('Bad', '2027-02-30'), mk('', '2027-03-01'), mk('Odd', '2027-03-01', { kind: 'triathlon' }), mk('Far', '2031-03-01'), mk('Gone', '2026-12-01'))); ok(r.ok && r.events.length === 30 && r.report.flagged.length === 5, 'an impossible day, no name, an unknown kind, too far ahead and already past are all refused');
r = run({ nope: 1 }); ok(!r.ok, 'something that is not a list is refused'); r = run([], []); ok(!r.ok, 'an empty list is refused');
r = run(base.concat(mk('New York City Marathon', '2027-11-07'), mk('New York City Marathon', '2028-11-05'))); ok(r.ok && r.events.length === 32, 'next year\u2019s edition is a race of its own');
var out = run(base.concat(mk('X', '2027-09-05', { status: 'confirmed', source: 'https://x.org', note: 'private' }))).events.filter(function (e) { return e.name === 'X'; })[0]; ok(Object.keys(out).join() === 'name,city,country,date,kind', 'only the six fields the app reads are published');
var live = path.join(__dirname, 'published.json'); if (fs.existsSync(live)) { var L = JSON.parse(fs.readFileSync(live, 'utf8')); r = R.check(L, L, '2026-12-29'); ok(r.ok && !r.changed && !r.report.flagged.length && r.events.length === (L.events || L).length, 'the list phones have now passes whole (' + r.events.length + ')'); }
console.log('RACES checks ' + n + (bad ? ' FAIL ' + bad : ' PASS')); process.exit(bad ? 1 : 0);
