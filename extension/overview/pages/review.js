// The instructor's first page: which comments came back or are late, and what changed in each document since the last look.
// The same dashboard for everybody. This page and where the dashboard opens are the only differences, and nothing is taken away from students.
(() => {
const { el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { KINDS } = window.Chain;
const { pageHead, select, wordBtn, iconBtn, icon, title, short, day } = window.Kit;

/* ---------- which view somebody gets ---------- */
/* The Jira account decides, and only the kind of person is kept here, so that the right view opens at once. A copy of the extension without Jira has a switch in its place. It is only a view: what somebody may change is up to Innoslate and Jira. */
const ROLE = 'dashboard-role', VIEW = 'dashboard-view';
const read = k => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* it lasts as long as the page */ } };
let jira = null, role = read(ROLE), without = false;
const View = {
  /* The dashboard opens after signing in. "without" is for a day on which that does not work. */
  get locked() { return !!jira?.ready && !jira.connected && !without; },
  get byJira() { return !!jira?.ready; },
  get ended() { return jira?.ended ?? null; },
  async check() { jira = await window.Jira.ask('status').catch(() => jira); },
  goWithout() { without = true; },
  learn(now, app) { const was = View.get(), same = role === now; role = now; keep(ROLE, now); if (!app || same) return; if (View.get() !== was && !app.state.welcome) app.go(View.home()); else if (now !== 'student') app.refresh(); },
  forget() { role = null; without = false; keep(ROLE, null); },
  start(app) { if (jira?.connected) window.Jira.who(app).catch(() => {}); },
  get: () => (View.byJira ? role : read(VIEW)) === 'instructor' ? 'instructor' : 'student',
  set: now => keep(VIEW, now),
  home: () => View.get() === 'instructor' ? 'review' : 'overview',
  pages: () => View.get() === 'instructor' ? [['review', 'Review']] : [],
  what(app) {
    if (!View.byJira) {
      const pick = select([['student', 'Student'], ['instructor', 'Instructor']], View.get(), { id: 'view-as', onchange: () => { View.set(pick.value); app.go(View.home()); } });
      return el('div', { className: 'look view-as' }, el('label', { htmlFor: 'view-as', textContent: 'View' }), pick);
    }
    const say = textContent => el('p', { className: 'small quiet', textContent });
    if (!jira.connected) return el('div', { className: 'look view-as' }, say('You are not signed in to Jira.'), plainBtn('Sign in with Jira', () => { without = false; app.lock(); }));
    if (['other', 'hidden'].includes(role)) return el('div', { className: 'look view-as' }, say('This is the student view, because your Jira account does not show a Habib address.'), plainBtn('Use another account', () => window.Jira.signOut(app).catch(e => app.announce(connector.saying(e)))));
    return el('div', { className: 'look view-as' }, say(View.get() === 'instructor' ? 'Instructor view' : 'Student view'));
  },
};
View.ready = View.check();

/* ---------- when each document was last looked at. Kept in this browser: it is a reminder, not a record that the work is right ---------- */
const key = app => 'looked-at:' + app.ctx.home, looked = app => { try { return JSON.parse(localStorage.getItem(key(app))) ?? {}; } catch { return {}; } };
function look(app, ids) { const all = looked(app), now = Date.now(); for (const id of ids) all[id] = now; try { localStorage.setItem(key(app), JSON.stringify(all)); } catch { /* a private window */ } app.refresh(); }

/* The documents with what is in them, then everything that lives in no document, by kind. */
function groups(app) {
  const { g } = app.ctx, inside = new Map(g.lists.documents.map(d => [d, []])), rest = new Map(), seen = looked(app), notes = window.Comments.judged(app).filter(r => !r.c.resolved && r.e);
  for (const e of g.shown) {
    const kind = g.kind(e), d = g.docOf(e); if (e.draft || ['documents', 'headings'].includes(kind) || !KINDS[kind]) continue;
    if (d && inside.has(d)) inside.get(d).push(e); else rest.set(kind, [...rest.get(kind) ?? [], e]);
  }
  const make = (id, name, items, doc, kind) => {
    const at = seen[id] ?? 0, all = doc ? [doc, ...items] : items, changed = all.filter(e => (e.modified ?? 0) > at).sort((a, b) => b.modified - a.modified), ids = new Set(all.map(e => e.id));
    const from = e => window.Chain.fromOf(g, g.kind(e)) ?? [], loose = items.filter(e => from(e).length && !window.Linked.sourcesOf(g, e, from(e)).length && !g.parents(e).length).length, blank = items.filter(g.unfilled).length, failed = items.filter(e => ['tests', 'validation'].includes(g.kind(e)) && g.leaves([e]).length && g.result(e).status === 'Failed').length;
    return { id, name, items, doc, kind, at, changed, gaps: [failed && `${fmtNum(failed)} failed`, loose && `${fmtNum(loose)} not linked`, blank && `${fmtNum(blank)} never filled in`].filter(Boolean), notes: notes.filter(r => ids.has(r.c.entityId)) };
  };
  const place = ([d, items]) => { const i = window.Chain.rank(items[0] ? g.kind(items[0]) : window.Homes.kindOf(g, d)); return i < 0 ? 99 : i; };   // user needs first, tests last
  return [...[...inside].filter(([d]) => !d.draft).sort((a, b) => place(a) - place(b) || g.byLevel(a[0], b[0])).map(([d, items]) => make(String(d.id), title(d), items, d, items[0] ? g.kind(items[0]) : null)), ...Object.keys(KINDS).filter(k => rest.has(k)).map(k => make('kind:' + k, KINDS[k].title, rest.get(k), null, k))];
}

function documents(app) {
  const all = groups(app), st = app.state.review ??= {}, fresh = all.filter(x => x.changed.length);
  if (!all.length) return null;
  const cell = (name, ...kids) => el('div', { className: 'jt-cell' }, el('span', { className: 'jt-name small quiet', textContent: name }), el('div', {}, ...kids.filter(Boolean))), p = (tone, textContent) => el('p', { className: tone, textContent });
  const body = el('div', { className: 'jt-body' });
  /* Opens under its document: what changed, newest first, each with a way to comment on it. */
  const changes = x => {
    const list = el('div', { className: 'rv-list' }), items = x.at ? x.changed : [x.doc, ...x.items].filter(Boolean).sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0));
    renderPaged(list, items, null, e => el('div', { className: 'rv-item' }, icon(app.ctx.g.kind(e)), el('div', {}, el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.edit(e) }), el('p', { className: 'small quiet', textContent: [x.at && e.created > x.at ? 'New' : 'Changed', e.modified ? day(e.modified) : '', e.modifiedBy ? `by ${e.modifiedBy}` : ''].filter(Boolean).join(' ') })), iconBtn('comment', `Comment on ${title(e)}`, () => window.Comments.write(app, { item: e }), { tip: 'Comment' })), { pageSize: 15, onAnnounce: app.announce });
    return el('div', { className: 'rv-changes', id: `rv-list-${x.id}` }, list, el('div', {}, el('button', { type: 'button', textContent: 'Mark as looked at', onclick: () => { st.open = null; look(app, [x.id]); app.announce(`${x.name} marked as looked at.`); }, attrs: { 'aria-label': `Mark ${x.name} as looked at` } })));
  };
  const row = x => {
    const words = !x.at ? 'Not looked at yet' : x.changed.length ? `${count(x.changed.length, 'change')} since ${day(x.at)}` : `Nothing new since ${day(x.at)}`, on = st.open === x.id, late = x.notes.filter(r => r.late).length, check = x.notes.filter(r => r.check).length;
    const go = () => { if (!x.kind) return app.edit(x.doc); (app.state[x.kind] ??= { filter: 'all', query: '', doc: 'all' }).doc = x.doc ? x.id : 'all'; app.go(x.kind); };
    return el('article', { className: 'jt-row', attrs: { 'data-group': x.id } },
      el('div', { className: 'jt-what' }, icon(x.doc ? 'documents' : x.kind), el('div', {}, el('button', { type: 'button', className: 'open', dir: 'auto', textContent: x.name, onclick: go, attrs: { 'aria-label': `Open ${x.name}` } }), p('small quiet', x.items.length ? count(x.items.length, 'item') : 'Empty'), x.gaps.length ? p('small warn', x.gaps.join(', ')) : null)),
      cell('Changes', x.changed.length ? el('button', { type: 'button', className: 'ref', id: `rv-${x.id}`, textContent: words, onclick: () => { st.open = on ? null : x.id; app.refresh(); document.getElementById(`rv-${x.id}`)?.focus(); }, attrs: { 'aria-expanded': String(on) } }) : p('quiet', words), x.changed[0]?.modifiedBy ? p('small quiet', `Last by ${x.changed[0].modifiedBy}, ${day(x.changed[0].modified)}`) : null),
      cell('Comments', p(x.notes.length ? '' : 'quiet', x.notes.length ? `${fmtNum(x.notes.length)} open` : 'None open'), late ? p('small bad', `${fmtNum(late)} late`) : null, check ? p('small good', `${fmtNum(check)} to check`) : null),
      cell('', x.doc ? wordBtn('comment', 'Comment', () => window.Comments.write(app, { item: x.doc }), { attrs: { 'aria-label': `Comment on ${x.name}` } }) : null), on ? changes(x) : null);
  };
  body.append(...all.map(row));
  return el('section', { className: 'panel', id: 'rv-docs', attrs: { 'aria-labelledby': 'rv-docs-h' } }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { id: 'rv-docs-h', textContent: 'Documents and items' }), el('p', { className: 'small quiet', textContent: all.every(x => !x.at) ? 'Open a line to see what is in it. Mark it as looked at, and next time only what changed since then shows. Only this browser remembers it.' : fresh.length ? `${fmtNum(fresh.length)} of ${fmtNum(all.length)} changed since you last looked. Only this browser remembers when that was.` : 'Nothing changed since you last looked.' })), fresh.length ? plainBtn('Mark all as looked at', () => { st.open = null; look(app, all.map(x => x.id)); app.announce('Everything is marked as looked at.'); }) : null),
    el('div', { className: 'jt rv' }, el('div', { className: 'jt-row jt-head small quiet', attrs: { 'aria-hidden': 'true' } }, ...['Document', 'Changes', 'Comments', ''].map(textContent => el('span', { textContent }))), body));
}

/* The comments, with the ones that came back in front. */
function comments(app) {
  const C = window.Comments, st = app.state.review ??= {}, rows = C.judged(app), tabs = [['check', 'Came back', r => r.check], ['late', 'Late', r => r.late], ['wait', 'Waiting for the team', r => !r.c.resolved && !r.check && !r.late], ['left', 'Close in Jira', r => r.c.resolved && !r.shut], ['shut', 'Resolved', r => r.shut]];
  const of = id => rows.filter(tabs.find(t => t[0] === id)[2]), first = tabs.find(t => t[0] !== 'shut' && rows.some(t[2]))?.[0] ?? 'check'; st.tab = st.picked && of(st.picked).length ? st.picked : first;   // what Jira says can come after the first drawing, so only a choice of theirs stays
  const head = el('h2', { id: 'rv-c-h', className: 'panel-head' }, icon('comment'), 'Comments'), box = (...kids) => el('section', { className: 'panel', id: 'rv-comments', attrs: { 'aria-labelledby': 'rv-c-h' } }, ...kids.filter(Boolean));
  if (!rows.length) return box(head, el('p', { textContent: 'No comments yet. Open a document below, find what needs a change, and comment on it. Say who should fix it and by when, and it comes back here once they are done.' }));
  const bar = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Filter' } }), list = el('div', {});
  const draw = said => {
    bar.replaceChildren(...tabs.map(([id, words]) => [id, words, of(id).length]).filter(([id, , n]) => n || id === 'check' || id === st.tab).map(([id, words, n]) => el('button', { type: 'button', textContent: `${words} (${fmtNum(n)})`, onclick: () => { st.tab = st.picked = id; draw(true); bar.querySelector('[aria-pressed=true]').focus(); }, attrs: { 'aria-pressed': String(id === st.tab) } })));
    list.replaceChildren(C.table(app, of(st.tab), 'Nothing came back yet.', { pageSize: 10 })); if (said) app.announce(`Showing ${count(of(st.tab).length, 'comment')}.`);
  };
  draw(); return box(head, C.told(app), C.trouble(app), el('div', { className: 'bar' }, bar), list);
}

window.Views = Object.assign(window.Views ?? {}, { review(host, app) {
  window.Jira.load(app);
  const st = window.Jira.stateOf(app).status, { g, project } = app.ctx, reload = iconBtn('reload', 'Reload project', async () => { reload.disabled = true; await app.load(true); }, { className: 'box' });
  host.append(pageHead('Review', `${project}: what came back, what is late, and what changed since you last looked.`, reload, wordBtn('comment', 'Write a comment', () => window.Comments.write(app), { className: 'main', id: 'add-comment' })));
  if (st?.ready && (!st.connected || !st.use)) host.append(el('div', { className: 'panel jira-trouble rv-jira' }, el('p', { textContent: st.connected ? 'Pick the team\'s Jira project once, so your comments can have a person and a date.' : 'Sign in with Jira once, so your comments can have a person and a date.' }), el('button', { type: 'button', textContent: st.connected ? 'Pick a Jira project' : 'Sign in with Jira', onclick: () => app.go('jira') })));
  host.append(comments(app));
  const docs = documents(app); if (docs) host.append(docs);
  const needs = g.leaves(g.lists.needs), done = needs.filter(n => !g.story(n).stop).length;
  if (needs.length) host.append(el('section', { className: 'panel', attrs: { 'aria-labelledby': 'rv-s-h' } }, el('div', { className: 'sechead' }, el('h2', { id: 'rv-s-h', className: window.Rounds.unsure(g) ? 'unsure' : '', textContent: `${fmtNum(done)} of ${count(needs.length, 'user need')} ${needs.length === 1 ? 'goes' : 'go'} all the way through validation` }), el('div', { className: 'head-acts' }, plainBtn('Check the project', () => app.go('check')), plainBtn('What to hand in', () => app.go('handin')))), window.Kit.stages(app)));
  if (!docs && !needs.length) host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, icon('documents'), el('h2', { textContent: 'This project is still empty' }), el('p', { textContent: 'Once the team adds something, it shows here with who changed it and when.' }))));
} });
window.View = View;
})();
