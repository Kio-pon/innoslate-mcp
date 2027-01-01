// Risks on a five by five matrix with the list under it, then the open questions.
(() => {
const { $, el, plainBtn, count, renderPaged } = window.OverviewUI;
const { KINDS, LINKS } = window.Chain;
const { title, short, nameOf, row, mark, relId, byNumber } = window.Kit;

/* The kinds one link of a risk or an open question can go to, as chain.js has them. */
const reach = (from, rel) => LINKS.filter(l => l[0] === from && l[2] === rel).map(l => l[1]);
/* Items at the other end of one kind of link. */
const linked = (app, e, rel) => { const id = relId(app.ctx.S, rel); return [...new Set(e.rels.filter(r => r.relationId === id).map(r => app.ctx.g.byId.get(r.targetId)).filter(Boolean))].sort(byNumber); };
/* Those items by name. These lists are short, and a bare number tells a first-time reader nothing. */
function linkLine(app, word, list, none) {
  if (!list.length) return none ? el('p', { className: 'small warn', textContent: none }) : null;
  return el('p', { className: 'small refs' }, el('span', { className: 'quiet', textContent: word + ' ' }), ...list.slice(0, 6).flatMap((e, i) => [i ? ', ' : null, el('button', { type: 'button', className: 'ref', dir: 'auto', textContent: title(e), onclick: () => app.open(e) })]), list.length > 6 ? ` and ${list.length - 6} more` : null);
}
/* The same line with a way to change it on the spot: tick the items, and the links go in the draft. */
function linkEdit(app, e, word, rel, kinds, none, ask) {
  const { g, S } = app.ctx, id = relId(S, rel), list = linked(app, e, rel).filter(x => kinds.includes(g.kind(x))), line = linkLine(app, word, list, none) ?? el('p', { className: 'small refs' }, el('span', { className: 'quiet', textContent: word }));
  if (id == null) return line;
  const b = window.Kit.iconBtn('link', `${word}: change links of ${title(e)}`, () => window.Linked.choose(app, { name: ask, kinds, picked: list.map(x => x.id), not: new Set([e]), onDone(more, less) {
    if (!more.length && !less.length) return;
    window.Draft.batch(() => { for (const to of more) window.Draft.link(e.id, id, to, S.back(id)); for (const to of less) window.Draft.unlink(e.id, id, to, S.back(id)); });
    app.refresh(); app.announce('Links changed in draft.'); document.getElementById(b.id)?.focus();
  } }), { tip: ask, className: 'small-btn go', id: `link-${e.id}-${id}` });
  line.classList.add('with-link'); line.append(b); return line;
}
const said = (tone, textContent) => el('span', { className: 'status ' + tone, textContent });
const openBtn = (app, e, go = () => app.open(e)) => el('button', { type: 'button', className: 'open', id: 'open-' + e.id, onclick: go, attrs: { 'aria-label': `Open ${title(e)}` } }, el('span', { className: 'num', textContent: e.number }), (e.number && nameOf(e) ? ' ' : '') + (nameOf(e) || (e.number ? '' : 'Untitled item')));
/* The id lets the page put the focus back here after the form closes and the list is drawn again. */
const editBtn = (app, e, label = 'Edit') => Object.assign(plainBtn(label, () => app.edit(e), `${label.split(' ')[0]} ${title(e)}`), { id: 'edit-' + e.id });
/* The text without the address of its Jira ticket, which has a line of its own. */
const wordsOf = e => window.Jira.wordsOf(e);
const words = v => v == null ? '' : connector.plain(String(v));

/* ---------- where a risk sits ---------- */
const LEVEL = { high: ['High', 'bad'], medium: ['Medium', 'warn'], low: ['Low', 'good'] };
const percent = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
/* Steps of 20 percent. A value on an edge goes up, and 100 belongs to the last step. */
const bin = v => Math.max(0, Math.min(4, Math.floor(v / 20)));
const levelOf = (p, c) => p + c >= 6 ? 'high' : p + c >= 3 ? 'medium' : 'low';
const range = i => `${i * 20} to ${i * 20 + 20}`;
function read(g, e) {
  const p = percent(g.attr(e, 'Probability')), c = percent(g.attr(e, 'Consequence')), status = g.isOpen(e) ? 'Open' : g.settledBy(e).length ? 'Settled' : g.attr(e, 'Status'), rated = p != null && c != null;
  return { e, p, c, status, rated, open: g.isOpen(e), cell: rated ? `${bin(p)}-${bin(c)}` : '', level: rated ? levelOf(bin(p), bin(c)) : '' };
}
const sayCell = cell => { const [p, c] = cell.split('-').map(Number); return `Probability ${range(p)}%, impact ${range(c)}%`; };

function matrix(st, live, onPick) {
  const at = cell => live.filter(r => r.cell === cell);
  const button = (p, c) => {
    const cell = `${p}-${c}`, here = at(cell), level = levelOf(p, c), names = here.map(r => short(r.e));
    return el('td', {}, el('button', { type: 'button', id: 'rk-' + cell, className: `rk-cell ${level}`, tabIndex: st.at === cell ? 0 : -1, onclick: () => onPick(cell), onfocus: () => move(cell),
      attrs: { 'aria-pressed': String(st.cell === cell), 'aria-label': `${sayCell(cell)}, ${LEVEL[level][0].toLowerCase()} risk, ${count(here.length, 'risk')}${names.length ? ': ' + names.join(', ') : ''}` } },
      el('span', { className: 'rk-nums' }, ...names.slice(0, names.length > 4 ? 3 : 4).map(n => el('span', { textContent: n })), names.length > 4 ? el('span', { className: 'rk-more', textContent: `${names.length - 3} more` }) : null),
      el('span', { className: 'rk-word ' + LEVEL[level][1], textContent: LEVEL[level][0] })));
  };
  const move = cell => { if (st.at === cell) return; $('rk-' + st.at)?.setAttribute('tabindex', '-1'); st.at = cell; $('rk-' + cell).tabIndex = 0; };
  const table = el('table', { className: 'rk-matrix', attrs: { 'aria-label': 'Risk matrix. Use arrow keys to move between cells.' } },
    el('tbody', {}, ...[4, 3, 2, 1, 0].map(p => el('tr', {}, p === 4 ? el('th', { rowSpan: 5, className: 'rk-up', scope: 'rowgroup' }, el('span', { textContent: 'Probability' })) : null, el('th', { scope: 'row', textContent: range(p) + '%' }), ...[0, 1, 2, 3, 4].map(c => button(p, c)))),
      el('tr', {}, el('td', { colSpan: 2 }), ...[0, 1, 2, 3, 4].map(c => el('th', { scope: 'col', textContent: range(c) + '%' }))),
      el('tr', {}, el('td', { colSpan: 2 }), el('th', { colSpan: 5, scope: 'colgroup', className: 'rk-along', textContent: 'Impact' }))));
  table.onkeydown = ev => {
    const step = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[ev.key];
    if (!step || !ev.target.closest('.rk-cell')) return;
    ev.preventDefault();
    const [p, c] = st.at.split('-').map((n, i) => Math.max(0, Math.min(4, Number(n) + step[i])));
    $(`rk-${p}-${c}`).focus();
  };
  return table;
}

function riskRow(app, r) {
  const { g } = app.ctx, { e } = r, after = words(g.attr(e, 'Consequence Description')), less = linked(app, e, 'mitigated by');
  return row({ id: e.id, text: wordsOf(e) === nameOf(e) ? '' : wordsOf(e),
    name: [openBtn(app, e), !r.open ? said('quiet', r.status) : r.rated ? said(LEVEL[r.level][1], LEVEL[r.level][0] + ' risk') : said('warn', 'Unrated'), mark(e)],
    acts: [editBtn(app, e, r.open && !r.rated ? 'Set rating' : 'Edit')],
    main: [after ? el('p', { className: 'row-text', dir: 'auto' }, el('span', { className: 'quiet', textContent: 'Impact: ' }), after) : null,
    r.p != null || r.c != null ? el('p', { className: 'small quiet tabular', textContent: `Probability ${r.p == null ? 'not set' : r.p + '%'}, impact ${r.c == null ? 'not set' : r.c + '%'}${r.open ? ', open' : ''}` }) : null],
    side: [linkEdit(app, e, 'Affects', 'caused by', reach('risks', 'caused by'), r.open ? 'Affects nothing yet' : '', 'What does this risk affect?'),
      linkEdit(app, e, 'Reduced by', 'mitigated by', reach('risks', 'mitigated by'), r.open && r.level === 'high' && !less.length ? 'Nothing reduces this high risk yet' : '', 'What reduces this risk?'),
      linkLine(app, 'Settled by', g.settledBy(e)), window.Jira.line(app, e)].filter(Boolean) });
}

/* ---------- open questions ---------- */
const URGENT = ['Critical', 'Serious'];
function questions(app) {
  const { g } = app.ctx, K = KINDS.issues, list = el('div', { className: 'rows' });
  const done = e => !g.isOpen(e);   // the one nobody has touched for longest comes first
  const all = g.lists.issues.slice().sort((a, b) => done(a) - done(b) || (a.modified ?? Infinity) - (b.modified ?? Infinity) || byNumber(a, b)), left = all.filter(e => !done(e)).length;
  const box = el('section', { className: 'panel', attrs: { 'aria-labelledby': 'iss-h' } },
    el('div', { className: 'sechead' }, el('div', {}, el('h2', { id: 'iss-h', textContent: K.title }), el('p', { className: 'small quiet', textContent: all.length ? `${left} of ${count(all.length, 'question')} open` : K.what })), el('div', { className: 'head-acts' }, ...window.Kit.fileIcons(app, 'issues', () => all), window.Kit.wordBtn('plus', 'Add open question', () => app.create('issues'), { id: 'add-issue' }))), list);
  renderPaged(list, all, el('p', { textContent: `Example: ${K.example}` }), e => {
    const priority = g.attr(e, 'Priority'), settled = g.settledBy(e), status = g.standing(e);
    return row({ id: e.id, text: wordsOf(e) === nameOf(e) ? '' : wordsOf(e),
      name: [openBtn(app, e), said(done(e) ? 'good' : 'quiet', status), priority ? said(!done(e) && URGENT.includes(priority) ? 'bad' : 'quiet', `${priority} priority`) : null, !done(e) && e.modified ? said('quiet', `last changed ${window.Kit.day(e.modified)}`) : null, mark(e)],
      acts: [editBtn(app, e)], side: [linkEdit(app, e, 'About', 'caused by', reach('issues', 'caused by'), '', 'What is this question about?'), linkLine(app, 'Settled by', settled), window.Jira.line(app, e)] });
  }, { onAnnounce: app.announce });
  return box;
}

window.Views = Object.assign(window.Views ?? {}, { risks(host, app) {
  const { g } = app.ctx, K = KINDS.risks, st = app.state.risks ??= { cell: '', at: '4-4', bare: false };
  window.Jira.load(app);
  host.append(window.Kit.pageHead('Risks and open questions', K.what, ...window.Kit.fileIcons(app, 'risks', () => all.length ? shown().map(r => r.e) : [], { top: true }), window.Kit.wordBtn('plus', 'Add risk', () => app.create('risks'), { className: g.lists.risks.length ? 'main' : '', id: 'add' })));
  const all = g.lists.risks.map(e => read(g, e)), live = all.filter(r => r.open && r.rated).sort((a, b) => b.p * b.c - a.p * a.c), unrated = all.filter(r => r.open && !r.rated), closed = all.filter(r => !r.open);
  if (!all.length) {
    host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h2', { textContent: 'No risks yet' }), el('p', { textContent: `Example: ${K.nameExample}. ${K.example}` }), el('button', { type: 'button', className: 'main', textContent: 'Add first risk', onclick: () => app.create('risks') }))), questions(app));
    return;
  }

  const head = el('h2', { id: 'rk-h' }), showAll = plainBtn('Show all risks', () => pick('')), alone = plainBtn('', () => { st.bare = !st.bare; draw(); app.announce(`Showing ${count(shown().length, 'risk')}.`); }),
    here = window.Kit.wordBtn('plus', 'Add risk here', () => { const [p, c] = st.cell.split('-').map(n => Number(n) * 20 + 10), id = n => app.ctx.S.property(n, app.ctx.S.classId('Risk')); app.create('risks', [], { attrs: { [id('Probability')]: p, [id('Consequence')]: c } }); }, { id: 'add-here' }), list = el('div', { className: 'rows' });
  const pick = cell => {
    const was = st.cell; st.cell = cell && cell !== was ? cell : '';
    for (const c of [was, st.cell]) if (c) $('rk-' + c).setAttribute('aria-pressed', String(c === st.cell));
    if (!cell && was) $('rk-' + was).focus();   // the button that was pressed is about to go
    draw(); app.announce(`Showing ${count(shown().length, 'risk')}.`);
    if (st.cell && matchMedia('(max-width: 1180px)').matches) app.jumpTo('rk-h');   // the list is far below the matrix there
  };
  const less = relId(app.ctx.S, 'mitigated by'), bare = r => !r.e.rels.some(l => l.relationId === less);
  const shown = () => (st.cell ? live.filter(r => r.cell === st.cell) : [...live, ...unrated, ...closed]).filter(r => !st.bare || bare(r));
  const draw = () => {
    const rows = shown();
    showAll.hidden = here.hidden = !st.cell; head.textContent = st.cell ? `${sayCell(st.cell)}: ${count(rows.length, 'risk')}` : st.bare ? `Nothing reduces these risks (${rows.length})` : `All risks (${rows.length})`;
    alone.hidden = !st.bare && !all.some(bare); alone.textContent = st.bare ? 'Show the others too' : `Nothing reduces it (${all.filter(bare).length})`; alone.setAttribute('aria-pressed', String(st.bare));
    renderPaged(list, rows, el('p', { className: 'quiet', textContent: st.bare && !st.cell ? 'Something reduces every risk.' : 'No open risks in this cell.' }), r => riskRow(app, r), { onAnnounce: app.announce });
  };
  const many = k => live.filter(r => r.level === k).length;
  host.append(el('div', { className: 'rk-page' }, el('section', { className: 'panel rk-top', attrs: { 'aria-label': 'Risk matrix' } }, matrix(st, live, pick),
    el('div', { className: 'rk-side' }, el('h2', { textContent: 'Open risks' }),
      el('ul', { className: 'rk-count' }, ...Object.entries(LEVEL).map(([k, [word, tone]]) => el('li', {}, el('b', { className: 'tabular', textContent: String(many(k)) }), said(tone, word.toLowerCase())))),
      el('p', { className: 'small quiet', textContent: 'Pick a cell to see only the risks in that range.' }),
      unrated.length ? el('div', {}, el('h3', { textContent: 'Unrated' }), el('p', { className: 'small quiet', textContent: `${unrated.length === 1 ? 'This risk needs' : 'These risks need'} a probability and an impact before ${unrated.length === 1 ? 'it goes' : 'they go'} in the matrix.` }), linkLine(app, '', unrated.map(r => r.e))) : null,
      closed.length ? el('p', { className: 'small quiet', textContent: `${count(closed.length, 'risk')} hidden from the matrix because ${closed.length === 1 ? 'it is' : 'they are'} settled or closed.` }) : null)),
  el('section', { className: 'panel', attrs: { 'aria-labelledby': 'rk-h' } }, el('div', { className: 'sechead' }, head, el('div', { className: 'head-acts' }, alone, showAll, here)), list)), questions(app));
  draw();
} });
Object.assign(window.Kit, { linked, linkLine, linkEdit, openBtn, editBtn });
})();
