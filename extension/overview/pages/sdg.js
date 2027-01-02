// The SDG mapping: which Sustainable Development Goals the project serves, as a table in the text of the User Needs Document.
(() => {
const { el, plainBtn } = window.OverviewUI;
const { wordBtn, iconBtn, title, nameOf, byNumber, pageHead } = window.Kit;

const GOALS = ['No poverty', 'Zero hunger', 'Good health and well-being', 'Quality education', 'Gender equality', 'Clean water and sanitation', 'Affordable and clean energy', 'Decent work and economic growth', 'Industry, innovation and infrastructure', 'Reduced inequalities',
  'Sustainable cities and communities', 'Responsible consumption and production', 'Climate action', 'Life below water', 'Life on land', 'Peace, justice and strong institutions', 'Partnerships for the goals'];
const HEAD = ['SDG', 'How the project serves it', 'User needs'], goalName = n => `${n} ${GOALS[n - 1]}`;
const page = html => new DOMParser().parseFromString(html ?? '', 'text/html').body, cells = tr => [...tr.cells].map(c => c.textContent.trim());
const same = t => t.trim().toLowerCase().replace(/\s+/g, ' '), goalOf = t => Number(/\d+/.exec(t ?? '')?.[0]) || GOALS.findIndex(g => same(g) === same(t ?? '')) + 1;
/* The table, also one a team typed in Innoslate: it has our three headings in any order, or its first heading names the goals. */
const gridIn = body => { const all = [...body.querySelectorAll('table')].filter(t => t.rows.length), top = t => cells(t.rows[0]).map(same); return all.find(t => HEAD.every(h => top(t).includes(same(h)))) ?? all.find(t => /\bsdgs?\b|\bgoals?\b|sustainable development/.test(top(t)[0] ?? '')); };
/* rows: [{ goal, how, needs }]. null: no table. rows is null for a table with other columns, which only Innoslate can change. The three columns may stand in any order. */
function read(html) {
  const grid = gridIn(page(html)); if (!grid) return null;
  const [top, ...rest] = [...grid.rows].map(cells), at = HEAD.map(h => top.findIndex(t => same(t) === same(h))), filled = rest.filter(r => r.some(Boolean)), rows = filled.map(r => ({ goal: goalOf(r[at[0]]), how: r[at[1]] ?? '', needs: (r[at[2]] ?? '').split(/[,;\s]+/).filter(Boolean) }));
  return { rows: top.length === HEAD.length && !at.includes(-1) && rows.every(r => r.goal >= 1 && r.goal <= GOALS.length) && new Set(rows.map(r => r.goal)).size === rows.length ? rows : null, some: !!filled.length };
}
/* The rest of the document's text stays as it is. */
function write(html, rows) {
  const body = page(html), doc = body.ownerDocument, old = gridIn(body), grid = doc.createElement('table'), line = (list, tag) => { const tr = doc.createElement('tr'); for (const t of list) { const c = doc.createElement(tag); c.textContent = t; tr.append(c); } return tr; };
  const thead = doc.createElement('thead'), tbody = doc.createElement('tbody'); thead.append(line(HEAD, 'th')); tbody.append(...rows.map(r => line([goalName(r.goal), r.how, r.needs.join(', ')], 'td'))); grid.append(thead, tbody);
  if (!rows.length) old?.remove(); else old ? old.replaceWith(grid) : body.append(grid);
  return body.innerHTML;
}

const homes = app => app.ctx.g.lists.documents.filter(d => window.Homes.kindOf(app.ctx.g, d) === 'needs' && !/^(EX|SD)\b/i.test(window.Chain.std(d.number)));
/* The user needs document whose text has no mapping yet. */
const lacking = app => app.ctx.g.strict ? homes(app).find(d => !read(d.html)?.some) ?? null : null;

const open = (app, home) => app.go('sdg', { doc: home.id });
const used = r => !!r && !!(r.needs.length || r.how.trim());

/* One document: a row for each goal. The sentence belongs to the goal, its dots are the needs. What is pressed or written is in the draft at once. */
function mapping(app, home) {
  const { g } = app.ctx, st = app.state.sdg, was = read(home.html), id = `sdg-${home.id}`, head = el('div', { className: 'sechead' }, el('h2', { id: id + '-h', dir: 'auto', textContent: title(home) })), box = (...kids) => el('section', { className: 'panel', attrs: { 'aria-labelledby': id + '-h', 'data-doc': String(home.id) } }, head, ...kids);
  if (was && !was.rows) return box(el('p', { textContent: 'The table in this document has its own columns. Change it in Innoslate.' }), el('div', { className: 'row-acts' }, el('button', { type: 'button', className: 'plain', textContent: 'Open in Innoslate', onclick: () => app.openIn(home) })));   // somebody laid it out in their own way
  const rows = new Map((was?.rows ?? []).map(r => [r.goal, { ...r }])), inside = g.leaves(g.lists.needs).filter(e => e.number && g.docOf(e) === home), needs = (inside.length ? inside : g.leaves(g.lists.needs).filter(e => e.number)).sort(byNumber), byNo = new Map(needs.map(e => [e.number, e]));
  const cols = [...new Set([...byNo.keys(), ...[...rows.values()].flatMap(r => r.needs)])];
  if (!cols.length) return box(el('p', { className: 'quiet', textContent: 'This document has no user needs yet.' }), el('div', { className: 'row-acts' }, wordBtn('plus', 'Add user need', () => app.create('needs', [], undefined, home.id))));
  const grid = el('table', { className: 'sdg-grid', attrs: { 'aria-labelledby': id + '-h' } }), more = plainBtn('', () => { st.every.has(home.id) ? st.every.delete(home.id) : st.every.add(home.id); draw(); more.focus(); }), say = el('p', { className: 'small quiet', attrs: { role: 'status' } }), talks = !window.Draft.isNew(home.id);
  let at = [0, 0]; if (!rows.size) st.every.add(home.id);
  const nameIt = no => byNo.has(no) ? title(byNo.get(no)) : `${no}, which is not in the project`;
  function keep() {
    const now = app.ctx.g.byId.get(home.id) ?? home, out = [...rows.values()].filter(used).map(r => ({ ...r, how: r.how.trim().replace(/\s+/g, ' ') })).sort((a, b) => a.goal - b.goal);
    window.Draft.edit(now, { html: write(now.html, out) }); app.wrote(true);
  }
  function press(goal, no) {
    const r = rows.get(goal) ?? { goal, how: '', needs: [] }, on = r.needs.includes(no); rows.set(goal, r);
    r.needs = on ? r.needs.filter(x => x !== no) : cols.filter(c => c === no || r.needs.includes(c));
    keep(); draw(); (!on && !r.how.trim() ? grid.querySelector(`#${CSS.escape(`${id}-${goal}`)}`) : grid.querySelector(`[data-goal="${goal}"] [data-need="${CSS.escape(no)}"]`))?.focus();
  }
  function draw() {
    const every = st.every.has(home.id), list = GOALS.map((_, i) => i + 1).filter(n => every || used(rows.get(n))); more.textContent = every ? 'Show only the goals in use' : 'Show all 17 goals'; more.hidden = every && ![...rows.values()].some(used); at = [Math.min(at[0], Math.max(0, list.length - 1)), at[1]];
    grid.replaceChildren(el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: 'Goal' }), el('th', { scope: 'col', textContent: HEAD[1] }), ...cols.map(no => el('th', { scope: 'col', className: 'sdg-need', title: nameIt(no) }, byNo.has(no) ? el('button', { type: 'button', className: 'ref', textContent: no, onclick: () => app.open(byNo.get(no)), attrs: { 'aria-label': `Open ${nameIt(no)}` } }) : el('b', { textContent: no }), el('span', { className: 'small', dir: 'auto', textContent: byNo.has(no) ? nameOf(byNo.get(no)) : 'Not in the project' }))), talks ? el('th', { scope: 'col', attrs: { 'aria-label': 'Comment' } }) : '')),
      el('tbody', {}, ...list.map((goal, i) => {
        const r = rows.get(goal), lack = el('p', { className: 'small warn', textContent: 'No sentence yet.', hidden: !!r?.how.trim() });
        const how = used(r) ? el('textarea', { id: `${id}-${goal}`, rows: 2, dir: 'auto', value: r.how, oninput: () => { r.how = how.value; lack.hidden = !!r.how.trim(); }, onchange: keep, attrs: { 'aria-label': `How does the project serve ${goalName(goal)}?` } }) : null;
        return el('tr', { attrs: { 'data-goal': String(goal) } }, el('th', { scope: 'row', textContent: goalName(goal) }), el('td', { className: 'sdg-how' }, how, how ? lack : null), ...cols.map((no, j) => {
          const on = !!r?.needs.includes(no); return el('td', {}, el('button', { type: 'button', className: 'sdg-dot', tabIndex: i === at[0] && j === at[1] ? 0 : -1, title: `${nameIt(no)}\n${goalName(goal)}`, onclick: () => { at = [i, j]; press(goal, no); }, onfocus: () => { say.textContent = nameIt(no); }, attrs: { 'aria-pressed': String(on), 'aria-label': `${no} and ${goalName(goal)}`, 'data-need': no, 'data-at': `${i} ${j}` } }, on ? el('i') : null)); }),
          talks ? el('td', { className: 'sdg-talk' }, iconBtn('comment', `Comment on ${goalName(goal)}`, () => window.Comments.write(app, { item: app.ctx.g.byId.get(home.id), words: `SDG ${goalName(goal)}: ` }), { tip: 'Comment' })) : '');
      })));
  }
  /* One stop for the keyboard. The arrows move between the squares. */
  grid.addEventListener('keydown', ev => {
    const step = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[ev.key], from = ev.target.dataset.at?.split(' ').map(Number); if (!step || !from) return;
    const to = grid.querySelector(`[data-at="${from[0] + step[0]} ${from[1] + step[1]}"]`); ev.preventDefault(); if (!to) return;
    ev.target.tabIndex = -1; to.tabIndex = 0; at = to.dataset.at.split(' ').map(Number); to.focus();
  });
  draw(); return box(el('div', { className: 'sdg-wrap' }, grid), el('div', { className: 'sdg-under' }, more, say));
}
window.Views.sdg = (host, app, params) => {
  const { project } = app.ctx, st = app.state.sdg ??= { every: new Set() }, docs = homes(app).sort((a, b) => (String(b.id) === String(params.doc)) - (String(a.id) === String(params.doc))), full = docs.map(d => [d, read(d.html)?.rows ?? []]).filter(([, rows]) => rows.length);
  const copy = () => ({ name: 'SDG mapping', project, sections: full.map(([d, rows]) => ({ title: title(d), head: HEAD, rows: rows.map(r => [goalName(r.goal), r.how, r.needs.join(', ')]) })) });
  host.append(pageHead('SDG mapping', 'Press a square where the project serves a goal through a user need. Then say how in one sentence.', full.length ? window.Office.menu(copy) : null));
  if (!docs.length) return void host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, window.Kit.icon('needs'), el('h2', { textContent: 'No user needs yet' }), el('p', { textContent: 'The goals are mapped to user needs, so write those first.' }), wordBtn('plus', 'Add first user need', () => app.create('needs'), { className: 'main' }))));
  host.append(...docs.map(d => mapping(app, d)), ...docs.filter(d => !window.Draft.isNew(d.id) && (docs.length < 2 || app.ctx.comments.some(c => c.entityId === d.id))).map(d => el('section', { className: 'panel' }, docs.length > 1 ? el('h2', { dir: 'auto', textContent: title(d) }) : null, window.Kit.commentsBox(app, d))));
};
window.Sdg = { HEAD, nameOf: goalName, open, lacking, homes, read, write };
})();
