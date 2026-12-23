// Progress and measures: how much of the path is joined up, how the tests stand, how clear the wording is, and the numbers the team tracks.
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, textOf, mark, pageHead, refs, csv, download } = window.Kit;

/* [stage, what has to follow it, sentence, filter on that stage's page, matrix that shows it] */
const STEPS = [
  ['needs', ['requirements'], 'have a stakeholder requirement', 'open', 'requirements-needs'],
  ['requirements', ['system'], 'have a system requirement', 'open', 'system-requirements'],
  ['system', ['functions', 'parts'], 'have a function or part', 'open', 'functions-system'],
  ['functions', ['parts'], 'have a part', 'open', 'parts-functions'],
  ['requirements', ['checks', 'tests'], 'have a check', 'unchecked', 'checks-requirements'],
  ['system', ['checks', 'tests'], 'have a check', 'unchecked', 'checks-system'],
  ['checks', ['tests'], 'have a test', 'open', 'tests-checks'],
  ['needs', ['validation'], 'were validated with users', null, 'validation-needs'],
];
const RESULTS = [['Passed', 'good'], ['Failed', 'bad'], ['Blocked', 'warn'], ['In Progress', 'part'], ['Not Run', 'none']];
const SAY = { 'In Progress': 'In progress', 'Not Run': 'Not run' };

const num = v => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : null; };
/* Where a tracked number stands. When the goal is below the limit, lower is better. */
function standing(limit, goal, now) {
  const [l, o, n] = [limit, goal, now].map(num);
  if (n == null) return ['quiet', 'No value yet'];
  if (l == null && o == null) return ['quiet', 'Set a limit first'];
  const down = l != null && o != null && o < l, meets = x => x == null ? null : down ? n <= x : n >= x;
  if (meets(o)) return ['good', 'Meets goal'];
  if (meets(l) === false) return ['bad', 'Misses limit'];
  return ['quiet', o == null ? 'Within limit' : l == null ? 'Short of goal' : 'Within limit, short of goal'];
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
  host.append(pageHead('Progress and measures', 'How much is linked, how tests are going, and the numbers you track.',
    window.Office.menu(copy)));

  const steps = el('section', { className: 'panel' }, el('h2', {}, window.Kit.icon('measures'), 'Stage coverage'), el('div', { className: 'rows' }, ...(rows.some(r => r.total) ? [] : [el('p', { className: 'quiet', textContent: 'Nothing to track yet. Add a user need to get started.' })]), ...rows.filter(r => r.total).map(({ s: [kind, , words, filter, pair], total, covered }) => {
    const K = KINDS[kind], left = total - covered;
    return el('div', { className: 'gauge' }, el('p', {}, el('b', { className: 'tabular', textContent: `${fmtNum(covered)} of ${count(total, K.one, K.many)}` }), ' ' + (total === 1 ? words.replace(/^have/, 'has').replace(/^were/, 'was').replace('carries them', 'carries it').replace('does them', 'does it') : words)), bar(covered, total),
      el('div', { className: 'row-actions' }, left && filter ? plainBtn(`Show ${fmtNum(left)} missing`, () => app.go(kind, { filter }), `Show ${left} ${K.many} that do not ${words}`) : null, total ? plainBtn('Matrix', () => app.go('matrix', { filter: pair }), `Open matrix: ${K.title} (${words})`) : null));
  })));

  const tests = el('section', { className: 'panel' }, el('h2', {}, window.Kit.icon('tests'), 'Tests and validation'), results(g, 'tests'), results(g, 'validation'));
  const wording = el('section', { className: 'panel' }, el('h2', {}, window.Kit.icon('requirements'), 'Requirement wording'));
  const spots = ['requirements', 'system'].map(kind => {
    const every = g.lists[kind], list = every.filter(e => !g.unfilled(e)), blank = every.length - list.length, K = KINDS[kind], out = el('div', { className: 'subgroup' }, el('h3', { textContent: K.title })); wording.append(out);
    if (!every.length) out.append(el('p', { className: 'small quiet', textContent: `No ${K.many} yet` }));
    if (blank) out.append(el('p', { className: 'small warn' }, `${count(blank, 'was', 'were')} never filled in. `, plainBtn('Show them', () => app.go(kind, { filter: 'blank' }), `Show the ${K.many} that were never filled in`)));
    return { kind, list, K, out };
  });
  const worded = {};
  for (const { kind, list, K, out } of spots) if (list.length) connector.check({ rows: list.map(e => ({ text: textOf(e), rationale: '1', need: '1' })) }).then(({ rows: found }) => {
    const bad = found.filter(r => window.Kit.faults(r).length).length; worded[kind] = [list.length - bad, list.length];
    out.querySelector('h3').after(el('p', {}, el('b', { className: 'tabular', textContent: `${fmtNum(list.length - bad)} of ${count(list.length, K.one, K.many)}` }), ' pass wording rules'), bar(list.length - bad, list.length), ...(bad ? [el('div', { className: 'row-actions' }, plainBtn(`Show ${fmtNum(bad)} to fix`, () => app.go(kind, { filter: 'wording' }), `Show ${bad} ${K.many} with wording issues`))] : []));
  });
  const kinds = new Map(); for (const e of g.lists.system) for (const l of g.labels(e)) if (/requirement$/i.test(l)) kinds.set(l, (kinds.get(l) ?? 0) + 1);
  if (kinds.size) wording.append(el('div', { className: 'subgroup' }, el('h3', { textContent: 'System requirement types' }), el('ul', { className: 'key small tabular' }, ...[...kinds].sort((a, b) => b[1] - a[1]).map(([l, n]) => el('li', { textContent: `${l.replace(/ requirement$/i, '')} ${fmtNum(n)}` })))));

  const M = KINDS.measures, list = g.lists.measures, get = (e, p) => g.attr(e, p) ?? '';
  const tracked = el('section', { className: 'panel' }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { textContent: M.title }), el('p', { className: 'quiet', textContent: M.what })), el('div', { className: 'head-acts' }, ...window.Kit.fileIcons(app, 'measures', () => list), window.Kit.wordBtn('plus', 'Add measure', () => app.create('measures'), { id: 'add' }))));
  if (!list.length) tracked.append(el('p', { className: 'quiet', textContent: 'No measures yet. Example: alert time, limit 5 s, goal 2 s, current 3.4 s.' }));
  else tracked.append(el('div', { className: 'table' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Measure', 'Limit', 'Goal', 'Current', 'Result'].map(t => el('th', { textContent: t, attrs: { scope: 'col' } })))), el('tbody', {}, ...list.map(e => {
    const v = ['Threshold Value', 'Objective Value', 'Projected Value'].map(p => get(e, p)), unit = get(e, 'Units'), [tone, words] = standing(...v);
    return el('tr', {}, el('th', { attrs: { scope: 'row' } }, el('button', { type: 'button', className: 'open', onclick: () => app.edit(e), textContent: title(e), attrs: { 'aria-label': `Open ${title(e)}` } }), ' ', mark(e), refs(app, 'For', e.rels.map(r => g.byId.get(r.targetId)).filter(x => x && ['system', 'requirements'].includes(g.kind(x))))),
      ...v.map(x => el('td', { className: 'tabular', textContent: x === '' ? 'Not set' : `${x} ${unit}`.trim() })), el('td', { className: tone, textContent: words }));
  })))));
  host.append(steps, el('div', { className: 'halves' }, tests, wording), tracked);

  function copy() {
    const percent = (a, b) => b ? Math.round(100 * a / b) : '', some = (title, head, list) => list.length ? [{ title, head, rows: list }] : [];
    return { name: 'Progress and measures', project: app.ctx.project, sections: [
      ...some('Stage coverage', ['Measure', 'Done', 'Out of', 'Percent'], rows.map(({ s, total, covered }) => [`${KINDS[s[0]].title} that ${s[2]}`, covered, total, percent(covered, total)])),
      ...some('Tests and validation', ['Result', 'Tests', 'Validation'], RESULTS.map(([s]) => [SAY[s] ?? s, ...['tests', 'validation'].map(k => g.lists[k].filter(e => g.status(e) === s).length)])),
      ...some('Requirement wording', ['Type', 'Pass the wording rules', 'Out of', 'Percent'], Object.entries(worded).map(([k, [a, b]]) => [KINDS[k].title, a, b, percent(a, b)])),
      ...some('Technical measures', ['Measure', 'Limit', 'Goal', 'Current', 'Units', 'Result'], list.map(e => { const v = ['Threshold Value', 'Objective Value', 'Projected Value'].map(p => get(e, p)); return [title(e), ...v, get(e, 'Units'), standing(...v)[1]]; }))] };
  }
}
window.Views = Object.assign(window.Views ?? {}, { measures });
})();
