// Risks on a five by five matrix with the list under it, then the open questions.
(() => {
const { $, el, plainBtn, count, renderPaged } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, short, textOf, mark, relId, byNumber } = window.Kit;

/* Items at the other end of one kind of link. */
const linked = (app, e, rel) => { const id = relId(app.ctx.S, rel); return [...new Set(e.rels.filter(r => r.relationId === id).map(r => app.ctx.g.byId.get(r.targetId)).filter(Boolean))].sort(byNumber); };
/* Those items by name. These lists are short, and a bare number tells a first-time reader nothing. */
function linkLine(app, word, list, none) {
  if (!list.length) return none ? el('p', { className: 'small warn', textContent: none }) : null;
  return el('p', { className: 'small refs' }, el('span', { className: 'quiet', textContent: word + ' ' }), ...list.slice(0, 6).flatMap((e, i) => [i ? ', ' : null, el('button', { type: 'button', className: 'ref', dir: 'auto', textContent: title(e), onclick: () => app.edit(e) })]), list.length > 6 ? ` and ${list.length - 6} more` : null);
}
const said = (tone, textContent) => el('span', { className: 'status ' + tone, textContent });
const openBtn = (app, e, go = () => app.edit(e)) => el('button', { type: 'button', className: 'open', id: 'open-' + e.id, onclick: go, attrs: { 'aria-label': `Open ${title(e)}` } }, el('span', { className: 'num', textContent: e.number || 'No number' }), e.name ? ' ' + e.name : '');
/* The id lets the page put the focus back here after the form closes and the list is drawn again. */
const editBtn = (app, e, label = 'Edit') => Object.assign(plainBtn(label, () => app.edit(e), `${label.split(' ')[0]} ${title(e)}`), { id: 'edit-' + e.id });
const words = v => v == null ? '' : connector.plain(String(v));

/* ---------- where a risk sits ---------- */
const CLOSED = ['Resolved', 'Declined', 'Duplicate'];
const LEVEL = { high: ['High', 'bad'], medium: ['Medium', 'warn'], low: ['Low', 'good'] };
const percent = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
/* Steps of 20 percent. A value on an edge goes up, and 100 belongs to the last step. */
const bin = v => Math.max(0, Math.min(4, Math.floor(v / 20)));
const levelOf = (p, c) => p + c >= 6 ? 'high' : p + c >= 3 ? 'medium' : 'low';
const range = i => `${i * 20} to ${i * 20 + 20}`;
function read(g, e) {
  const p = percent(g.attr(e, 'Probability')), c = percent(g.attr(e, 'Consequence')), status = g.attr(e, 'Status') || 'Open', rated = p != null && c != null;
  return { e, p, c, status, rated, open: !CLOSED.includes(status), cell: rated ? `${bin(p)}-${bin(c)}` : '', level: rated ? levelOf(bin(p), bin(c)) : '' };
}
const sayCell = cell => { const [p, c] = cell.split('-').map(Number); return `Probability ${range(p)}%, consequence ${range(c)}%`; };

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
  const table = el('table', { className: 'rk-matrix', attrs: { 'aria-label': 'Risk matrix. Use the arrow keys to move between squares.' } },
    el('tbody', {}, ...[4, 3, 2, 1, 0].map(p => el('tr', {}, p === 4 ? el('th', { rowSpan: 5, className: 'rk-up', scope: 'rowgroup' }, el('span', { textContent: 'Probability' })) : null, el('th', { scope: 'row', textContent: range(p) + '%' }), ...[0, 1, 2, 3, 4].map(c => button(p, c)))),
      el('tr', {}, el('td', { colSpan: 2 }), ...[0, 1, 2, 3, 4].map(c => el('th', { scope: 'col', textContent: range(c) + '%' }))),
      el('tr', {}, el('td', { colSpan: 2 }), el('th', { colSpan: 5, scope: 'colgroup', className: 'rk-along', textContent: 'Consequence' }))));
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
  return el('article', { className: 'row', attrs: { 'data-id': String(e.id) } },
    el('div', { className: 'row-top' },
      el('div', { className: 'row-id' }, openBtn(app, e), !r.open ? said('quiet', r.status) : r.rated ? said(LEVEL[r.level][1], LEVEL[r.level][0] + ' risk') : said('warn', 'Not rated yet'), mark(e)),
      el('div', { className: 'row-actions' }, editBtn(app, e, r.open && !r.rated ? 'Rate it' : 'Edit'))),
    textOf(e) && textOf(e) !== e.name ? el('p', { className: 'row-text', dir: 'auto', textContent: textOf(e) }) : null,
    after ? el('p', { className: 'row-text', dir: 'auto' }, el('span', { className: 'quiet', textContent: 'If it happens: ' }), after) : null,
    r.p != null || r.c != null ? el('p', { className: 'small quiet tabular', textContent: `Probability ${r.p == null ? 'not set' : r.p + '%'}, consequence ${r.c == null ? 'not set' : r.c + '%'}${r.open ? ', open' : ''}` }) : null,
    linkLine(app, 'Threatens', linked(app, e, 'caused by'), r.open ? 'Not linked to what it threatens yet' : ''),
    linkLine(app, 'Reduced by', less, r.open && r.level === 'high' ? 'Nothing reduces this high risk yet. Edit it and pick something under "Reduced by".' : ''));
}

/* ---------- open questions ---------- */
const PRIORITY = ['Critical', 'Serious', 'Moderate', 'Minor', 'Negligible'], URGENT = ['Critical', 'Serious'];
function questions(app) {
  const { g } = app.ctx, K = KINDS.issues, list = el('div', { className: 'rows' });
  const at = e => { const n = PRIORITY.indexOf(g.attr(e, 'Priority')); return n < 0 ? PRIORITY.length : n; }, done = e => g.attr(e, 'Status') === 'Closed';
  const all = g.lists.issues.slice().sort((a, b) => done(a) - done(b) || at(a) - at(b) || byNumber(a, b)), left = all.filter(e => !done(e)).length;
  const box = el('section', { className: 'panel', attrs: { 'aria-labelledby': 'iss-h' } },
    el('div', { className: 'sechead' }, el('div', {}, el('h2', { id: 'iss-h', textContent: K.title }), el('p', { className: 'small quiet', textContent: all.length ? `${left} of ${count(all.length, 'question')} still open` : K.what })), el('button', { type: 'button', id: 'add-issue', textContent: 'Add open question', onclick: () => app.create('issues') })), list);
  renderPaged(list, all, el('p', { textContent: `Example: ${K.example}` }), e => {
    const priority = g.attr(e, 'Priority'), status = g.attr(e, 'Status') || 'Open';
    return el('article', { className: 'row', attrs: { 'data-id': String(e.id) } },
      el('div', { className: 'row-top' }, el('div', { className: 'row-id' }, openBtn(app, e), said(done(e) ? 'good' : 'quiet', status), priority ? said(!done(e) && URGENT.includes(priority) ? 'bad' : 'quiet', `${priority} priority`) : done(e) ? null : said('quiet', 'No priority set'), mark(e)),
        el('div', { className: 'row-actions' }, editBtn(app, e))),
      textOf(e) && textOf(e) !== e.name ? el('p', { className: 'row-text', dir: 'auto', textContent: textOf(e) }) : null,
      linkLine(app, 'About', linked(app, e, 'caused by')));
  }, { onAnnounce: app.announce });
  return box;
}

window.Views = Object.assign(window.Views ?? {}, { risks(host, app) {
  const { g } = app.ctx, K = KINDS.risks, st = app.state.risks ??= { cell: '', at: '4-4' };
  host.append(window.Kit.pageHead('Risks and open questions', K.what, el('button', { type: 'button', className: 'main', id: 'add', textContent: 'Add risk', onclick: () => app.create('risks') })));
  const all = g.lists.risks.map(e => read(g, e)), live = all.filter(r => r.open && r.rated).sort((a, b) => b.p * b.c - a.p * a.c), unrated = all.filter(r => r.open && !r.rated), closed = all.filter(r => !r.open);
  if (!all.length) {
    host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h2', { textContent: 'No risks yet' }), el('p', { textContent: `Example: ${K.nameExample}. ${K.example}` }), el('button', { type: 'button', className: 'main', textContent: 'Add your first risk', onclick: () => app.create('risks') }))), questions(app));
    return;
  }

  const head = el('h2', { id: 'rk-h' }), showAll = plainBtn('Show all risks', () => pick('')), list = el('div', { className: 'rows' });
  const pick = cell => {
    const was = st.cell; st.cell = cell && cell !== was ? cell : '';
    for (const c of [was, st.cell]) if (c) $('rk-' + c).setAttribute('aria-pressed', String(c === st.cell));
    if (!cell && was) $('rk-' + was).focus();   // the button that was pressed is about to go
    draw(); app.announce(`Showing ${count(shown().length, 'risk')}.`);
    if (st.cell && matchMedia('(max-width: 1180px)').matches) app.jumpTo('rk-h');   // the list is far below the matrix there
  };
  const shown = () => st.cell ? live.filter(r => r.cell === st.cell) : [...live, ...unrated, ...closed];
  const draw = () => {
    const rows = shown();
    showAll.hidden = !st.cell; head.textContent = st.cell ? `${sayCell(st.cell)}: ${count(rows.length, 'risk')}` : `All risks (${rows.length})`;
    renderPaged(list, rows, el('p', { className: 'quiet', textContent: 'No open risks in this square.' }), r => riskRow(app, r), { onAnnounce: app.announce });
  };
  const many = k => live.filter(r => r.level === k).length;
  host.append(el('section', { className: 'panel rk-top', attrs: { 'aria-label': 'Risk matrix' } }, matrix(st, live, pick),
    el('div', { className: 'rk-side' }, el('h2', { textContent: 'Open risks' }),
      el('ul', { className: 'rk-count' }, ...Object.entries(LEVEL).map(([k, [word, tone]]) => el('li', {}, el('b', { className: 'tabular', textContent: String(many(k)) }), said(tone, word.toLowerCase())))),
      el('p', { className: 'small quiet', textContent: 'Press a square to list only the risks in it.' }),
      unrated.length ? el('div', {}, el('h3', { textContent: 'Not rated yet' }), el('p', { className: 'small quiet', textContent: `${unrated.length === 1 ? 'This risk needs' : 'These risks need'} a probability and a consequence before ${unrated.length === 1 ? 'it goes' : 'they go'} in the matrix.` }), linkLine(app, '', unrated.map(r => r.e))) : null,
      closed.length ? el('p', { className: 'small quiet', textContent: `${count(closed.length, 'risk')} left out of the matrix because ${closed.length === 1 ? 'it is' : 'they are'} resolved, declined or a duplicate.` }) : null)),
  el('section', { className: 'panel', attrs: { 'aria-labelledby': 'rk-h' } }, el('div', { className: 'sechead' }, head, showAll), list), questions(app));
  draw();
} });
Object.assign(window.Kit, { linked, linkLine, openBtn, editBtn });
})();
