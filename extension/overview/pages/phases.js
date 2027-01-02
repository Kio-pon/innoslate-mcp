// After Gate 4: the phases of the test plan in order, what each one closes, and what has to be true before the team leaves it. The rows are the standard's table "What must be true to leave a phase".
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { title, short, textOf, pageHead, icon, iconBtn, refs, byNumber, relId } = window.Kit;
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }), uniq = l => [...new Set(l)];
const isTest = (g, e) => ['tests', 'validation'].includes(g.kind(e));

/* ---------- what a test stands on ---------- */
/* From a test down its chain: the checks it closes, their requirements, and what meets those. */
function under(g, S, test) {
  const to = (e, name) => e.rels.filter(r => r.relationId === relId(S, name)).map(r => g.byId.get(r.targetId)).filter(Boolean);
  const checks = to(test, 'verifies'), asked = uniq(checks.flatMap(c => to(c, 'verifies'))).filter(e => e !== test), met = uniq(asked.flatMap(r => to(r, 'satisfied by'))).filter(e => !g.isSystem(e) && !g.isTop(e));
  return uniq([...checks, ...asked, ...met]);
}
/* From the same test up its chain: what its requirements are traced from, to the need and what somebody said, and the studies, reports and files behind any of these. The document an item is in is no source of it; the recording behind a page of extracts is. */
function above(g, S, test) {
  const to = (e, name) => e.rels.filter(r => r.relationId === relId(S, name)).map(r => g.byId.get(r.targetId)).filter(Boolean), isDoc = a => g.kind(a) === 'documents';
  const chain = new Set(to(test, 'verifies').flatMap(c => to(c, 'verifies')));
  for (const e of chain) to(e, 'traced from').forEach(x => chain.add(x));
  return uniq([...chain, ...[...chain].flatMap(e => to(e, 'sourced by').flatMap(a => !isDoc(a) ? [a] : g.kind(e) === 'notes' ? to(a, 'sourced by').filter(f => !isDoc(f)) : []))]).filter(e => e !== test);
}
/* Tests that passed before something in their chain changed: [[test, what changed]]. Innoslate keeps one date for an item and its links, so this can name a test too many, never one too few that it knows of. */
function again(g, S) {
  const late = e => !window.Draft.isNew(e.id) && Number(e.modified) || 0;
  return ['tests', 'validation'].flatMap(k => g.leaves(g.lists[k])).filter(t => g.result(t).status === 'Passed' && late(t))
    .map(t => [t, uniq([...under(g, S, t), ...above(g, S, t)]).filter(e => late(e) > late(t)).sort((a, b) => late(b) - late(a))]).filter(x => x[1].length).sort((a, b) => byNumber(a[0], b[0]));
}
/* A test of an interface that passed while something stood in for the other side. */
const STANDIN = /\b(stand[- ]?ins?|mock(ed|[- ]?up)?|dumm(y|ies)|emulat(or|ed)|simulated|placeholder)\b/i;
const stoodIn = (g, S, t) => g.result(t).status === 'Passed' && STANDIN.test(window.Kit.review.said(g, t, 'Set Up')) && under(g, S, t).some(e => g.labels(e).includes('Interface Requirement'));

/* ---------- the phases ---------- */
/* [{ id, name, closes, doc, tests, rows: [{ ok, words, why, list, go: [words, what it does] }] }]. ok: true, false, or null when there is nothing to judge yet. */
function phases(app) {
  const { g, S } = app.ctx, { find, said } = window.Kit.review, found = new Map(find(app).map(f => [f.id, f.list.map(x => x[0])])), missing = window.Gaps.find(app), plan = g.plan(), groups = plan ? g.groups(plan) : [];
  const late = again(g, S), all = ['tests', 'validation'].flatMap(k => g.leaves(g.lists[k])), is = s => t => g.result(t).status === s, within = (id, list) => (found.get(id) ?? []).filter(e => list.includes(e));
  const row = (list, good, bad, why, go, none) => none ? { ok: null, words: none, list: [] } : list.length ? { ok: false, words: bad(list.length), why, list, go } : { ok: true, words: good, list: [] };
  const open = missing.filter(f => f.due <= 4).map(f => f.e), tbd = missing.filter(f => f.rule.id === 'B12').map(f => f.e), untested = missing.filter(f => f.rule.id === 'B11').map(f => f.e), checks = g.leaves(g.lists.checks);
  /* A TBD may go on when a decision carries it, with a risk. */
  const near = (e, kind) => e.rels.map(r => g.byId.get(r.targetId)).filter(t => t && g.kind(t) === kind), carried = e => { const on = [e, ...near(e, 'issues')]; return on.some(x => near(x, 'decisions').length) && on.some(x => near(x, 'risks').length); };
  const first = { id: 'final', name: 'Final System Architecture', closes: 'Closes no requirements yet. Building starts from it.', rows: [
    row(tbd.filter(e => !carried(e)), 'No requirement says TBD', n => `${count(n, 'requirement still says', 'requirements still say')} TBD`, 'Write the number. To carry it on, add a decision and a risk.', ['Show them', () => app.go('gaps')]),
    row(uniq(open), 'No link is missing', n => `${count(n, 'item has', 'items have')} a missing link`, '', ['Show them', () => app.go('gaps')]),
    row(untested, 'Every check has a test', n => `${count(n, 'check has', 'checks have')} no test`, 'One test can close many checks.', ['Show them', () => app.go('gaps')], checks.length ? '' : 'No checks yet'),
    row(uniq([...within('setup', all), ...within('expected', all)]), 'Every test has its setup and expected result', n => `${count(n, 'test has', 'tests have')} no setup or no expected result`, 'Write both before the run.', ['Show them', () => app.go('check', { filter: within('expected', all).length ? 'expected' : 'setup' })], all.length ? '' : 'No tests yet'),
    row(within('phase', all), 'Every test is in a phase', n => `${count(n, 'test is', 'tests are')} in no phase`, '', ['Show them', () => app.go('check', { filter: 'phase' })], !all.length ? 'No tests yet' : !g.plan() && g.lists.documents.some(g.isSuite) ? 'No test plan with phases yet' : ''),
  ] };
  const own = (id, name, tests, last, n) => {
    const none = tests.length ? '' : last ? 'No validations in this phase yet' : 'No tests in this phase yet', again = late.filter(x => tests.includes(x[0])), failed = tests.filter(t => is('Failed')(t) || is('Blocked')(t));
    const settled = t => t.rels.map(r => g.byId.get(r.targetId)).some(x => x && g.kind(x) === 'issues' && !g.isOpen(x)), loose = failed.filter(t => within('unasked', [t]).length), noTicket = failed.filter(t => near(t, 'issues').some(x => missing.some(f => f.rule.id === 'A17' && f.e === x)));
    const ran = tests.filter(t => ['Passed', 'Failed'].includes(g.result(t).status)), built = last ? [] : g.lists.parts.filter(e => !g.isOutside(e) && !g.isSystem(e) && ran.some(t => under(g, S, t).includes(e))), bare = built.filter(e => !e.rels.some(r => r.relationId === relId(S, 'sourced by') && g.kind(g.byId.get(r.targetId) ?? {}) === 'files'));
    const page = last ? 'validation' : 'tests', show = filter => ['Show them', () => app.go(page, filter ? { filter } : {})];
    return { id, name, tests, number: n, closes: last ? 'Closes stakeholder requirements, with the people the system is for.' : 'Closes subsystem requirements as each subsystem is built, and system requirements once the system is whole.', rows: [
      last ? null : row(bare, 'Every part that was tested has its design file', k => `${count(k, 'part has', 'parts have')} no design file`, 'The file shows what was built.', ['Add a file', () => app.create('files', [bare[0]])], built.length ? '' : 'No part has been tested yet'),
      row(tests.filter(is('Not Run')).concat(tests.filter(is('In Progress'))), last ? 'Every validation has been run' : 'Every test has been run', k => `${count(k, last ? 'validation is' : 'test is', last ? 'validations are' : 'tests are')} not finished`, '', show(), none),
      row(within('proof', tests), 'Everything that passed has evidence', k => `${count(k, 'test')} passed with no evidence`, 'Add the log, photo or signed sheet.', ['Add evidence', () => app.create('files', [within('proof', tests)[0]])], tests.some(is('Passed')) ? '' : 'Nothing has passed yet'),
      last ? row(failed.filter(t => !settled(t)), 'Every failure has a decision', k => `${count(k, 'failure has', 'failures have')} no decision`, 'Look for a need nobody measured, a person nobody listed, or a day nobody described.', show(), none)
        : row(uniq([...loose, ...noTicket]), failed.length ? 'Every failure has an open question with a ticket' : 'Nothing failed or is blocked', k => `${count(k, 'failure has', 'failures have')} no open question or no Jira ticket`, 'Ask the same day why it failed.', loose.length ? ['Add question', () => app.create('issues', [loose[0]])] : ['Go to questions', () => app.go('risks')], none),
      again.length ? { ok: false, words: `${count(again.length, 'test')} may have to run again`, why: 'Something changed after the test passed. If it matters, set the test to Not Run and repeat it.', list: [], pairs: again } : none || !tests.some(is('Passed')) ? null : { ok: true, words: 'Nothing changed after a test passed', list: [] },
      last ? null : row(tests.filter(t => stoodIn(g, S, t)), '', k => `${count(k, 'interface test')} passed with a stand-in`, 'Leave it at In Progress until the real thing is on both sides.', show(), tests.some(t => stoodIn(g, S, t)) ? '' : 'skip'),
    ].filter(r => r && r.words !== 'skip') };
  };
  const held = groups.map(d => ({ d, tests: all.filter(t => g.groupOf(t) === d), last: /validation/i.test(d.name) })), build = held.filter(x => !x.last), end = held.filter(x => x.last);
  const mid = build.length ? build.map(({ d, tests }) => own(String(d.id), title(d), tests, false, d.number)) : [own('build', 'Development, Integration, Verification', all.filter(t => g.kind(t) === 'tests' && !g.groupOf(t)), false)];
  const fin = end.length ? end.map(({ d, tests }) => own(String(d.id), title(d), tests, true, d.number)) : [own('end', 'System Validation', all.filter(t => g.kind(t) === 'validation' && !g.groupOf(t)), true)];
  return [first, ...mid, ...fin];
}
/* How many checks of a level are proven: closed by a test that passed. */
function proven(g, S) {
  const to = (e, name) => e.rels.filter(r => r.relationId === relId(S, name)).map(r => g.byId.get(r.targetId)).filter(Boolean);
  return [[3, 'Subsystem requirements'], [2, 'System requirements'], [1, 'Stakeholder requirements']].map(([level, name]) => {
    const all = g.leaves(g.lists.checks).filter(c => to(c, 'verifies').some(r => g.levelOf(r) === level)), done = all.filter(c => { const runs = to(c, 'verified by').filter(t => isTest(g, t)); return runs.length && runs.every(t => g.result(t).status === 'Passed'); });
    return { level, name, all: all.length, done: done.length };
  });
}

window.Views = Object.assign(window.Views ?? {}, { phases(host, app) {
  const { g, S, project } = app.ctx, all = phases(app), levels = proven(g, S).filter(x => x.all), left = p => p.rows.filter(r => r.ok === false).length;
  const save = window.Office.menu(() => ({ name: 'Phases after Gate 4', project, sections: all.map(p => ({ title: p.name, text: p.closes, head: ['What has to be true', 'Which items'], rows: p.rows.map(r => [r.words, r.pairs ? r.pairs.map(([t, l]) => `${short(t)}: ${l.map(short).join(', ')} changed`).join('\n') : r.list.map(short).join(', ')]) })) }));
  host.append(pageHead('Phases', 'What has to be true before you leave each phase after Gate 4.', save));
  if (levels.length) host.append(el('section', { className: 'panel', id: 'ph-proven', attrs: { 'aria-labelledby': 'ph-proven-h' } }, el('h2', { id: 'ph-proven-h', textContent: 'Proven so far' }),
    el('dl', { className: 'ph-levels' }, ...levels.map(x => el('div', {}, el('dt', { textContent: x.name }), el('dd', { className: x.done === x.all ? 'good' : '', textContent: `${fmtNum(x.done)} of ${count(x.all, 'check')}` }))))));
  for (const p of all) {
    const n = left(p), id = 'ph-' + p.id, add = p.id === 'final' ? null : plainBtn(/validation/i.test(p.name) ? 'Add validation' : 'Add test', () => app.create(/validation/i.test(p.name) ? 'validation' : 'tests', []), `Add to ${p.name}`);
    host.append(el('section', { className: 'panel', id, attrs: { 'aria-labelledby': id + '-h' } },
      el('div', { className: 'ph-head' }, el('div', {}, el('h2', { id: id + '-h', dir: 'auto', textContent: p.name }), el('p', { className: 'quiet', textContent: p.closes })),
        el('p', { className: n ? 'warn' : p.rows.every(r => r.ok) ? 'good' : 'quiet', textContent: n ? `${fmtNum(n)} left` : p.rows.every(r => r.ok) ? 'Ready to leave' : 'Not started' })),
      el('div', { className: 'rows' }, ...p.rows.map(r => el('div', { className: 'row' },
        el('div', { className: 'row-main' }, el('p', { className: `line status ${r.ok ? 'good' : r.ok === false ? 'warn' : 'quiet'}` }, r.ok ? icon('done') : r.ok === false ? icon('alert') : null, el('span', { textContent: r.words })),
          r.ok === false && r.why ? el('p', { className: 'small quiet', textContent: r.why }) : null, refs(app, '', r.list),
          r.pairs ? el('ul', { className: 'ph-again' }, ...r.pairs.slice(0, 8).map(([t, l]) => el('li', {}, refs(app, '', [t]), el('span', { className: 'small quiet', textContent: `changed since: ${l.slice(0, 3).map(x => `${title(x)}, ${DAY.format(x.modified)}`).join('; ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''}` }), iconBtn('open', `Open ${title(t)} in Innoslate`, () => window.Kit.recordThere(app, t), { tip: 'Open in Innoslate' })))) : null),
        r.ok === false && r.go ? el('div', { className: 'row-actions' }, plainBtn(r.go[0], r.go[1], `${r.go[0]}: ${r.words}`)) : null))), add));
  }
} });
window.Phases = { phases, again, under, proven, stoodIn };
})();
