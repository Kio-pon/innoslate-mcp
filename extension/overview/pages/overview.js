// The first page: how far the path has come, comments waiting for an answer, the few things to do next, and the next gate.
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { CHAIN, KINDS, sayStep } = window.Chain;
const { title, short, textOf, nameOf, pageHead, row: itemRow, day } = window.Kit;

function path(app) {
  const { g } = app.ctx;
  return el('ol', { id: 'stages', className: 'stepper' }, ...g.overall().map(s => {
    const n = g.on(s.kind).length, [tone, words] = window.Gaps.stateOf(app, s);
    return el('li', { className: s.state === 'done' && tone !== 'good' ? 'part' : s.state, title: sayStep(s), attrs: { 'data-stage': s.kind } }, el('button', { type: 'button', className: 'open', textContent: KINDS[s.kind].title, onclick: () => app.go(s.kind) }), el('span', { className: 'tabular step-n', textContent: fmtNum(n) }), el('span', { className: 'small ' + tone, textContent: words }));
  }));
}

/* What to do next, in the order the lectures teach it: evidence, needs, requirements, their checks, scenarios and functions, then the concept, the parts, and the tests last. A rule of Missing links, or a kind of item that has none yet. */
const ORDER = ['A4', 'A1', 'B1', 'B4.2', 'A2', 'context', 'scenarios', 'steps', 'A15', 'B3', 'functions', 'A9', 'A16', 'A6', 'A7', 'A8', 'A13', 'A18', 'A17',
  'studies', 'B7', 'B5', 'B6.3', 'B4.3', 'parts', 'C9', 'A10', 'A14', 'A5', 'B8', 'B9', 'B10', 'M15', 'M7', 'M9', 'M12', 'B6.4', 'B4.4', 'A3', 'B11', 'B12'];
const FIRST = {
  scenarios: ['Add first scenario', 'Show who uses the system, and what happens step by step.'], functions: ['Add first function', 'Write what the system does, one job at a time.'],
  studies: ['Compare your concepts in a trade study', 'It shows why you picked one design over the others.'], parts: ['Add first part', 'Write what the system is made of, and which part does which function.'],
};
const DO = { A4: t => `Link a source to ${t}`, A1: (t, _, level) => `Link ${t} to the ${level === 1 ? 'need' : 'requirement'} it answers`, B1: t => `Add a stakeholder requirement for ${t}`, B3: t => `Add a requirement for ${t}`, B4: t => `Add a check for ${t}`, B5: t => `Add a system requirement for ${t}`, B7: t => `Add a decision for ${t}`, B11: (t, button) => `${button.replace('Add', 'Add a')} for ${t}` };
/* kind: only what belongs on that page, which is what its items lack and what is to be added there. Home leaves it out and gets everything. */
function nextSteps(app, kind) {
  const { g } = app.ctx, out = [], seen = new Set(), steps = g.overall(), here = (...kinds) => !kind || kinds.includes(kind), failed = steps.filter(s => here(s.kind)).flatMap(s => s.failed), bad = failed[0];
  if (bad) out.push(failed.length > 1 ? { title: `${count(failed.length, 'test')} failed`, note: failed.slice(0, 3).map(title).join(', '), button: 'Show failed tests', go: () => app.go(g.kind(bad), { filter: 'failed' }) }
    : { title: `${title(bad)} failed${g.inRound(bad)}`, note: g.result(bad).actual, button: 'Open test', go: () => app.edit(bad) });
  for (const e of failed) seen.add(e.id);
  if (!g.lists.needs.length && here('needs')) out.push({ title: 'Add first user need', note: 'Every requirement links back to a user need.', button: 'Add user need', go: () => app.create('needs') });
  const adds = x => typeof x.rule.fix.adds === 'function' ? x.rule.fix.adds(g, x.e) : x.rule.fix.adds, by = new Map(), at = k => { const i = ORDER.indexOf(k); return i < 0 ? ORDER.length : i; };
  for (const x of window.Gaps.grouped(window.Gaps.find(app).filter(x => here(g.pageOf(x.e), adds(x))))) { const k = ['B4', 'B6'].includes(x.rule.id) ? `${x.rule.id}.${x.due}` : x.rule.id; if (!by.has(k)) by.set(k, x); }
  for (const k of Object.keys(FIRST)) if (here(k) && g.lists.needs.length && !app.has[k] && window.Flow.ready(app.has, k)) by.set(k, null);
  const draw = window.Diagrams.wanted(app); if (g.lists.needs.length) for (const k in draw) if (here(k === 'steps' ? 'scenarios' : '')) by.set(k, null);
  for (const [k, x] of [...by].sort((a, b) => at(a[0]) - at(b[0]))) {
    if (draw[k]) { out.push(draw[k]); continue; }
    if (!x) { out.push({ title: FIRST[k][0], note: FIRST[k][1], button: k === 'studies' ? 'Open trade studies' : `Add ${KINDS[k].one}`, go: () => k === 'studies' ? app.go(k) : app.create(k) }); continue; }
    const { e } = x.list.find(y => !seen.has(y.e.id)) ?? x.list[0], n = x.list.length, button = window.Gaps.buttonOf(x.rule, g, e); seen.add(e.id);   // another item than the step before, when there is one
    out.push({ title: DO[x.rule.id]?.(title(e), button, g.levelOf(e)) ?? `${title(e)} ${x.rule.name(1)}`, note: n > 1 ? `${window.Gaps.say(x, n)}.` : x.rule.why, button, go: () => x.rule.fix(app, e), all: n > 1 ? () => app.go('gaps', { filter: x.block }) : null });
  }
  /* Validation is with users, about a need. Missing links has no rule for it. */
  const v = steps.find(s => s.kind === 'validation'), e = v?.missing[0];
  if (e && here('validation')) out.push({ title: `Add a validation for ${title(e)}`, note: v.missing.length > 1 ? `${count(v.missing.length, 'user need')} still ${v.missing.length === 1 ? 'has' : 'have'} none.` : 'Show it to the people who asked for it.', button: 'Add validation', go: () => app.create('validation', [e]) });
  const open = steps.filter(s => here(s.kind)).flatMap(s => s.open);
  if (open.length && !window.Rounds.unsure(g, open)) out.push({ title: `Record the result of ${title(open[0])}`, note: open.length > 1 ? `${count(open.length, 'test')} ${window.Rounds.waits(g, open)}.` : `It has ${window.Rounds.waits(g, open).replace('not run', 'not been run')}.`, button: window.Kit.recordWord(g), go: () => app.record(open[0]) });
  return out;
}
window.NextSteps = nextSteps;   // also said after a save, and on the page of each stage
const MOST = 3;
/* The first step stands alone and has the one filled button. The two after it are smaller, beside it. */
const row = (s, first) => {
  const go = el('button', { type: 'button', className: first ? 'main' : '', textContent: s.button, onclick: s.go }), all = s.all ? plainBtn('Show all', s.all, `Show all: ${s.note}`) : null;
  return el('li', { className: 'next-row' }, el('div', { className: 'next-copy' }, el('p', { dir: 'auto', textContent: s.title }), s.note ? el('p', { className: 'small quiet next-note clamp', dir: 'auto', textContent: s.note }) : null), el('div', { className: 'row-acts' }, ...(first ? [go, all] : [all, go]).filter(Boolean)));
};
const inOrder = ([first, ...rest]) => [el('ol', { className: 'next-first' }, row(first, true)), rest.length ? el('div', { className: 'next-rest' }, el('h3', { textContent: 'After that' }), el('ol', { start: 2 }, ...rest.map(s => row(s)))) : null].filter(Boolean);

/* The gate the team works towards, counted by What to hand in. */
function gate(app) {
  const n = window.Handin.next(app), left = n.left.slice(0, 3).map(d => d.name);
  return el('section', { className: 'panel', id: 'next-gate' }, el('div', { className: 'sechead' }, el('h2', { className: 'panel-head' }, window.Kit.icon('handin'), 'Next gate'), plainBtn('View list', () => { (app.state.handin ??= {}).gate = n.gate; app.go('handin'); }, `View the list for gate ${n.gate}`)),
    el('p', {}, el('b', { textContent: `Gate ${n.gate}, week ${n.week}` }), `, ${n.about[0].toLowerCase()}${n.about.slice(1)}`), el('p', { className: n.left.length ? '' : 'good', textContent: `${n.ready} of ${n.of} ready` }),
    left.length ? el('p', { className: 'small quiet', textContent: `Not ready: ${left.join(', ')}${n.left.length > 3 ? `, and ${n.left.length - 3} more` : ''}.` }) : null);
}

/* What the team changed last, so nobody has to ask who is working on what. */
function recent(app) {
  const list = app.ctx.g.shown.filter(e => e.modified && !e.draft).sort((a, b) => b.modified - a.modified).slice(0, 3);
  if (!list.length) return null;
  return el('section', { className: 'panel', id: 'recent' }, el('div', { className: 'sechead' }, el('h2', { className: 'panel-head' }, window.Kit.icon('reload'), 'Changed last'), plainBtn('Show all', () => { app.state.all = { kind: 'all', query: '', order: 'changed', who: '', label: '' }; app.go('all'); }, 'Show all items, newest change first')),
    el('div', { className: 'rows' }, ...list.map(e => itemRow({ name: [el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.edit(e) })], main: [el('p', { className: 'small quiet', textContent: `${day(e.modified)}${e.modifiedBy ? `, by ${e.modifiedBy}` : ''}` })] }))));
}

function overview(host, app) {
  window.Jira.load(app);   // who a comment is for, and by when
  const { g, project } = app.ctx, reload = window.Kit.iconBtn('reload', 'Reload project', async () => { reload.disabled = true; await app.load(true); }, { id: 'reload', className: 'box' });
  /* The name of the project and nothing else, except when only a part of it is counted below. */
  host.append(pageHead(project, !app.focus ? '' : app.focus.id === 'rest' ? 'Only the items not linked to a user needs document' : `Only ${title(app.focus)}`, reload));
  const waiting = [window.Welcome.reminder(app), window.Comments.panel(app), window.Jira.panel(app)].filter(Boolean);
  if (!CHAIN.some(k => g.lists[k].length)) return void host.append(...waiting, ...window.Views.guide.first(app));
  host.append(el('section', { className: 'panel' }, el('div', { className: 'sechead' }, el('h2', { textContent: 'Your project so far' }), g.lists.needs.length ? plainBtn('View stories', () => app.go('story')) : null), path(app)), ...waiting);

  const list = el('div', { id: 'next-list', className: 'next-list' }), steps = nextSteps(app).slice(0, MOST);
  const head = el('h2', { className: 'panel-head' }, window.Kit.icon('check-page'), 'Do this next'), draw = () => list.replaceChildren(head, ...inOrder(steps.length ? steps : [{ title: 'Every user need is linked, tested, and validated.', note: "Open Documents and files when you're ready to export your report.", button: 'Open documents', go: () => app.go('documents') }]));
  draw();
  host.append(el('section', { className: 'panel' }, list), el('div', { className: 'halves' }, ...[gate(app), recent(app)].filter(Boolean)));

  const worded = ['requirements', 'system'].flatMap(k => g.lists[k]);
  if (steps.length < MOST && worded.length) connector.check({ rows: worded.map(e => ({ text: textOf(e), rationale: '1', need: '1' })) }).then(({ rows }) => {
    const bad = worded.filter((_, i) => window.Kit.faults(rows[i]).length); if (!bad.length) return;
    steps.push({ title: `Fix wording for ${count(bad.length, 'requirement')}`, note: bad.slice(0, 3).map(short).join(', ') + (bad.length > 3 ? ` and ${fmtNum(bad.length - 3)} more` : ''), button: 'View items', go: () => app.go(g.pageOf(bad[0]), { filter: 'wording' }) }); draw();
  });
}
window.Views = Object.assign(window.Views ?? {}, { overview });
window.Kit.stages = path;
})();
