// The SDG mapping: which Sustainable Development Goals the project serves, as a table in the text of the User Needs Document.
(() => {
const { el, plainBtn, count } = window.OverviewUI;
const { dialog, field, select, wordBtn, title, short } = window.Kit;

const GOALS = ['No poverty', 'Zero hunger', 'Good health and well-being', 'Quality education', 'Gender equality', 'Clean water and sanitation', 'Affordable and clean energy', 'Decent work and economic growth', 'Industry, innovation and infrastructure', 'Reduced inequalities',
  'Sustainable cities and communities', 'Responsible consumption and production', 'Climate action', 'Life below water', 'Life on land', 'Peace, justice and strong institutions', 'Partnerships for the goals'];
const HEAD = ['SDG', 'How the project serves it', 'User needs'], nameOf = n => `${n} ${GOALS[n - 1]}`;
const page = html => new DOMParser().parseFromString(html ?? '', 'text/html').body, cells = tr => [...tr.cells].map(c => c.textContent.trim());
/* The table, also one a team typed in Innoslate: its first heading names the goals. */
const gridIn = body => [...body.querySelectorAll('table')].find(t => t.rows.length && /\bsdgs?\b|\bgoals?\b|sustainable development/i.test(cells(t.rows[0])[0] ?? ''));
/* rows: [{ goal, how, needs }]. null: no table. rows is null for a table with columns of its own, which only Innoslate can change. */
function read(html) {
  const grid = gridIn(page(html)); if (!grid) return null;
  const [top, ...rest] = [...grid.rows].map(cells), rows = rest.map(([goal, how = '', needs = '']) => ({ goal: Number(/\d+/.exec(goal)?.[0]), how, needs: needs.split(/[,;\s]+/).filter(Boolean) }));
  return { rows: top.join() === HEAD.join() && rows.every(r => r.goal >= 1 && r.goal <= GOALS.length) ? rows : null, some: rest.some(r => r.some(Boolean)) };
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
  const { g } = app.ctx, was = read(home.html), d = dialog('several sdg', 'SDG mapping'), list = el('ul', { className: 'several-list sdg-list' }), err = el('p', { className: 'bad', attrs: { role: 'alert' } });
  if (was && !was.rows) {   // somebody laid it out in their own way
    d.append(el('h2', { textContent: 'SDG mapping' }), el('div', { className: 'several-body' }, el('p', { textContent: `The table in ${title(home)} has its own columns. Change it in Innoslate.` })), el('div', { className: 'acts' }, el('button', { type: 'button', className: 'main', textContent: 'Open in Innoslate', onclick: () => { d.close(); app.openIn(home); } }), el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() })));
    return d.showModal();
  }
  const rows = (was?.rows ?? []).map(r => ({ ...r })), byNo = no => g.lists.needs.find(e => e.number === no);
  const add = select([], '', { id: 'sdg-add', attrs: { 'aria-label': 'Add a goal' }, onchange: () => { if (!add.value) return; rows.push({ goal: Number(add.value), how: '', needs: [] }); rows.sort((a, b) => a.goal - b.goal); const goal = Number(add.value); draw(); list.querySelector(`#sdg-${goal}`).focus(); } });
  function draw() {
    const left = GOALS.map((_, i) => i + 1).filter(n => !rows.some(r => r.goal === n)); err.textContent = '';
    add.replaceChildren(...[['', rows.length ? 'Add another goal' : 'Pick a goal'], ...left.map(n => [n, nameOf(n)])].map(([value, textContent]) => el('option', { value, textContent })));
    list.replaceChildren(...rows.map(r => {
      const how = el('textarea', { id: `sdg-${r.goal}`, rows: 2, value: r.how, oninput: () => { r.how = how.value; } });
      return el('li', { attrs: { 'data-goal': String(r.goal) } }, el('div', { className: 'sdg-top' }, el('b', { textContent: nameOf(r.goal) }), plainBtn('Remove', () => { rows.splice(rows.indexOf(r), 1); draw(); add.focus(); }, `Remove ${nameOf(r.goal)}`)),
        field('How does the project serve it?', how), el('p', { className: 'small' }, r.needs.length ? `For ${r.needs.join(', ')}. ` : '', plainBtn(r.needs.length ? 'Change user needs' : 'Pick user needs', () => window.Linked.choose(app, { name: `User needs for ${nameOf(r.goal)}`, kinds: ['needs'], picked: r.needs.map(no => byNo(no)?.id).filter(x => x != null),
          onDone: (more, less) => { r.needs = [...r.needs.filter(no => !less.includes(byNo(no)?.id)), ...more.map(id => short(g.byId.get(id)))]; draw(); } }), `User needs for ${nameOf(r.goal)}`)));
    }));
  }
  const save = () => {
    if (!rows.length && !was) { err.textContent = 'Pick at least one goal.'; return add.focus(); }
    window.Draft.edit(home, { html: write(home.html, rows) }); d.close(); app.refresh(); app.announce(`The SDG mapping has ${count(rows.length, 'goal')}. It is in your draft.`);
  };
  draw();
  d.append(el('h2', { textContent: 'SDG mapping' }), el('p', { className: 'quiet', textContent: `The goals your project serves. Kept as a table in ${title(home)}.` }), el('div', { className: 'several-body' }, list, el('div', {}, add), err),
    el('div', { className: 'acts' }, wordBtn('check', 'Save to draft', save, { className: 'main' }), el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() })));
  d.showModal(); (rows.length ? list.querySelector('textarea') : add).focus();
}
window.Sdg = { HEAD, nameOf, open, lacking, homes, read, write };
})();
