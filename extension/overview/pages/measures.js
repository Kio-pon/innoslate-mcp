// Progress and measures: how much of the path is joined up, how the tests stand, how clear the wording is, and the numbers the team tracks.
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, textOf, mark, pageHead, refs, csv, download } = window.Kit;

/* [stage, what has to follow it, sentence, filter on that stage's page, matrix that shows it] */
const STEPS = [
  ['needs', ['requirements'], 'have a stakeholder requirement', 'open', 'requirements-needs'],
  ['requirements', ['system'], 'have a system requirement', 'open', 'system-requirements'],
  ['system', ['functions', 'parts'], 'have a function or part that carries them out', 'open', 'functions-system'],
  ['functions', ['parts'], 'have a part that does them', 'open', 'parts-functions'],
  ['requirements', ['checks', 'tests'], 'have a check', 'unchecked', 'checks-requirements'],
  ['system', ['checks', 'tests'], 'have a check', 'unchecked', 'checks-system'],
  ['checks', ['tests'], 'have a test', 'open', 'tests-checks'],
  ['needs', ['validation'], 'were tried with users', null, 'validation-needs'],
];
const RESULTS = [['Passed', 'good'], ['Failed', 'bad'], ['Blocked', 'warn'], ['In Progress', 'part'], ['Not Run', 'none']];
const SAY = { 'In Progress': 'In progress', 'Not Run': 'Not run' };

const num = v => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : null; };
/* Where a tracked number stands. When the goal is below the limit, lower is better. */
function standing(limit, goal, now) {
  const [l, o, n] = [limit, goal, now].map(num);
  if (n == null) return ['quiet', 'No value yet'];
  if (l == null && o == null) return ['quiet', 'Set a limit to compare with'];
  const down = l != null && o != null && o < l, meets = x => x == null ? null : down ? n <= x : n >= x;
  if (meets(o)) return ['good', 'Meets the goal'];
  if (meets(l) === false) return ['bad', 'Misses the limit'];
  return ['quiet', o == null ? 'Within the limit' : l == null ? 'Short of the goal' : 'Within the limit, short of the goal'];
}

function bar(have, want) { const fill = el('span'); fill.style.transform = `scaleX(${want ? have / want : 0})`; return el('div', { className: 'stage-bar', attrs: { 'aria-hidden': 'true' } }, fill); }

function results(g, kind) {
  const list = g.lists[kind], n = s => list.filter(e => g.status(e) === s).length, K = KINDS[kind];
  const parts = RESULTS.map(([s, tone]) => [s, tone, n(s)]), strip = el('div', { className: 'strip', attrs: { 'aria-hidden': 'true' } }, ...parts.filter(p => p[2]).map(([s, tone, k]) => { const x = el('span', { className: 'fill-' + tone, title: `${SAY[s] ?? s}: ${k}` }); x.style.flexGrow = k; return x; }));
  return el('div', { className: 'subgroup' }, el('div', { className: 'subhead' }, el('h3', { textContent: K.title }), el('p', { className: 'small quiet tabular', textContent: list.length ? `${fmtNum(n('Passed'))} of ${count(list.length, K.one, K.many)} passed` : `No ${K.many} yet` })),
    list.length ? strip : null, list.length ? el('ul', { className: 'key small tabular' }, ...parts.filter(p => p[2]).map(([s, tone, k]) => el('li', { className: 'key-' + tone }, `${SAY[s] ?? s} ${fmtNum(k)}`))) : null);
}

function measures(host, app) {
  const { g } = app.ctx, rows = STEPS.map(s => ({ s, ...g.coverage(s[0], s[1]) }));
  host.append(pageHead('Progress and measures', 'How much of the project is joined up and proven, and the numbers you promised to reach.',
    el('button', { type: 'button', textContent: 'Download as CSV', onclick: () => save() })));

  const steps = el('section', { className: 'panel' }, el('h2', { textContent: 'Is every step answered by the next one?' }), el('div', { className: 'rows' }, ...(rows.some(r => r.total) ? [] : [el('p', { className: 'quiet', textContent: 'Nothing to measure yet. Start with the user needs.' })]), ...rows.filter(r => r.total).map(({ s: [kind, , words, filter, pair], total, covered }) => {
    const K = KINDS[kind], left = total - covered;
    return el('div', { className: 'gauge' }, el('p', {}, el('b', { className: 'tabular', textContent: `${fmtNum(covered)} of ${count(total, K.one, K.many)}` }), ' ' + (total === 1 ? words.replace(/^have/, 'has').replace(/^were/, 'was').replace('carries them', 'carries it').replace('does them', 'does it') : words)), bar(covered, total),
      el('div', { className: 'row-actions' }, left && filter ? plainBtn(`Show the ${fmtNum(left)} without`, () => app.go(kind, { filter }), `Show the ${left} ${K.many} that do not ${words}`) : null, total ? plainBtn('Matrix', () => app.go('matrix', { filter: pair }), `Open the matrix: ${K.title}, ${words}`) : null));
  })));

  const tests = el('section', { className: 'panel' }, el('h2', { textContent: 'How do the tests stand?' }), results(g, 'tests'), results(g, 'validation'));
  const wording = el('section', { className: 'panel' }, el('h2', { textContent: 'Can every requirement be tested as written?' }));
  const spots = ['requirements', 'system'].map(kind => {
    const list = g.lists[kind], K = KINDS[kind], out = el('div', { className: 'subgroup' }, el('h3', { textContent: K.title })); wording.append(out);
    if (!list.length) out.append(el('p', { className: 'small quiet', textContent: `No ${K.many} yet` }));
    return { kind, list, K, out };
  });
  const worded = {};
  for (const { kind, list, K, out } of spots) if (list.length) connector.check({ rows: list.map(e => ({ text: textOf(e), rationale: '1', need: '1' })) }).then(({ rows: found }) => {
    const bad = found.filter(r => r.some(f => f.level === 'error')).length; worded[kind] = [list.length - bad, list.length];
    out.append(el('p', {}, el('b', { className: 'tabular', textContent: `${fmtNum(list.length - bad)} of ${count(list.length, K.one, K.many)}` }), ' pass the wording check'), bar(list.length - bad, list.length), ...(bad ? [el('div', { className: 'row-actions' }, plainBtn(`Show the ${fmtNum(bad)} to fix`, () => app.go(kind, { filter: 'wording' }), `Show the ${bad} ${K.many} with wording to fix`))] : []));
  });
  const kinds = new Map(); for (const e of g.lists.system) for (const l of g.labels(e)) if (/requirement$/i.test(l)) kinds.set(l, (kinds.get(l) ?? 0) + 1);
  if (kinds.size) wording.append(el('div', { className: 'subgroup' }, el('h3', { textContent: 'Types of system requirement' }), el('ul', { className: 'key small tabular' }, ...[...kinds].sort((a, b) => b[1] - a[1]).map(([l, n]) => el('li', { textContent: `${l.replace(/ requirement$/i, '')} ${fmtNum(n)}` })))));

  const M = KINDS.measures, list = g.lists.measures, get = (e, p) => g.attr(e, p) ?? '';
  const tracked = el('section', { className: 'panel' }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { textContent: M.title }), el('p', { className: 'quiet', textContent: M.what })), el('button', { type: 'button', id: 'add', textContent: 'Add measure', onclick: () => app.create('measures') })));
  if (!list.length) tracked.append(el('p', { className: 'quiet', textContent: 'None yet. Example: alert time, limit 5 seconds, goal 2 seconds, now 3.4 seconds.' }));
  else tracked.append(el('div', { className: 'table' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Measure', 'Limit', 'Goal', 'Now', 'Result'].map(t => el('th', { textContent: t, attrs: { scope: 'col' } })))), el('tbody', {}, ...list.map(e => {
    const v = ['Threshold Value', 'Objective Value', 'Projected Value'].map(p => get(e, p)), unit = get(e, 'Units'), [tone, words] = standing(...v);
    return el('tr', {}, el('th', { attrs: { scope: 'row' } }, el('button', { type: 'button', className: 'open', onclick: () => app.edit(e), textContent: title(e), attrs: { 'aria-label': `Open ${title(e)}` } }), ' ', mark(e), refs(app, 'For', e.rels.map(r => g.byId.get(r.targetId)).filter(x => x && ['system', 'requirements'].includes(g.kind(x))))),
      ...v.map(x => el('td', { className: 'tabular', textContent: x === '' ? 'Not set' : `${x} ${unit}`.trim() })), el('td', { className: tone, textContent: words }));
  })))));
  host.append(steps, el('div', { className: 'halves' }, tests, wording), tracked);

  function save() {
    const out = [['Measure', 'Done', 'Out of', 'Percent'], ...rows.map(({ s, total, covered }) => [`${KINDS[s[0]].title} that ${s[2]}`, covered, total, total ? Math.round(100 * covered / total) : ''])];
    for (const kind of ['tests', 'validation']) for (const [s] of RESULTS) out.push([`${KINDS[kind].title}: ${SAY[s] ?? s}`, g.lists[kind].filter(e => g.status(e) === s).length, g.lists[kind].length, '']);
    for (const [k, [a, b]] of Object.entries(worded)) out.push([`${KINDS[k].title} that pass the wording check`, a, b, Math.round(100 * a / b)]);
    out.push([], ['Technical measure', 'Limit', 'Goal', 'Now', 'Units', 'Result'], ...list.map(e => { const v = ['Threshold Value', 'Objective Value', 'Projected Value'].map(p => get(e, p)); return [title(e), ...v, get(e, 'Units'), standing(...v)[1]]; }));
    download('Progress and measures.csv', csv(out));
  }
}
window.Views = Object.assign(window.Views ?? {}, { measures });
})();
