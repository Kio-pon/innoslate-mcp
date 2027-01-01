// The SDG mapping: which Sustainable Development Goals the project serves, as a table in the text of the User Needs Document.
(() => {
const { el, plainBtn, count } = window.OverviewUI;
const { dialog, wordBtn, title, byNumber } = window.Kit;

const GOALS = ['No poverty', 'Zero hunger', 'Good health and well-being', 'Quality education', 'Gender equality', 'Clean water and sanitation', 'Affordable and clean energy', 'Decent work and economic growth', 'Industry, innovation and infrastructure', 'Reduced inequalities',
  'Sustainable cities and communities', 'Responsible consumption and production', 'Climate action', 'Life below water', 'Life on land', 'Peace, justice and strong institutions', 'Partnerships for the goals'];
const HEAD = ['SDG', 'How the project serves it', 'User needs'], nameOf = n => `${n} ${GOALS[n - 1]}`;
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
  const thead = doc.createElement('thead'), tbody = doc.createElement('tbody'); thead.append(line(HEAD, 'th')); tbody.append(...rows.map(r => line([nameOf(r.goal), r.how, r.needs.join(', ')], 'td'))); grid.append(thead, tbody);
  old ? old.replaceWith(grid) : body.append(grid);
  return body.innerHTML;
}

const homes = app => app.ctx.g.lists.documents.filter(d => window.Homes.kindOf(app.ctx.g, d) === 'needs' && !/^(EX|SD)\b/i.test(window.Chain.std(d.number)));
/* The user needs document whose text has no mapping yet. */
const lacking = app => app.ctx.g.strict ? homes(app).find(d => !read(d.html)?.some) ?? null : null;

function open(app, home) {
  const { g } = app.ctx, was = read(home.html), d = dialog('several sdg', 'SDG mapping'), err = el('p', { className: 'bad', attrs: { role: 'alert' } });
  if (was && !was.rows) {   // somebody laid it out in their own way
    d.append(el('h2', { textContent: 'SDG mapping' }), el('div', { className: 'several-body' }, el('p', { textContent: `The table in ${title(home)} has its own columns. Change it in Innoslate.` })), el('div', { className: 'acts' }, el('button', { type: 'button', className: 'main', textContent: 'Open in Innoslate', onclick: () => { d.close(); app.openIn(home); } }), el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() })));
    return d.showModal();
  }
  /* One row for each goal, one column for each user need. The sentence belongs to the goal, its dots are the needs. */
  const rows = new Map((was?.rows ?? []).map(r => [r.goal, { ...r }])), inside = g.leaves(g.lists.needs).filter(e => e.number && g.docOf(e) === home), needs = (inside.length ? inside : g.leaves(g.lists.needs).filter(e => e.number)).sort(byNumber), names = new Map(needs.map(e => [e.number, title(e)]));
  const cols = [...new Set([...names.keys(), ...[...rows.values()].flatMap(r => r.needs)])], grid = el('table', { className: 'sdg-grid' }), more = plainBtn('Show all 17', () => { every = true; draw(); }), say = el('p', { className: 'small quiet', attrs: { role: 'status' } });
  let every = !rows.size, at = [0, 0];
  const used = r => !!r && !!(r.needs.length || r.how.trim()), nameIt = no => names.get(no) ?? `${no}, which is not in the project`;
  const shown = () => GOALS.map((_, i) => i + 1).filter(n => every || rows.has(n));
  function press(goal, no) {
    const r = rows.get(goal) ?? { goal, how: '', needs: [] }, on = r.needs.includes(no); rows.set(goal, r);
    r.needs = on ? r.needs.filter(x => x !== no) : cols.filter(c => c === no || r.needs.includes(c));
    draw(); (!on && !r.how.trim() ? grid.querySelector(`#sdg-${goal}`) : grid.querySelector(`[data-goal="${goal}"] [data-need="${CSS.escape(no)}"]`))?.focus();
  }
  function draw() {
    const list = shown(); err.textContent = ''; more.hidden = every || list.length === GOALS.length; at = [Math.min(at[0], Math.max(0, list.length - 1)), at[1]];
    const body = list.flatMap((goal, i) => {
      const r = rows.get(goal), row = el('tr', { attrs: { 'data-goal': String(goal) } }, el('th', { scope: 'row', textContent: nameOf(goal) }), ...cols.map((no, j) => {
        const on = !!r?.needs.includes(no); return el('td', {}, el('button', { type: 'button', className: 'sdg-dot', tabIndex: i === at[0] && j === at[1] ? 0 : -1, title: `${nameIt(no)}\n${nameOf(goal)}`, onclick: () => { at = [i, j]; press(goal, no); }, onfocus: () => { say.textContent = nameIt(no); }, attrs: { 'aria-pressed': String(on), 'aria-label': `${no} and ${nameOf(goal)}`, 'data-need': no, 'data-at': `${i} ${j}` } }, on ? el('i') : null)); }));
      if (!r) return [row];
      const how = el('textarea', { id: `sdg-${goal}`, rows: 1, value: r.how, oninput: () => { r.how = how.value; lack.hidden = !r.needs.length || !!r.how.trim(); } }), lack = el('p', { className: 'small warn', textContent: 'No sentence yet.', hidden: !r.needs.length || !!r.how.trim() });
      return [row, el('tr', { className: 'sdg-how' }, el('td', { colSpan: cols.length + 1 }, el('div', {}, el('label', { htmlFor: how.id, className: 'small', textContent: 'How does the project serve it?' }), how, lack)))];
    });
    grid.replaceChildren(el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: 'Goal' }), ...cols.map(no => el('th', { scope: 'col', title: nameIt(no), textContent: no })))), el('tbody', {}, ...body));
  }
  /* One stop for the keyboard. The arrows move between the squares. */
  grid.addEventListener('keydown', ev => {
    const step = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[ev.key], from = ev.target.dataset.at?.split(' ').map(Number); if (!step || !from) return;
    const to = grid.querySelector(`[data-at="${from[0] + step[0]} ${from[1] + step[1]}"]`); ev.preventDefault(); if (!to) return;
    ev.target.tabIndex = -1; to.tabIndex = 0; at = to.dataset.at.split(' ').map(Number); to.focus();
  });
  const save = () => {
    const out = [...rows.values()].filter(used).map(r => ({ ...r, how: r.how.trim().replace(/\s+/g, ' ') })).sort((a, b) => a.goal - b.goal);
    if (!out.length && !was) { err.textContent = cols.length ? 'Press a square first.' : 'Write a user need first.'; return; }
    window.Draft.edit(home, { html: write(home.html, out) }); d.close(); app.refresh(); app.announce(`The SDG mapping has ${count(out.length, 'goal')}. It is in your draft.`);
  };
  draw();
  d.append(el('h2', { textContent: 'SDG mapping' }), el('p', { className: 'quiet', textContent: `Press a square where the project serves a goal through a user need. Then say how in one sentence. Kept as a table in ${title(home)}.` }),
    el('div', { className: 'several-body' }, cols.length ? el('div', { className: 'sdg-wrap' }, grid) : el('p', { textContent: 'This document has no user needs yet.' }), cols.length ? el('div', { className: 'sdg-under' }, more, say) : '', err),
    el('div', { className: 'acts' }, wordBtn('check', 'Save to draft', save, { className: 'main' }), el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() })));
  d.showModal(); (grid.querySelector('.sdg-dot[tabindex="0"]') ?? d.querySelector('.acts button'))?.focus();
}
window.Sdg = { HEAD, nameOf, open, lacking, homes, read, write };
})();
