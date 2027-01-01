// Every item in the project, of any class, including the ones that belong to no stage.
(() => {
const { el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { KINDS, rank, ownLabel } = window.Chain;
const { title, nameOf, textOf, mark, select, pageHead, byNumber, row, day } = window.Kit;

function all(host, app) {
  const { g, S } = app.ctx, items = g.shown, st = app.state.all ??= { kind: 'all', query: '', order: 'number', who: '', label: '' };
  const kinds = Object.keys(KINDS).filter(k => g.lists[k]?.length);
  if (!kinds.includes(st.kind)) st.kind = 'all';
  const named = S.classes.filter(c => !c.isAbstract && !c.isHidden).sort((a, b) => a.name.localeCompare(b.name));
  const cls = select([['', 'Add item by Innoslate class'], ...named.map(c => [c.id, c.name])], '', { id: 'addclass', attrs: { 'aria-label': 'Add item by Innoslate class' } });
  cls.onchange = () => { const c = named.find(c => c.id === Number(cls.value)); cls.value = ''; if (c) window.Kit.form(app, { kind: 'other', preset: { classId: c.id } }); };
  host.append(pageHead('All items', 'Everything in the project, including Innoslate classes outside the eight stages.', cls, window.Kit.iconBtn('open', 'Open the database in Innoslate', () => app.screen('database'), { className: 'box' })));

  const kind = select([['all', `All types (${fmtNum(items.length)})`], ...kinds.map(k => [k, `${KINDS[k].title} (${fmtNum(g.lists[k].length)})`])], st.kind, { attrs: { 'aria-label': 'Type' } });
  const order = select([['number', 'By number'], ['changed', 'Recently updated']], st.order, { attrs: { 'aria-label': 'Sort order' } });
  const people = [...new Set(items.map(e => e.modifiedBy).filter(Boolean))].sort(), labels = [...new Set(items.flatMap(g.labels).map(ownLabel))].sort();
  if (!people.includes(st.who)) st.who = ''; if (!labels.includes(st.label)) st.label = '';
  const who = people.length > 1 ? select([['', 'Changed by anyone'], ...people.map(p => [p, `Changed by ${p}`])], st.who, { attrs: { 'aria-label': 'Changed by' } }) : null;
  const label = labels.length ? select([['', 'Any label'], ...labels.map(l => [l, l])], st.label, { attrs: { 'aria-label': 'Label' } }) : null;
  const search = el('input', { type: 'search', id: 'aq', value: st.query, placeholder: 'Number or word', attrs: { 'aria-label': 'Search all items' } }), say = el('p', { className: 'small quiet', attrs: { role: 'status' } }), list = el('div', { className: 'rows' });
  const draw = () => {
    const words = st.query.toLowerCase().split(/\s+/).filter(Boolean), hit = (st.kind === 'all' ? [...items] : [...g.lists[st.kind]]).filter(e => (!st.who || e.modifiedBy === st.who) && (!st.label || g.labels(e).map(ownLabel).includes(st.label)) && words.every(w => (title(e) + ' ' + textOf(e)).toLowerCase().includes(w)));
    hit.sort(st.order === 'changed' ? (a, b) => (b.modified ?? Infinity) - (a.modified ?? Infinity) || byNumber(a, b) : byNumber);
    say.textContent = count(hit.length, 'item');
    renderPaged(list, hit, el('p', { className: 'quiet', textContent: items.length ? 'Nothing matches those filters.' : 'Nothing in this project yet. Start with a user need.' }), e => {
      const k = g.kind(e), text = textOf(e), made = S.className(e.classId), one = KINDS[k].one, labels = g.labels(e).map(ownLabel);
      return row({ id: e.id, text: text === nameOf(e) ? '' : text,
        name: [window.Kit.icon(k), el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.edit(e), attrs: { 'aria-label': `Open ${title(e)}` } }), mark(e)],
        side: [el('p', { className: 'small quiet', textContent: [k === 'other' ? made : one[0].toUpperCase() + one.slice(1), labels.filter(l => l.toLowerCase() !== one.toLowerCase()).join(', '), count(e.rels.length, 'link')].filter(Boolean).join(', ') }),
          e.modified ? el('p', { className: 'small quiet', textContent: `Changed ${day(e.modified)}${e.modifiedBy ? ` by ${e.modifiedBy}` : ''}` }) : null],
        acts: [rank(k) >= 0 ? plainBtn('Story', () => app.go('story', { item: e.id }), `View story of ${title(e)}`) : null, window.Draft.isNew(e.id) ? null : plainBtn('Open in Innoslate', () => app.openIn(e), `Open ${title(e)} in Innoslate`)] });
    }, { onAnnounce: app.announce });
  };
  kind.onchange = () => { st.kind = kind.value; draw(); }; order.onchange = () => { st.order = order.value; draw(); };
  if (who) who.onchange = () => { st.who = who.value; draw(); }; if (label) label.onchange = () => { st.label = label.value; draw(); };
  let timer; search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { st.query = search.value; draw(); }, 120); };
  host.append(el('div', { className: 'filters' }, ...[kind, label, who, order, search].filter(Boolean)), el('div', { className: 'panel' }, say, list));
  draw();
}
window.Views = Object.assign(window.Views ?? {}, { all });
})();
