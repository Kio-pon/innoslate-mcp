// The first page: how far the path has come, the few things to do next, and comments waiting for an answer.
(() => {
const { el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { CHAIN, KINDS, rank, sayStep } = window.Chain;
const { title, short, textOf, nameOf, pageHead, row: itemRow, day } = window.Kit;

/* What a stage still needs, in two or three words. */
function left(s, n) {
  if (s.failed.length) return ['bad', `${fmtNum(s.failed.length)} failed`];
  if (s.state === 'waiting') return n ? ['warn', 'Not linked yet'] : ['quiet', 'Later stage'];
  if (s.missing.length) return n ? ['warn', `${fmtNum(s.missing.length)} missing`] : ['quiet', 'Not started'];
  if (s.open.length) return ['warn', `${fmtNum(s.open.length)} not run yet`];
  return s.state === 'done' ? ['good', 'Complete'] : ['quiet', 'Not started'];
}
function path(app) {
  const { g } = app.ctx;
  return el('ol', { id: 'stages', className: 'stepper' }, ...g.overall().map(s => {
    const n = g.lists[s.kind].length, [tone, words] = left(s, n);
    return el('li', { className: s.state, title: sayStep(s), attrs: { 'data-stage': s.kind } }, el('button', { type: 'button', className: 'open', textContent: KINDS[s.kind].title, onclick: () => app.go(s.kind) }), el('span', { className: 'tabular step-n', textContent: fmtNum(n) }), el('span', { className: 'small ' + tone, textContent: words }));
  }));
}

/* Failures first, then the gaps in the order of the path. One item is named once, however many stages it still lacks. */
function nextSteps(app) {
  const { g } = app.ctx, out = [], seen = new Set(), steps = g.overall(), add = (e, step) => { if (!e || !seen.has(e.id)) { if (e) seen.add(e.id); out.push(step); } };
  const failed = steps.flatMap(s => s.failed), bad = failed[0];
  for (const e of failed) seen.add(e.id);
  if (bad) out.push(failed.length > 1 ? { title: `${count(failed.length, 'test')} failed`, note: failed.slice(0, 3).map(title).join(', '), button: 'Show failed tests', go: () => app.go(g.kind(bad), { filter: 'failed' }) }
    : { title: `${title(bad)} failed`, note: connector.plain(String(g.attr(bad, 'Actual Result') ?? '')), button: 'Open test', go: () => app.edit(bad) });
  const loose = g.leaves(g.lists.requirements).filter(r => !g.family(r).some(x => g.comesFrom(x).length));
  if (loose.length) add(loose[0], { title: `Link ${title(loose[0])} to a user need`, note: loose.length > 1 ? `${fmtNum(loose.length)} requirements come from no user need.` : '', button: 'Open requirement', go: () => app.edit(loose[0]) });
  for (const s of steps) {
    const e = s.missing.find(x => !seen.has(x.id)), one = KINDS[s.kind].one;
    for (const x of s.missing) if (x !== e) seen.add(x.id);   // an item that lacks this stage is not asked for a later one yet
    if (e) add(e, { title: `Add a ${one} for ${title(e)}`, note: s.missing.length > 1 ? `${fmtNum(s.missing.length)} ${KINDS[g.kind(e)].many} still have none.` : textOf(e) === e.name ? '' : textOf(e), button: `Add ${one}`, go: () => app.create(s.kind, [e]) });
  }
  return out;
}
const MOST = 3;
const row = (s, first) => el('li', { className: 'next-row' }, el('div', { className: 'next-copy' }, el('p', { dir: 'auto', textContent: s.title }), s.note ? el('p', { className: 'small quiet next-note clamp', dir: 'auto', textContent: s.note }) : null), el('button', { type: 'button', className: first ? 'main' : '', textContent: s.button, onclick: s.go }));

function comments(app) {
  const { g } = app.ctx, seen = new Set(g.shown.map(e => e.id)), open = app.ctx.comments.filter(c => !c.resolved && seen.has(c.entityId)).sort((a, b) => b.date - a.date), list = el('div', { className: 'rows' });
  if (!open.length) return null;
  renderPaged(list, open, null, c => {
    const e = g.byId.get(c.entityId);
    return itemRow({ main: [el('p', { className: 'small quiet', textContent: `${c.by} on ${short(e)}, ${day(c.date)}` }), el('p', { className: 'row-text', dir: 'auto', textContent: c.text })], acts: [plainBtn('Reply', () => app.edit(e, { focus: 'comments' }), `Reply to comment on ${title(e)}`)] });
  }, { pageSize: 5, onAnnounce: app.announce });
  return el('section', { className: 'panel', id: 'comments' }, el('h2', {}, window.Kit.icon('comment'), `Open comments (${fmtNum(open.length)})`), list);
}

/* What the team changed last, so nobody has to ask who is working on what. */
function recent(app) {
  const list = app.ctx.g.shown.filter(e => e.modified && !e.draft).sort((a, b) => b.modified - a.modified).slice(0, 6);
  if (!list.length) return null;
  return el('section', { className: 'panel', id: 'recent' }, el('div', { className: 'sechead' }, el('h2', { className: 'panel-head' }, window.Kit.icon('reload'), 'Changed last'), plainBtn('Show all', () => { app.state.all = { kind: 'all', query: '', order: 'changed', who: '', label: '' }; app.go('all'); }, 'Show all items, newest change first')),
    el('div', { className: 'rows' }, ...list.map(e => itemRow({ name: [el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.edit(e) })], main: [el('p', { className: 'small quiet', textContent: `${day(e.modified)}${e.modifiedBy ? `, by ${e.modifiedBy}` : ''}` })] }))));
}

function overview(host, app) {
  const { g, project } = app.ctx, reload = window.Kit.iconBtn('reload', 'Reload project', async () => { reload.disabled = true; await app.load(true); }, { id: 'reload', className: 'box' });
  host.append(pageHead('Project overview', !app.focus ? project : app.focus.id === 'rest' ? `${project}, items linked to no user needs document` : `${project}, only ${title(app.focus)}`, reload));
  if (!CHAIN.some(k => g.lists[k].length)) return void host.append(...window.Views.guide.first(app));

  const needs = g.leaves(g.lists.needs), done = needs.filter(n => !g.story(n).stop).length;
  host.append(el('section', { className: 'panel' }, el('div', { className: 'sechead' }, el('h2', { textContent: needs.length ? `${fmtNum(done)} of ${count(needs.length, 'user need')} ${needs.length === 1 ? 'goes' : 'go'} all the way through validation` : 'Project stages' }), needs.length ? plainBtn('View stories', () => app.go('story')) : null), path(app)));

  const list = el('ol', { id: 'next-list', className: 'next-list' }), steps = nextSteps(app).slice(0, MOST);
  const draw = () => list.replaceChildren(...(steps.length ? steps.map((s, i) => row(s, !i)) : [row({ title: 'Every user need is linked, tested, and validated.', note: 'Open Documents and files when you are ready to export your report.', button: 'Open documents', go: () => app.go('documents') }, true)]));
  if (!g.lists.needs.length) steps.unshift({ title: 'Add first user need', note: 'Every requirement links back to a user need.', button: 'Add user need', go: () => app.create('needs') });
  draw();
  host.append(el('section', { className: 'panel' }, el('h2', {}, window.Kit.icon('check-page'), 'What to do next'), list), el('div', { className: 'halves' }, ...[comments(app), recent(app)].filter(Boolean)));

  const worded = ['requirements', 'system'].flatMap(k => g.lists[k]);
  if (steps.length < MOST && worded.length) connector.check({ rows: worded.map(e => ({ text: textOf(e), rationale: '1', need: '1' })) }).then(({ rows }) => {
    const bad = worded.filter((_, i) => window.Kit.faults(rows[i]).length); if (!bad.length) return;
    steps.push({ title: `Fix wording for ${count(bad.length, 'requirement')}`, note: bad.slice(0, 3).map(short).join(', ') + (bad.length > 3 ? ` and ${fmtNum(bad.length - 3)} more` : ''), button: 'View items', go: () => app.go(g.kind(bad[0]), { filter: 'wording' }) }); draw();
  });
}
window.Views = Object.assign(window.Views ?? {}, { overview });
})();
