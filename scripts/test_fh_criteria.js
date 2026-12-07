// Test: fhCriteriaFlags — the five criteria behind the light-green highlight on the
// selected-matchup card (FS-B, HOT-B, AVG, Match, TILT MATCH). Extracts the function
// from index.html and asserts the flag logic incl. boundaries and null handling.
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
const fn = new Function('return ' + html.slice(start, end))();

let failures = 0;
const check = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + ': ' + name + (ok ? '' : ' -> got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want)));
};

const H = { entertaining: true, goalsPerMatch: 1.9 };
const A = { entertaining: true, goalsPerMatch: 1.6 };
const hi = { share: 58 }, ai = { share: 60 };

// 1. All five met -> allFive
let r = fn(H, A, hi, ai, 1.72, 'MATCH', 1.1);
check('all five met', r, { fsBoth: true, hotBoth: true, aboveAvgBoth: true, fhMatch: true, tiltMatch: true, allFive: true });

// 2. Each criterion failing individually -> allFive false, only that flag flips
check('FS-B fails (host 54%)', fn({ ...H, entertaining: true }, A, { share: 54 }, ai, 1.72, 'MATCH', 1.1).fsBoth, false);
check('HOT-B fails (visitor not hot)', fn(H, { ...A, entertaining: false }, hi, ai, 1.72, 'MATCH', 1.1).hotBoth, false);
check('AVG fails (visitor below league avg)', fn(H, { ...A, goalsPerMatch: 1.05 }, hi, ai, 1.72, 'MATCH', 1.1).aboveAvgBoth, false);
check('Match fails (exp 1.49)', fn(H, A, hi, ai, 1.49, 'MATCH', 1.1).fhMatch, false);
check('TILT fails (CLASH)', fn(H, A, hi, ai, 1.72, 'CLASH', 1.1).tiltMatch, false);
check('TILT fails (null verdict)', fn(H, A, hi, ai, 1.72, null, 1.1).tiltMatch, false);

// 3. Boundaries: shares exactly 55, exp exactly 1.50, rates exactly league avg
check('boundary: share 55 + exp 1.50 + avg exactly at baseline', fn({ ...H, goalsPerMatch: 1.1 }, { ...A, goalsPerMatch: 1.1 }, { share: 55 }, { share: 55 }, 1.50, 'MATCH', 1.1).allFive, true);

// 4. Missing data -> false, never throws
check('no insights', fn(H, A, null, null, 1.72, 'MATCH', 1.1).fsBoth, false);
check('no league baseline', fn(H, A, hi, ai, 1.72, 'MATCH', null).aboveAvgBoth, false);
check('null exp', fn(H, A, hi, ai, null, 'MATCH', 1.1).fhMatch, false);
check('null rows', fn(null, null, hi, ai, 1.72, 'MATCH', 1.1).allFive, false);

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL TESTS PASSED');
process.exit(failures ? 1 : 0);
