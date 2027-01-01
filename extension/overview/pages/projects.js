// Every project a coach can open, each with its open issues and what Innoslate's checker flags. Nothing is changed here.
// The list is one request. What is in a project is asked for when its row comes on screen, three projects at a time.
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { pageHead, select, day, iconBtn } = window.Kit;
const AT_ONCE = 3, PAGE = 20, WORKS = ['Owner', 'Collaborator', 'Reviewer'], HEAD = ['Project', 'Open issues', "Innoslate's checker", 'Last change'];

/* One project, read once while the page is open. Each half can fail without the other. Issues are counted by the same rule as on the pages of a project. */
async function readOne(p) {
  const or = job => job.catch(() => null);
  const [issues, check] = await Promise.all([or(connector.issuesOf(p.id).then(({ schema, items }) => { const g = window.Graph.build(items, schema); return g.lists.issues.filter(g.isOpen).length; })), or(connector.checker(p).then(window.Checker.tally))]);
  return { issues, check };
}
window.Views.projects = (host, app) => {
  const st = app.state.projects ??= { q: '', role: 'mine', folder: '', only: 'all', sort: 'changed', read: new Map() };
  const reload = iconBtn('reload', 'Read the projects again', () => { st.list = null; st.read = new Map(); app.refresh(); }, { className: 'box' });
  const panel = el('section', { className: 'panel', id: 'pr-list', attrs: { 'aria-label': 'Projects' } }, el('p', { className: 'quiet', textContent: 'Reading your projects...', attrs: { role: 'status' } }));
  host.append(pageHead('All projects', '', reload), panel);
  if (st.list) draw(); else connector.projects().then(list => { st.list = list; if (panel.isConnected) draw(); }).catch(e => { if (panel.isConnected) panel.replaceChildren(el('p', { className: 'bad', textContent: connector.saying(e, "Couldn't read your projects. Try again.") })); });

  function draw() {
    const { list } = st, roles = list.some(p => p.role), folders = [...new Set(list.map(p => p.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const find = el('input', { type: 'search', id: 'pr-q', placeholder: 'Find a project', value: st.q, oninput: () => { st.q = find.value; rows(); }, attrs: { 'aria-label': 'Find a project', dir: 'auto' } });
    const pick = (key, label, options) => { const s = select(options, st[key], { id: 'pr-' + key, attrs: { 'aria-label': label }, onchange: () => { st[key] = s.value; rows(true); } }); return s; };
    const controls = [roles ? pick('role', 'Your role', [['mine', 'You work on'], ['Owner', 'You own'], ['Reviewer', 'You review'], ['Collaborator', 'You edit'], ['all', 'All you can open']]) : null, pick('only', 'Result', [['all', 'Any result'], ['issues', 'With open issues'], ['errors', 'With checker errors'], ['any', 'With errors or warnings']]),
      folders.length > 1 ? pick('folder', 'Folder', [['', 'All folders'], ...folders.map(f => [f, f])]) : null, pick('sort', 'Order', [['changed', 'Last changed first'], ['name', 'By name']])];
    const said = el('p', { className: 'small quiet', id: 'pr-said' }), body = el('tbody', {});
    panel.replaceChildren(el('div', { className: 'bar' }, find, el('div', { className: 'controls-end wide' }, ...controls.filter(Boolean))), said, el('table', { className: 'gp-docs pr' }, el('thead', {}, el('tr', {}, ...HEAD.map(h => el('th', { scope: 'col', textContent: h })))), body));

    let hits = [], busy = 0; const wait = [], cell = (label, ...kids) => el('td', { attrs: { 'data-label': label } }, ...kids), p = (tone, textContent) => el('p', { className: tone, textContent });
    const seen = new IntersectionObserver(all => { for (const x of all) if (x.isIntersecting) { seen.unobserve(x.target); wait.push(x.target); } next(); });
    /* A row that is not read yet stays until it is known, and so does one that could not be read. */
    const fits = r => !r || st.only === 'all' || (st.only === 'issues' ? r.issues !== 0 : !r.check || r.check.error + (st.only === 'any' ? r.check.warning : 0) > 0);
    function next() {
      while (busy < AT_ONCE && wait.length) {
        const tr = wait.shift(), { project } = tr, kept = st.read; if (!tr.isConnected || kept.has(project.id)) continue;
        busy++; readOne(project).then(r => { kept.set(project.id, r); const now = body.querySelector(`[data-project="${project.id}"]`); if (now) fill(now, r); }).finally(() => { busy--; next(); });
      }
    }
    function fill(tr, r) {
      if (!fits(r)) { tr.remove(); hits = hits.filter(x => x !== tr.project); if (!hits.length) none(); return tell(); }
      const [issues, check] = tr.querySelectorAll('td');
      issues.replaceChildren(r.issues === null ? p('quiet', "Couldn't read") : p(r.issues ? 'tabular' : 'quiet', r.issues ? fmtNum(r.issues) : 'None')); check.replaceChildren(r.check ? p(window.Checker.toneOf(r.check), window.Checker.sayTally(r.check)) : p('quiet', "Couldn't run"));
    }
    function row(x) {
      const tr = el('tr', { attrs: { 'data-project': String(x.id) } }, el('th', { scope: 'row' }, el('button', { type: 'button', className: 'open', dir: 'auto', textContent: x.name, onclick: () => connector.openProject(x.id, 'review'), attrs: { 'aria-label': `Open ${x.name}` } }), x.role || x.folder ? p('small quiet', [x.role, x.folder].filter(Boolean).join(', ')) : null),
        cell(HEAD[1], p('quiet', 'Reading...')), cell(HEAD[2], p('quiet', 'Reading...')), cell(HEAD[3], p('', x.modified ? day(x.modified) : 'Unknown'), ...(x.by ? [p('small quiet', `by ${x.by}`)] : [])));
      tr.project = x; return tr;
    }
    const tell = () => { const n = body.querySelectorAll('[data-project]').length; said.textContent = `${n < hits.length ? `${fmtNum(n)} of ` : ''}${count(hits.length, 'project')}`; said.hidden = !hits.length; };
    const none = () => body.append(el('tr', {}, el('td', { colSpan: 4 }, p('quiet', list.length ? 'No project fits these filters.' : "There's no project you can open."))));
    function rows(say) {
      const q = st.q.trim().toLowerCase(); wait.length = 0; seen.disconnect(); body.replaceChildren();
      hits = list.filter(x => (!roles || st.role === 'all' || (st.role === 'mine' ? WORKS.includes(x.role) : x.role === st.role)) && (!st.folder || x.folder === st.folder) && (!q || x.name.toLowerCase().includes(q)) && fits(st.read.get(x.id)))
        .sort((a, b) => st.sort === 'name' ? a.name.localeCompare(b.name, undefined, { numeric: true }) : (b.modified ?? 0) - (a.modified ?? 0) || a.name.localeCompare(b.name));
      if (hits.length) more(); else none();
      tell(); if (say) app.announce(said.textContent || 'No project fits these filters.');
    }
    function more() {
      const from = body.querySelectorAll('[data-project]').length; body.querySelector('.pr-more')?.remove(); const made = hits.slice(from, from + PAGE).map(row), left = hits.length - from - PAGE; body.append(...made);
      for (const tr of made) { const r = st.read.get(tr.project.id); if (r) fill(tr, r); else seen.observe(tr); }
      if (left > 0) body.append(el('tr', { className: 'pr-more' }, el('td', { colSpan: 4 }, plainBtn(`Show ${fmtNum(Math.min(PAGE, left))} more`, () => { more(); tell(); }))));
      if (from) made[0].querySelector('button').focus();
    }
    rows();
  }
};
})();
