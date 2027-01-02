// Every project a coach can open: what is missing now and by the next gate, TBDs, open issues and risks with who owns them, what Innoslate's checker flags, and how each week went. Nothing is changed here.
// The list is one request. What is in a project is asked for when its row comes on screen, two projects at a time.
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { pageHead, select, day, iconBtn } = window.Kit;
const AT_ONCE = 2, PAGE = 20, WEEKS = 8, WORKS = ['Owner', 'Collaborator', 'Reviewer'], HEAD = ['Project', 'Missing now', 'By the next gate', 'TBDs', 'Open issues and risks', "Innoslate's checker", 'Last change'];

/* Counts a project that is not open, by the rules of its own pages and under its own settings. lines: false leaves out the words, for a week that is over. */
function tally({ items, schema }, app, lines = true) {
  try { return window.Settings.during(items, its => {
    const S = window.Chain.dress(schema), g = window.Graph.build(its, S), there = { ctx: { g, S, items: its, base: its, comments: [], home: '' }, state: {} }, found = window.Gaps.find(there), open = k => g.lists[k].filter(e => g.isOpen(e));
    const out = { found: found.map(x => x.due), tbds: window.Gaps.tbds(g, S), issues: open('issues').length, risks: open('risks').length };
    return !lines ? out : { ...out, gate: window.Handin.next(there).gate, lines: window.Gaps.grouped(found).map(x => ({ due: x.due, id: x.rule.id, words: window.Gaps.say(x, x.list.length) })),
      held: ['issues', 'risks'].flatMap(k => open(k).map(e => ({ kind: k, name: window.Kit.title(e), ticket: window.Jira.ticketOf(e) }))) };
  }); } finally { window.Chain.fit(app.ctx.S); }
}
const nowOf = r => r.found.filter(d => !d).length, byGate = (r, gate) => r.found.filter(d => d && d <= gate).length;
/* One project, read once while the page is open. Each half can fail without the other. */
async function readOne(p, app) {
  const or = job => job.catch(() => null), [all, check] = await Promise.all([or(connector.itemsOf(p.id).then(x => ({ ...x, ...tally(x, app) }))), or(connector.checker(p).then(window.Checker.tally))]);
  return { all, check };
}
/* The last weeks of a project, newest first: how many items changed, and the counts as they stood when the week ended. It comes from the history Innoslate keeps, so nobody has to have looked in that week. */
const monday = back => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7 - 7 * back); return d.getTime(); };
async function weeksOf(p, all, app) {
  const log = await connector.changesSince(monday(WEEKS - 1), p.id), out = [];
  for (let back = 0; back < WEEKS; back++) {
    const from = monday(back), to = back ? monday(back - 1) : Infinity, items = back ? window.Past.rebuild(all.items, log.filter(c => c.date >= to), to).items : all.items; if (back && !items.length) break;
    out.push({ from, changed: new Set(log.filter(c => c.date >= from && c.date < to).map(c => c.id)).size, ...(back ? tally({ items, schema: all.schema }, app, false) : all) });
  }
  return out;
}
/* Who owns each ticket, from Jira. Without a sign-in there is only the ticket. */
async function ownersOf(held, app) {
  const { home } = app.ctx, { connected, use } = await window.Jira.ask('status', { home }); if (!connected || !use) return null;
  const host = new URL(use.site.url).host, keys = [...new Set(held.filter(x => x.ticket?.host === host).map(x => x.ticket.key))]; return { host, of: keys.length ? await window.Jira.ask('tickets', { home, keys }) : {} };
}
window.Views.projects = (host, app) => {
  const st = app.state.projects ??= { q: '', role: 'mine', folder: '', only: 'all', sort: 'changed', read: new Map(), open: new Set() };
  const reload = iconBtn('reload', 'Read the projects again', () => { st.list = null; st.read = new Map(); app.refresh(); }, { className: 'box' });
  const panel = el('section', { className: 'panel', id: 'pr-list', attrs: { 'aria-label': 'Projects' } }, el('p', { className: 'quiet', textContent: 'Reading your projects...', attrs: { role: 'status' } }));
  host.append(pageHead('All projects', '', reload), panel);
  if (st.list) draw(); else connector.projects().then(list => { st.list = list; if (panel.isConnected) draw(); }).catch(e => { if (panel.isConnected) panel.replaceChildren(el('p', { className: 'bad', textContent: connector.saying(e, "Couldn't read your projects. Try again.") })); });

  function draw() {
    const { list } = st, roles = list.some(p => p.role), folders = [...new Set(list.map(p => p.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const find = el('input', { type: 'search', id: 'pr-q', placeholder: 'Find a project', value: st.q, oninput: () => { st.q = find.value; rows(); }, attrs: { 'aria-label': 'Find a project', dir: 'auto' } });
    const pick = (key, label, options) => { const s = select(options, st[key], { id: 'pr-' + key, attrs: { 'aria-label': label }, onchange: () => { st[key] = s.value; rows(true); } }); return s; };
    const controls = [roles ? pick('role', 'Your role', [['mine', 'You work on'], ['Owner', 'You own'], ['Reviewer', 'You review'], ['Collaborator', 'You edit'], ['all', 'All you can open']]) : null, pick('only', 'Result', [['all', 'Any result'], ['now', 'With something missing now'], ['issues', 'With open issues or risks'], ['errors', 'With checker errors'], ['any', 'With errors or warnings']]),
      folders.length > 1 ? pick('folder', 'Folder', [['', 'All folders'], ...folders.map(f => [f, f])]) : null, pick('sort', 'Order', [['changed', 'Last changed first'], ['name', 'By name']])];
    const said = el('p', { className: 'small quiet', id: 'pr-said' }), body = el('tbody', {});
    panel.replaceChildren(el('div', { className: 'bar' }, find, el('div', { className: 'controls-end wide' }, ...controls.filter(Boolean))), said, el('table', { className: 'gp-docs pr' }, el('thead', {}, el('tr', {}, ...HEAD.map(h => el('th', { scope: 'col', textContent: h })))), body));

    let hits = [], busy = 0; const wait = [], cell = (label, ...kids) => el('td', { attrs: { 'data-label': label } }, ...kids), p = (tone, textContent) => el('p', { className: tone, textContent });
    const seen = new IntersectionObserver(all => { for (const x of all) if (x.isIntersecting) { seen.unobserve(x.target); wait.push(x.target); } next(); });
    /* A row that is not read yet stays until it is known, and so does one that could not be read. */
    const fits = r => !r || st.only === 'all' || (st.only === 'now' ? !r.all || nowOf(r.all) > 0 : st.only === 'issues' ? !r.all || r.all.held.length > 0 : !r.check || r.check.error + (st.only === 'any' ? r.check.warning : 0) > 0);
    function next() {
      while (busy < AT_ONCE && wait.length) {
        const tr = wait.shift(), { project } = tr, kept = st.read; if (!tr.isConnected || kept.has(project.id)) continue;
        busy++; readOne(project, app).then(r => { kept.set(project.id, r); const now = body.querySelector(`[data-project="${project.id}"]`); if (now) fill(now, r); }).finally(() => { busy--; next(); });
      }
    }
    function fill(tr, r) {
      if (!fits(r)) { tr.remove(); hits = hits.filter(x => x !== tr.project); if (!hits.length) none(); return tell(); }
      const cells = tr.querySelectorAll('td'), check = cells[4], { all } = r, put = (i, n, tone, words, more) => cells[i].replaceChildren(...(all ? [p(n ? tone : 'quiet', n ? words : 'None'), more ? p('small quiet', more) : ''] : [p('quiet', "Couldn't read")]));
      if (!all) [0, 1, 2, 3].forEach(i => put(i)); else {
        const left = byGate(all, all.gate), loose = all.held.filter(x => !x.ticket).length;
        put(0, nowOf(all), 'warn', fmtNum(nowOf(all))); put(1, left, '', fmtNum(left), `Gate ${all.gate}`); put(2, all.tbds, '', fmtNum(all.tbds));
        put(3, all.held.length, '', [all.issues && count(all.issues, 'issue'), all.risks && count(all.risks, 'risk')].filter(Boolean).join(', '), loose && `${fmtNum(loose)} without a ticket`);
        more(tr, all);
      }
      check.replaceChildren(r.check ? p(window.Checker.toneOf(r.check), window.Checker.sayTally(r.check)) : p('quiet', "Couldn't run"));
    }
    function row(x) {
      const tr = el('tr', { attrs: { 'data-project': String(x.id) } }, el('th', { scope: 'row' }, el('button', { type: 'button', className: 'open', dir: 'auto', textContent: x.name, onclick: () => connector.openProject(x.id, 'review'), attrs: { 'aria-label': `Open ${x.name}` } }), x.role || x.folder ? p('small quiet', [x.role, x.folder].filter(Boolean).join(', ')) : null),
        ...HEAD.slice(1, 6).map(h => cell(h, p('quiet', 'Reading...'))), cell(HEAD[6], p('', x.modified ? day(x.modified) : 'Unknown'), ...(x.by ? [p('small quiet', `by ${x.by}`)] : [])));
      tr.project = x; return tr;
    }
    /* What is behind the numbers of a project, in a row below its own. The weeks and the owners are asked for when it opens. */
    function more(tr, all) {
      const { id, name } = tr.project, box = el('tr', { id: `pr-more-${id}`, className: 'pr-open', hidden: !st.open.has(id) }), btn = el('button', { type: 'button', textContent: 'Details', attrs: { 'aria-label': `Details of ${name}`, 'aria-controls': box.id, 'aria-expanded': String(!box.hidden) } });
      const part = (title, ...kids) => el('section', {}, el('h2', { className: 'small quiet', textContent: title }), ...kids), list = (lines, none) => lines.length ? el('ul', {}, ...lines.map(l => el('li', { dir: 'auto' }, ...[l].flat()))) : p('quiet', none);
      const owners = () => list(all.held.map(x => [x.name, ' ', el('span', { className: 'small quiet', textContent: x.ticket ? x.ticket.key : 'No ticket' })]), 'None'), held = el('div', {}, owners()), weeks = el('div', {}, p('quiet', 'Reading...'));
      const show = () => {
        box.replaceChildren(el('td', { colSpan: HEAD.length }, el('div', { className: 'pr-parts' },
          part('Missing now', list(all.lines.filter(x => !x.due).map(x => x.words), 'Nothing')), part(`Missing by gate ${all.gate}`, list(all.lines.filter(x => x.due && x.due <= all.gate).map(x => x.words), 'Nothing')), part('Open issues and risks', held), part('Week by week', weeks))));
        ownersOf(all.held, app).then(j => { if (j) held.replaceChildren(list(all.held.map(x => { const t = x.ticket, now = t && j.of[t.key]; return [x.name, ' ', el('span', { className: `small ${!t || t.host === j.host && !now?.owner ? 'warn' : 'quiet'}`, textContent: !t ? 'No ticket' : t.host !== j.host ? t.key : !now ? `${t.key}, not found in Jira` : [now.owner || 'No owner', window.Jira.statusOf(now)].filter(Boolean).join(', ') })]; }), 'None')); }, () => { /* the tickets stay as they are */ });
        (all.weeks ??= weeksOf(tr.project, all, app)).then(l => weeks.replaceChildren(table(l, all.gate)), () => { all.weeks = null; weeks.replaceChildren(p('quiet', "Couldn't read the history.")); });
      };
      btn.onclick = () => { box.hidden = !box.hidden; btn.setAttribute('aria-expanded', String(!box.hidden)); st.open[box.hidden ? 'delete' : 'add'](id); if (!box.hidden) show(); };
      tr.querySelector('th').append(btn); tr.after(box); if (!box.hidden) show();
    }
    const table = (l, gate) => el('table', { className: 'pr-weeks tabular' }, el('thead', {}, el('tr', {}, ...['Week from', 'Items changed', 'Missing now', `By gate ${gate}`, 'TBDs', 'Open issues', 'Open risks'].map(h => el('th', { scope: 'col', textContent: h })))),
      el('tbody', {}, ...l.map(w => el('tr', {}, el('th', { scope: 'row', textContent: day(w.from) }), ...[w.changed, nowOf(w), byGate(w, gate), w.tbds, w.issues, w.risks].map(n => el('td', { textContent: fmtNum(n) }))))));
    const tell = () => { const n = body.querySelectorAll('[data-project]').length; said.textContent = `${n < hits.length ? `${fmtNum(n)} of ` : ''}${count(hits.length, 'project')}`; said.hidden = !hits.length; };
    const none = () => body.append(el('tr', {}, el('td', { colSpan: HEAD.length }, p('quiet', list.length ? 'No project fits these filters.' : "There's no project you can open."))));
    function rows(say) {
      const q = st.q.trim().toLowerCase(); wait.length = 0; seen.disconnect(); body.replaceChildren();
      hits = list.filter(x => (!roles || st.role === 'all' || (st.role === 'mine' ? WORKS.includes(x.role) : x.role === st.role)) && (!st.folder || x.folder === st.folder) && (!q || x.name.toLowerCase().includes(q)) && fits(st.read.get(x.id)))
        .sort((a, b) => st.sort === 'name' ? a.name.localeCompare(b.name, undefined, { numeric: true }) : (b.modified ?? 0) - (a.modified ?? 0) || a.name.localeCompare(b.name));
      if (hits.length) next20(); else none();
      tell(); if (say) app.announce(said.textContent || 'No project fits these filters.');
    }
    function next20() {
      const from = body.querySelectorAll('[data-project]').length; body.querySelector('.pr-more')?.remove(); const made = hits.slice(from, from + PAGE).map(row), left = hits.length - from - PAGE; body.append(...made);
      for (const tr of made) { const r = st.read.get(tr.project.id); if (r) fill(tr, r); else seen.observe(tr); }
      if (left > 0) body.append(el('tr', { className: 'pr-more' }, el('td', { colSpan: HEAD.length }, plainBtn(`Show ${fmtNum(Math.min(PAGE, left))} more`, () => { next20(); tell(); }))));
      if (from) made[0].querySelector('button').focus();
    }
    rows();
  }
};
})();
