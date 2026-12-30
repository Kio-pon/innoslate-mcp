// Rounds of testing: a team tests, fixes and tests again, and each round keeps its results.
// Innoslate calls one a test cycle and keeps it among the baselines, as a copy of the tests of one suite. Making one empties the live plan, so graph.js falls back on the newest round.
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, short, nameOf, day, statusText, andList, wordBtn, select, field } = window.Kit;

const RESULTS = [['Passed', 'good'], ['Failed', 'bad'], ['Blocked', 'warn'], ['In Progress', 'part'], ['Not Run', 'none']];
const SAY = { 'In Progress': 'In progress', 'Not Run': 'Not run' }, say = s => SAY[s] ?? s, ran = s => !!s && s !== 'Not Run', TESTS = ['tests', 'validation'];
/* How many of each result: [status, colour, number], without the ones nobody has. */
const tally = all => [...RESULTS, ...[...new Set(all)].filter(s => !RESULTS.some(r => r[0] === s)).map(s => [s, 'part'])].map(([s, tone]) => [s, tone, all.filter(x => x === s).length]).filter(p => p[2]);
const strip = parts => el('div', { className: 'strip', attrs: { 'aria-hidden': 'true' } }, ...parts.map(([s, tone, n]) => { const x = el('span', { className: 'fill-' + tone, title: `${say(s)}: ${n}` }); x.style.flexGrow = n; return x; }));
const sayTally = parts => parts.map(([s, , n]) => `${fmtNum(n)} ${say(s).toLowerCase()}`).join(', ');

/* ---------- reading them ---------- */
const isRound = b => { try { return JSON.parse(b.description).isTestSuite === true; } catch { return false; } };
/* list: { id, name, label, date, by, suite, tests: [{ id, number, name, kind, status, actual }] }, oldest first. label: the name, with its day when the suite has another round of that name. tests is null when Innoslate did not show them.
   closed: the list could not be read. done: it was read, or could not be. sure: that happened once since the dashboard was opened, so an empty live plan can be told from a team that never tested. */
const st = { home: null, key: null, soon: null, list: [], closed: false, done: false, sure: false }, earlier = new Map(), kept = home => 'project-rounds:' + home;
/* The newest result of each test in these rounds. */
const newest = list => new Map(list.flatMap(r => (r.tests ?? []).filter(t => ran(t.status)).map(t => [t.id, { status: t.status, actual: t.actual, round: r.label }])));
function fill() { earlier.clear(); for (const [id, r] of newest(st.list)) earlier.set(id, r); }
function open(app) {
  if (st.home === app.model.home) return;
  Object.assign(st, { home: app.model.home, key: null, soon: null, list: [], closed: false, done: false, sure: false });
  try { st.list = JSON.parse(sessionStorage.getItem(kept(st.home))) ?? []; } catch { /* private window */ }   // a round never changes, so what was read once is right
  fill();
}
function testsOf(items, schema) {
  const g = window.Graph.build(items, schema);
  return TESTS.flatMap(kind => g.leaves(g.lists[kind]).map(e => ({ id: e.id, number: e.number, name: nameOf(e), kind, status: g.status(e), actual: connector.plain(String(g.attr(e, 'Actual Result') ?? '')).trim() })));
}
async function fetched({ items, schema }) {
  const here = new Set(items.map(e => String(e.id))), had = new Map(st.list.filter(r => r.tests).map(r => [r.id, r.tests]));
  /* A copied project also brings the rounds of the old one. Those name items that are not here. */
  const list = (await connector.baselines()).filter(b => isRound(b) && [b.key, ...(b.entityIds ?? [])].some(id => here.has(String(id)))).sort((a, b) => a.created - b.created || a.id - b.id);
  const nameIn = b => b.name?.trim() || 'Unnamed round', twice = b => list.some(x => x !== b && x.key === b.key && nameIn(x) === nameIn(b));
  return Promise.all(list.map(async b => ({ id: b.id, name: nameIn(b), label: nameIn(b) + (twice(b) ? ` (${day(b.created)})` : ''), date: b.created, by: b.createdBy, suite: String(b.key), tests: had.get(b.id) ?? await connector.snapshot(b.id).then(l => testsOf(l, schema), () => null) })));
}
/* Nobody can say yet whether one of these tests was ever run. */
const unsure = (g, tests = TESTS.flatMap(k => g.leaves(g.lists[k]))) => !st.sure && tests.some(e => g.result(e).status === 'Not Run');
/* Asked after the page is drawn, and again when the project was read again. Never fails: a project whose rounds cannot be read shows its live results. */
function read(app, again) {
  open(app);
  const key = app.model.key; if (st.soon && st.key === key && !again) return st.soon;
  const g = app.ctx.g, was = JSON.stringify([st.list, st.closed]), mine = () => st.key === key && st.soon === soon;
  Object.assign(st, { key, done: false });
  const soon = (g.items.some(e => TESTS.includes(g.kind(e))) ? fetched(app.model) : Promise.resolve([])).then(list => { if (mine()) Object.assign(st, { list, closed: false }); }, () => { if (mine()) st.closed = true; }).then(() => {
    if (!mine()) return;
    const waited = unsure(g); st.done = st.sure = true; fill();
    if (JSON.stringify([st.list, st.closed]) === was) return void (waited && redraw(app));
    try { sessionStorage.setItem(kept(st.home), JSON.stringify(st.list)); } catch { /* too big to keep: read again next time */ }
    redraw(app);
  });
  return st.soon = soon;
}
/* Not under somebody's hands: it waits until they are done typing or close the window. */
function redraw(app) {
  const at = document.activeElement;
  if (document.getElementById('view').dataset.view === 'draw') return app.wrote(false);
  if (document.querySelector('dialog[open], :popover-open') || at?.closest('#view') && at.matches('input, textarea, select, [contenteditable]')) return void setTimeout(() => redraw(app), 600);
  app.refresh();
}
/* Before a file is made. Innoslate may be slow, and then the file says what it lacks. */
const ready = () => Promise.race([st.soon, new Promise(r => setTimeout(r, 10000))]);

/* ---------- what they say ---------- */
/* The rounds with only the tests that belong on this page. A test that was deleted since then goes by what it was. */
function on(app, kind) {
  const { g } = app.ctx, listed = new Set(g.lists[kind].map(e => e.id)), here = t => listed.has(t.id) || !app.focus && !g.byId.has(t.id) && t.kind === kind;
  return st.list.map(r => ({ ...r, tests: r.tests?.filter(here) })).filter(r => !r.tests || r.tests.length);
}
/* What the rounds say about one test: [{ status, actual, label }], oldest first. */
const had = e => st.list.flatMap(r => (r.tests ?? []).filter(t => t.id === e.id).map(t => ({ ...t, label: r.label })));
/* Every time a test was run: { status, actual, label }, with the live plan as the last one. */
function runs(g, e) {
  const now = g.status(e);
  return [...had(e), { status: now, actual: connector.plain(String(g.attr(e, 'Actual Result') ?? '')).trim(), label: '' }].filter(x => ran(x.status));
}
/* fixed: failed once and passed the last time. broke: the other way round. */
function moved(g, tests) {
  const out = { fixed: [], broke: [] };
  for (const e of tests) { const all = runs(g, e).map(x => x.status), last = all.pop(); if (last === 'Passed' && all.includes('Failed')) out.fixed.push(e); if (last === 'Failed' && all.includes('Passed')) out.broke.push(e); }
  return out;
}
/* That as one sentence, or nothing. name(list) writes the tests, as text or as buttons. */
function sentence({ fixed, broke }, name) {
  return [...(fixed.length ? [...name(fixed), ' went from failed to passed'] : []), fixed.length && broke.length ? ', but ' : '', ...(broke.length ? [...name(broke), ` passed before and failed the last time ${broke.length === 1 ? 'it' : 'they'} ran`] : []), fixed.length + broke.length ? '.' : ''].filter(Boolean);
}
const MOST = 5;
const named = one => list => { const few = list.length > MOST + 1 ? list.slice(0, MOST) : list, left = list.length - few.length; return few.flatMap((e, i) => [i ? (!left && i === few.length - 1 ? ' and ' : ', ') : '', one(e)]).concat(left ? ` and ${fmtNum(left)} more` : '').filter(Boolean); };
const buttons = app => named(e => el('button', { type: 'button', className: 'ref', textContent: short(e), title: nameOf(e), onclick: () => app.edit(e) }));

/* The result of a test, with the round it comes from when it was not run since. */
const text = (g, e) => { const s = statusText(g.result(e).status); s.textContent = g.sayResult(e); return s; };
/* What to say about tests that neither passed nor failed. One that is blocked or in progress was run, so "not run" would be wrong. */
const waits = (g, tests) => tests.some(e => g.result(e).status !== 'Not Run') ? 'not passed yet' : `not run ${st.closed ? 'in the live plan' : 'yet'}`;
/* " in Round 2" when all of these results come from rounds, short enough for the line under a stage. */
function where(g, tests) { const from = [...new Set(tests.map(e => g.result(e).round))]; return !tests.length || from.includes(null) ? '' : from.length === 1 && from[0].length < 13 ? ` in ${from[0]}` : from.length === 1 ? ' in a round' : ' in earlier rounds'; }
/* Under a number that counts results of rounds along with the live ones. */
function source(g, tests) {
  const from = tests.map(e => g.result(e).round).filter(Boolean), names = [...new Set(from)], n = from.length;
  return n ? `${count(n, 'result is', 'results are')} from ${names.length < 3 ? andList(names) : 'earlier rounds'}. ${n === 1 ? 'That test was' : 'Those tests were'} not run again since.` : '';
}

/* ---------- on the pages ---------- */
/* The last few, and the ones before them on request. */
function folded(name, lines, few, all) {
  const list = el('ol', { className: name }), left = lines.length - few; if (all.open || left < 2) { list.append(...lines); return list; }
  list.append(el('li', { className: 'rd-more' }, el('button', { type: 'button', className: 'plain', textContent: `Show ${fmtNum(left)} earlier rounds`, onclick: () => { all.open = true; list.replaceChildren(...lines); lines[0].tabIndex = -1; lines[0].focus(); } })), ...lines.slice(left));
  return list;
}
/* Above the tests: each round with its counts, then the live plan. Without a round, only the way to make one, once there is a result to keep. */
function section(app, kind) {
  const { g } = app.ctx, K = KINDS[kind], rounds = on(app, kind), can = suites(app, kind).length && window.View.get() !== 'instructor', make = () => ask(app, kind);
  const unread = st.closed ? el('p', { className: 'line small warn' }, window.Kit.icon('alert'), el('span', { textContent: 'Innoslate did not show the test rounds, so results from before the last round may be missing here.' }), plainBtn('Try again', () => { read(app, true).then(() => { if (st.closed) app.announce('The test rounds could still not be read.'); }); })) : null;
  if (!rounds.length) return [unread, can && !st.closed ? el('p', { className: 'line small rd-offer' }, el('span', { textContent: 'Testing again after a fix? Keep these results as a round first.' }), plainBtn('Make a round', make)) : null].filter(Boolean);
  const many = new Set(rounds.map(r => r.suite)).size > 1, tests = g.leaves(g.lists[kind]), now = tally(tests.map(g.status)), again = tests.some(e => ran(g.status(e)));
  const line = (name, small, parts, words) => el('li', {}, el('div', { className: 'rd-name' }, el('h3', { dir: 'auto', textContent: name }), el('p', { className: 'small quiet', dir: 'auto', textContent: small })), parts.length ? strip(parts) : el('span'), el('p', { className: 'tabular', textContent: words }));
  const lines = rounds.map(r => {
    const suite = many && g.byId.get(Number(r.suite)), gone = r.tests?.filter(t => !g.byId.has(t.id)).length, parts = tally((r.tests ?? []).map(t => t.status));
    return line(r.name, [`${day(r.date)}${r.by ? `, by ${r.by}` : ''}`, suite && title(suite), gone && `${count(gone, 'test')} deleted since`].filter(Boolean).join('. '), parts, r.tests ? sayTally(parts) : 'Innoslate did not show its results.');
  });
  const change = sentence(moved(g, tests), buttons(app));
  return [el('section', { className: 'panel rd', attrs: { 'aria-labelledby': 'rd-h' } }, el('div', { className: 'sechead' }, el('h2', { id: 'rd-h', textContent: 'Test rounds' }), can ? el('div', { className: 'head-acts' }, wordBtn('plus', 'Make a round', make)) : null), change.length ? el('p', {}, ...change) : null, unread,
    folded('rd-list', [...lines, line('Now', 'The live plan', now, again ? sayTally(now) : tests.length ? `No ${K.one} run since the last round` : `No ${K.many} left`)], 4, app.state.rounds ??= {}))];
}
/* In the window of one test: what happened in each round. */
function tries(app, e) {
  const { g } = app.ctx, each = st.list.flatMap(r => (r.tests ?? []).filter(t => t.id === e.id).map(t => [r, t])); if (!each.length) return null;
  const all = runs(g, e), short = all.filter((x, i) => x.status !== all[i - 1]?.status).map(x => say(x.status)).join(', then ');
  return el('div', { className: 'field rd-tries' }, el('span', { className: 'flabel', textContent: 'Results so far' }), el('p', { textContent: all.length ? `${short}.${all.at(-1).label ? ` Not run since ${all.at(-1).label}.` : ''}` : 'Not run in any round yet.' }),
    folded('rd-list', each.map(([r, t]) => el('li', {}, el('div', { className: 'rd-name' }, el('b', { dir: 'auto', textContent: r.name }), el('span', { className: 'small quiet', textContent: day(r.date) })), statusText(t.status), el('p', { className: t.actual ? '' : 'quiet', dir: 'auto', textContent: t.actual || (ran(t.status) ? 'Nothing was written down.' : '') }))), 4, {}));
}
/* While recording a new result: what happened the last time. */
const last = (g, e) => { const r = g.result(e); return r.round ? el('p', { className: 'quiet', dir: 'auto', textContent: `Last time: ${g.sayResult(e)}${r.actual ? `. ${r.actual}` : ''}` }) : null; };

/* ---------- making one ---------- */
/* Suites and plans in Innoslate that hold a live result of a test on this page. */
function suites(app, kind) {
  const { g } = app.ctx, out = new Set();
  for (const e of g.leaves(g.lists[kind])) { const d = ran(g.status(e)) && g.docOf(e); if (d && g.isSuite(d) && !window.Draft.isNew(d.id)) out.add(d); }
  return [...out];
}
/* Innoslate makes the round. The dashboard says what that does to the live plan before it sends anybody there. */
function ask(app, kind) {
  const { g } = app.ctx, all = suites(app, kind), n = window.Draft.size(), d = window.Kit.dialog('rd-ask', 'Make a test round');
  const pick = all.length > 1 ? select(all.map(s => [s.id, title(s)]), all[0].id, { onchange: () => draw() }) : null, suite = () => all.find(s => String(s.id) === pick?.value) ?? all[0], what = el('p'), steps = el('ol', { className: 'rd-steps' });
  const go = main => el('button', { type: 'button', className: main ? 'main' : '', textContent: main ? 'Open in Innoslate' : 'Go without saving', onclick: () => app.openIn(suite()) });
  function draw() {
    const s = suite(), next = st.list.filter(r => r.suite === String(s.id)).length + 1;
    what.textContent = `A round keeps every test of ${title(s)} with its result, so you can test again and show both.`;
    steps.replaceChildren(...['In Innoslate, choose "More", then "New Test Cycle".', `Name it, for example "Round ${next}", and press "Create".`, 'Come back with "Project overview" in the top bar.'].map(t => el('li', { textContent: t })));
  }
  draw();
  d.append(...[el('h2', { textContent: 'Make a test round' }), what, pick ? field('Test plan or suite', pick) : null,
    el('p', { className: 'warn', textContent: 'Innoslate then clears the live plan without asking: every status goes back to Not Run, and what you typed as actual result is removed. The round keeps both, and you can read them here.' }), steps,
    n ? el('p', { className: 'bad', attrs: { role: 'alert' }, textContent: `You have ${count(n, 'change')} in draft. Save first, because the round only keeps what is saved in Innoslate.` }) : null,
    el('div', { className: 'acts' }, ...(n ? [el('button', { type: 'button', className: 'main', textContent: 'Preview and save', onclick: () => { d.close(); app.save(); } }), go(false)] : [go(true)]), el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() }))].filter(Boolean));
  d.showModal();
}

/* ---------- in a file ---------- */
/* The headings also tell an upload that these tables hold no items. */
const HEADS = ['Test round', 'Test in these rounds'], TITLE = 'Test rounds';
/* [name, column titles, rows, , sentence]. tests: the ones the file is about. kind: count all of that kind, also the ones deleted since. */
function tables(app, tests, kind) {
  const { g } = app.ctx, ids = new Set(tests.map(e => e.id)), rounds = (kind ? on(app, kind) : st.list.map(r => ({ ...r, tests: r.tests?.filter(t => ids.has(t.id)) }))).filter(r => !r.tests || r.tests.length), note = (st.closed || !st.done) && tests.length ? [[TITLE, ['Note'], [['Innoslate did not show the test rounds of this project, so results from before the last round may be missing in this file.']]]] : [];
  if (!rounds.length) return note;
  const heads = tally(rounds.flatMap(r => (r.tests ?? []).map(t => t.status))).map(p => p[0]), many = new Set(rounds.map(r => r.suite)).size > 1, suite = r => { const s = g.byId.get(Number(r.suite)); return s ? title(s) : ''; };
  const told = tests.map(e => [e, had(e).map(t => [t.label, t.status, t.actual])]).filter(x => x[1].length), live = e => ran(g.status(e)) ? [['Now', g.status(e), runs(g, e).at(-1).actual]] : [];
  return [...note, [TITLE, [HEADS[0], 'Date', 'Made by', ...(many ? ['Test plan or suite'] : []), ...heads.map(say)], rounds.map(r => [r.name, day(r.date), r.by ?? '', ...(many ? [suite(r)] : []), ...heads.map(s => r.tests ? r.tests.filter(t => t.status === s).length : '')]), null, sentence(moved(g, tests), named(short)).join('')],
    ['Results in each round', [HEADS[1], 'Results, oldest first'], told.map(([e, l]) => [title(e), [...l, ...live(e)].map(([name, s, actual]) => `${name}: ${say(s)}${actual ? `. ${actual}` : ''}`).join('\n')])]].filter(t => t[2].length);
}
const sections = (...x) => tables(...x).map(([name, head, rows, , words]) => ({ title: name, text: words, head, rows }));

window.Rounds = { RESULTS, SAY, tally, strip, isRound, earlier: app => { open(app); return earlier; }, asOf: date => newest(st.list.filter(r => r.date <= date)), unsure, waits, read, ready, text, where, source, section, had, tries, last, tables, sections, HEADS, TITLE };
})();
