// Progress and measures: how much of the path is joined up, how the tests stand, how clear the wording is, and the numbers the team tracks.
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { KINDS, wordsOf } = window.Chain;
const { title, textOf, mark, pageHead, refs, csv, download } = window.Kit;

/* How the validations of a user need went. */
const ran = (g, n) => [n, ...g.checksOf(n)].flatMap(x => g.follows(x, 'validation')).map(v => g.result(v).status);
/* [page, what has to follow it, sentence, filter on that stage's page, matrix that shows it, what is different on a project that follows the standard] */
const STEPS = [
  ['needs', ['requirements'], 'have a stakeholder requirement', 'open', 'requirements-needs'],
  ['requirements', ['system'], 'have a system requirement', 'open', 'system-requirements'],
  ['system', ['functions', 'parts'], 'have a function or part', 'open', 'functions-system', { by: g => e => g.carriers(e).length, words: 'belong to a subsystem', pair: 'M7' }],
  ['functions', ['parts'], 'have a part', 'open', 'parts-functions'],
  ['subsystem', g => e => g.carriers(e).length, 'belong to a subsystem', 'open', 'parts-system'],
  ['requirements', ['checks', 'tests'], 'have a check', 'unchecked', 'checks-requirements'],
  ['system', ['checks', 'tests'], 'have a check', 'unchecked', 'checks-system'],
  ['subsystem', ['checks', 'tests'], 'have a check', 'unchecked', 'checks-system'],
  ['checks', ['tests'], 'have a test', 'open', 'tests-checks', { by: ['tests', 'validation'], words: 'have a test or validation', pair: 'M14' }],
  ['needs', ['validation'], 'were validated with users', null, 'validation-needs', { by: g => n => ran(g, n).includes('Passed') && !ran(g, n).includes('Failed'), pair: 'validation-checks' }],
];
const stepsOf = g => STEPS.map(([kind, by, words, filter, pair, std]) => { const s = { by, words, pair, ...(g.strict && std) }; return [kind, s.by, s.words, filter, s.pair]; });

const num = v => window.Totals.number(/^\s*[\u2212-]?[\d.,]+/.exec(String(v ?? ''))?.[0].replace(/[.,]$/, ''));
/* Where a tracked number stands. Lower is better for a weight or a cost, and when the goal is below the limit. */
function standing(limit, goal, now, light = false) {
  const [l, o, n] = [limit, goal, now].map(num);
  if (n == null) return ['quiet', 'No value yet'];
  if (l == null && o == null) return ['quiet', 'Set a limit first'];
  const down = l != null && o != null && o !== l ? o < l : light, meets = x => x == null ? null : down ? n <= x : n >= x;
  if (meets(o)) return ['good', 'Meets goal'];
  if (meets(l) === false) return ['bad', 'Misses limit'];
  return ['quiet', o == null ? 'Within limit' : l == null ? 'Short of goal' : 'Within limit, short of goal'];
}

function bar(have, want) { const fill = el('span'); fill.style.transform = `scaleX(${want ? have / want : 0})`; return el('div', { className: 'stage-bar', attrs: { 'aria-hidden': 'true' } }, fill); }

function results(g, kind) {
  const { tally, strip, source, say } = window.Rounds, list = g.leaves(g.lists[kind]), parts = tally(list.map(e => g.result(e).status)), K = KINDS[kind], from = source(g, list);
  return el('div', { className: 'subgroup' }, el('div', { className: 'subhead' }, el('h3', { textContent: K.title }), el('p', { className: 'small quiet tabular', textContent: list.length ? `${fmtNum(parts.find(p => p[0] === 'Passed')?.[2] ?? 0)} of ${count(list.length, K.one, K.many)} passed` : `No ${K.many} yet` })),
    ...(list.length ? [strip(parts), el('ul', { className: 'key small tabular' }, ...parts.map(([s, tone, k]) => el('li', { className: 'key-' + tone }, `${say(s)} ${fmtNum(k)}`))), from ? el('p', { className: 'small quiet', textContent: from }) : null] : []));
}

function measures(host, app) {
  const { g } = app.ctx, rows = stepsOf(g).map(s => ({ s, ...g.coverage(s[0], typeof s[1] === 'function' ? s[1](g) : s[1]) }));
  host.append(pageHead('In numbers', '',
    window.Office.menu(copy)));

  const steps = el('section', { className: 'panel' }, el('h2', {}, window.Kit.icon('measures'), 'Stage coverage'), el('div', { className: 'rows' }, ...(rows.some(r => r.total) ? [] : [el('p', { className: 'quiet', textContent: 'Nothing to count yet. Start with a user need.' })]), ...rows.filter(r => r.total).map(({ s: [kind, , words, filter, pair], total, covered }) => {
    const K = wordsOf(kind), left = total - covered;
    return el('div', { className: 'gauge' }, el('p', {}, el('b', { className: 'tabular', textContent: `${fmtNum(covered)} of ${count(total, K.one, K.many)}` }), ' ' + (total === 1 ? words.replace(/^have/, 'has').replace(/^belong/, 'belongs').replace(/^were/, 'was').replace('carries them', 'carries it').replace('does them', 'does it') : words)), bar(covered, total),
      el('div', { className: 'row-actions' }, left && filter ? plainBtn(`Show ${fmtNum(left)} missing`, () => app.go(kind, { filter }), `Show ${left} ${K.many} that do not ${words}`) : null, total ? plainBtn('Matrix', () => app.go('matrix', { filter: pair }), `Open matrix: ${K.title} (${words})`) : null));
  })));

  const tests = el('section', { className: 'panel' }, el('h2', {}, window.Kit.icon('tests'), 'Tests and validation'), results(g, 'tests'), results(g, 'validation'));
  const wording = el('section', { className: 'panel' }, el('h2', {}, window.Kit.icon('requirements'), 'Requirement wording'));
  const spots = ['requirements', 'system', ...(g.on('subsystem').length ? ['subsystem'] : [])].map(kind => {
    const every = g.on(kind), list = every.filter(e => !g.unfilled(e)), blank = every.length - list.length, K = wordsOf(kind), out = el('div', { className: 'subgroup' }, el('h3', { textContent: K.title })); wording.append(out);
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

  const T = window.Totals, t = T.of(app.ctx), weighed = t.can.some(w => T.say(w, t.whole(w)));
  const amounts = el('section', { className: 'panel' }, el('div', { className: 'sechead' }, el('h2', { className: 'panel-head' }, window.Kit.icon('amounts'), 'Weight and cost'), plainBtn(weighed ? 'Open the table' : 'Add weights and costs', () => app.go('amounts'), 'Open the table of weights and costs')),
    weighed ? el('div', { className: 'am-pair' }, ...t.can.map(w => window.Amounts.summary(app, w, filter => app.go('amounts', { filter })))) : el('p', { className: 'quiet', textContent: 'Give each part its weight and cost, and see here if the product stays under its limits.' }));
  /* What the parts add up to, under the number the team wrote down. It is copied only when somebody presses the button. */
  function parts(e) {
    const l = t.limits.find(l => l.item === e); if (!l) return null;
    if (!l.part && !l.whole) return el('p', { className: 'small quiet', textContent: "To compare this with the parts, open it and pick the part it's about." });
    const total = l.part ? t.total(l.part, l.what) : t.whole(l.what), fits = T.fit(l.what, total, l), said = T.say(l.what, total, fits?.unit); if (!said) return null;
    const same = fits && num(get(e, 'Projected Value')) === fits.n, sum = fits && `${fits.n} ${fits.unit}`;
    return el('p', { className: 'small quiet' }, `Parts${l.part ? ` in ${t.inAll(l.part) > 1 ? 'one ' : ''}${title(l.part)}` : ''}: ${said.replace(/^At least/, 'at least')}. `, fits && !same ? plainBtn(`Use ${sum}`, () => use(e, fits), `Use ${sum} from the parts as the current value of ${title(e)}`) : null);
  }
  function use(e, { n, unit }) {
    const p = name => app.ctx.S.property(name, e.classId);
    window.Draft.edit(e, { attrs: { [p('Projected Value')]: String(n), ...(get(e, 'Units') ? {} : { [p('Units')]: unit }) } }); app.refresh(); app.announce(`Current value of ${title(e)} is now ${n} ${unit}, in draft.`);
  }
  const M = KINDS.measures, list = g.lists.measures, get = (e, p) => g.attr(e, p) ?? '';
  const tracked = el('section', { className: 'panel' }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { textContent: M.title }), el('p', { className: 'quiet', textContent: M.what })), el('div', { className: 'head-acts' }, ...window.Kit.fileIcons(app, 'measures', () => list), window.Kit.wordBtn('plus', 'Add measure', () => app.create('measures'), { id: 'add' }))));
  if (!list.length) tracked.append(el('p', { className: 'quiet', textContent: 'No measures yet. Example: alert time, limit 5 s, goal 2 s, current 3.4 s.' }));
  else tracked.append(el('div', { className: 'table' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Measure', 'Limit', 'Goal', 'Current', 'Result'].map(t => el('th', { textContent: t, attrs: { scope: 'col' } })))), el('tbody', {}, ...list.map(e => {
    const v = ['Threshold Value', 'Objective Value', 'Projected Value'].map(p => get(e, p)), unit = get(e, 'Units'), [tone, words] = standing(...v, !!T.about(e.name));
    return el('tr', {}, el('th', { attrs: { scope: 'row' } }, el('button', { type: 'button', className: 'open', onclick: () => app.open(e), textContent: title(e), attrs: { 'aria-label': `Open ${title(e)}` } }), ' ', mark(e), refs(app, 'For', e.rels.map(r => g.byId.get(r.targetId)).filter(x => x && ['system', 'requirements', 'parts'].includes(g.kind(x))))),
      ...v.map((x, i) => el('td', { className: 'tabular' }, x === '' ? 'Not set' : `${x} ${unit}`.trim(), i === 2 ? parts(e) : null)), el('td', { className: tone, textContent: words }));
  })))));
  host.append(steps, el('div', { className: 'halves' }, tests, wording), ...(t.parts.some(p => p !== t.root) && t.can.length ? [amounts] : []), tracked);

  function copy() {
    const tested = ['tests', 'validation'].map(k => g.leaves(g.lists[k])), percent = (a, b) => b ? Math.round(100 * a / b) : '', some = (title, head, list) => list.length ? [{ title, head, rows: list }] : [];
    return { name: 'In numbers', project: app.ctx.project, sections: [
      ...some('Stage coverage', ['Measure', 'Done', 'Out of', 'Percent'], rows.map(({ s, total, covered }) => [`${wordsOf(s[0]).title} that ${s[2]}`, covered, total, percent(covered, total)])),
      { title: 'Tests and validation', text: window.Rounds.source(g, tested.flat()), head: ['Result', 'Tests', 'Validation'], rows: window.Rounds.RESULTS.map(([s]) => [window.Rounds.say(s), ...tested.map(l => l.filter(e => g.result(e).status === s).length)]) },
      ...some('Requirement wording', ['Type', 'Pass the wording rules', 'Out of', 'Percent'], Object.entries(worded).map(([k, [a, b]]) => [wordsOf(k).title, a, b, percent(a, b)])),
      ...some('Technical measures', ['Measure', 'Limit', 'Goal', 'Current', 'Units', 'Result'], list.map(e => { const v = ['Threshold Value', 'Objective Value', 'Projected Value'].map(p => get(e, p)); return [title(e), ...v, get(e, 'Units'), standing(...v, !!T.about(e.name))[1]]; })), ...window.Amounts.copy(app).slice(0, weighed ? 1 : 0)] };
  }
}
window.Views = Object.assign(window.Views ?? {}, { measures });
})();
