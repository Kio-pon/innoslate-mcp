// Every item in the project, of any class, including the ones that belong to no stage.
(() => {
const { el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { KINDS, rank } = window.Chain;
const { title, textOf, mark, select, pageHead, byNumber } = window.Kit;

const when = t => t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';

function all(host, app) {
  const { g, S, items } = app.ctx, st = app.state.all ??= { kind: 'all', query: '', order: 'number' };
  const kinds = Object.keys(KINDS).filter(k => g.lists[k]?.length);
  if (!kinds.includes(st.kind)) st.kind = 'all';
  const named = S.classes.filter(c => !c.isAbstract && !c.isHidden).sort((a, b) => a.name.localeCompare(b.name));
  const cls = select([['', 'Add item by Innoslate class'], ...named.map(c => [c.id, c.name])], '', { id: 'addclass', attrs: { 'aria-label': 'Add item by Innoslate class' } });
  cls.onchange = () => { const c = named.find(c => c.id === Number(cls.value)); cls.value = ''; if (c) window.Kit.form(app, { kind: 'other', preset: { classId: c.id } }); };
  host.append(pageHead('All items', 'Everything in the project, including Innoslate classes outside the eight stages.', cls, el('button', { type: 'button', textContent: 'Open Innoslate database', onclick: () => app.screen('database') })));

  const kind = select([['all', `All types (${fmtNum(items.length)})`], ...kinds.map(k => [k, `${KINDS[k].title} (${fmtNum(g.lists[k].length)})`])], st.kind, { attrs: { 'aria-label': 'Type' } });
  const order = select([['number', 'By number'], ['changed', 'Recently updated']], st.order, { attrs: { 'aria-label': 'Sort order' } });
  const search = el('input', { type: 'search', id: 'aq', value: st.query, placeholder: 'Number or word', attrs: { 'aria-label': 'Search all items' } }), say = el('p', { className: 'small quiet', attrs: { role: 'status' } }), list = el('div', { className: 'rows' });
  const draw = () => {
    const words = st.query.toLowerCase().split(/\s+/).filter(Boolean), hit = (st.kind === 'all' ? items : g.lists[st.kind]).filter(e => words.every(w => (title(e) + ' ' + textOf(e)).toLowerCase().includes(w)));
    hit.sort(st.order === 'changed' ? (a, b) => (b.modified ?? Infinity) - (a.modified ?? Infinity) || byNumber(a, b) : byNumber);
    say.textContent = count(hit.length, 'item');
    renderPaged(list, hit, el('p', { className: 'quiet', textContent: items.length ? 'Nothing matches those filters.' : 'Nothing in this project yet. Start with a user need.' }), e => {
      const k = g.kind(e), text = textOf(e), made = S.className(e.classId), one = KINDS[k].one;
      return el('article', { className: 'row' }, el('div', { className: 'row-top' }, el('div', { className: 'row-id' }, el('button', { type: 'button', className: 'open', textContent: title(e), onclick: () => app.edit(e), attrs: { 'aria-label': `Open ${title(e)}` } }), mark(e)),
        el('div', { className: 'row-actions' }, rank(k) >= 0 ? plainBtn('Story', () => app.go('story', { item: e.id }), `View story of ${title(e)}`) : null, window.Draft.isNew(e.id) ? null : plainBtn('Open in Innoslate', () => app.openIn(e), `Open ${title(e)} in Innoslate`))),
      text && text !== e.name ? el('p', { className: 'row-text clamp', dir: 'auto', textContent: text }) : null,
      el('p', { className: 'small quiet', textContent: [k === 'other' ? made : one[0].toUpperCase() + one.slice(1), count(e.rels.length, 'link'), e.modified ? `updated ${when(e.modified)}` : ''].filter(Boolean).join(', ') }));
    }, { onAnnounce: app.announce });
  };
  kind.onchange = () => { st.kind = kind.value; draw(); }; order.onchange = () => { st.order = order.value; draw(); };
  let timer; search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { st.query = search.value; draw(); }, 120); };
  host.append(el('div', { className: 'panel' }, el('div', { className: 'filters' }, kind, order, search), say, list));
  draw();
}
window.Views = Object.assign(window.Views ?? {}, { all });
})();
