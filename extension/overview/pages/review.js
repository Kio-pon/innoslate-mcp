// The first page of an instructor, a coach or an assistant manager: which comments came back or are late, how the team's tickets stand, and what changed since the last look.
// The same dashboard for everybody. This page and where the dashboard opens are the only differences, and nothing is taken away from students.
(() => {
const { $, el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { KINDS } = window.Chain;
const { pageHead, select, wordBtn, iconBtn, icon, title, short, day } = window.Kit;

/* ---------- which view somebody gets ---------- */
/* by: what the address of the Jira account says (jira.js, roleOf). here: the person in the open Innoslate project, { role: its name, team: whether somebody else there is a Collaborator }, or null when Innoslate did not say.
   A team's coach or assistant manager is the Owner or a Reviewer of its project. A student who made a project alone is its Owner too, and coaches nobody. */
function decide(by, here) {
  if (by !== 'student') return by;
  return here?.role === 'Reviewer' || here?.role === 'Owner' && here.team ? 'coach' : 'student';
}
/* Only what the address says is kept here, so that the right view opens at once. The role is read at each opening, because the same person can coach one team and be a student in another. A copy of the extension without Jira has a switch in its place. It is only a view: what somebody may change is up to Innoslate and Jira. */
const ROLE = 'dashboard-role', VIEW = 'dashboard-view';
const read = k => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* it lasts as long as the page */ } };
let jira = null, role = read(ROLE), here = null, placing = null, without = false;
/* What was learned while a page was open can change the first page of the list. Only somebody who is on that page is taken to the other one. */
function follow(was, app) { if (!app?.ctx || View.get() === was) return; if (!app.state.welcome && ['overview', 'review'].includes(document.getElementById('view').dataset.view)) app.go(View.home()); else app.refresh(); }
const View = {
  decide,
  /* The dashboard opens after signing in. "without" is for a day on which that does not work. */
  get locked() { return !!jira?.ready && !jira.connected && !without; },
  get byJira() { return !!jira?.ready; },
  get ended() { return jira?.ended ?? null; },
  async check() { jira = await window.Jira.ask('status').catch(() => jira); },
  goWithout() { without = true; },
  learn(now, app) { const was = View.get(), same = role === now; role = now; keep(ROLE, now); if (View.get() !== was) follow(was, app); else if (app?.ctx && !same) app.refresh(); },
  get placed() { return placing; },
  place() { placing = connector.member().then(m => { here = m ?? here; }); },
  forget() { role = null; without = false; keep(ROLE, null); View.unlook({ all: true }); },
  /* The days on which somebody last looked at each project belong to that person. They carry the mark of the sign-in they were made in, and go when it is over. same: this person was already here, and only signed in anew. */
  unlook({ same, all: every } = {}) { try { for (const k of Object.keys(localStorage)) if (k.startsWith('looked-at:')) { const all = JSON.parse(localStorage.getItem(k)); if (!every && (all?.by ?? '') === jira?.mark) continue; if (same) localStorage.setItem(k, JSON.stringify({ ...all, by: jira.mark })); else localStorage.removeItem(k); } } catch { /* a private window */ } },
  start(app) { const was = View.get(); placing?.then(() => follow(was, app)); if (jira?.connected) window.Jira.who(app).catch(() => {}); },
  get: () => ['instructor', 'coach'].includes(View.byJira ? decide(role, here) : read(VIEW)) ? 'instructor' : 'student',
  set: now => keep(VIEW, now),
  home: () => View.get() === 'instructor' ? 'review' : 'overview',
  pages: () => View.get() === 'instructor' ? [['review', 'Review']] : [],
  what(app) {
    if (!View.byJira) {
      const pick = select([['student', 'Student'], ['instructor', 'Instructor']], View.get(), { id: 'view-as', onchange: () => { View.set(pick.value); app.go(View.home()); }, attrs: { 'aria-label': 'View' } });
      return el('div', { className: 'view-as' }, pick);
    }
    const say = textContent => el('p', { className: 'small quiet', textContent });
    if (!jira.connected) return el('div', { className: 'look view-as' }, say('You are not signed in to Jira.'), plainBtn('Sign in with Jira', () => { without = false; app.lock(); }));
    if (['other', 'hidden'].includes(role)) return el('div', { className: 'look view-as' }, say('Student view, because your Jira account does not show a Habib address.'), plainBtn('Use another account', () => window.Jira.signOut(app).catch(e => app.announce(connector.saying(e)))));
    const why = { instructor: 'Review view, because your Jira account has a staff address.', coach: `Review view, because you are ${here?.role === 'Owner' ? 'the Owner' : 'a Reviewer'} of this project in Innoslate.` }[decide(role, here)]
      ?? (here?.role === 'Owner' ? 'Student view, because nobody else works in this project yet. If you coach a team, add them in Innoslate as Collaborators.' : null);
    return el('div', { className: why ? 'look view-as' : 'view-as' }, say(why ?? 'Student view'));   // the short one fits in the bar at the top
  },
};
View.ready = View.check();

/* ---------- when each document was last looked at. Kept in this browser: it is a reminder, not a record that the work is right ---------- */
const TICKETS = 'tickets', key = app => 'looked-at:' + app.ctx.home, looked = app => { try { return JSON.parse(localStorage.getItem(key(app))) ?? {}; } catch { return {}; } };
/* From when the project or Jira was read, not from the press: what a teammate changed in between was not on the screen. */
function look(app, ids) { const all = looked(app); all.by = jira?.mark ?? ''; for (const id of ids) all[id] = id === TICKETS ? window.Jira.stateOf(app).read : app.readAt; try { localStorage.setItem(key(app), JSON.stringify(all)); } catch { /* a private window */ } app.refresh(); }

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
  /* What did not change since the last look and has no open comment only makes the list longer. It opens with one press. */
  const calm = x => x.at && !x.changed.length && !x.notes.length && st.open !== x.id, still = st.still ? [] : all.filter(calm);
  body.append(...all.filter(x => !still.includes(x)).map(row));
  if (still.length) body.append(el('div', { className: 'rv-still' }, plainBtn(`Show ${count(still.length, 'other')} without changes`, () => { st.still = true; app.refresh(); $('rv-docs-h').focus(); })));
  return el('section', { className: 'panel', id: 'rv-docs', attrs: { 'aria-labelledby': 'rv-docs-h' } }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { id: 'rv-docs-h', textContent: 'Documents and items', tabIndex: -1 }), el('p', { className: 'small quiet', textContent: all.every(x => !x.at) ? 'Open a line to see what is in it. Mark it as looked at, and next time only what changed since then shows. Only this browser remembers it.' : fresh.length ? `${fmtNum(fresh.length)} of ${fmtNum(all.length)} changed since you last looked. Only this browser remembers when that was.` : 'Nothing changed since you last looked.' })), fresh.length || !all.some(x => x.at) ? plainBtn('Mark all as looked at', () => { st.open = null; look(app, [...all.map(x => x.id), ...(window.Jira.stateOf(app).read ? [TICKETS] : [])]); app.announce('Everything is marked as looked at.'); }) : null),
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
  draw(); return box(head, C.told(app), el('div', { className: 'bar' }, bar), list);
}

/* ---------- the team's tickets, for a huddle ---------- */
/* What happened to a ticket since the last look, from the times Jira keeps itself. So nothing about a ticket has to be saved here. */
function since(j, at) {
  if (!j || !at || j.updated <= at) return '';
  return `${j.created > at ? 'New' : j.moved > at ? j.closed ? 'Closed' : `Moved to ${j.status}` : 'Changed'} since ${day(at)}`;
}
const cell = (name, ...kids) => el('div', { className: 'jt-cell' }, el('span', { className: 'jt-name small quiet', textContent: name }), el('div', {}, ...kids.filter(Boolean)));
/* Who has what, by name. Facts to talk about, so nobody is put above anybody else. Tickets of comments count here too. */
function people(app, rows, onPick) {
  const J = window.Jira, by = new Map(), add = (j, what) => { const p = by.get(j.ownerId) ?? by.set(j.ownerId, { id: j.ownerId, name: j.owner, tickets: 0, notes: 0, late: 0, next: '' }).get(j.ownerId); p[what]++; if (J.isLate(j)) p.late++; else if (j.due && (!p.next || j.due < p.next)) p.next = j.due; };
  for (const r of rows) if (r.open && r.now && !r.now.closed) add(r.now, 'tickets');
  for (const r of window.Comments.judged(app)) if (!r.c.resolved && r.now && !r.now.closed) add(r.now, 'notes');
  const list = [...by.values()].sort((a, b) => !a.id - !b.id || a.name.localeCompare(b.name)), body = el('div', { className: 'jt-body' }), p = (tone, textContent) => el('p', { className: tone, textContent }), n = x => p(x ? 'tabular' : 'quiet', x ? fmtNum(x) : 'None');
  if (!list.length) return null;
  renderPaged(body, list, null, x => el('article', { className: 'jt-row', attrs: { 'data-person': x.id || 'none' } },
    el('div', {}, x.tickets ? el('button', { type: 'button', className: `open${x.id ? '' : ' warn'}`, dir: 'auto', textContent: x.name || 'No owner yet', onclick: () => onPick(x.id || NONE), attrs: { 'aria-label': `Show tickets of ${x.name || 'nobody yet'}` } }) : p(x.id ? '' : 'warn', x.name || 'No owner yet')),
    cell('Questions and risks', n(x.tickets)), cell('Comments', n(x.notes)), cell('Late', x.late ? p('bad tabular', fmtNum(x.late)) : p('quiet', 'None')), cell('Next due', p(x.next ? 'tabular' : 'quiet', x.next ? J.dayOf(x.next) : 'None'))), { pageSize: 12, onAnnounce: app.announce });
  return el('div', { className: 'rv-people' }, el('h3', { id: 'rv-people-h', textContent: 'Who has what' }), el('div', { className: 'jt who', attrs: { role: 'group', 'aria-labelledby': 'rv-people-h' } }, el('div', { className: 'jt-row jt-head small quiet', attrs: { 'aria-hidden': 'true' } }, ...['Person', 'Questions and risks', 'Comments', 'Late', 'Next due'].map(textContent => el('span', { textContent }))), body));
}
const NONE = 'none';
function tickets(app) {
  const J = window.Jira, js = J.stateOf(app), use = js.status?.connected && js.status.use; if (!use) return null;
  const st = app.state.review ??= {}, at = looked(app)[TICKETS] ?? 0, rows = J.judged(app), left = J.lacking(app).length, live = r => r.open && r.now && !r.now.closed;
  const mark = js.read && rows.length ? plainBtn('Mark as looked at', () => { look(app, [TICKETS]); app.announce('The tickets are marked as looked at.'); }, 'Mark the tickets as looked at') : null;
  const box = (...kids) => el('section', { className: 'panel', id: 'rv-tickets', attrs: { 'aria-labelledby': 'rv-t-h' } }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { id: 'rv-t-h', className: 'panel-head' }, icon('link'), 'Tickets for questions and risks'),
    js.read ? el('p', { className: 'small quiet', textContent: `Read from Jira at ${new Date(js.read).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. ${at ? `You last looked on ${day(at)}.` : 'Mark them as looked at, and next time you see what changed since then.'}` }) : null), mark), ...kids.filter(Boolean));
  const none = left ? el('div', { className: 'line' }, el('p', { className: 'warn', textContent: `${count(left, 'open question or risk', 'open questions and risks')} ${left === 1 ? 'has' : 'have'} no ticket, so nobody owns ${left === 1 ? 'it' : 'them'} yet.` }), plainBtn('Show them', () => app.go('jira'), 'Show what has no ticket')) : null;
  if (!rows.length) return box(none ?? el('p', { textContent: 'The team has no open questions or risks yet, so there are no tickets either.' }));
  if (!js.read) return box(el('p', { className: 'quiet', textContent: js.error ? 'The tickets could not be read yet.' : 'Reading the tickets from Jira...' }), none);

  const tabs = [['late', 'Late', r => live(r) && J.isLate(r.now)], ['owner', 'No owner', r => live(r) && !r.now.owner], ['date', 'No date', r => live(r) && !r.now.due], ['odd', 'Differs from Jira', r => [1, 2, 4].includes(r.rank)], ['new', 'Changed', r => !!since(r.now, at)], ['all', 'All open', r => !r.shut]];
  const owners = [...new Map(rows.filter(r => r.now?.owner).map(r => [r.now.ownerId, r.now.owner]))].sort((a, b) => a[1].localeCompare(b[1])), of = r => !st.who || (st.who === NONE ? live(r) && !r.now.owner : r.now?.ownerId === st.who), hits = id => rows.filter(r => tabs.find(t => t[0] === id)[2](r) && of(r));
  const who = owners.length > 1 || rows.some(r => live(r) && !r.now.owner) ? select([['', 'Everybody'], ...owners, [NONE, 'No owner yet']], st.who, { id: 'rv-owner', attrs: { 'aria-label': 'Owner' }, onchange: () => { st.who = who.value; draw(true); } }) : null;
  const bar = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Filter' } }), body = el('div', { className: 'jt-body' });
  function draw(said) {
    const now = st.ticketTab && (st.ticketTab === 'all' || hits(st.ticketTab).length) ? st.ticketTab : tabs.find(t => hits(t[0]).length)?.[0] ?? 'all', list = hits(now);
    bar.replaceChildren(...tabs.map(([id, words]) => [id, words, hits(id).length]).filter(([id, , n]) => n || id === 'all').map(([id, words, n]) => el('button', { type: 'button', textContent: `${words} (${fmtNum(n)})`, onclick: () => { st.ticketTab = id; draw(true); bar.querySelector('[aria-pressed=true]').focus(); }, attrs: { 'aria-pressed': String(id === now) } })));
    renderPaged(body, list, el('p', { className: 'quiet', textContent: st.who ? 'Nothing open for this owner.' : 'No open tickets.' }), r => J.row(app, r, { id: 'rt', note: since(r.now, at), acts: [plainBtn('Comment', () => window.Comments.write(app, { item: r.e, owner: r.now?.ownerId }), `Comment on ${title(r.e)}`)] }), { pageSize: 8, onAnnounce: app.announce });
    if (said) app.announce(`Showing ${count(list.length, 'ticket')}.`);
  }
  draw();
  return box(none, el('div', { className: 'bar' }, bar, who), el('div', { className: 'jt' }, el('div', { className: 'jt-row jt-head small quiet', attrs: { 'aria-hidden': 'true' } }, ...['Question or risk', 'Ticket', 'Owner', 'Due'].map(textContent => el('span', { textContent }))), body),
    people(app, rows, id => { st.who = id; st.ticketTab = 'all'; if (who) who.value = id; draw(true); bar.scrollIntoView({ block: 'nearest' }); bar.querySelector('[aria-pressed=true]').focus(); }));
}

/* The whole page in one line, for whoever has two minutes. Each part opens the list it counts. Nothing yet: what the page is for. */
function glance(app) {
  const J = window.Jira, js = J.stateOf(app), st = app.state.review ??= {}, notes = window.Comments.judged(app), use = js.status?.connected && js.status.use, rows = use && js.read ? J.judged(app).filter(r => r.open && r.now && !r.now.closed) : [], n = (list, test) => list.filter(test).length;
  const show = (id, set) => () => { set?.(); app.refresh(); app.jumpTo(id); ($(id).querySelector('[aria-pressed=true]') ?? $(id).querySelector('h2')).focus({ preventScroll: true }); }, comment = tab => show('rv-comments', () => { st.picked = tab; }), ticket = tab => show('rv-tickets', () => { st.ticketTab = tab; st.who = ''; });
  const parts = [[n(notes, r => r.check), 'comment to check', 'comments to check', 'good', comment('check')], [n(notes, r => r.late), 'late comment', 'late comments', 'bad', comment('late')], [n(rows, r => J.isLate(r.now)), 'late ticket', 'late tickets', 'bad', ticket('late')], [n(rows, r => !r.now.owner), 'ticket without an owner', 'tickets without an owner', 'warn', ticket('owner')],
    [use ? J.lacking(app).length : 0, 'question or risk without a ticket', 'questions and risks without a ticket', 'warn', () => app.go('jira')], [groups(app).reduce((sum, x) => sum + (x.at ? x.changed.length : 0), 0), 'changed item', 'changed items', '', show('rv-docs')]].filter(p => p[0]);
  return parts.length ? el('div', { className: 'rv-now', attrs: { role: 'group', 'aria-label': 'What needs you' } }, ...parts.map(([k, one, many, tone, go]) => el('button', { type: 'button', className: `plain ${tone}`.trim(), textContent: count(k, one, many), onclick: go }))) : null;
}

window.Views = Object.assign(window.Views ?? {}, { review(host, app) {
  window.Jira.load(app);
  const st = window.Jira.stateOf(app).status, { g, project } = app.ctx, reload = iconBtn('reload', 'Reload project', async () => { reload.disabled = true; await app.load(true); }, { className: 'box' });
  host.append(pageHead('Review', project, reload, wordBtn('comment', 'Write a comment', () => window.Comments.write(app), { className: 'main', id: 'add-comment' })), glance(app) ?? el('p', { className: 'quiet', textContent: 'What came back, how the tickets stand, and what changed since you last looked.' }));
  if (st?.ready && (!st.connected || !st.use)) host.append(el('div', { className: 'panel jira-trouble rv-jira' }, el('p', { textContent: st.connected ? 'Pick the team\'s Jira project once, to see their tickets here and to give your comments a person and a date.' : st.ended || window.Jira.stateOf(app).error ? 'Your Jira sign-in has ended. Sign in again to see the team\'s tickets, and who fixes a comment by when.' : 'Sign in with Jira once, to see the team\'s tickets here and to give your comments a person and a date.' }), el('button', { type: 'button', textContent: st.connected ? 'Pick a Jira project' : 'Sign in with Jira', onclick: () => app.go('jira') })));
  const bad = window.Comments.trouble(app); if (bad) host.append(el('div', { className: 'panel' }, bad));
  host.append(...[comments(app), tickets(app)].filter(Boolean));
  const docs = documents(app); if (docs) host.append(docs);
  const needs = g.leaves(g.lists.needs), done = needs.filter(n => !g.story(n).stop).length;
  if (needs.length) host.append(el('section', { className: 'panel', attrs: { 'aria-labelledby': 'rv-s-h' } }, el('div', { className: 'sechead' }, el('h2', { id: 'rv-s-h', className: window.Rounds.unsure(g) ? 'unsure' : '', textContent: `${fmtNum(done)} of ${count(needs.length, 'user need')} ${needs.length === 1 ? 'goes' : 'go'} all the way through validation` }), el('div', { className: 'head-acts' }, plainBtn('Check the project', () => app.go('check')), plainBtn('What to hand in', () => app.go('handin')))), window.Kit.stages(app)));
  if (!docs && !needs.length) host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, icon('documents'), el('h2', { textContent: 'This project is still empty' }), el('p', { textContent: 'Once the team adds something, it shows here with who changed it and when.' }))));
} });
window.View = View;
})();
