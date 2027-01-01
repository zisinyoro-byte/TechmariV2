// Syntax-check + functional test: First Half (FH) entertaining teams — pasted standings tables
// Covers: Overall / Home / Away table parsing, split derivation, venue profiles,
//         expected FH goals for upcoming fixtures, CSV sections, file naming.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error('FAIL: script block not found'); process.exit(1); }
const js = m[1];

// 1) Syntax check
try {
  new Function(js);
  console.log('PASS: script block parses (syntax OK)');
} catch (e) {
  console.error('FAIL: syntax error ->', e.message);
  process.exit(1);
}

// 2) User's exact overall sample (tab-separated, as pasted from the site)
const SAMPLE = [
  'First Half table (1-45 min.)',
  'GP\tW\tD\tL\tGF\tGA\tGD\tPts',
  '1\tHeracles Almelo\t14\t10\t3\t1\t23\t6\t+17\t33',
  '2\tFC Volendam\t14\t8\t3\t3\t15\t8\t+7\t27',
  '3\tVVV-Venlo\t14\t8\t1\t5\t17\t13\t+4\t25',
  '4\tNAC Breda\t14\t7\t4\t3\t12\t8\t+4\t25',
  '5\tAlmere City\t14\t5\t8\t1\t9\t5\t+4\t23',
  '6\tFC Den Bosch\t13\t6\t4\t3\t11\t7\t+4\t22',
  '7\tJong Ajax\t14\t5\t5\t4\t12\t12\t0\t20',
  '8\tRoda JC Kerkrade\t14\t4\t6\t4\t7\t8\t-1\t18',
  '9\tJong AZ\t14\t4\t5\t5\t13\t13\t0\t17',
  '10\tFC Emmen\t13\t4\t5\t4\t10\t10\t0\t17',
  '11\tJong PSV\t14\t3\t8\t3\t9\t9\t0\t17',
  '12\tTOP Oss\t14\t5\t2\t7\t9\t12\t-3\t17',
  '13\tJong FC Utrecht\t13\t4\t4\t5\t14\t17\t-3\t16',
  '14\tVitesse\t13\t3\t5\t5\t8\t9\t-1\t14',
  '15\tRKC Waalwijk\t14\t4\t2\t8\t7\t9\t-2\t14',
  '16\tFC Eindhoven\t14\t3\t5\t6\t8\t12\t-4\t14',
  '17\tFC Dordrecht\t14\t3\t4\t7\t10\t20\t-10\t13',
  '18\tMVV Maastricht\t13\t2\t6\t5\t6\t12\t-6\t12',
  '19\tHelmond Sport\t14\t2\t5\t7\t12\t17\t-5\t11',
  '20\tDe Graafschap\t13\t2\t5\t6\t9\t14\t-5\t11'
].join('\n');

// Venue splits for 6 teams — each Home+Away sums exactly to the Overall row above.
const HOME_TABLE = [
  'First Half home table',
  'GP\tW\tD\tL\tGF\tGA\tGD\tPts',
  '1\tHeracles Almelo\t7\t6\t1\t0\t15\t2\t+13\t19',
  '2\tFC Volendam\t7\t5\t2\t0\t9\t3\t+6\t17',
  '3\tVVV-Venlo\t7\t6\t0\t1\t11\t4\t+7\t18',
  '4\tNAC Breda\t7\t5\t2\t0\t8\t2\t+6\t17',
  '5\tAlmere City\t7\t3\t4\t0\t5\t2\t+3\t13',
  '6\tJong FC Utrecht\t6\t3\t2\t1\t7\t8\t-1\t11'
].join('\n');

const AWAY_TABLE = [
  'First Half away table',
  'GP\tW\tD\tL\tGF\tGA\tGD\tPts',
  '1\tHeracles Almelo\t7\t4\t2\t1\t8\t4\t+4\t14',
  '2\tFC Volendam\t7\t3\t1\t3\t6\t5\t+1\t10',
  '3\tVVV-Venlo\t7\t2\t1\t4\t6\t9\t-3\t7',
  '4\tNAC Breda\t7\t2\t2\t3\t4\t6\t-2\t8',
  '5\tAlmere City\t7\t2\t4\t1\t4\t3\t+1\t10',
  '6\tJong FC Utrecht\t7\t1\t2\t4\t7\t9\t-2\t5'
].join('\n');

// Date-bomb guard: "upcoming" fixtures must stay in the future no matter when
// the suite runs (a hardcoded date aged into the past and broke the panel tests).
const ukFromNow = days => {
  const t = new Date();
  t.setDate(t.getDate() + days);
  return `${String(t.getDate()).padStart(2, '0')}/${String(t.getMonth() + 1).padStart(2, '0')}/${t.getFullYear()}`;
};

// 3) Sandbox
const panelEl = { hidden: true };
const els = {
  fhRawInput: { value: '' },
  fhLeagueInput: { value: '' },
  fhTableStatus: { innerText: '', style: {} },
  fhTableContent: { innerHTML: '' },
  fhExportBtn: { style: {} },
  fhFixtureSelect: { value: '', innerHTML: '' },
  fhHomeSelect: { value: '', innerHTML: '' },
  fhAwaySelect: { value: '', innerHTML: '' },
  fhSelectedMatchCard: { innerHTML: '' },
  fhMatchupsPanel: { hidden: true, classList: { add: () => { panelEl.hidden = true; }, remove: () => { panelEl.hidden = false; } } },
  fhMatchupsContent: { innerHTML: '' },
  fhSsUrlInput: { value: '' },
  fhSsFetchBtn: { disabled: false, textContent: 'Fetch FH Tables' },
  swUrlInput: { value: '' }
};
const sandbox = {
  console,
  alert: () => {},
  setTimeout,
  document: {
    getElementById: (id) => els[id] || { style: {}, innerText: '', innerHTML: '', classList: { add() {}, remove() {} } },
    querySelector: () => ({ innerHTML: '', style: {} }),
    createElement: () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, click() {}, style: {} }),
    body: { appendChild() {}, removeChild() {} }
  }
};
sandbox.globalMatches = [];
sandbox.globalFixtures = [];

// Browser-standard DOMParser + Node constants from jsdom (dev-only, installed
// above the repo dir; Node resolves it via the normal upward module walk).
const { JSDOM } = require('jsdom');
const domWindow = new JSDOM('').window;
sandbox.DOMParser = domWindow.DOMParser;
sandbox.Node = domWindow.Node;
sandbox.URL = URL;
sandbox.localStorage = {
  store: {},
  getItem(k) { return Object.prototype.hasOwnProperty.call(this.store, k) ? this.store[k] : null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; }
};
// The archive check now fetches on every card render (open deployments have no local
// key, so there is no gate). Default stub keeps early renders harmless; the Magdeburg
// e2e below swaps in a counting stub and resets the cached load.
sandbox.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });

function extract(name) {
  let start = js.indexOf(`function ${name}(`);
  if (start === -1) throw new Error('function not found: ' + name);
  if (start >= 6 && js.slice(start - 6, start) === 'async ') start -= 6;  // keep async keyword
  let i = js.indexOf('{', start), depth = 0, end = -1;
  for (; i < js.length; i++) {
    if (js[i] === '{') depth++;
    else if (js[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  return js.slice(start, end);
}

const leagStart = js.indexOf('const LEAGUE_NAMES');
const leagEnd = js.indexOf('};', leagStart) + 2;
const aliasStart = js.indexOf('const LEAGUE_TITLE_ALIASES');
const aliasEnd = js.indexOf('};', aliasStart) + 2;

const code = `
${js.slice(leagStart, leagEnd)}
${js.slice(aliasStart, aliasEnd)}
${extract('canonLeagueTitle')}
${extract('csvEscape')}
${extract('parseDateForSort')}
${extract('sortMatchesByDate')}
${extract('todayUK')}
${extract('parseFHTableRow')}
${extract('detectFHLeagueTitle')}
${extract('fhGpm')}
${extract('sumFHSplit')}
${extract('diffFHSplit')}
${extract('detectFHVARIANT')}
${extract('extractLeagueFromFhTitle')}
${extract('parseFHPaste')}
${extract('rankFHTeams')}
${extract('fhVenueGpm')}
${extract('fhVenueHot')}
${extract('processFHTable')}
${extract('renderFHTable')}
${extract('expectedFHGoals')}
${extract('getUpcomingFHMatchups')}
${extract('renderFHMatchups')}
${extract('escFh')}
${extract('fhUpcomingFixtures')}
${extract('refreshFHFixtureDropdowns')}
${extract('onFHFixtureSelect')}
${extract('onFHTeamSelect')}
${extract('findFHFixtureFor')}
${extract('fhVenueTiltVerdict')}
${extract('fhCriteriaFlags')}
${extract('ensureFhArchiveRows')}
${extract('fhArchiveHeaders')}
${extract('fhSetArchiveKey')}
${extract('fhWinningHistoryFor')}
${extract('fhWinningHistoryForTeam')}
${extract('fhWinningHistoryHtml')}
${extract('fhWinningHistoryStatusHtml')}
${extract('renderFHSelectedMatch')}
${extract('clearFHData')}
${extract('buildFHFileSlug')}
${extract('exportFHReportCSV')}
${extract('soccerstatsTableLines')}
${extract('findSectionTable')}
${extract('parseSsDistTable')}
${extract('parseSsRecordTable')}
${extract('computeFHLeagueBaselines')}
${extract('fhInsightFor')}
${extract('fhLeagueFromPageTitle')}
${extract('fhLeagueFromSoccerstatsUrl')}
${extract('buildFhPasteFromHtml')}
${extract('fetchSoccerstatsFH')}
`;
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
vm.runInContext('var fhTableTeams = []; var fhLeague = ""; var fhTableData = { overall: [], home: [], away: [] }; var shTableData = { overall: [], home: [], away: [] }; var fhExtras = { dist: [], lead: [], trail: [], league: "" }; var fhLeagueBaselines = { fh: null, sh: null, htDraw: null }; var fhSplitSource = { overall: "none", home: "none", away: "none" }; var fhFixtureOptions = [];', sandbox);

let failed = 0;
function check(label, cond, detail) {
  console.log(`${cond ? 'PASS' : 'FAIL'}: ${label}${cond ? '' : ' -> ' + (detail || '')}`);
  if (!cond) failed++;
}

// --- Test 0: Clear FH Data button placement (Task 19: next to Process FH Table) ---
{
  const page = new JSDOM(html);
  const doc = page.window.document;
  const clearBtns = [...doc.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Clear FH Data');
  check('exactly one Clear FH Data button', clearBtns.length === 1, 'found ' + clearBtns.length);
  const clearBtn = clearBtns[0];
  const procBtn = [...doc.querySelectorAll('button')].find(b => b.getAttribute('onclick') === 'processFHTable()');
  check('Clear sits immediately next to Process FH Table', !!clearBtn && !!procBtn && clearBtn.previousElementSibling === procBtn);
  const exportBtn = doc.getElementById('fhExportBtn');
  check('Clear removed from the CSV export row', !!exportBtn && !!clearBtn && clearBtn.parentElement !== exportBtn.parentElement);
}

// --- Test 1: row parser ---
check('header row -> HEADER', vm.runInContext(`parseFHTableRow('GP\tW\tD\tL\tGF\tGA\tGD\tPts')`, sandbox) === 'HEADER');
check('title line -> null', vm.runInContext(`parseFHTableRow('First Half table (1-45 min.)')`, sandbox) === null);
const her = JSON.parse(vm.runInContext(`JSON.stringify(parseFHTableRow('1\tHeracles Almelo\t14\t10\t3\t1\t23\t6\t+17\t33'))`, sandbox));
check('Heracles row parsed', her && her.team === 'Heracles Almelo' && her.pos === 1 && her.gp === 14 && her.gf === 23 && her.ga === 6 && her.gd === 17 && her.pts === 33, JSON.stringify(her));
const nopos = JSON.parse(vm.runInContext(`JSON.stringify(parseFHTableRow('Heracles Almelo\t14\t10\t3\t1\t23\t6\t+17\t33'))`, sandbox));
check('row without position column', nopos && nopos.pos === null && nopos.team === 'Heracles Almelo' && nopos.pts === 33, JSON.stringify(nopos));
const minimal = JSON.parse(vm.runInContext(`JSON.stringify(parseFHTableRow('Team X\t2\t1\t1\t0\t3\t1'))`, sandbox));
check('GD/Pts fallback (gd=2, pts=4)', minimal && minimal.gd === 2 && minimal.pts === 4, JSON.stringify(minimal));
check('too-short row -> null', vm.runInContext(`parseFHTableRow('FC Somewhere\t14\t10')`, sandbox) === null);
check('multi-space row parses', (() => {
  const r = JSON.parse(vm.runInContext(`JSON.stringify(parseFHTableRow('2  FC Volendam  14  8  3  3  15  8  +7  27'))`, sandbox));
  return r && r.team === 'FC Volendam' && r.gf === 15 && r.ga === 8;
})());

// --- Test 2: league title detection ---
check('detect: league line found', vm.runInContext(`detectFHLeagueTitle(['Netherlands Eerste Divisie', 'First Half table (1-45 min.)', 'GP\tW\tD\tL\tGF\tGA\tGD\tPts', '1\tTeam A\t2\t1\t1\t0\t3\t1\t+2\t4'])`, sandbox) === 'Netherlands Eerste Divisie');
check('detect: marker/header only -> ""', vm.runInContext(`detectFHLeagueTitle(['First Half table (1-45 min.)', 'GP\tW\tD\tL\tGF\tGA\tGD\tPts', '1\tTeam A\t2\t1\t1\t0\t3\t1\t+2\t4'])`, sandbox) === '');

// --- Test 2b: variant detection ---
check('variant: overall title', vm.runInContext(`detectFHVARIANT('First Half table (1-45 min.)')`, sandbox) === 'overall');
check('variant: home title', vm.runInContext(`detectFHVARIANT('First Half home table')`, sandbox) === 'home');
check('variant: away title', vm.runInContext(`detectFHVARIANT('First Half away table (1-45 min.)')`, sandbox) === 'away');
check('variant: second half -> own segment', vm.runInContext(`detectFHVARIANT('Second Half table (46-90 min.)')`, sandbox) === 'second');
check('variant: second half home', vm.runInContext(`detectFHVARIANT('Second Half table (AT HOME, 46-90 min.)')`, sandbox) === 'secondHome');
check('variant: second half away', vm.runInContext(`detectFHVARIANT('Second Half table (AWAY, 46-90 min.)')`, sandbox) === 'secondAway');
check('variant: data row -> null', vm.runInContext(`detectFHVARIANT('1\tHeracles Almelo\t14\t10\t3\t1\t23\t6\t+17\t33')`, sandbox) === null);
check('league embedded in FH title', vm.runInContext(`extractLeagueFromFhTitle('Eerste Divisie - First Half home table')`, sandbox) === 'Eerste Divisie');
check('no league embedded -> ""', vm.runInContext(`extractLeagueFromFhTitle('First Half table (1-45 min.)')`, sandbox) === '');

// --- Test 2b-bis: venue tilt pairing verdict (host profile vs visitor profile) ---
check('tilt verdict: Home-tilted host + Away-tilted visitor -> MATCH', vm.runInContext(`fhVenueTiltVerdict('Home-tilted', 'Away-tilted').kind`, sandbox) === 'MATCH');
check('tilt verdict: Away-tilted host + Home-tilted visitor -> CLASH', vm.runInContext(`fhVenueTiltVerdict('Away-tilted', 'Home-tilted').kind`, sandbox) === 'CLASH');
check('tilt verdict: Home-tilted + Home-tilted -> MISMATCH', vm.runInContext(`fhVenueTiltVerdict('Home-tilted', 'Home-tilted').kind`, sandbox) === 'MISMATCH');
check('tilt verdict: Away-tilted + Away-tilted -> MISMATCH', vm.runInContext(`fhVenueTiltVerdict('Away-tilted', 'Away-tilted').kind`, sandbox) === 'MISMATCH');
check('tilt verdict: Balanced side -> no verdict', vm.runInContext(`fhVenueTiltVerdict('Home-tilted', 'Balanced') === null && fhVenueTiltVerdict('Balanced', 'Away-tilted') === null`, sandbox) === true);
check('tilt verdict: one-sided profile (Home only) -> no verdict', vm.runInContext(`fhVenueTiltVerdict('Home only', 'Away-tilted') === null`, sandbox) === true);
check('tilt verdict: missing profile -> no verdict', vm.runInContext(`fhVenueTiltVerdict(null, 'Away-tilted') === null && fhVenueTiltVerdict('Home-tilted', undefined) === null`, sandbox) === true);
check('tilt colors: MATCH green / CLASH purple / MISMATCH amber', (() => { const a = vm.runInContext(`fhVenueTiltVerdict('Home-tilted', 'Away-tilted')`, sandbox), b = vm.runInContext(`fhVenueTiltVerdict('Away-tilted', 'Home-tilted')`, sandbox), c = vm.runInContext(`fhVenueTiltVerdict('Home-tilted', 'Home-tilted')`, sandbox); return a.color === '#28a745' && b.color === '#6f42c1' && c.color === '#fd7e14'; })());

// --- Test 2c: parseFHPaste segmentation ---
const segs = JSON.parse(vm.runInContext(`JSON.stringify(parseFHPaste((${JSON.stringify(SAMPLE + '\n\n' + HOME_TABLE + '\n\n' + AWAY_TABLE)}).split('\\n').map(l => l.trim()).filter(l => l.length > 0)))`, sandbox));
check('paste split: 20 overall rows', segs.segs.overall.length === 20, `got ${segs.segs.overall.length}`);
check('paste split: 6 home rows', segs.segs.home.length === 6, `got ${segs.segs.home.length}`);
check('paste split: 6 away rows', segs.segs.away.length === 6, `got ${segs.segs.away.length}`);
const SH_PASTE = SAMPLE + '\n\nSecond Half table (46-90 min.)\nGP\tW\tD\tL\tGF\tGA\tGD\tPts\n1\tPhantom FC\t14\t5\t5\t4\t10\t10\t0\t20';
const segs2 = JSON.parse(vm.runInContext(`JSON.stringify(parseFHPaste((${JSON.stringify(SH_PASTE)}).split('\\n').map(l => l.trim()).filter(l => l.length > 0)))`, sandbox));
check('second-half rows captured in own segment', segs2.segs.overall.length === 20 && segs2.segs.second.length === 1 && segs2.segs.home.length === 0 && segs2.segs.away.length === 0, JSON.stringify({ o: segs2.segs.overall.length, s: segs2.segs.second.length, h: segs2.segs.home.length, a: segs2.segs.away.length }));
const segs3 = JSON.parse(vm.runInContext(`JSON.stringify(parseFHPaste((${JSON.stringify(SAMPLE.split('\n').slice(1).join('\n'))}).split('\\n').map(l => l.trim()).filter(l => l.length > 0)))`, sandbox));
check('title-less paste defaults to overall', segs3.segs.overall.length === 20, `got ${segs3.segs.overall.length}`);

// --- Test 2d: split arithmetic helpers ---
const sums = JSON.parse(vm.runInContext(`JSON.stringify(sumFHSplit(parseFHTableRow('1\tTeam X\t7\t6\t1\t0\t15\t2\t+13\t19'), parseFHTableRow('1\tTeam X\t7\t4\t2\t1\t8\t4\t+4\t14')))`, sandbox));
check('sum split: gp14 gf23 ga6 pts33', sums && sums.gp === 14 && sums.gf === 23 && sums.ga === 6 && sums.pts === 33 && sums.derived === true, JSON.stringify(sums));
const diffs = JSON.parse(vm.runInContext(`JSON.stringify(diffFHSplit(parseFHTableRow('1\tTeam X\t14\t10\t3\t1\t23\t6\t+17\t33'), parseFHTableRow('1\tTeam X\t7\t6\t1\t0\t15\t2\t+13\t19')))`, sandbox));
check('diff split: away gp7 gf8 ga4', diffs && diffs.gp === 7 && diffs.gf === 8 && diffs.ga === 4 && diffs.derived === true, JSON.stringify(diffs));
check('diff split: negative -> null', vm.runInContext(`diffFHSplit(parseFHTableRow('1\tTeam X\t5\t3\t1\t1\t4\t2\t+2\t10'), parseFHTableRow('1\tTeam X\t7\t6\t1\t0\t15\t2\t+13\t19'))`, sandbox) === null);

// --- Test 3: ranking on the user's sample ---
vm.runInContext(`var SAMPLE_TEXT = ${JSON.stringify(SAMPLE)};`, sandbox);
const ranked2 = JSON.parse(vm.runInContext(`JSON.stringify(rankFHTeams(SAMPLE_TEXT.split('\\n').map(l => l.trim()).filter(l => l.length > 0).map(parseFHTableRow).filter(r => r && r !== 'HEADER')))`, sandbox));
check('20 teams parsed from sample', ranked2.length === 20, `got ${ranked2.length}`);
check('top ranked = Jong FC Utrecht (31/13 = 2.38)', ranked2[0].team === 'Jong FC Utrecht' && ranked2[0].goalsPerMatch.toFixed(2) === '2.38', ranked2[0].team + ' ' + ranked2[0].goalsPerMatch);
const herR = ranked2.find(t => t.team === 'Heracles Almelo');
check('Heracles 29/14 = 2.07', herR && herR.goalsPerMatch.toFixed(2) === '2.07', herR && herR.goalsPerMatch);
const entCount = ranked2.filter(t => t.entertaining).length;
check('11 entertaining at >= 1.5', entCount === 11, `got ${entCount}`);
check('TOP Oss boundary 1.5 -> YES', (ranked2.find(t => t.team === 'TOP Oss') || {}).entertaining === true);
check('Almere City 1.00 -> NO', (ranked2.find(t => t.team === 'Almere City') || {}).entertaining === false);
const ranksSorted = ranked2.every((t, i) => i === 0 || ranked2[i - 1].goalsPerMatch >= t.goalsPerMatch);
check('sorted by FH goals/match desc', ranksSorted);

// --- Test 3b: venue profiles via rankFHTeams ---
vm.runInContext(`var FH_HOME_TEST_ROWS = ${JSON.stringify(HOME_TABLE)}.split('\\n').map(l => l.trim()).filter(l => l.length > 0).map(parseFHTableRow).filter(r => r && r !== 'HEADER');`, sandbox);
vm.runInContext(`var FH_AWAY_TEST_ROWS = ${JSON.stringify(AWAY_TABLE)}.split('\\n').map(l => l.trim()).filter(l => l.length > 0).map(parseFHTableRow).filter(r => r && r !== 'HEADER');`, sandbox);
const ranked3 = JSON.parse(vm.runInContext(`JSON.stringify(rankFHTeams(SAMPLE_TEXT.split('\\n').map(l => l.trim()).filter(l => l.length > 0).map(parseFHTableRow).filter(r => r && r !== 'HEADER'), FH_HOME_TEST_ROWS, FH_AWAY_TEST_ROWS))`, sandbox));
check('Heracles home 17/7 = 2.43', (ranked3.find(t => t.team === 'Heracles Almelo') || {}).homeGpm !== undefined && ranked3.find(t => t.team === 'Heracles Almelo').homeGpm.toFixed(2) === '2.43');
const herS = ranked3.find(t => t.team === 'Heracles Almelo');
check('Heracles away 12/7 = 1.71 + Home-tilted', herS.awayGpm.toFixed(2) === '1.71' && herS.profile === 'Home-tilted', herS.profile + ' ' + herS.awayGpm);
check('Volendam splits -> Balanced (diff 0.14)', ranked3.find(t => t.team === 'FC Volendam').profile === 'Balanced');
check('team without split -> profile ""', ranked3.find(t => t.team === 'FC Den Bosch').profile === '');
const awayTilted = JSON.parse(vm.runInContext(`JSON.stringify(rankFHTeams([{ pos: 1, team: 'T', gp: 4, w: 2, d: 1, l: 1, gf: 7, ga: 3, gd: 4, pts: 7 }], [{ pos: 1, team: 'T', gp: 2, w: 2, d: 0, l: 0, gf: 2, ga: 1, gd: 1, pts: 6 }], [{ pos: 1, team: 'T', gp: 2, w: 0, d: 1, l: 1, gf: 5, ga: 2, gd: 3, pts: 1 }]))`, sandbox));
check('away-tilted profile detected', awayTilted[0].profile === 'Away-tilted', awayTilted[0].profile);

// --- Test 4: full process flow with league input ---
els.fhRawInput.value = SAMPLE;
els.fhLeagueInput.value = 'Eerste Divisie';
vm.runInContext('processFHTable()', sandbox);
check('canon: Eerste Divisie -> Netherlands - Eerste Divisie', vm.runInContext(`canonLeagueTitle('Eerste Divisie')`, sandbox) === 'Netherlands - Eerste Divisie');
check('status: 20 teams + canonical league', els.fhTableStatus.innerText.includes('20 teams parsed') && els.fhTableStatus.innerText.includes('Netherlands - Eerste Divisie'), els.fhTableStatus.innerText);
check('status: Overall variant named', els.fhTableStatus.innerText.includes('Overall'), els.fhTableStatus.innerText);
check('table rendered with FH HOT badge', els.fhTableContent.innerHTML.includes('FH HOT') && els.fhTableContent.innerHTML.includes('Jong FC Utrecht'));
check('no split columns when venue data absent', !els.fhTableContent.innerHTML.includes('Venue Profile'));
check('export button shown', els.fhExportBtn.style.display === 'inline-block');
check('matchups panel visible with fixture hint', panelEl.hidden === false && els.fhMatchupsContent.innerHTML.includes('No upcoming fixtures'), els.fhMatchupsContent.innerHTML.slice(0, 80));

// --- Test 5: CSV export (filename + content, overall only) ---
let linkAttrs = null;
sandbox.document.createElement = () => { const o = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, click() {}, style: {} }; linkAttrs = o; return o; };
const todayISO = new Date().toISOString().slice(0, 10);
vm.runInContext('exportFHReportCSV()', sandbox);
check('filename: league slug + date', linkAttrs && linkAttrs.attrs.download === `techmari_fh_entertaining_teams_Netherlands_Eerste_Divisie_${todayISO}.csv`, linkAttrs && linkAttrs.attrs.download);
const csvText = linkAttrs ? decodeURIComponent(linkAttrs.attrs.href) : '';
check('CSV has section title', csvText.includes('SECTION 1: FH ENTERTAINING TEAMS RANKING'));
check('CSV top row values correct', csvText.includes('"1","Jong FC Utrecht","13","14","17","-3","2.38","1.08","1.31","1.23","31%","YES"'), csvText.split('\n').slice(5, 8).join(' / '));
check('CSV 11 YES rows', (csvText.match(/,"YES"/g) || []).length === 11, `got ${(csvText.match(/,"YES"/g) || []).length}`);
check('CSV note line present', csvText.includes('Note: ranking uses only the pasted table totals'));
check('CSV no venue sections when absent', !csvText.includes('FH HOME TABLE') && !csvText.includes('FH AWAY TABLE'));

// --- Test 6: no league info on fresh state -> fallback name ---
vm.runInContext('clearFHData()', sandbox);
els.fhLeagueInput.value = '';
check('clearFHData empties textarea', els.fhRawInput.value === '');
check('clearFHData hides export + panel', els.fhExportBtn.style.display === 'none' && panelEl.hidden === true && els.fhTableContent.innerHTML === '');
els.fhRawInput.value = SAMPLE.split('\n').slice(1).join('\n');  // drop title line too
vm.runInContext('processFHTable()', sandbox);
check('fallback league -> First Half Table', vm.runInContext(`fhLeague`, sandbox) === 'First Half Table', vm.runInContext(`fhLeague`, sandbox));
linkAttrs = null;
vm.runInContext('exportFHReportCSV()', sandbox);
check('fallback filename slug', linkAttrs && linkAttrs.attrs.download === `techmari_fh_entertaining_teams_First_Half_Table_${todayISO}.csv`, linkAttrs && linkAttrs.attrs.download);

// --- Test 7: empty paste -> error status, no export ---
els.fhRawInput.value = '   ';
vm.runInContext('processFHTable()', sandbox);
check('empty paste -> prompt message', els.fhTableStatus.innerText.includes('Please paste a First Half table first'));

// --- Test 8: multi-space separated variant ---
els.fhRawInput.value = SAMPLE.replace(/\t/g, '  ');
els.fhLeagueInput.value = 'Eerste Divisie';
vm.runInContext('processFHTable()', sandbox);
check('multi-space variant -> 20 teams', els.fhTableStatus.innerText.includes('20 teams parsed'), els.fhTableStatus.innerText);

// --- Test 9: Overall + Home + Away combined paste ---
vm.runInContext('clearFHData()', sandbox);
els.fhLeagueInput.value = 'Eerste Divisie';
els.fhRawInput.value = SAMPLE + '\n\n' + HOME_TABLE + '\n\n' + AWAY_TABLE;
vm.runInContext('processFHTable()', sandbox);
check('combined: 20 teams parsed', els.fhTableStatus.innerText.includes('20 teams parsed'), els.fhTableStatus.innerText);
check('combined: variants Overall + Home + Away', els.fhTableStatus.innerText.includes('Overall + Home + Away'), els.fhTableStatus.innerText);
check('combined: nothing derived', !els.fhTableStatus.innerText.includes('derived'), els.fhTableStatus.innerText);
const combHTML = els.fhTableContent.innerHTML;
check('split columns rendered', combHTML.includes('Home FH G/M') && combHTML.includes('Away FH G/M') && combHTML.includes('Venue Profile'));
check('Heracles Home-tilted badge in table', combHTML.includes('Home-tilted'));
check('Heracles 2.43 home / 1.71 away in table', combHTML.includes('<td>2.43</td><td>1.71</td><td>Home-tilted</td>'), combHTML.slice(combHTML.indexOf('Heracles'), combHTML.indexOf('Heracles') + 400));

// --- Test 10: expected FH goals for upcoming fixtures ---
vm.runInContext(`globalFixtures = [
  { date: '01/06/2027', round: 'R29', league: 'Netherlands - Eerste Divisie', homeTeam: 'Heracles Almelo', awayTeam: 'FC Volendam' },
  { date: '15/06/2027', round: 'R30', league: '', homeTeam: 'Almere City', awayTeam: 'VVV-Venlo' },
  { date: '01/06/2027', homeTeam: 'Heracles Almelo', awayTeam: 'Real Madrid' },
  { date: '01/01/2000', homeTeam: 'Heracles Almelo', awayTeam: 'FC Volendam' }
];`, sandbox);
const mus = JSON.parse(vm.runInContext(`JSON.stringify(getUpcomingFHMatchups(globalFixtures, todayUK()))`, sandbox));
check('matchups: 2 found (unknown + past excluded)', mus.length === 2, `got ${mus.length}`);
check('matchups: Heracles v Volendam exp 2.00 HIGH', mus[0].homeTeam === 'Heracles Almelo' && mus[0].exp.toFixed(2) === '2.00' && mus[0].confidence === 'HIGH' && mus[0].hot === true, JSON.stringify(mus[0]));
check('matchups: host 2.43 / visitor 1.57', mus[0].hVenue.toFixed(2) === '2.43' && mus[0].aVenue.toFixed(2) === '1.57', `${mus[0].hVenue} / ${mus[0].aVenue}`);
check('matchups: Almere v VVV exp 1.57 hot (>= 1.5)', mus[1].homeTeam === 'Almere City' && mus[1].exp.toFixed(2) === '1.57' && mus[1].hot === true, JSON.stringify(mus[1]));
vm.runInContext('renderFHMatchups()', sandbox);
check('matchups panel: card + FH MATCH + confidence', els.fhMatchupsContent.innerHTML.includes('2.00 exp. FH goals') && els.fhMatchupsContent.innerHTML.includes('FH MATCH') && els.fhMatchupsContent.innerHTML.includes('confidence HIGH'), els.fhMatchupsContent.innerHTML.slice(0, 200));

// --- Test 10c: confidence scales down with weak expected FH goals ---
// Venue GPMs (GF+GA)/GP: Heracles home 2.43 / away 1.71, Volendam home 1.71 / away 1.57,
// Almere home 1.00 / away 1.00, VVV away 2.14, NAC home 1.43 / away 1.43.
const confFor = (home, away) => JSON.parse(vm.runInContext(`JSON.stringify(expectedFHGoals('${home}','${away}'))`, sandbox));
const origFH = vm.runInContext('fhLeagueBaselines.fh', sandbox);
vm.runInContext('fhLeagueBaselines.fh = 1.31', sandbox);
check('conf: strong pick (2.00 >= 1.5, above pace, full data) keeps HIGH', confFor('Heracles Almelo', 'FC Volendam').confidence === 'HIGH');
vm.runInContext('fhLeagueBaselines.fh = 2.10', sandbox);
const slowPick = confFor('Heracles Almelo', 'FC Volendam');
check('conf: exp below league pace (2.00 < 2.10) -> LOW despite full data', slowPick.exp.toFixed(2) === '2.00' && slowPick.confidence === 'LOW', JSON.stringify(slowPick));
vm.runInContext('fhLeagueBaselines.fh = 1.31', sandbox);
const midPick = confFor('Almere City', 'Heracles Almelo');
check('conf: above pace but below 1.5 line (1.36) caps HIGH -> MEDIUM', midPick.exp.toFixed(2) === '1.36' && midPick.confidence === 'MEDIUM', JSON.stringify(midPick));
vm.runInContext('fhLeagueBaselines.fh = null', sandbox);
const noBase = confFor('Almere City', 'Heracles Almelo');
check('conf: no league baseline -> 1.0 fallback, 1.36 still capped MEDIUM', noBase.exp.toFixed(2) === '1.36' && noBase.confidence === 'MEDIUM', JSON.stringify(noBase));
vm.runInContext(`fhLeagueBaselines.fh = ${origFH === null ? 'null' : origFH}`, sandbox);

// --- Test 10b: fixture + home/away dropdowns + selected-match card ---
check('dropdowns: fixture select lists upcoming only', els.fhFixtureSelect.innerHTML.includes('Heracles Almelo vs FC Volendam') && els.fhFixtureSelect.innerHTML.includes('Almere City vs VVV-Venlo') && !els.fhFixtureSelect.innerHTML.includes('01/01/2000'), els.fhFixtureSelect.innerHTML);
check('dropdowns: team selects have FH + fixture teams', els.fhHomeSelect.innerHTML.includes('<option value="Heracles Almelo">') && els.fhHomeSelect.innerHTML.includes('<option value="Real Madrid">') && els.fhHomeSelect.innerHTML.includes('<option value="FC Den Bosch">'), els.fhHomeSelect.innerHTML.slice(0, 300));
els.fhHomeSelect.value = 'Almere City';
vm.runInContext('refreshFHFixtureDropdowns()', sandbox);
check('dropdowns: selection survives refresh', els.fhHomeSelect.value === 'Almere City', els.fhHomeSelect.value);
els.fhHomeSelect.value = '';
vm.runInContext('refreshFHFixtureDropdowns()', sandbox);
els.fhFixtureSelect.value = '0';
vm.runInContext('onFHFixtureSelect()', sandbox);
check('fixture select: auto-fills home + away', els.fhHomeSelect.value === 'Heracles Almelo' && els.fhAwaySelect.value === 'FC Volendam', els.fhHomeSelect.value + ' / ' + els.fhAwaySelect.value);
let card = els.fhSelectedMatchCard.innerHTML;
check('card: 2.00 exp + HIGH + FH MATCH + fixture context', card.includes('<strong style="color:#e83e8c;">2.00</strong>') && card.includes('>HIGH<') && card.includes('FH MATCH') && card.includes('01/06/2027') && card.includes('R29'), card.slice(0, 400));
check('card: host Home table rate 2.43, visitor Away table 1.57', card.includes('2.43 FH goals/match (Home table, 7 GP)') && card.includes('1.57 FH goals/match (Away table, 7 GP)'), card.slice(card.indexOf('Host'), card.indexOf('Host') + 300));
check('card: FH HOT badges on both teams', (card.match(/FH HOT<\/span>/g) || []).length === 2, (card.match(/FH HOT<\/span>/g) || []).length);
check('card: 2+ VENUE chip unticked (host 2.43 but visitor away 1.57)', card.includes('2+ VENUE') && !card.includes('2+ VENUE \u2713'), card.slice(card.indexOf('Criteria'), card.indexOf('Criteria') + 260));
els.fhFixtureSelect.value = '';
els.fhHomeSelect.value = 'Heracles Almelo';
els.fhAwaySelect.value = 'FC Den Bosch';
vm.runInContext('onFHTeamSelect()', sandbox);
card = els.fhSelectedMatchCard.innerHTML;
check('card: custom pairing Heracles v Den Bosch 1.91 MEDIUM', card.includes('1.91') && card.includes('>MEDIUM<') && card.includes('(custom pairing)') && card.includes('1.38 FH goals/match (Overall fallback, 13 GP)'), card.slice(0, 500));
els.fhHomeSelect.value = 'Heracles Almelo';
els.fhAwaySelect.value = 'VVV-Venlo';
vm.runInContext('onFHTeamSelect()', sandbox);
card = els.fhSelectedMatchCard.innerHTML;
check('card: 2+ VENUE chip ticks at 2.43 / 2.14', card.includes('2+ VENUE \u2713'), card.slice(card.indexOf('Criteria'), card.indexOf('Criteria') + 260));
els.fhHomeSelect.value = 'Heracles Almelo';
els.fhAwaySelect.value = 'Real Madrid';
vm.runInContext('onFHTeamSelect()', sandbox);
check('card: team outside FH tables -> hint', els.fhSelectedMatchCard.innerHTML.includes('Real Madrid is not in the FH table(s)'), els.fhSelectedMatchCard.innerHTML);
els.fhHomeSelect.value = '';
els.fhAwaySelect.value = '';
vm.runInContext('onFHTeamSelect()', sandbox);
check('card: empty selection -> cleared', els.fhSelectedMatchCard.innerHTML === '');

// --- Test 11: combined CSV export ---
linkAttrs = null;
vm.runInContext('exportFHReportCSV()', sandbox);
const csv2 = linkAttrs ? decodeURIComponent(linkAttrs.attrs.href) : '';
check('CSV combined: Section 2 home table', csv2.includes('SECTION 2: FH HOME TABLE (PASTED)'), csv2.split('\n').filter(l => l.startsWith('SECTION')).join(' | '));
check('CSV combined: Section 3 away table', csv2.includes('SECTION 3: FH AWAY TABLE (PASTED)'));
check('CSV combined: Section 4 matchups', csv2.includes('SECTION 4: UPCOMING FIXTURES - EXPECTED FIRST-HALF GOALS'));
check('CSV combined: venue columns in header', csv2.includes('Home GP,Home FH Goals/Match,Away GP,Away FH Goals/Match,Venue Profile'));
check('CSV combined: Heracles row with venue data', csv2.includes('"Heracles Almelo","14","23","6","+17","2.07","1.64","0.43","2.36","21%","YES","7","2.43","7","1.71","Home-tilted"'), csv2.split('\n').find(l => l.includes('Heracles')));
check('CSV combined: matchup row values', csv2.includes('"2.43","1.57","2.00","HIGH","FH goals candidate'), csv2.split('\n').find(l => l.includes('HIGH')));
check('CSV combined: split source line', csv2.includes('Split source - Overall: pasted | Home: pasted | Away: pasted'));
check('CSV combined: home table raw row', csv2.includes('"Heracles Almelo","7","6","1","0","15","2","+13","19","2.43"'));

// --- Test 12: Overall + Home only -> away derived ---
vm.runInContext('clearFHData()', sandbox);
els.fhLeagueInput.value = 'Eerste Divisie';
els.fhRawInput.value = SAMPLE + '\n\n' + HOME_TABLE;
vm.runInContext('processFHTable()', sandbox);
check('derived: away derived noted', els.fhTableStatus.innerText.includes('away derived'), els.fhTableStatus.innerText);
const derHTML = els.fhTableContent.innerHTML;
check('derived: Volendam away 11/7 = 1.57 shown', derHTML.includes('<td>1.71</td><td>1.57</td>'), derHTML.slice(derHTML.indexOf('Volendam'), derHTML.indexOf('Volendam') + 300));
check('derived: Volendam Balanced (0.14 gap)', (derHTML.match(/Balanced/g) || []).length >= 1);
linkAttrs = null;
vm.runInContext('exportFHReportCSV()', sandbox);
const csv3 = linkAttrs ? decodeURIComponent(linkAttrs.attrs.href) : '';
check('derived CSV: home pasted section, no away section', csv3.includes('SECTION 2: FH HOME TABLE (PASTED)') && !csv3.includes('FH AWAY TABLE (PASTED)'), csv3.split('\n').filter(l => l.startsWith('SECTION')).join(' | '));
check('derived CSV: split source away derived', csv3.includes('Split source - Overall: pasted | Home: pasted | Away: derived'));

// --- Test 13: Home + Away only -> overall derived ---
vm.runInContext('clearFHData()', sandbox);
els.fhLeagueInput.value = '';
els.fhRawInput.value = HOME_TABLE + '\n\n' + AWAY_TABLE;
vm.runInContext('processFHTable()', sandbox);
check('sum: overall derived noted', els.fhTableStatus.innerText.includes('overall derived'), els.fhTableStatus.innerText);
check('sum: 6 teams parsed (no skip msg)', els.fhTableStatus.innerText.includes('6 teams parsed') && !els.fhTableStatus.innerText.includes('skipped'), els.fhTableStatus.innerText);
const herSum = JSON.parse(vm.runInContext(`JSON.stringify(fhTableTeams.find(t => t.team === 'Heracles Almelo'))`, sandbox));
check('sum: Heracles overall gp14 gf23 ga6 = 2.07', herSum.gp === 14 && herSum.gf === 23 && herSum.ga === 6 && herSum.goalsPerMatch.toFixed(2) === '2.07' && herSum.entertaining === true, JSON.stringify(herSum));
check('sum: league kept as fallback -> First Half Table', vm.runInContext(`fhLeague`, sandbox) === 'First Half Table', vm.runInContext(`fhLeague`, sandbox));

// --- Test 14: home table pasted alone -> teams skipped with hint ---
vm.runInContext('clearFHData()', sandbox);
els.fhRawInput.value = HOME_TABLE;
vm.runInContext('processFHTable()', sandbox);
check('home alone: 0 teams + skipped hint', els.fhTableStatus.innerText.includes('0 teams parsed') && els.fhTableStatus.innerText.includes('need Overall or Home+Away'), els.fhTableStatus.innerText);
check('home alone: export hidden', els.fhExportBtn.style.display === 'none' && panelEl.hidden === true);

// --- Test 15: merge keeps previous variants ---
vm.runInContext('clearFHData()', sandbox);
els.fhLeagueInput.value = 'Eerste Divisie';
els.fhRawInput.value = SAMPLE;
vm.runInContext('processFHTable()', sandbox);
els.fhRawInput.value = HOME_TABLE;
vm.runInContext('processFHTable()', sandbox);
check('merge: second paste adds Home, keeps Overall', els.fhTableStatus.innerText.includes('Home') && els.fhTableStatus.innerText.includes('away derived'), els.fhTableStatus.innerText);
check('merge: still 20 teams', els.fhTableStatus.innerText.includes('20 teams parsed'), els.fhTableStatus.innerText);

// --- Test 16: SoccerSTATS.com auto-fetch (HTML -> paste format -> pipeline) ---
function htmlTable(rows, opts) {
  const { header = true, linkedTeam = true } = opts || {};
  const trs = [];
  if (header) trs.push('<tr><th></th><th></th><th>GP</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr>');
  rows.forEach(r => {
    const cells = r.split('\t');
    const teamCell = linkedTeam ? `<td><a href="/team/123">${cells[1]}</a></td>` : `<td>${cells[1]}</td>`;
    trs.push(`<tr><td>${cells[0]}</td>${teamCell}${cells.slice(2).map(c => `<td>${c}</td>`).join('')}</tr>`);
  });
  return `<table><tbody>${trs.join('')}</tbody></table>`;
}
const SIX = ['Heracles Almelo', 'FC Volendam', 'VVV-Venlo', 'NAC Breda', 'Almere City', 'Jong FC Utrecht'];
const overallSix = SAMPLE.split('\n').filter(l => l.includes('\t') && !/^GP/.test(l) && SIX.includes(l.split('\t')[1]));
const homeRowsHtml = HOME_TABLE.split('\n').filter(l => l.includes('\t') && !/^GP/.test(l));
const awayRowsHtml = AWAY_TABLE.split('\n').filter(l => l.includes('\t') && !/^GP/.test(l));
const SS_URL = 'https://www.soccerstats.com/en-gb/leagues/netherlands/eerste-divisie/ned2/halftime';
// Same-page half-time extras: scored/conceded-at-HT percentages + HT lead/trail records.
const distRow = (t, vals) => `<tr><td>${t}</td>${vals.map(v => `<td>${v}</td>`).join('')}</tr>`;
const recRow = t => `<tr><td>${t[0]}</td><td>${t[1]}</td><td>${t[2]}</td><td>${t[3]}</td><td>${t[4]}</td><td>${t[5]}</td><td>${t[6]}</td><td>${t[7]}</td><td>${t[8]}</td></tr>`;
const DIST_TABLE = `<h2>Scored / conceded at half-time</h2>
<table><tbody>
<tr><th></th><th colspan="7">Goals scored at half-time</th><th colspan="5">Goals conceded at half-time</th></tr>
<tr><th></th><th>4+</th><th>3</th><th>2</th><th>1</th><th>0</th><th>Avg.</th><th>League avg.</th><th>0</th><th>1</th><th>2</th><th>3</th><th>4+</th></tr>
${distRow('Heracles Almelo', ['7%', '14%', '29%', '36%', '14%', '1.21', '0.94', '29%', '36%', '21%', '7%', '7%'])}
${distRow('FC Volendam', ['0%', '7%', '21%', '43%', '29%', '1.07', '0.94', '36%', '29%', '21%', '7%', '7%'])}
${distRow('VVV-Venlo', ['7%', '7%', '21%', '36%', '29%', '1.14', '0.94', '29%', '21%', '21%', '14%', '14%'])}
${distRow('NAC Breda', ['0%', '7%', '14%', '36%', '43%', '0.86', '0.94', '43%', '29%', '14%', '7%', '7%'])}
${distRow('Almere City', ['0%', '0%', '14%', '36%', '50%', '0.64', '0.94', '50%', '29%', '14%', '7%', '0%'])}
${distRow('Jong FC Utrecht', ['7%', '21%', '21%', '29%', '22%', '1.29', '0.94', '22%', '29%', '21%', '14%', '14%'])}
</tbody></table>`;
const LEAD_TABLE = `<h2>Record when leading at half-time</h2>
<table><tbody>
<tr><th></th><th>Matches</th><th>Perc.</th><th>W</th><th>D</th><th>L</th><th>Goals</th><th>Pts</th><th>PPG</th></tr>
${recRow(['Heracles Almelo', '9', '64%', '8', '1', '0', '14-3', '25', '2.78'])}
${recRow(['FC Volendam', '5', '36%', '4', '1', '0', '7-2', '13', '2.60'])}
${recRow(['VVV-Venlo', '6', '43%', '5', '1', '0', '9-3', '16', '2.67'])}
${recRow(['NAC Breda', '4', '29%', '4', '0', '0', '6-1', '12', '3.00'])}
${recRow(['Almere City', '2', '14%', '2', '0', '0', '3-0', '6', '3.00'])}
${recRow(['Jong FC Utrecht', '4', '31%', '2', '1', '1', '5-4', '7', '1.75'])}
</tbody></table>`;
const TRAIL_TABLE = `<h2>Record when trailing at half-time</h2>
<table><tbody>
<tr><th></th><th>Matches</th><th>Perc.</th><th>W</th><th>D</th><th>L</th><th>Goals</th><th>Pts</th><th>PPG</th></tr>
${recRow(['Heracles Almelo', '3', '21%', '0', '1', '2', '3-6', '1', '0.33'])}
${recRow(['FC Volendam', '5', '36%', '1', '1', '3', '4-8', '4', '0.80'])}
${recRow(['VVV-Venlo', '4', '29%', '1', '1', '2', '4-6', '4', '1.00'])}
${recRow(['NAC Breda', '3', '21%', '1', '1', '1', '3-3', '4', '1.33'])}
${recRow(['Almere City', '2', '14%', '0', '1', '1', '1-2', '1', '0.50'])}
${recRow(['Jong FC Utrecht', '3', '23%', '1', '0', '2', '3-4', '3', '1.00'])}
</tbody></table>`;
const SS_HTML = `<!DOCTYPE html><html><head><title>Netherlands - Eerste Divisie - First Half / Second Half stats - SoccerSTATS.com</title></head><body>
<h1>Netherlands - Eerste Divisie</h1>
<div class="advert">${htmlTable(['1\tAdvertisement slot\tx'], { header: false, linkedTeam: false })}</div>
<h2>First Half table (1-45 min.)</h2>
${htmlTable(overallSix)}
<h2>Second Half table (46-90 min.)</h2>
${htmlTable(['1\tHeracles Almelo\t14\t6\t4\t4\t8\t8\t0\t22', '2\tFC Volendam\t14\t5\t4\t5\t12\t14\t-2\t19'])}
<h2>First Half table (AT HOME, 1-45 min.)</h2>
${htmlTable(homeRowsHtml)}
<h2>First Half table (AWAY, 1-45 min.)</h2>
${htmlTable(awayRowsHtml)}
${DIST_TABLE}
${LEAD_TABLE}
${TRAIL_TABLE}
</body></html>`;

(async () => {
  vm.runInContext('clearFHData()', sandbox);
  els.fhLeagueInput.value = '';
  check('ss: league from page title', vm.runInContext(`fhLeagueFromPageTitle('Netherlands - Eerste Divisie - First Half / Second Half stats - SoccerSTATS.com')`, sandbox) === 'Netherlands - Eerste Divisie');
  check('ss: league from URL slugs', vm.runInContext(`fhLeagueFromSoccerstatsUrl('https://www.soccerstats.com/en-gb/leagues/netherlands/eerste-divisie/ned2/halftime')`, sandbox) === 'Netherlands - Eerste Divisie');
  const built = JSON.parse(vm.runInContext(`JSON.stringify(buildFhPasteFromHtml(${JSON.stringify(SS_HTML)}, ${JSON.stringify(SS_URL)}))`, sandbox));
  check('ss: extraction ok with canonical league', built.ok === true && built.league === 'Netherlands - Eerste Divisie', JSON.stringify(built).slice(0, 160));
  check('ss: found 3 FH tables + 1 SH imported', built.found.overall === 1 && built.found.home === 1 && built.found.away === 1 && built.found.second === 1 && built.found.secondHome === 0 && built.found.secondAway === 0, JSON.stringify(built.found));
  const builtSegs = JSON.parse(vm.runInContext(`JSON.stringify(parseFHPaste((${JSON.stringify(built.text)}).split('\\n').map(l => l.trim()).filter(l => l.length > 0)))`, sandbox));
  check('ss: generated paste -> 6/6/6 rows + 2 second-half rows', builtSegs.segs.overall.length === 6 && builtSegs.segs.home.length === 6 && builtSegs.segs.away.length === 6 && builtSegs.segs.second.length === 2, JSON.stringify({ o: builtSegs.segs.overall.length, h: builtSegs.segs.home.length, a: builtSegs.segs.away.length, s: builtSegs.segs.second.length }));
  check('ss: generated paste includes 2H title line', built.text.includes('Second Half table (46-90 min.)'));
  check('ss: extras captured (6 dist / 6 lead / 6 trail)', built.extras.dist.length === 6 && built.extras.lead.length === 6 && built.extras.trail.length === 6, JSON.stringify({ d: built.extras.dist.length, l: built.extras.lead.length, t: built.extras.trail.length }));
  const herDist = built.extras.dist.find(r => r.team === 'Heracles Almelo');
  check('ss: dist row pct-mode (s0 14, s2 29, s4 7, c0 29, sAvg 1.21)', herDist && herDist.pct === true && herDist.s0 === 14 && herDist.s2 === 29 && herDist.s4 === 7 && herDist.c0 === 29 && herDist.sAvg === 1.21, JSON.stringify(herDist));
  const herLead = built.extras.lead.find(r => r.team === 'Heracles Almelo');
  check('ss: lead row parsed (9 / 64% / 8-1-0 / 14-3 / 2.78)', herLead && herLead.matches === 9 && herLead.perc === 64 && herLead.w === 8 && herLead.d === 1 && herLead.l === 0 && herLead.gf === 14 && herLead.ga === 3 && Math.abs(herLead.ppg - 2.78) < 1e-9, JSON.stringify(herLead));
  const blocked = JSON.parse(vm.runInContext(`JSON.stringify(buildFhPasteFromHtml('<html><head><title>Attention Required! | Cloudflare</title></head><body><div>Sorry, you have been blocked</div></body></html>', ''))`, sandbox));
  check('ss: blocked page -> clear error', blocked.ok === false && blocked.error.includes('No First/Second Half tables found'), blocked.error);
  check('ss: empty html -> error', JSON.parse(vm.runInContext(`JSON.stringify(buildFhPasteFromHtml('', ''))`, sandbox)).ok === false);

  // Full fetch flow via mocked fetch()
  vm.runInContext('clearFHData()', sandbox);
  els.fhLeagueInput.value = '';
  els.fhSsUrlInput.value = 'www.soccerstats.com/en-gb/leagues/netherlands/eerste-divisie/ned2/halftime';  // no protocol -> auto-prefixed
  let fetchCalls = [];
  sandbox.fetch = async (u) => { fetchCalls.push(u); return { ok: true, status: 200, headers: { get: () => 'direct' }, text: async () => SS_HTML, json: async () => ({}) }; };
  await vm.runInContext('fetchSoccerstatsFH()', sandbox);
  check('ss fetch: proxy called with encoded URL', fetchCalls.length === 1 && fetchCalls[0].startsWith('/api/soccerstats.js?url=') && fetchCalls[0].includes('soccerstats.com%2Fen-gb'), fetchCalls[0]);
  check('ss fetch: textarea filled with all 3 titles + 2H title', els.fhRawInput.value.includes('First Half table (1-45 min.)') && els.fhRawInput.value.includes('First Half table (AT HOME, 1-45 min.)') && els.fhRawInput.value.includes('First Half table (AWAY, 1-45 min.)') && els.fhRawInput.value.includes('Second Half table (46-90 min.)'));
  check('ss fetch: league input auto-filled', els.fhLeagueInput.value === 'Netherlands - Eerste Divisie', els.fhLeagueInput.value);
  check('ss fetch: status prefix + parse summary', els.fhTableStatus.innerText.startsWith('Fetched from SoccerSTATS.com (via direct): Overall + Home + Away + 2H Overall table(s) \u00b7 6 HT scored/conceded rows \u00b7 6 HT lead records \u00b7 6 HT trail records.') && els.fhTableStatus.innerText.includes('6 teams parsed') && els.fhTableStatus.innerText.includes('Netherlands - Eerste Divisie'), els.fhTableStatus.innerText);
  check('ss fetch: 6 teams ranked', vm.runInContext('fhTableTeams.length', sandbox) === 6);
  const ssHer = JSON.parse(vm.runInContext(`JSON.stringify(fhTableTeams.find(t => t.team === 'Heracles Almelo'))`, sandbox));
  check('ss fetch: Heracles 2.43 home / 1.71 away / Home-tilted', ssHer && ssHer.homeGpm.toFixed(2) === '2.43' && ssHer.awayGpm.toFixed(2) === '1.71' && ssHer.profile === 'Home-tilted', JSON.stringify(ssHer).slice(0, 160));
  check('ss fetch: URL saved to localStorage', sandbox.localStorage.getItem('techmari_fh_ss_url') === SS_URL, sandbox.localStorage.getItem('techmari_fh_ss_url'));
  check('ss fetch: button re-enabled', els.fhSsFetchBtn.disabled === false && els.fhSsFetchBtn.textContent === 'Fetch FH Tables');

  // --- Same-page insight state after the fetch (2H tables + HT records + baselines) ---
  check('ss fetch: 2H overall stored (2 rows)', vm.runInContext('shTableData.overall.length', sandbox) === 2);
  check('ss fetch: extras league tagged', vm.runInContext('fhExtras.league', sandbox) === 'Netherlands - Eerste Divisie');
  const base = JSON.parse(vm.runInContext(`JSON.stringify(fhLeagueBaselines)`, sandbox));
  check('ss fetch: league baselines (1.77 FH / 1.50 2H / 27.7% HT draws)', Math.abs(base.fh - 147 / 83) < 1e-9 && Math.abs(base.sh - 1.5) < 1e-9 && Math.abs(base.htDraw - 23 / 83 * 100) < 1e-9, JSON.stringify(base));
  const ins = JSON.parse(vm.runInContext(`JSON.stringify(fhInsightFor('Heracles Almelo', 'overall'))`, sandbox));
  check('insight: Heracles 2H 1.14 + FH share 64.4%', Math.abs(ins.shOverall - 16 / 14) < 1e-9 && Math.abs(ins.share - 29 / 45 * 100) < 1e-9, JSON.stringify(ins));
  check('insight: HT draw 21% / 0-scr 14% / 2+ 50% / CS 29% / lead 64% / trail 21%', Math.abs(ins.drawPct - 3 / 14 * 100) < 1e-9 && ins.s0Pct === 14 && ins.s2PlusPct === 50 && ins.c0Pct === 29 && ins.leadPct === 64 && ins.trailPct === 21, JSON.stringify(ins));
  check('render: FH Insight table + baseline line + Fast starter tag', els.fhTableContent.innerHTML.includes('FH Insight') && els.fhTableContent.innerHTML.includes('League baseline: first half <strong>1.77</strong>') && els.fhTableContent.innerHTML.includes('second half <strong>1.50</strong>') && els.fhTableContent.innerHTML.includes('Fast starter'), els.fhTableContent.innerHTML.slice(0, 120));
  vm.runInContext(`globalFixtures = [{ date: '${ukFromNow(7)}', round: 'R16', league: 'Netherlands - Eerste Divisie', homeTeam: 'Heracles Almelo', awayTeam: 'FC Volendam' }]`, sandbox);
  vm.runInContext('renderFHMatchups()', sandbox);
  check('matchups: league FH avg shown in card line', els.fhMatchupsContent.innerHTML.includes('league FH avg 1.77'), els.fhMatchupsContent.innerHTML.slice(0, 300));
  els.fhHomeSelect.value = 'Heracles Almelo';
  els.fhAwaySelect.value = 'FC Volendam';
  vm.runInContext('renderFHSelectedMatch()', sandbox);
  check('card: host extras + fast starter, visitor 46% share (no tag at boundary)', els.fhSelectedMatchCard.innerHTML.includes('Host extras:') && els.fhSelectedMatchCard.innerHTML.includes('Host fast starter') && els.fhSelectedMatchCard.innerHTML.includes('1H 46% of goals (2H 1.86 G/M)') && !els.fhSelectedMatchCard.innerHTML.includes('Visitor second-half team'), els.fhSelectedMatchCard.innerHTML.slice(0, 400));
  // Count-mode scored/conceded distribution -> converted with the team's GP.
  vm.runInContext(`fhExtras.dist = [{ team: 'NAC Breda', pct: false, s4: 0, s3: 1, s2: 2, s1: 4, s0: 7, c0: 4, c1: 3, c2: 4, c3: 2, c4: 1, sAvg: 1.0, cAvg: null }]`, sandbox);
  const nac = JSON.parse(vm.runInContext(`JSON.stringify(fhInsightFor('NAC Breda', 'overall'))`, sandbox));
  check('insight: count-mode dist converted with GP (50 / 21.4 / 28.6)', Math.abs(nac.s0Pct - 50) < 1e-9 && Math.abs(nac.s2PlusPct - 3 / 14 * 100) < 1e-9 && Math.abs(nac.c0Pct - 4 / 14 * 100) < 1e-9, JSON.stringify(nac));
  // League-mismatch guard: processing another league drops fetched extras + 2H rows; HT draw angle verdict.
  const TINY = [
    'First Half table (1-45 min.)',
    'GP\tW\tD\tL\tGF\tGA\tGD\tPts',
    '1\tDraw Dragons\t10\t2\t4\t4\t8\t8\t0\t10',
    '2\tTie Tigers\t10\t2\t4\t4\t6\t6\t0\t10'
  ].join('\n');
  els.fhRawInput.value = TINY;
  els.fhLeagueInput.value = 'Scotland - League 2';
  vm.runInContext('processFHTable()', sandbox);
  check('guard: fetched extras + 2H dropped on league change', vm.runInContext('fhExtras.dist.length === 0 && fhExtras.lead.length === 0 && fhExtras.trail.length === 0 && fhExtras.league === "" && shTableData.overall.length === 0', sandbox) === true, JSON.stringify(vm.runInContext('({ extras: fhExtras, sh: shTableData.overall.length })', sandbox)));
  els.fhHomeSelect.value = 'Draw Dragons';
  els.fhAwaySelect.value = 'Tie Tigers';
  vm.runInContext('renderFHSelectedMatch()', sandbox);
  check('card: HT draw angle verdict (both 40% HT draws)', els.fhSelectedMatchCard.innerHTML.includes('HT draw angle') && els.fhSelectedMatchCard.innerHTML.includes('HT draws 40%'), els.fhSelectedMatchCard.innerHTML.slice(0, 400));

  // Proxy hard failure -> clear error, textarea untouched
  els.fhRawInput.value = 'SENTINEL';
  sandbox.fetch = async () => ({ ok: false, status: 502, headers: { get: () => '' }, text: async () => '{}', json: async () => ({ error: 'soccerstats_unreachable', detail: ' Both fetch paths failed.' }) });
  await vm.runInContext('fetchSoccerstatsFH()', sandbox);
  check('ss fetch: HTTP 502 -> failure message', els.fhTableStatus.innerText.includes('Fetch failed (HTTP 502).') && els.fhTableStatus.innerText.includes('Both fetch paths failed.'), els.fhTableStatus.innerText);
  check('ss fetch: textarea untouched on failure', els.fhRawInput.value === 'SENTINEL');
  check('ss fetch: status red on failure', els.fhTableStatus.style.color === '#dc3545');

  // Proxy returns a block page (no tables) -> parse-level error with paste hint
  sandbox.fetch = async () => ({ ok: true, status: 200, headers: { get: () => 'direct' }, text: async () => '<html><head><title>Attention Required! | Cloudflare</title></head><body><h1>Sorry, you have been blocked</h1></body></html>', json: async () => ({}) });
  await vm.runInContext('fetchSoccerstatsFH()', sandbox);
  check('ss fetch: blocked page -> hint to paste manually', els.fhTableStatus.innerText.includes('SoccerSTATS fetch: No First/Second Half tables found') && els.fhTableStatus.innerText.includes('paste the tables manually'), els.fhTableStatus.innerText);

  // Non-soccerstats URL rejected without any network call
  fetchCalls = [];
  els.fhSsUrlInput.value = 'https://example.com/halftime';
  sandbox.fetch = async (u) => { fetchCalls.push(u); return { ok: true, status: 200, headers: { get: () => '' }, text: async () => SS_HTML, json: async () => ({}) }; };
  await vm.runInContext('fetchSoccerstatsFH()', sandbox);
  check('ss fetch: foreign domain rejected, no fetch', fetchCalls.length === 0 && els.fhTableStatus.innerText.includes('Only soccerstats.com URLs are supported.'), els.fhTableStatus.innerText);

  // Clear FH Data also wipes both URL fields + their saved localStorage URLs + same-page insight state
  els.fhRawInput.value = 'SENTINEL2';
  els.fhSsUrlInput.value = SS_URL;
  els.swUrlInput.value = 'https://www.soccerway.com/scotland/league-two/results/';
  sandbox.localStorage.setItem('techmari_fh_ss_url', SS_URL);
  sandbox.localStorage.setItem('techmari_sw_url', 'https://www.soccerway.com/scotland/league-two/results/');
  vm.runInContext(`fhExtras = { dist: [{ team: 'X', pct: true, s4: 0, s3: 0, s2: 0, s1: 0, s0: 100, c0: 0, c1: 0, c2: 0, c3: 0, c4: 0, sAvg: null, cAvg: null }], lead: [{ team: 'X', matches: 1, perc: 50, w: 1, d: 0, l: 0, gf: 1, ga: 0, pts: 3, ppg: 3 }], trail: [], league: 'Netherlands - Eerste Divisie' }`, sandbox);
  vm.runInContext('shTableData = { overall: [{ pos: 1, team: "X", gp: 2, w: 1, d: 1, l: 0, gf: 2, ga: 1, gd: 1, pts: 4 }], home: [], away: [] }; fhLeagueBaselines = { fh: 1.5, sh: 1.2, htDraw: 25 }', sandbox);
  vm.runInContext('clearFHData()', sandbox);
  check('clear: SoccerSTATS URL field emptied', els.fhSsUrlInput.value === '', els.fhSsUrlInput.value);
  check('clear: Soccerway URL field emptied', els.swUrlInput.value === '', els.swUrlInput.value);
  check('clear: saved SoccerSTATS URL removed', sandbox.localStorage.getItem('techmari_fh_ss_url') === null, sandbox.localStorage.getItem('techmari_fh_ss_url'));
  check('clear: saved Soccerway URL removed', sandbox.localStorage.getItem('techmari_sw_url') === null, sandbox.localStorage.getItem('techmari_sw_url'));
  check('clear: confirmation mentions URL fields', els.fhTableStatus.innerText.includes('URL fields reset'), els.fhTableStatus.innerText);
  check('clear: paste box emptied too', els.fhRawInput.value === '');
  check('clear: same-page extras wiped', vm.runInContext('fhExtras.dist.length === 0 && fhExtras.lead.length === 0 && fhExtras.trail.length === 0 && fhExtras.league === ""', sandbox) === true);
  check('clear: 2H tables wiped', vm.runInContext('shTableData.overall.length', sandbox) === 0);
  check('clear: baselines reset', vm.runInContext('fhLeagueBaselines.fh === null && fhLeagueBaselines.sh === null && fhLeagueBaselines.htDraw === null', sandbox) === true);

  // =====================================================================
  // Task 18 regression: SoccerSTATS en-gb redesign (Ecuador - Liga Pro).
  // The page's 'First / Second Half tables' summary heading used to be
  // mis-read as a Second Half table title, claimed the First Half overall
  // table, and pushed every later claim one table down — the app then showed
  // SECOND HALF data as FH (Libertad #1, Manta un-HOT). Fixture mirrors the
  // live page (2026-11-09): interleaved FH/SH sections, summary heading with
  // Total/Home/Away quick links, new dist layout (team mid-row, '-' zeros,
  // counts), lead/trail 'N out of M' matches, merged Total+Home trail table.
  // =====================================================================
  const EC_FIXTURE = fs.readFileSync(path.join(__dirname, 'fixtures', 'ecuador_halftime_2026.html'), 'utf8');
  const EC_URL = 'https://www.soccerstats.com/en-gb/leagues/ecuador/liga-pro/ecuador/halftime';

  check('ec: variant rejects dual-half summary heading', vm.runInContext(`detectFHVARIANT('First / Second Half tables')`, sandbox) === null);
  check('ec: variant still classifies real titles', vm.runInContext(`detectFHVARIANT('First Half table (1-45 min.)') === 'overall' && detectFHVARIANT('Second Half table (AT HOME, 46-90 min.)') === 'secondHome' && detectFHVARIANT('First Half table (AWAY, 1-45 min.)') === 'away'`, sandbox) === true);

  const ecBuilt = JSON.parse(vm.runInContext(`JSON.stringify(buildFhPasteFromHtml(${JSON.stringify(EC_FIXTURE)}, ${JSON.stringify(EC_URL)}))`, sandbox));
  check('ec: extraction ok, league from title/url', ecBuilt.ok === true && ecBuilt.league === 'Ecuador - Liga Pro', JSON.stringify(ecBuilt).slice(0, 200));
  check('ec: all six variants found exactly once', ecBuilt.found.overall === 1 && ecBuilt.found.home === 1 && ecBuilt.found.away === 1 && ecBuilt.found.second === 1 && ecBuilt.found.secondHome === 1 && ecBuilt.found.secondAway === 1, JSON.stringify(ecBuilt.found));
  const ecSegs = JSON.parse(vm.runInContext(`JSON.stringify(parseFHPaste((${JSON.stringify(ecBuilt.text)}).split('\\n').map(l => l.trim()).filter(l => l.length > 0)))`, sandbox)).segs;
  // The critical assertion: FH overall must be the REAL First Half table (Macara 6 GP, GF 5, GA 1)...
  check('ec: overall = real 1H table (Macara first, 16 rows)', ecSegs.overall.length === 16 && ecSegs.overall[0].team === 'Macara' && ecSegs.overall[0].gp === 6 && ecSegs.overall[0].gf === 5 && ecSegs.overall[0].ga === 1, JSON.stringify(ecSegs.overall[0]));
  // ...NOT the Second Half table (whose first row is Delfin).
  check('ec: overall row 1 is NOT a 2H row (Delfin 2H leader absent from 1H top)', ecSegs.overall[0].team !== 'Delfin', ecSegs.overall[0].team);
  check('ec: second = real 2H table (Delfin first, 16 rows)', ecSegs.second.length === 16 && ecSegs.second[0].team === 'Delfin', JSON.stringify(ecSegs.second[0]));
  check('ec: home = FH AT HOME (Libertad first)', ecSegs.home.length === 16 && ecSegs.home[0].team === 'Libertad', ecSegs.home[0] && ecSegs.home[0].team);
  check('ec: away = FH AWAY (Macara first)', ecSegs.away.length === 16 && ecSegs.away[0].team === 'Macara', ecSegs.away[0] && ecSegs.away[0].team);
  check('ec: 2H home/away = SH AT HOME/AWAY (Delfin / Emelec first)', ecSegs.secondHome[0].team === 'Delfin' && ecSegs.secondAway[0].team === 'Emelec', JSON.stringify([ecSegs.secondHome[0].team, ecSegs.secondAway[0].team]));
  check('ec: summary heading line not injected as 2H data', !ecSegs.second.some(r => r.team === 'Macara' && r.gp === 6 && r.gf === 5 && r.ga === 1), '1H rows leaked into 2H segment');

  // New dist layout parsed: 16 rows from the Total block (Home/Away blocks ignored).
  check('ec: dist 16 rows from new mid-row-team layout', ecBuilt.extras.dist.length === 16, String(ecBuilt.extras.dist.length));
  const ecMantaDist = ecBuilt.extras.dist.find(r => r.team === 'Manta');
  check('ec: Manta dist counts + avgs (s0 1 / s2 2 / sAvg 1.2 / cAvg 0.8, pct=false)', ecMantaDist && ecMantaDist.pct === false && ecMantaDist.s0 === 1 && ecMantaDist.s2 === 2 && ecMantaDist.s1 === 2 && ecMantaDist.sAvg === 1.2 && ecMantaDist.cAvg === 0.8 && ecMantaDist.c0 === 2 && ecMantaDist.c2 === 1, JSON.stringify(ecMantaDist));
  const ecLibDist = ecBuilt.extras.dist.find(r => r.team === 'Libertad');
  check('ec: Libertad dist dashes read as zero (s1 3 / s0 3 / c0 4 / cAvg 0.33)', ecLibDist && ecLibDist.s1 === 3 && ecLibDist.s0 === 3 && ecLibDist.s4 === 0 && ecLibDist.c0 === 4 && ecLibDist.cAvg === 0.33, JSON.stringify(ecLibDist));
  // Lead/trail with '4 out of 6' Matches cells; 0-out-of-N rows kept.
  check('ec: lead 16 rows', ecBuilt.extras.lead.length === 16, String(ecBuilt.extras.lead.length));
  const ecMacLead = ecBuilt.extras.lead.find(r => r.team === 'Macara');
  check('ec: Macara lead "4 out of 6" (matches 4 / 67% / 8-2 / PPG 3)', ecMacLead && ecMacLead.matches === 4 && ecMacLead.perc === 67 && ecMacLead.w === 4 && ecMacLead.gf === 8 && ecMacLead.ga === 2 && Math.abs(ecMacLead.ppg - 3) < 1e-9, JSON.stringify(ecMacLead));
  const ecDelfinLead = ecBuilt.extras.lead.find(r => r.team === 'Delfin');
  check('ec: Delfin never-led row kept (0 out of 5)', ecDelfinLead && ecDelfinLead.matches === 0 && ecDelfinLead.perc === 0, JSON.stringify(ecDelfinLead));
  check('ec: trail 16 rows (merged Total+Home table deduped)', ecBuilt.extras.trail.length === 16, String(ecBuilt.extras.trail.length));
  const ecAucasTrail = ecBuilt.extras.trail.find(r => r.team === 'Aucas');
  check('ec: Aucas trail Total block wins (matches 3 / 50% / 2-6)', ecAucasTrail && ecAucasTrail.matches === 3 && ecAucasTrail.perc === 50 && ecAucasTrail.gf === 2 && ecAucasTrail.ga === 6, JSON.stringify(ecAucasTrail));

  // End-to-end ranking with the corrected data: FH goals/match order.
  vm.runInContext('clearFHData()', sandbox);
  els.fhRawInput.value = ecBuilt.text;
  els.fhLeagueInput.value = ecBuilt.league;
  vm.runInContext(`fhExtras = { dist: ecExtras.dist, lead: ecExtras.lead, trail: ecExtras.trail, league: 'Ecuador - Liga Pro' }`.replace(/ecExtras/g, JSON.stringify(ecBuilt.extras).replace(/'/g, "\\'")), sandbox);
  vm.runInContext('processFHTable()', sandbox);
  const ecOrder = JSON.parse(vm.runInContext('JSON.stringify(fhTableTeams.map(t => t.team))', sandbox));
  check('ec: 16 teams ranked', ecOrder.length === 16, String(ecOrder.length));
  check('ec: Delfin #1 by FH goals/match (2.60), Manta #2 (2.00), Mushuc Runa #3, Aucas #4', ecOrder[0] === 'Delfin' && ecOrder[1] === 'Manta' && ecOrder[2] === 'Mushuc Runa' && ecOrder[3] === 'Aucas', JSON.stringify(ecOrder));
  check('ec: Libertad near bottom (0.83), NOT #1', ecOrder.indexOf('Libertad') === 13, 'Libertad at ' + ecOrder.indexOf('Libertad'));
  const ecDelfin = JSON.parse(vm.runInContext(`JSON.stringify(fhTableTeams.find(t => t.team === 'Delfin'))`, sandbox));
  check('ec: Delfin 13 goals in 5 -> 2.60 FH G/M, entertaining', Math.abs(ecDelfin.goalsPerMatch - 13 / 5) < 1e-9 && ecDelfin.entertaining === true && ecDelfin.gp === 5 && ecDelfin.gf === 5 && ecDelfin.ga === 8, JSON.stringify(ecDelfin));
  const ecManta = JSON.parse(vm.runInContext(`JSON.stringify(fhTableTeams.find(t => t.team === 'Manta'))`, sandbox));
  check('ec: Manta HOT again (2.00 FH G/M over 1.5 threshold)', Math.abs(ecManta.goalsPerMatch - 2) < 1e-9 && ecManta.entertaining === true, JSON.stringify(ecManta));
  const ecLibertad = JSON.parse(vm.runInContext(`JSON.stringify(fhTableTeams.find(t => t.team === 'Libertad'))`, sandbox));
  check('ec: Libertad 0.83 FH G/M, not entertaining (2H data no longer shown as 1H)', Math.abs(ecLibertad.goalsPerMatch - 5 / 6) < 1e-9 && ecLibertad.entertaining === false, JSON.stringify(ecLibertad));
  check('ec: exactly 4 entertaining teams (Delfin/Manta/Mushuc Runa/Aucas)', vm.runInContext('fhTableTeams.filter(t => t.entertaining).length', sandbox) === 4 && els.fhTableContent.innerHTML.split('FH HOT').length - 1 === 4, String(vm.runInContext('fhTableTeams.filter(t => t.entertaining).length', sandbox)));
  check('ec: status 16 teams + all six variants listed', els.fhTableStatus.innerText.includes('16 teams parsed') && els.fhTableStatus.innerText.includes('Overall + Home + Away + 2H Overall + 2H Home + 2H Away') && els.fhTableStatus.innerText.includes('Ecuador - Liga Pro'), els.fhTableStatus.innerText);
  check('ec: venue splits (Manta home 1.33 / away 3.00)', Math.abs(ecManta.homeGpm - 4 / 3) < 1e-9 && Math.abs(ecManta.awayGpm - 3) < 1e-9, JSON.stringify({ h: ecManta.homeGpm, a: ecManta.awayGpm }));

  // Insight + baselines with the restored extras.
  const ecIns = JSON.parse(vm.runInContext(`JSON.stringify(fhInsightFor('Manta', 'overall'))`, sandbox));
  check('ec: Manta insight (draw 40% / 0-scr 20% / 2+ 40% / CS 40% / 2H 1.40 / share 58.8%)', Math.abs(ecIns.drawPct - 40) < 1e-9 && Math.abs(ecIns.s0Pct - 20) < 1e-9 && Math.abs(ecIns.s2PlusPct - 40) < 1e-9 && Math.abs(ecIns.c0Pct - 40) < 1e-9 && Math.abs(ecIns.shOverall - 7 / 5) < 1e-9 && Math.abs(ecIns.share - 20 / 34 * 100) < 1e-9, JSON.stringify(ecIns));
  check('ec: Manta HT lead 40% / trail 20%', ecIns.leadPct === 40 && ecIns.trailPct === 20, JSON.stringify({ l: ecIns.leadPct, t: ecIns.trailPct }));
  const ecBase = JSON.parse(vm.runInContext(`JSON.stringify(fhLeagueBaselines)`, sandbox));
  check('ec: baselines (FH 116/90, 2H 130/90, HT draws 42/90)', Math.abs(ecBase.fh - 116 / 90) < 1e-9 && Math.abs(ecBase.sh - 130 / 90) < 1e-9 && Math.abs(ecBase.htDraw - 42 / 90 * 100) < 1e-9, JSON.stringify(ecBase));
  check('ec: render shows FH Insight + baseline + Fast starter tag', els.fhTableContent.innerHTML.includes('FH Insight') && els.fhTableContent.innerHTML.includes('League baseline: first half <strong>1.29</strong>') && els.fhTableContent.innerHTML.includes('second half <strong>1.44</strong>') && els.fhTableContent.innerHTML.includes('Fast starter'), els.fhTableContent.innerHTML.slice(0, 160));

  // Fetch flow: authoritative reset — junk from a previous league must not survive.
  vm.runInContext(`fhTableData = { overall: [{ pos: 1, team: 'Fake United', gp: 9, w: 5, d: 2, l: 2, gf: 9, ga: 9, gd: 0, pts: 17 }], home: [{ pos: 1, team: 'Fake United', gp: 5, w: 3, d: 1, l: 1, gf: 6, ga: 3, gd: 3, pts: 10 }], away: [], second: [], secondHome: [], secondAway: [] };
    fhExtras = { dist: [{ team: 'Fake United', pct: true, s4: 0, s3: 0, s2: 0, s1: 0, s0: 100, c0: 0, c1: 0, c2: 0, c3: 0, c4: 0, sAvg: null, cAvg: null }], lead: [], trail: [], league: 'Fake League' };
    shTableData = { overall: [{ pos: 1, team: 'Fake United', gp: 9, w: 5, d: 2, l: 2, gf: 9, ga: 9, gd: 0, pts: 17 }], home: [], away: [] };`, sandbox);
  els.fhSsUrlInput.value = EC_URL;
  let ecFetchCalls = [];
  sandbox.fetch = async (u) => { ecFetchCalls.push(u); return { ok: true, status: 200, headers: { get: () => 'direct' }, text: async () => EC_FIXTURE, json: async () => ({}) }; };
  await vm.runInContext('fetchSoccerstatsFH()', sandbox);
  check('ec fetch: proxy called with URL + cache buster', ecFetchCalls.length === 1 && ecFetchCalls[0].startsWith('/api/soccerstats.js?url=' + encodeURIComponent(EC_URL) + '&_=') && ecFetchCalls[0].includes('ecuador%2Fliga-pro'), ecFetchCalls[0]);
  check('ec fetch: Fake United wiped by authoritative reset', vm.runInContext('fhTableTeams.length === 16 && !fhTableTeams.some(t => t.team === "Fake United")', sandbox) === true, JSON.stringify(vm.runInContext('fhTableTeams.map(t => t.team)', sandbox)));
  check('ec fetch: #1 is Delfin with correct FH data', JSON.parse(vm.runInContext('JSON.stringify(fhTableTeams[0])', sandbox)).team === 'Delfin', vm.runInContext('fhTableTeams[0].team', sandbox));
  check('ec fetch: stale Fake League extras replaced', vm.runInContext('fhExtras.league === "Ecuador - Liga Pro" && fhExtras.dist.length === 16 && fhExtras.lead.length === 16 && fhExtras.trail.length === 16', sandbox) === true, vm.runInContext('fhExtras.league + " " + fhExtras.dist.length', sandbox));
  check('ec fetch: status prefix lists six tables + extras', els.fhTableStatus.innerText.startsWith('Fetched from SoccerSTATS.com (via direct): Overall + Home + Away + 2H Overall + 2H Home + 2H Away table(s) \u00b7 16 HT scored/conceded rows \u00b7 16 HT lead records \u00b7 16 HT trail records.'), els.fhTableStatus.innerText.slice(0, 220));
  check('ec fetch: URL saved to localStorage', sandbox.localStorage.getItem('techmari_fh_ss_url') === EC_URL, sandbox.localStorage.getItem('techmari_fh_ss_url'));

  vm.runInContext('clearFHData()', sandbox);
  els.fhLeagueInput.value = '';

  // --- Test: winning-history end-to-end with Magdeburg (user-reported blind spot) ---
  // Row 12 mirrors /api/fh-archive EXACTLY as the DB returns it (fh_matchups.* + the
  // fh_snapshots JOIN columns): the user's real "Arminia Bielefeld vs Magdeburg" row with
  // a 0 - 2 half-time result. Also covers the "1. FC Magdeburg" containment variant,
  // one-game-enough, single-side line highlighting, and a zero on the home HT side.
  const MAG_ARCHIVE = [
    { id: 12, snapshot_id: 4, league: 'Germany - 2. Bundesliga', match_date: '06/12/2026', match_date_iso: '2026-12-06', round: 'R14',
      home_team: 'Arminia Bielefeld', away_team: 'Magdeburg', exp_fh_goals: 1.43, confidence: 'LOW',
      host_fast_starter: false, visitor_fast_starter: false, host_above_avg: false, visitor_above_avg: true,
      bet_line: 'Over 0.5 FH goals', bet_market: '1H Over 0.5', odds: 1.72, result_bet: 'WIN',
      actual_fh_home: 0, actual_fh_away: 2, actual_ft_home: 1, actual_ft_away: 3,
      result_over05: 'WIN', result_fh_btts: 'LOSS', result_manual: null, settled_at: '2026-12-07T09:00:00Z', notes: null,
      source_url: 'https://example.com/fh', source_type: 'paste', source_date: '2026-12-05', parser_version: 1, saved_at: '2026-12-05T18:00:00Z' },
    { id: 1, home_team: '1. FC Magdeburg', away_team: 'Kaiserslautern', actual_fh_home: 2, actual_fh_away: 1, match_date: '29/11/2026', league: 'Germany - 2. Bundesliga' },
    { id: 2, home_team: 'Wolfsburg', away_team: 'Magdeburg', actual_fh_home: 1, actual_fh_away: 0 },
    { id: 3, home_team: 'Magdeburg', away_team: 'Hertha BSC', actual_fh_home: null, actual_fh_away: null }
  ];
  let magFetches = 0;
  sandbox.fetch = async () => { magFetches++; return { ok: true, status: 200, json: async () => ({ ok: true, count: MAG_ARCHIVE.length, rows: MAG_ARCHIVE }) }; };
  vm.runInContext('ensureFhArchiveRows._p = null; ensureFhArchiveRows.rows = null; ensureFhArchiveRows.state = "idle";', sandbox);
  sandbox.localStorage.setItem('fhArchiveKey', 'test-key');
  els.fhRawInput.value = [
    'First Half table (1-45 min.)',
    'GP\tW\tD\tL\tGF\tGA\tGD\tPts',
    '1\tWolfsburg\t12\t7\t4\t1\t14\t7\t+7\t25',
    '3\tHertha BSC\t12\t5\t7\t0\t12\t4\t+8\t22',
    '4\tMagdeburg\t12\t6\t4\t2\t13\t8\t+5\t22',
    '12\tArminia Bielefeld\t12\t3\t4\t5\t8\t11\t-3\t13',
    '',
    'First Half table (AT HOME, 1-45 min.)',
    'GP\tW\tD\tL\tGF\tGA\tGD\tPts',
    '2\tMagdeburg\t6\t4\t1\t1\t6\t4\t+2\t13',
    '7\tHertha BSC\t5\t2\t3\t0\t6\t1\t+5\t9',
    '10\tArminia Bielefeld\t6\t2\t2\t2\t7\t6\t+1\t8',
    '',
    'First Half table (AWAY, 1-45 min.)',
    'GP\tW\tD\tL\tGF\tGA\tGD\tPts',
    '4\tMagdeburg\t6\t2\t3\t1\t7\t4\t+3\t9',
    '1\tHertha BSC\t7\t3\t4\t0\t6\t3\t+3\t13',
    '15\tArminia Bielefeld\t6\t1\t2\t3\t1\t5\t-4\t5'
  ].join('\n');
  els.fhLeagueInput.value = '2. Bundesliga';
  vm.runInContext('processFHTable()', sandbox);
  // Venue-based HOT (fixture context). Arminia Bielefeld is the discriminator the old
  // overall-only logic got wrong: overall 1.58 (>= 1.5) but Away-table 1.00 — as a
  // VISITOR it must lose the tag; as a HOST (Home 2.17) it keeps it.
  const vHot = (team, venue) => vm.runInContext(`JSON.stringify(fhVenueHot(fhTableTeams.find(t => t.team === '${team}'), '${venue}'))`, sandbox) === 'true';
  check('venue hot: Magdeburg hot at home (1.67) and away (1.83)', vHot('Magdeburg', 'home') && vHot('Magdeburg', 'away'));
  check('venue hot: Arminia hot at HOME (2.17) despite lowly overall rank', vHot('Arminia Bielefeld', 'home'));
  check('venue hot: Arminia NOT hot AWAY (1.00) even though overall 1.58 is hot', !vHot('Arminia Bielefeld', 'away'));
  check('venue hot: Hertha cold at both venues (1.40 / 1.29)', !vHot('Hertha BSC', 'home') && !vHot('Hertha BSC', 'away'));
  check('venue hot: Wolfsburg missing splits -> overall 1.75 fallback, hot either way', vHot('Wolfsburg', 'home') && vHot('Wolfsburg', 'away'));
  const critHotBoth = (h, a) => JSON.parse(vm.runInContext(`JSON.stringify(fhCriteriaFlags(fhTableTeams.find(t => t.team === '${h}'), fhTableTeams.find(t => t.team === '${a}'), null, null, null, null, null))`, sandbox)).hotBoth;
  check('HOT-B: Arminia v Hertha false (visitor cold away)', critHotBoth('Arminia Bielefeld', 'Hertha BSC') === false);
  check('HOT-B: Wolfsburg v Magdeburg true (host fallback 1.75 + visitor away 1.83)', critHotBoth('Wolfsburg', 'Magdeburg') === true);
  // Green gate (user rule, Jan 2027): light-green card needs all five PLUS both sides at
  // 2.0+ FH goals/match for the fixture venue. Synthetic rows isolate the gate cleanly.
  const greenPass = JSON.parse(vm.runInContext('JSON.stringify(fhCriteriaFlags(' + JSON.stringify({ goalsPerMatch: 2.2, homeGpm: 2.3, awayGpm: 1.0 }) + ', ' + JSON.stringify({ goalsPerMatch: 2.1, homeGpm: 1.0, awayGpm: 2.2 }) + ', { share: 60 }, { share: 60 }, 2.0, \'MATCH\', 1.2))', sandbox));
  check('green gate: five pass + both venue 2+ -> green', greenPass.allFive === true && greenPass.venueBoth === true && greenPass.green === true, JSON.stringify(greenPass));
  const greenBlock = JSON.parse(vm.runInContext('JSON.stringify(fhCriteriaFlags(' + JSON.stringify({ goalsPerMatch: 2.2, homeGpm: 1.9, awayGpm: 1.0 }) + ', ' + JSON.stringify({ goalsPerMatch: 2.1, homeGpm: 1.0, awayGpm: 2.2 }) + ', { share: 60 }, { share: 60 }, 2.0, \'MATCH\', 1.2))', sandbox));
  check('green gate: host venue 1.9 blocks green though 5/5 met', greenBlock.allFive === true && greenBlock.venueBoth === false && greenBlock.green === false, JSON.stringify(greenBlock));
  els.fhHomeSelect.value = 'Magdeburg';
  els.fhAwaySelect.value = 'Hertha BSC';
  vm.runInContext('renderFHSelectedMatch()', sandbox);
  await new Promise(r => setTimeout(r, 10));  // let the archive fetch microtask re-render
  card = els.fhSelectedMatchCard.innerHTML;
  check('magdeburg: card renders with expected FH goals', card.includes('expected FH goals'), card.slice(0, 160));
  check('magdeburg: API-shaped 0:2 row found (exact name match)', card.includes('Arminia Bielefeld vs Magdeburg') && card.includes('HT 0:2 (2 FH goals)'), card.slice(Math.max(card.indexOf('WINNING HISTORY'), 0), Math.max(card.indexOf('WINNING HISTORY'), 0) + 340));
  check('magdeburg: containment bridges 1. FC Magdeburg too', card.includes('1. FC Magdeburg vs Kaiserslautern') && card.includes('HT 2:1 (3 FH goals)'), card.slice(Math.max(card.indexOf('WINNING HISTORY'), 0), Math.max(card.indexOf('WINNING HISTORY'), 0) + 340));
  check('magdeburg: single-side -> badge on host line counts 2 games', (card.match(/2\+ FH HIST/g) || []).length === 1 && card.includes('2 archived games with 2+ first-half goals'), (card.match(/2\+ FH HIST/g) || []).length);
  check('magdeburg: 1-FH-goal row and unsettled row excluded (strip lists exactly 2 games)', (card.match(/&mdash; HT /g) || []).length === 2, (card.match(/&mdash; HT /g) || []).length);
  check('magdeburg: no full-card amber when only one side has history', !card.includes('#fff8e1'), card.slice(0, 120));
  check('magdeburg: no status line when history was found', !card.includes('Winning-history check'), card.slice(-160));
  check('magdeburg: 2+ VENUE chip unticked (1.67 / 1.29)', card.includes('2+ VENUE') && !card.includes('2+ VENUE \u2713'));
  check('magdeburg: no green card below the 2+ venue gate', !card.includes('#e6f4ea'), card.slice(0, 120));
  // Visitor-side: selecting Arminia Bielefeld (the row's HOME team, 0 goals for them)
  // must highlight Arminia's line from that same row.
  els.fhHomeSelect.value = 'Arminia Bielefeld';
  els.fhAwaySelect.value = 'Hertha BSC';
  vm.runInContext('renderFHSelectedMatch()', sandbox);
  card = els.fhSelectedMatchCard.innerHTML;
  check('arminia: same row highlights Arminia line (home side with 0 goals)', (card.match(/2\+ FH HIST/g) || []).length === 1 && card.includes('1 archived game with 2+ first-half goals') && card.includes('HT 0:2 (2 FH goals)'), card.slice(Math.max(card.indexOf('WINNING HISTORY'), 0), Math.max(card.indexOf('WINNING HISTORY'), 0) + 340));
  check('arminia: venue HOT on card — host badge only (home 2.17 hot; visitor Hertha away 1.29 cold)', (card.match(/FH HOT<\/span>/g) || []).length === 1, (card.match(/FH HOT<\/span>/g) || []).length);
  // The case the old overall logic got wrong: Arminia as VISITOR (Away 1.00, overall 1.58)
  // plus Hertha as host (Home 1.40) — zero FH HOT badges now, one under the old rule.
  els.fhHomeSelect.value = 'Hertha BSC';
  els.fhAwaySelect.value = 'Arminia Bielefeld';
  vm.runInContext('renderFHSelectedMatch()', sandbox);
  card = els.fhSelectedMatchCard.innerHTML;
  check('hertha v arminia: zero FH HOT badges (venue rates 1.40 / 1.00)', (card.match(/FH HOT<\/span>/g) || []).length === 0, (card.match(/FH HOT<\/span>/g) || []).length);
  // Open deployment (the user's actual setup): NO key stored at all — the fetch must
  // still run and the highlight must appear without any key set.
  sandbox.localStorage.removeItem('fhArchiveKey');
  vm.runInContext('ensureFhArchiveRows._p = null; ensureFhArchiveRows.rows = null; ensureFhArchiveRows.state = "idle";', sandbox);
  els.fhHomeSelect.value = 'Magdeburg';
  els.fhAwaySelect.value = 'Hertha BSC';
  vm.runInContext('renderFHSelectedMatch()', sandbox);
  await new Promise(r => setTimeout(r, 10));
  card = els.fhSelectedMatchCard.innerHTML;
  check('magdeburg: archive fetch runs with no stored key (open deployment)', magFetches >= 2, magFetches);
  check('magdeburg: highlight appears without any key set', card.includes('WINNING HISTORY') && !card.includes('archive requires a key'), card.slice(-200));
  // Inline setter: stores the key and resets the cached load so the archive refetches.
  const fetchesBeforeSet = magFetches;
  vm.runInContext('fhSetArchiveKey("k-from-card")', sandbox);
  check('fhSetArchiveKey: stores the key', sandbox.localStorage.getItem('fhArchiveKey') === 'k-from-card', sandbox.localStorage.getItem('fhArchiveKey'));
  await new Promise(r => setTimeout(r, 10));
  check('fhSetArchiveKey: resets cache -> archive refetched with key', magFetches > fetchesBeforeSet, magFetches + ' vs ' + fetchesBeforeSet);
  sandbox.localStorage.removeItem('fhArchiveKey');
})().then(() => {
  console.log(failed === 0 ? '\nALL TESTS PASS' : `\n${failed} TEST(S) FAILED`);
  process.exit(failed === 0 ? 0 : 1);
}).catch(e => {
  console.error('FAIL: async exception ->', e && (e.stack || e.message));
  process.exit(1);
});
