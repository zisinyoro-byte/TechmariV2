// Test: fhCriteriaFlags — the five criteria behind the light-green highlight on the
// selected-matchup card (FS-B, HOT-B, AVG, Match, TILT MATCH). Extracts the function
// from index.html and asserts the flag logic incl. boundaries and null handling.
// HOT-B is venue-based since the Dec 2026 change: host judged on homeGpm, visitor on
// awayGpm (overall fallback) — the fixtures below carry both venue and overall rates.
// Green gate since the Jan 2027 change: the light-green card highlight additionally needs
// venueBoth (both sides 2.0+ at the fixture venue) — exposed as 'green'; allFive alone no
// longer greens the card.
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// Syntax check of the whole script block first
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error('FAIL: script block not found'); process.exit(1); }
try { new Function(m[1]); console.log('PASS: script block parses (syntax OK)'); }
catch (e) { console.error('FAIL: syntax error ->', e.message); process.exit(1); }

// Extract fhCriteriaFlags by brace matching (standalone pure function, no DOM deps)
const start = html.indexOf('function fhCriteriaFlags');
if (start < 0) { console.error('FAIL: fhCriteriaFlags not found in index.html'); process.exit(1); }
let depth = 0, end = start;
for (let i = html.indexOf('{', start); i < html.length; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}') { depth--; if (!depth) { end = i + 1; break; } }
}
// HOT-B calls fhVenueHot and the green gate reads fhVenueGpm (fixture-venue FH rate
// resolver, overall fallback) — extract both and inject as parameters so the standalone
// extraction still runs outside the page.
const gStart = html.indexOf('function fhVenueGpm');
if (gStart < 0) { console.error('FAIL: fhVenueGpm not found in index.html'); process.exit(1); }
let gDepth = 0, gEnd = gStart;
for (let i = html.indexOf('{', gStart); i < html.length; i++) {
    if (html[i] === '{') gDepth++;
    else if (html[i] === '}') { gDepth--; if (!gDepth) { gEnd = i + 1; break; } }
}
const fhVenueGpm = new Function('return ' + html.slice(gStart, gEnd))();
const vStart = html.indexOf('function fhVenueHot');
if (vStart < 0) { console.error('FAIL: fhVenueHot not found in index.html'); process.exit(1); }
let vDepth = 0, vEnd = vStart;
for (let i = html.indexOf('{', vStart); i < html.length; i++) {
    if (html[i] === '{') vDepth++;
    else if (html[i] === '}') { vDepth--; if (!vDepth) { vEnd = i + 1; break; } }
}
const fhVenueHot = new Function('fhVenueGpm', 'return ' + html.slice(vStart, vEnd))(fhVenueGpm);
const fn = new Function('fhVenueHot', 'fhVenueGpm', 'return ' + html.slice(start, end))(fhVenueHot, fhVenueGpm);

let failures = 0;
const check = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + ': ' + name + (ok ? '' : ' -> got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want)));
};

const H = { entertaining: true, goalsPerMatch: 1.9, homeGpm: 2.1, awayGpm: 1.8 };
const A = { entertaining: true, goalsPerMatch: 1.6, homeGpm: 1.7, awayGpm: 1.9 };
const hi = { share: 58 }, ai = { share: 60 };

// 1. All five met — but visitor venue 1.9 sits below the 2+ gate, so green stays off
let r = fn(H, A, hi, ai, 1.72, 'MATCH', 1.1);
check('all five met (venue 2.1/1.9 below the 2+ gate: green off)', r, { fsBoth: true, hotBoth: true, aboveAvgBoth: true, fhMatch: true, tiltMatch: true, venueBoth: false, allFive: true, green: false });

// 2. Each criterion failing individually -> allFive false, only that flag flips
check('FS-B fails (host 54%)', fn({ ...H, entertaining: true }, A, { share: 54 }, ai, 1.72, 'MATCH', 1.1).fsBoth, false);
check('HOT-B fails (visitor away-cold 1.49 despite overall 1.6 hot)', fn(H, { ...A, awayGpm: 1.49 }, hi, ai, 1.72, 'MATCH', 1.1).hotBoth, false);
check('HOT-B venue beats overall: overall-hot team cold away loses the tag', fn(H, { ...A, awayGpm: 1.2 }, hi, ai, 1.72, 'MATCH', 1.1).hotBoth, false);
check('HOT-B venue grants tag: overall-cold visitor (1.2) but away-hot 2.0', fn(H, { ...A, entertaining: false, goalsPerMatch: 1.2, awayGpm: 2.0 }, hi, ai, 1.72, 'MATCH', 1.1).hotBoth, true);
check('HOT-B missing splits -> overall fallback (host 1.9 / visitor 1.6)', fn({ entertaining: true, goalsPerMatch: 1.9 }, { entertaining: true, goalsPerMatch: 1.6 }, hi, ai, 1.72, 'MATCH', 1.1).hotBoth, true);
check('HOT-B missing split + cold overall -> false', fn(H, { entertaining: true, goalsPerMatch: 1.2 }, hi, ai, 1.72, 'MATCH', 1.1).hotBoth, false);
check('HOT-B host side judged on homeGpm only (host away-cold still hot at home)', fn({ ...H, awayGpm: 0.5 }, A, hi, ai, 1.72, 'MATCH', 1.1).hotBoth, true);

// Green gate (user rule): the light-green card needs both venue rates at 2.0+ on top of the five.
check('green: fires when five pass + both venue rates 2.0+', fn({ ...H, homeGpm: 2.1 }, { ...A, awayGpm: 2.0 }, hi, ai, 1.72, 'MATCH', 1.1).green, true);
check('green: 1.99 blocks green though allFive stays true', fn(H, { ...A, awayGpm: 1.99 }, hi, ai, 1.72, 'MATCH', 1.1).green, false);
check('green: failing criterion blocks green despite venue 2+', fn({ ...H, homeGpm: 2.2 }, { ...A, awayGpm: 2.2 }, { share: 40 }, ai, 1.72, 'MATCH', 1.1).green, false);
check('green: missing splits -> overall fallback gates too (2.10/2.05)', fn({ entertaining: true, goalsPerMatch: 2.1 }, { entertaining: true, goalsPerMatch: 2.05 }, hi, ai, 1.72, 'MATCH', 1.1).green, true);
check('green: fallback below 2 (2.10/1.99) blocked', fn({ entertaining: true, goalsPerMatch: 2.1 }, { entertaining: true, goalsPerMatch: 1.99 }, hi, ai, 1.72, 'MATCH', 1.1).green, false);
check('green: null rows', fn(null, null, hi, ai, 1.72, 'MATCH', 1.1).green, false);
check('AVG fails (visitor below league avg)', fn(H, { ...A, goalsPerMatch: 1.05 }, hi, ai, 1.72, 'MATCH', 1.1).aboveAvgBoth, false);
check('Match fails (exp 1.49)', fn(H, A, hi, ai, 1.49, 'MATCH', 1.1).fhMatch, false);
check('TILT fails (CLASH)', fn(H, A, hi, ai, 1.72, 'CLASH', 1.1).tiltMatch, false);
check('TILT fails (null verdict)', fn(H, A, hi, ai, 1.72, null, 1.1).tiltMatch, false);

// 3. Boundaries: shares exactly 55, exp exactly 1.50, rates exactly league avg
check('boundary: share 55 + exp 1.50 + avg exactly at baseline', fn({ ...H, goalsPerMatch: 1.1 }, { ...A, goalsPerMatch: 1.1 }, { share: 55 }, { share: 55 }, 1.50, 'MATCH', 1.1).allFive, true);
check('boundary: venue rate exactly 1.50 counts as hot', fn({ ...H, homeGpm: 1.50 }, { ...A, awayGpm: 1.50 }, hi, ai, 1.72, 'MATCH', 1.1).hotBoth, true);
check('boundary: venue rate 1.49 not hot', fn({ ...H, homeGpm: 1.49 }, { ...A, awayGpm: 1.49 }, hi, ai, 1.72, 'MATCH', 1.1).hotBoth, false);

// 4. Missing data -> false, never throws
check('no insights', fn(H, A, null, null, 1.72, 'MATCH', 1.1).fsBoth, false);
check('no league baseline', fn(H, A, hi, ai, 1.72, 'MATCH', null).aboveAvgBoth, false);
check('null exp', fn(H, A, hi, ai, null, 'MATCH', 1.1).fhMatch, false);
check('null rows', fn(null, null, hi, ai, 1.72, 'MATCH', 1.1).allFive, false);

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL TESTS PASSED');
if (failures) process.exit(1);

// ===================== analysis.html: fhRowCriteriaFlags =====================
// Same five criteria on stored archive rows — must mirror the row chips exactly.
const aHtml = fs.readFileSync(path.join(__dirname, '..', 'analysis.html'), 'utf8');
const aScript = aHtml.match(/<script>([\s\S]*)<\/script>/);
if (!aScript) { console.error('FAIL: analysis.html script block not found'); process.exit(1); }
try { new Function(aScript[1]); console.log('PASS: analysis.html script block parses (syntax OK)'); }
catch (e) { console.error('FAIL: analysis.html syntax error ->', e.message); process.exit(1); }
const aStart = aHtml.indexOf('function fhRowCriteriaFlags');
if (aStart < 0) { console.error('FAIL: fhRowCriteriaFlags not found in analysis.html'); process.exit(1); }
let aDepth = 0, aEnd = aStart;
for (let i = aHtml.indexOf('{', aStart); i < aHtml.length; i++) {
    if (aHtml[i] === '{') aDepth++;
    else if (aHtml[i] === '}') { aDepth--; if (!aDepth) { aEnd = i + 1; break; } }
}
const rowFlags = new Function('return ' + aHtml.slice(aStart, aEnd))();

const FULL = { host_fast_starter: true, visitor_fast_starter: true, host_hot: true, visitor_hot: true,
               host_above_avg: true, visitor_above_avg: true, fh_match_flag: true, tilt_match: 'MATCH',
               host_fh_gpm_venue: 2.3, visitor_fh_gpm_venue: 2.1 };

check('analysis: all five stored flags + venue gate', rowFlags(FULL), { fs: true, hot: true, avg: true, match: true, tilt: true, venue2: true, allFive: true });
check('analysis: FS home only', rowFlags({ ...FULL, visitor_fast_starter: false }).allFive, false);
check('analysis: HOT visitor missing', rowFlags({ ...FULL, visitor_hot: false }).allFive, false);
check('analysis: AVG host missing', rowFlags({ ...FULL, host_above_avg: false }).allFive, false);
check('analysis: MATCH flag false', rowFlags({ ...FULL, fh_match_flag: false }).allFive, false);
check('analysis: MATCH flag null (legacy)', rowFlags({ ...FULL, fh_match_flag: null }).allFive, false);
check('analysis: TILT CLASH', rowFlags({ ...FULL, tilt_match: 'CLASH' }).allFive, false);
check('analysis: TILT MISMATCH', rowFlags({ ...FULL, tilt_match: 'MISMATCH' }).allFive, false);
check('analysis: TILT null (pre-tilt row)', rowFlags({ ...FULL, tilt_match: null }).allFive, false);
check('analysis: empty row object', rowFlags({}), { fs: false, hot: false, avg: false, match: false, tilt: false, venue2: false, allFive: false });
check('analysis: venue below 2 blocks 5/5', rowFlags({ ...FULL, visitor_fh_gpm_venue: 1.99 }).allFive, false);
check('analysis: venue exactly 2.0 keeps 5/5', rowFlags({ ...FULL, visitor_fh_gpm_venue: 2.0 }).allFive, true);
check('analysis: legacy null venue gpm blocks 5/5', rowFlags({ ...FULL, host_fh_gpm_venue: null }).allFive, false);

// ===================== index.html: fhWinningHistoryFor =====================
// Winning-selection history for the HT selected-matchup card: rows where either selected
// team appears and the first-half result carried 2+ goals. Bet/manual verdicts are ignored.
const wStart = html.indexOf('function fhWinningHistoryFor');
if (wStart < 0) { console.error('FAIL: fhWinningHistoryFor not found in index.html'); process.exit(1); }
let wDepth = 0, wEnd = wStart;
for (let i = html.indexOf('{', wStart); i < html.length; i++) {
    if (html[i] === '{') wDepth++;
    else if (html[i] === '}') { wDepth--; if (!wDepth) { wEnd = i + 1; break; } }
}
const winFor = new Function('return ' + html.slice(wStart, wEnd))();

const WROWS = [
    { home_team: 'Thun', away_team: 'Basel', actual_fh_home: 2, actual_fh_away: 1 },          // 3 FH — counts
    { home_team: 'basel ', away_team: 'Servette', actual_fh_home: 1, actual_fh_away: 1 },     // 2 FH — boundary counts
    { home_team: 'Thun', away_team: 'Luzern', actual_fh_home: 1, actual_fh_away: 0 },         // 1 FH — no
    { home_team: 'Thun', away_team: 'Aarau', actual_fh_home: null, actual_fh_away: null },    // unsettled — no
    { home_team: 'Sion', away_team: 'Xamax', actual_fh_home: 0, actual_fh_away: 2, result_bet: 'LOSS' }, // 2 FH — counts despite bet LOSS
];
check('history: host side 2+ FH', winFor(WROWS, 'Thun', 'Nobody').length, 1);
check('history: visitor side 2+ FH', winFor(WROWS, 'Nobody2', 'Thun').length, 1);
check('history: case/trim insensitive', winFor(WROWS, 'BASEL', 'x').length, 2);
check('history: both teams selected', winFor(WROWS, 'Thun', 'Basel').length, 2);
check('history: 1 FH goal not counted', winFor(WROWS, 'Luzern', 'x').length, 0);
check('history: unsettled (null HT) not counted', winFor(WROWS, 'Aarau', 'x').length, 0);
check('history: bet verdict ignored (LOSS but 2 FH)', winFor(WROWS, 'Sion', 'x').length, 1);
check('history: null rows', winFor(null, 'Thun', 'Basel').length, 0);
check('history: empty team', winFor(WROWS, '', 'Basel').length, 0);

// ===================== index.html: fhWinningHistoryStatusHtml =====================
// Status line shown on the selection card when the archive check cannot run. The function
// references ensureFhArchiveRows as a free variable, so inject a stub when extracting.
const sStart = html.indexOf('function fhWinningHistoryStatusHtml');
if (sStart < 0) { console.error('FAIL: fhWinningHistoryStatusHtml not found in index.html'); process.exit(1); }
let sDepth = 0, sEnd = sStart;
for (let i = html.indexOf('{', sStart); i < html.length; i++) {
    if (html[i] === '{') sDepth++;
    else if (html[i] === '}') { sDepth--; if (!sDepth) { sEnd = i + 1; break; } }
}
const mkStatus = new Function('ensureFhArchiveRows', 'escFh', 'return ' + html.slice(sStart, sEnd));
const statusFor = (state, hasWins, rows) => mkStatus({ state, rows: rows || [] }, s => String(s))('Magdeburg', 'Hertha BSC', hasWins);
check('status: key-required asks for key with inline setter', /archive requires a key/.test(statusFor('key-required', 0)) && statusFor('key-required', 0).includes('fhCardKeyInput') && statusFor('key-required', 0).includes('Set key'), true);
check('status: error shows load-failure hint + setter', /could not be loaded/.test(statusFor('error', 0)) && statusFor('error', 0).includes('fhCardKeyInput'), true);
check('status: idle stays blank (no key is a valid open setup)', statusFor('idle', 0), '');
check('status: loaded + wins stays blank', statusFor('loaded', 2), '');
check('status: loading stays blank', statusFor('loading', 0), '');
check('status: missing state stays blank', mkStatus({}, s => String(s))('A', 'B', 0), '');
check('status: loaded + empty archive says so', /archive is empty/.test(statusFor('loaded', 0)), true);
check('status: loaded + no HT scores says so', /none with first-half scores/.test(statusFor('loaded', 0, [{ actual_fh_home: null, actual_fh_away: null }])), true);
check('status: loaded + no match names both teams', /involving Magdeburg or Hertha BSC among 1 archived row/.test(statusFor('loaded', 0, [{ actual_fh_home: 1, actual_fh_away: 0 }])), true);

// ===================== index.html: fhWinningHistoryForTeam =====================
// Per-team lookup behind the single-side line highlight on the selection card: rows
// involving THAT team with 2+ FH goals, one game enough.
const tStart = html.indexOf('function fhWinningHistoryForTeam');
if (tStart < 0) { console.error('FAIL: fhWinningHistoryForTeam not found in index.html'); process.exit(1); }
let tDepth = 0, tEnd = tStart;
for (let i = html.indexOf('{', tStart); i < html.length; i++) {
    if (html[i] === '{') tDepth++;
    else if (html[i] === '}') { tDepth--; if (!tDepth) { tEnd = i + 1; break; } }
}
const winTeam = new Function('return ' + html.slice(tStart, tEnd))();

check('per-team: Thun (host in 1 win row)', winTeam(WROWS, 'Thun').length, 1);
check('per-team: Basel (one as away, one as trimmed home)', winTeam(WROWS, 'Basel').length, 2);
check('per-team: 1 FH goal side excluded', winTeam(WROWS, 'Luzern').length, 0);
check('per-team: unsettled side excluded', winTeam(WROWS, 'Aarau').length, 0);
check('per-team: bet verdict ignored', winTeam(WROWS, 'Sion').length, 1);
check('per-team: case/trim insensitive', winTeam(WROWS, ' BASEL ').length, 2);
check('per-team: null rows', winTeam(null, 'Thun').length, 0);
check('per-team: empty team', winTeam(WROWS, '').length, 0);

// ===================== containment matching (the Magdeburg case) =====================
// The archive may store a longer club name ("1. FC Magdeburg") than the FH table shows
// ("Magdeburg") — containment in either direction bridges that when both sides are 5+ chars.
const MAGROW = { home_team: '1. FC Magdeburg', away_team: 'Kaiserslautern', actual_fh_home: 2, actual_fh_away: 1 };
check('containment: pairing lookup bridges 1. FC Magdeburg', winFor([MAGROW], 'Magdeburg', 'Wolfsburg').length, 1);
check('containment: per-team lookup bridges 1. FC Magdeburg', winTeam([MAGROW], 'Magdeburg').length, 1);
check('containment: reverse direction (selected longer)', winTeam([{ home_team: 'Magdeburg', away_team: 'X', actual_fh_home: 2, actual_fh_away: 0 }], '1. FC Magdeburg').length, 1);
check('containment: names under 5 chars stay exact-only', winTeam([{ home_team: 'Roda JC', away_team: 'X', actual_fh_home: 2, actual_fh_away: 0 }], 'Roda').length, 0);
check('containment: unrelated names never match', winTeam([{ home_team: 'Wolfsburg', away_team: 'X', actual_fh_home: 3, actual_fh_away: 0 }], 'Magdeburg').length, 0);

console.log(failures ? `\n${failures} TOTAL FAILURE(S)` : '\nALL TESTS PASSED (index + analysis)');
process.exit(failures ? 1 : 0);
