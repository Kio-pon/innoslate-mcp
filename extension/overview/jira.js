// Jira tickets for open questions and risks. Innoslate says what is unknown, Jira says who owns it and by when.
// The ticket's address is the first line of the item's text, and the item's address goes on the ticket.
// The sign-in itself is in ../jira.js, in the background. This file only asks it for things.
(() => {
const { $, el, plainBtn, count, fmtNum } = window.OverviewUI;
const { textOf, title, short, dialog, field, select, wordBtn, icon, day } = window.Kit;
const HELD = ['risks', 'issues'];

async function ask(job, more = {}) {
  let r;
  try { r = await chrome.runtime.sendMessage({ jira: job, with: more }); } catch { /* the extension was updated under the page */ }
  if (!r) throw Object.assign(new Error('The extension updated. Reload Innoslate, then try again.'), { told: true });
  if (r.error) throw Object.assign(new Error(r.error), { told: true, gone: r.gone, unsure: r.unsure, found: r.found });
  return r.value;
}

/* ---------- the ticket an item names ---------- */
/* Only a first line that is nothing but the address of a ticket counts. Any other address is part of what the student wrote. */
const ADDRESS = /^https:\/\/([a-z0-9-]+\.atlassian\.net)\/browse\/([a-z][a-z0-9_]*-\d+)(?:[/?#]\S*)?$/i;
const firstLine = e => textOf(e).split('\n', 1)[0].trim();
const ticketOf = e => addressOf(firstLine(e));
function addressOf(line) { const m = ADDRESS.exec((line ?? '').trim()); return m ? { url: `https://${m[1]}/browse/${m[2]}`, host: m[1].toLowerCase(), key: m[2].toUpperCase() } : null; }
/* The item's own words, without the address in front of them. */
const wordsOf = e => ticketOf(e) ? textOf(e).split('\n').slice(1).join('\n').trim() : textOf(e);
/* Open until a Decision settles it, by either of the two links in use. A project that still closes things by their status is followed too. */
const isOpen = (app, e) => app.ctx.g.isOpen(e);
const saved = e => !window.Draft.isNew(e.id);
const lacking = app => HELD.flatMap(k => app.ctx.g.lists[k]).filter(e => saved(e) && !ticketOf(e) && isOpen(app, e));

/* The button that opened a window, or the row it was in, is often drawn anew or gone by the time it closes. The keyboard then goes on from the page's own button or heading, not from the very top. For a moment the focus can still be on a button of the window that just closed. */
function settle() { const at = document.activeElement; if (!at || at === document.body || at.closest('dialog:not([open])')) ($('add-comment') ?? $('view').querySelector('h1'))?.focus({ preventScroll: true }); }

/* ---------- what is known of Jira while the page is open ---------- */
/* read: when the tickets were last read. error: why the last look failed. What was read before it stays on the page. */
/* asked: the tickets that look was about. One that was made since then is not missing, only not read yet. */
const stateOf = app => app.state.jira ??= { status: null, tickets: {}, asked: new Set(), at: 0, read: 0, error: '' };
async function status(app) { const st = stateOf(app); st.status = await ask('status', { home: app.ctx.home }); return st.status; }
/* What is known of the person and their tickets while the page is open. An answer that is still on its way writes into the old state, which nobody looks at any more. */
const forget = app => { for (const k of ['jira', 'comment', 'comments', 'review', 'said']) delete app.state[k]; };
/* Whose sign-in this is. When somebody else was signed in before, nothing of theirs stays but the draft, which belongs to the Innoslate project. Who that was is only known while the page is open. */
async function meet(app) { const was = stateOf(app).who?.id, me = await ask('me', { home: app.ctx?.home }); window.View.unlook({ same: !!was && was === me.id }); return { ...me, other: !!was && was !== me.id }; }
/* Asked once while the page is open. It also has a say in which view opens. */
function who(app) {
  const st = stateOf(app);
  return st.asking ??= meet(app).then(me => {
    if (stateOf(app) !== st) return me;   // signed out while this was on its way
    if (me.other) { const { status, asking } = st; forget(app); Object.assign(stateOf(app), { status, asking }); }
    stateOf(app).who = me; window.View.learn(me.role, app); if (me.other) app.refresh();
    return me;
  }, e => { st.asking = null; throw e; });
}
/* Signing out closes the dashboard until somebody signs in again. The draft stays. */
async function signOut(app) { await ask('disconnect'); forget(app); window.View.forget(); await app.lock(); }
/* Signs in once more, also in the middle of something. */
async function signIn(app) { await ask('connect'); await window.View.check(); stateOf(app).asking = null; await who(app).catch(() => {}); return status(app); }
/* Every page that shows a ticket adds where it finds them: a list of items of the project that name one. */
const namers = [app => HELD.flatMap(k => app.ctx.g.lists[k]).map(ticketOf), app => app.ctx.comments.map(window.Comments.ticketOf)];
const SHOWS = ['risks', 'gaps', 'jira', 'comments', 'overview', 'review', 'welcome'];
/* Reads the tickets the project names, at most once a minute, then draws the page again. */
async function load(app, now = false) {
  const st = stateOf(app);
  if (st.busy || (!now && Date.now() - st.at < 60000)) return;
  const over = () => stateOf(app) !== st, since = Date.now();   // over: somebody signed out, or somebody else signed in
  if (now) st.asking = null;   // somebody pressed the button: whose sign-in it is, and whether it still works, is asked again. Without a ticket nothing else would find out
  st.busy = true; let news = false;
  try {
    const { connected, use } = await status(app); news = !!use;
    if (connected && use) {
      const host = new URL(use.site.url).host, keys = [...new Set(namers.flatMap(f => f(app)).filter(t => t?.host === host).map(t => t.key))];
      const [tickets, , parts] = await Promise.all([keys.length ? ask('tickets', { home: app.ctx.home, keys }) : {}, who(app).catch(e => { if (e.gone) throw e; }), subsystems(app).length ? ask('components', { home: app.ctx.home }).catch(e => { if (e.gone) throw e; return null; }) : null]);
      if (over()) return;
      st.tickets = tickets; st.parts = parts; st.read = since; st.asked = new Set(keys);
    }
    st.error = '';
  } catch (e) { if (over()) return; news = true; st.error = connector.saying(e, "Couldn't read the Jira tickets."); if (e.gone) st.status = await ask('status', { home: app.ctx.home }).then(s => ({ ...s, connected: false }), () => st.status && { ...st.status, connected: false }); }
  finally { st.busy = false; st.at = Date.now(); }
  const view = $('view')?.dataset.view;
  if (SHOWS.includes(view) && (news || ['jira', 'welcome'].includes(view))) app.refresh();   // without Jira there is nothing new to draw
}

/* ---------- who owns a subsystem ---------- */
/* The lead of the Jira component that carries its number, such as "AST.1.2 Power". */
const subsystems = app => { const { g, S } = app.ctx; if (!g.strict) return []; const x = window.Gaps.look(g, S); return x.ours.filter(e => saved(e) && e.number.trim() && x.subsystem(e)); };
/* undefined: Jira did not say. null: there is none. */
function componentOf(app, e) {
  const { parts } = stateOf(app), no = e.number.trim().toUpperCase(); if (!parts) return undefined;
  return parts.find(c => { const name = c.name.trim().toUpperCase(); return name.startsWith(no) && !/^\.?\d/.test(name.slice(no.length)); }) ?? null;
}
const componentsAt = app => { const { site, project } = stateOf(app).status.use; return `${site.url}/projects/${project.key}?selectedItem=com.atlassian.jira.jira-projects-plugin:components-page`; };
const openComponents = app => window.open(componentsAt(app), '_blank', 'noopener');
function leadLine(app, e) {
  const c = componentOf(app, e); if (c === undefined) return null;
  return el('p', { className: 'small' + (c?.lead ? '' : ' warn') }, c?.lead ? `Owner: ${c.lead}, lead of the Jira component ${c.name}. ` : c ? `The Jira component ${c.name} has no lead, so nobody owns this subsystem. ` : `No Jira component is called "${title(e)}", so nobody owns this subsystem. `, c?.lead ? null : el('a', { href: componentsAt(app), target: '_blank', rel: 'noopener', textContent: 'Open components in Jira' }));
}

/* ---------- dates ---------- */
/* A date in Jira is a day without a time. Days are counted on the student's own calendar. */
const daysTo = due => { const [y, m, d] = due.split('-').map(Number), n = new Date(); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 86400000); };
const isLate = now => !!now && !now.closed && !!now.due && daysTo(now.due) < 0;
const dayOf = due => day(due + 'T00:00');
/* How far away it is, in words: nothing when it is more than a week away or the ticket is closed. */
function farOf(now) {
  if (!now.due || now.closed) return null;
  const n = daysTo(now.due);
  return n < 0 ? ['bad', `${count(-n, 'day')} late`] : n === 0 ? ['warn', 'today'] : n === 1 ? ['warn', 'tomorrow'] : n < 8 ? ['quiet', `in ${n} days`] : null;
}

/* ---------- what a ticket needs ---------- */
/* One line per item with a ticket. rank: what is most pressing comes first, and up to 4 it needs a look. shut: settled here and closed there. */
function judge(app, e) {
  const st = stateOf(app), t = ticketOf(e), open = isOpen(app, e), here = st.status?.use && t.host === new URL(st.status.use.site.url).host, now = here ? st.tickets[t.key] : null, is = (rank, why = '', more) => ({ e, t, now, open, here, rank, why, look: rank < 5, shut: false, ...more });
  if (!here) return is(7, "On another Jira site, so its status isn't shown here.", { shut: !open });
  if (!st.asked.has(t.key)) return is(8, '', { shut: !open });
  if (!now) return is(1, 'Not found in Jira, or hidden from your account.');
  if (now.closed) return open ? is(2, 'Closed in Jira, still open here. Link the decision that settled it, or reopen the ticket.') : is(9, '', { shut: true });
  if (!open) return is(4, 'Settled here, still open in Jira. Close the ticket there.');
  return isLate(now) ? is(0) : !now.owner || !now.due ? is(3) : is(5);
}
const judged = app => HELD.flatMap(k => app.ctx.g.lists[k]).filter(ticketOf).map(e => judge(app, e)).sort((a, b) => a.rank - b.rank || (a.now?.due || '9').localeCompare(b.now?.due || '9') || window.Kit.byNumber(a.e, b.e));

const isMine = (app, r) => { const me = stateOf(app).who?.id; return !!me && r.now?.ownerId === me && !r.now.closed; };
/* The status in the words of the team's own board, with what Jira counts it as beside it. */
const STAGE = { new: 'to do', indeterminate: 'in progress', done: 'done' };
const statusOf = now => { const stage = STAGE[now.stage]; return stage && stage !== now.status.toLowerCase() ? `${now.status} (${stage})` : now.status; };
const sprintOf = now => /sprint/i.test(now.sprint) ? now.sprint : `sprint ${now.sprint}`;

/* The line under an open question or a risk: its ticket, or a way to make one. */
function line(app, e) {
  const st = stateOf(app), on = st.status?.connected && st.status.use, t = ticketOf(e), open = isOpen(app, e);
  if (!t) return on && open && saved(e) ? el('p', { className: 'small' }, Object.assign(plainBtn('Create Jira ticket', () => attach(app, [e]), `Create Jira ticket for ${title(e)}`), { id: 'jira-' + e.id })) : null;
  const say = (tone, textContent) => el('span', { className: tone, textContent }), link = el('a', { href: t.url, target: '_blank', rel: 'noopener', textContent: t.key, attrs: { 'aria-label': `Open ${t.key} in Jira` } });
  const parts = [];
  if (on && t.host !== new URL(st.status.use.site.url).host) parts.push(say('quiet', 'on another Jira site'));
  else if (st.status?.use && !st.status.connected) parts.push(say('quiet', 'connect Jira to see who owns it'));
  else if (st.error && !st.read) parts.push(say('warn', "couldn't be read from Jira just now"));
  else if (on && st.asked.has(t.key)) {
    const now = st.tickets[t.key];
    if (!now) parts.push(say('warn', 'not found in Jira, or hidden from your account'));
    else {
      if (now.key !== t.key) parts.push(say('quiet', `now ${now.key}`));
      parts.push(now.owner ? say('quiet', now.owner) : say('warn', 'no owner yet'), now.status ? say(now.closed ? 'good' : 'quiet', statusOf(now)) : null, now.sprint ? say('quiet', sprintOf(now)) : null, now.due ? say('quiet', `due ${dayOf(now.due)}`) : null, isLate(now) ? say(...farOf(now)) : null);
      if (now.closed && open) parts.push(say('warn', 'closed in Jira but still open here'));
    }
  }
  return el('p', { className: 'small jira-line' }, say('quiet', 'Jira '), link, ...parts.filter(Boolean).flatMap(p => [', ', p]));
}

/* The same ticket on every page: what it is for, then the ticket, its owner and its day. acts: buttons under the name. note: one more quiet line. */
function row(app, { e, t, now: j, why, look }, { id = 'jt', acts = [], note = '' } = {}) {
  const cell = (name, ...kids) => el('div', { className: 'jt-cell' }, el('span', { className: 'jt-name small quiet', textContent: name }), el('div', {}, ...kids.filter(Boolean))), said = (tone, textContent) => el('p', { className: tone, textContent }), far = j && farOf(j), key = j?.key ?? t.key;
  return el('article', { className: 'jt-row', attrs: { 'data-id': String(e.id) } },
    el('div', { className: 'jt-what' }, icon(app.ctx.g.kind(e)), el('div', {}, el('button', { type: 'button', className: 'open', dir: 'auto', id: `${id}-${e.id}`, textContent: title(e), onclick: () => app.open(e), attrs: { 'aria-label': `Open ${title(e)}` } }), why ? el('p', { className: `small line ${look ? 'warn' : 'quiet'}` }, icon('alert'), el('span', { textContent: why })) : null, note ? said('small quiet', note) : null, acts.length ? el('div', { className: 'cm-acts' }, ...acts) : null)),
    cell('Ticket', el('p', {}, el('a', { href: j ? `${stateOf(app).status.use.site.url}/browse/${j.key}` : t.url, target: '_blank', rel: 'noopener', textContent: key, attrs: { 'aria-label': `Open ${key} in Jira` } })), j?.status ? said(`small ${j.closed ? 'good' : ''}`.trim(), statusOf(j)) : null, j?.sprint ? said('small quiet', sprintOf(j).replace(/^s/, 'S')) : null, j && j.key !== t.key ? said('small quiet', `Was ${t.key}`) : null),
    cell('Owner', j ? said(j.owner ? '' : j.closed ? 'quiet' : 'warn', j.owner || (j.closed ? 'No owner' : 'No owner yet')) : said('quiet', 'Not known')),
    cell('Due', j ? said(j.due || j.closed ? 'tabular' : 'warn', j.due ? dayOf(j.due) : j.closed ? 'No date' : 'No date yet') : said('quiet', 'Not known'), far ? said(`small ${far[0]}`, far[1][0].toUpperCase() + far[1].slice(1)) : null));
}
/* On Home: the tickets of whoever is signed in, late ones first, one line each. Comments have a box of their own there. */
function panel(app) {
  const mine = judged(app).filter(r => isMine(app, r)), late = mine.filter(r => isLate(r.now)).length; if (!mine.length) return null;
  const line = ({ e, now, open }) => {
    const [tone, words] = !open ? ['warn', 'settled here, so close it in Jira'] : farOf(now) ?? (now.due ? ['quiet', `due ${dayOf(now.due)}`] : ['warn', 'no date yet']);
    return el('li', {}, icon(app.ctx.g.kind(e)), el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.open(e), attrs: { 'aria-label': `Open ${title(e)}` } }),
      el('p', { className: 'small' }, el('a', { href: `${stateOf(app).status.use.site.url}/browse/${now.key}`, target: '_blank', rel: 'noopener', textContent: now.key, attrs: { 'aria-label': `Open ${now.key} in Jira` } }), ', ', el('span', { className: tone, textContent: words })));
  };
  return el('section', { className: 'panel', id: 'my-tickets', attrs: { 'aria-labelledby': 'my-tickets-h' } }, el('div', { className: 'sechead' }, el('div', { className: 'mt-head' }, el('h2', { id: 'my-tickets-h', className: 'panel-head' }, icon('link'), `Your tickets (${fmtNum(mine.length)})`), late ? el('p', { className: 'small bad', textContent: `${fmtNum(late)} late` }) : null), plainBtn(mine.length > 3 ? 'Show all your tickets' : 'Show your tickets', () => { stateOf(app).tab = 'mine'; app.go('jira'); })),
    el('ul', { className: 'jira-left' }, ...mine.slice(0, 3).map(line)));
}

/* ---------- making tickets ---------- */
/* The key in what a student typed: "CAP-12", or the address of a ticket. */
const keyIn = v => /([A-Za-z][A-Za-z0-9_]*-\d+)\/?(?:[?#].*)?$/.exec(v.trim())?.[1].toUpperCase();

/* Puts the address on the first line of the item. This is saved on its own: the student's draft is not touched. */
async function writeAddress(app, id, url) {
  const e = app.ctx.base.find(x => x.id === id);
  if (!e) throw Object.assign(new Error('That item is no longer in the project.'), { told: true });
  const change = { create: [], link: [], unlink: [], update: [{ id, version: e.version, set: { html: connector.toHtml(url) + e.html } }] };
  const { token } = await connector.previewChanges(change), r = await connector.saveChanges(change, token);
  if (!r.ok) throw Object.assign(new Error(`Innoslate saved it, but it came back different: ${r.problems.join(' ')}`), { told: true });
  await app.reload(); window.Draft.rebase(app.ctx.base);
}

/* What a ticket can be made for: an open question or a risk here, a comment in pages/comments.js. now: how it is in the project at this moment. refuse: why it cannot have a ticket yet. */
const thing = (app, e) => ({ id: e.id, label: title(e), url: app.address(e), ticketOf, gone: 'This item is no longer in the project.', now: () => app.ctx.base.find(x => x.id === e.id),
  refuse: now => window.Draft.data().update.some(u => u.id === e.id) ? 'It has unsaved changes. Save your draft first, then create the ticket.' : now.number ? '' : "Give it a number first. The ticket's title starts with it.",
  item: now => ({ number: now.number, name: window.Kit.nameOf(now), text: wordsOf(now), url: app.address(now) }), write: url => writeAddress(app, e.id, url) });

const STAYS = ' What you picked in this window stays.';   // said when the sign-in is over: signing in from here goes on where it stopped
/* filled: { owner, due, first } when the person and the date were picked already, so it starts by itself. of: the same for each item, by its id. With wait, they are only filled in. */
function attach(app, list_, filled) {
  const items = list_.map(x => x.item ? x : thing(app, x));
  const home = app.ctx.home, d = dialog('wide', 'Create Jira tickets'), head = el('h2', { textContent: items.length === 1 ? 'Create a Jira ticket' : `Create ${items.length} Jira tickets`, tabIndex: -1 });
  const say = el('p', { className: 'quiet', attrs: { role: 'status' }, textContent: filled?.first ?? 'Asking Jira who can own a ticket...' }), list = el('ul', { className: 'jira-rows' });
  const go = el('button', { type: 'button', className: 'main', textContent: items.length === 1 ? 'Create ticket' : 'Create tickets', disabled: true }), back = el('button', { type: 'button', textContent: 'Not now', onclick: () => d.close() });
  let busy = false, room = null, rows = [], gone = false;
  d.addEventListener('cancel', ev => { if (busy) ev.preventDefault(); });
  d.addEventListener('close', () => { stateOf(app).at = 0; app.refresh(); filled?.done?.(); settle(); });
  d.append(head, say, list, el('div', { className: 'acts' }, go, back)); d.showModal(); head.focus();

  const draw = () => {
    rows = items.map(x => {
      const who = select([['', room.must.owner ? 'Pick an owner' : 'No owner yet'], ...room.people.map(p => [p.id, p.name])], ''), due = el('input', { type: 'date' }), join = el('input', { type: 'text', autocomplete: 'off', placeholder: 'CAP-12, or its address' });
      const note = el('p', { className: 'small', attrs: { role: 'status' } }), was = room.open[x.url], again = el('input', { type: 'checkbox' }), sure = el('label', { className: 'jira-again', hidden: true }, again, el('span'));
      if (was) { note.className = 'small warn'; note.textContent = was.key ? `${was.key} was already created. Only its link is missing here.` : "Jira didn't answer last time. This looks in Jira first, so you don't get a second ticket."; }
      const asks = el('div', { className: 'jira-asks' }, ...(was?.key ? [] : [room.owner ? field('Owner', who) : null, room.due ? field('Resolve by', due) : null, field('Or link an open ticket', join)].filter(Boolean)));
      list.append(el('li', {}, el('p', { dir: 'auto', textContent: x.label }), asks, note, sure));
      who.required = room.must.owner; due.required = room.must.due;
      const row = { x, who, due, join, note, asks, again, sure, made: !!was?.key, ticket: null, done: false };
      for (const i of [who, due, join, again]) i.addEventListener('input', check);
      const said = filled?.of?.get(x.id) ?? filled;
      if (said) { if (room.people.some(p => p.id === said.owner)) who.value = said.owner; due.value = said.due ?? ''; join.value = said.join ?? ''; }
      return row;
    });
    check();
  };
  /* Jira would refuse a ticket without a field it requires. Joining one, or finishing one that is there, needs none of them. */
  const able = r => r.done || r.made || r.ticket || (!r.again.checked && r.join.value.trim()) || (!room.missing.length && (!room.must.owner || r.who.value) && (!room.must.due || r.due.value));
  const check = () => { go.disabled = busy || !rows.every(able); };
  /* Jira may hold a ticket for this item already. It is joined, or the student says that a new one is right. Nothing is made twice without that. */
  function doubt(row, err, number) {
    const { note, join, again, sure } = row, { site, project } = stateOf(app).status.use, link = (textContent, href) => el('a', { href, target: '_blank', rel: 'noopener', textContent });
    again.checked = false; sure.hidden = false; note.className = 'small bad';
    if (err.found) {
      join.value = err.found.key; sure.lastChild.textContent = `${err.found.key} is about something else. Create a new ticket.`;
      note.replaceChildren(`${err.message} Look at `, link(err.found.key, err.found.url), '. If it\'s about the same thing, press "Try again" to link it.');
    } else {
      sure.lastChild.textContent = `I looked in Jira, and ${number} has no ticket there. Create a new one.`;
      note.replaceChildren(`${err.message} It can still turn up. `, link('Look in Jira', `${site.url}/issues/?${new URLSearchParams({ jql: `project = "${project.key}" ORDER BY created DESC` })}`), '. If it\'s there, type it above, then press "Try again".');
    }
  }
  async function one(row, second = false) {
    const { x, note } = row, tell = (tone, words) => { note.className = 'small ' + tone; note.textContent = words; };
    const now = x.now(), there = now && x.ticketOf(now), number = x.called ?? now?.number;
    if (!now) { tell('bad', x.gone); return; }
    if (there) {
      row.done = true; row.asks.remove(); row.sure.remove();
      if (row.ticket && row.ticket.key !== there.key) tell('warn', row.joined ? `Somebody else linked it to ${there.key} at the same moment. ${x.called ? `The link on ${row.ticket.key} in Jira is one too many, so remove it there.` : `Remove ${number} from the title of ${row.ticket.key} in Jira.`}` : `Somebody else created ${there.key} for it at the same moment. ${row.ticket.key} is one too many, so close it in Jira.`); else tell('good', `It already has ${there.key}.`);
      return;
    }
    const no = x.refuse(now); if (no) { tell('bad', no); return; }
    const again = row.again.checked, typed = again ? '' : row.join.value.trim(), key = typed && keyIn(typed);
    try {
      if (!row.ticket) {
        const item = x.item(now);
        const host = /^https?:\/\/([^/]+)/i.exec(typed)?.[1].toLowerCase(), ours = new URL(stateOf(app).status.use.site.url).host;
        if (typed && !key) { tell('bad', "That isn't a ticket. Type something like CAP-12."); row.join.focus(); return; }
        if (host && host !== ours) { tell('bad', `That ticket is on another Jira site. This project uses ${ours}.`); row.join.focus(); return; }
        tell('quiet', 'Talking to Jira...');
        row.joined = !!key; row.ticket = key ? await ask('join', { home, item, key }) : await ask('create', { home, item, owner: row.who.value, due: row.due.value, room, again });
      }
      const { ticket } = row;
      row.asks.remove(); row.sure.remove(); tell('quiet', `Linking ${ticket.key} in Innoslate...`);
      try { await x.write(ticket.url, row.joined ? '' : row.due.value); }
      catch (err) { if (!err.stale || second) throw err; await app.reload(true); window.Draft.rebase(app.ctx.base); return await one(row, true); }   // somebody changed it in the meantime, so look at it again
      await ask('written', { url: x.url }).catch(() => {});
      row.done = true; const person = !row.joined && row.who.selectedOptions[0]?.value ? `for ${row.who.selectedOptions[0].textContent}` : '', until = !row.joined && row.due.value ? `by ${dayOf(row.due.value)}` : '';
      tell(ticket.warning ? 'warn' : 'good', ticket.warning || `${[`${ticket.key} is ready`, person, until].filter(Boolean).join(', ')}.`);
    } catch (err) {
      gone ||= !!err.gone;
      if (err.found || (err.unsure && !key)) return doubt(row, err, number);
      const words = connector.saying(err, 'Something went wrong. Check the item in Innoslate before you try again.') + (err.gone ? STAYS : '') + (err.unsure ? ' Try again. Linking the same ticket twice changes nothing.' : '');
      tell('bad', row.ticket ? `${row.ticket.key} is in Jira, but its link isn't saved in Innoslate yet. ${words}` : words);
    }
  }
  const start = async () => {
    busy = go.disabled = back.disabled = true; say.className = 'quiet'; say.textContent = gone ? 'Finish signing in to Jira in the window that opened.' : 'Working...';
    try {
      if (gone) { await signIn(app); gone = false; say.textContent = 'Working...'; }
      await app.reload(true); window.Draft.rebase(app.ctx.base); for (const row of rows) if (!row.done) await one(row); }   // one after another, so two items can join the same ticket
    catch (e) { say.className = 'bad'; say.textContent = connector.saying(e); busy = back.disabled = false; check(); return; }
    const left = rows.filter(r => !r.done).length, odd = rows.some(r => r.note.classList.contains('warn'));
    busy = back.disabled = false; check(); go.hidden = !left; go.textContent = gone ? 'Sign in and try again' : 'Try again'; back.textContent = left ? 'Close' : 'Done'; if (!left) back.className = 'main';
    say.className = left ? 'bad' : odd ? 'warn' : 'good'; say.textContent = left ? `${count(left, 'ticket')} still to do.` : odd ? 'Done, but read the note below.' : 'Everything is linked both ways.'; (left && !go.disabled ? go : back).focus();
  };
  go.onclick = start;
  const open = () => ask('form', { home, items: items.map(x => x.url) }).then(r => {
    room = r; draw();
    if (r.missing.length) { say.className = 'warn'; say.textContent = `This kind of ticket also needs ${window.Kit.andList(r.missing)}, and this page can't fill that in. Create the ticket in Jira and link it here, or pick another kind on the Jira page.`; }
    else if (r.must.owner || r.must.due) { say.className = 'quiet'; say.textContent = `Each ticket is created in your name. This kind of ticket needs ${window.Kit.andList([r.must.owner && 'an owner', r.must.due && 'a date to resolve it by'].filter(Boolean))}, so fill that in first.`; }
    else { say.className = 'quiet'; say.textContent = 'Each ticket is created in your name. You can pick an owner later in Jira.'; }
    if (r.unread) say.textContent += " Jira didn't say who's on the team, so pick the owner there.";
    if (filled?.wait) return; if (filled && !go.disabled) go.click(); else if (filled) say.textContent = `${filled.left ?? 'Your comment is in Innoslate, but it has no ticket yet. '}${say.textContent}`;
  }).catch(e => {
    say.className = 'bad'; say.textContent = connector.saying(e); if (!e.gone) return;
    const words = go.textContent; go.textContent = 'Sign in with Jira'; go.disabled = false;
    go.onclick = async () => { go.disabled = true; say.className = 'quiet'; say.textContent = 'Finish signing in to Jira in the window that opened.'; try { await signIn(app); go.textContent = words; go.onclick = start; open(); } catch (x) { say.className = 'bad'; say.textContent = connector.saying(x); go.disabled = false; } };
  });
  open();
}

/* Who owns a new question or risk, asked in the form that makes it. The ticket itself needs the item's address, so it is made by the save. was: what was picked before the draft was kept.
   Without Jira the form works the same, and this says that the ticket is missing. */
function owner(app, was = {}, onchange = () => {}) {
  const node = el('div', { className: 'jira-owner', attrs: { 'aria-live': 'polite' } }), st = stateOf(app), quiet = (tone, textContent, ...more) => node.replaceChildren(el('p', { className: `small ${tone}` }, textContent, ...more));
  let fields = null;
  const draw = async () => {
    quiet('quiet', 'Asking Jira who can own it...');
    try {
      const now = await status(app);
      if (!now.ready || !now.connected || !now.use) {
        if (!app.ctx.g.strict && !now.use) return node.replaceChildren();   // this project never used Jira
        return quiet('warn', 'No owner yet: the Jira ticket is missing. ', now.ready && !now.connected ? plainBtn('Sign in to Jira', () => { quiet('quiet', 'Finish signing in to Jira in the window that opened.'); signIn(app).then(draw, e => quiet('bad', connector.saying(e))); }) : now.ready ? 'Pick a project on the Jira page, then make the ticket there.' : '');
      }
      const room = st.room && Date.now() - st.room.at < 300000 ? st.room : st.room = { at: Date.now(), ...await ask('form', { home: app.ctx.home }) };
      const who = select([['', 'Pick later'], ...room.people.map(p => [p.id, p.name])], room.people.some(p => p.id === was.owner) ? was.owner : ''), due = el('input', { type: 'date', value: was.due ?? '' }), join = el('input', { type: 'text', autocomplete: 'off', placeholder: 'CAP-12, or its address', value: was.join ?? '' });
      fields = { who, due, join }; for (const i of [who, due, join]) i.addEventListener('input', onchange);
      node.replaceChildren(el('div', { className: 'jira-asks' }, ...[room.owner ? field('Who will own it?', who) : null, room.due ? field('Resolve by', due) : null, field('Or link an open ticket', join)].filter(Boolean)), el('p', { className: 'small quiet', textContent: 'Saving to Innoslate makes the Jira ticket too.' }));
    } catch (e) { fields = null; quiet('warn', `No owner yet: the Jira ticket is missing. ${connector.saying(e)}`); }
  };
  draw();
  return { node, read: () => fields ? { owner: fields.who.value, due: fields.due.value, join: fields.join.value.trim() } : Object.keys(was).length ? was : null };
}
/* Right after a save: the tickets of what was just made, with the owner and the day that were picked in the form. wanted: id -> { owner, due, join }. True when a window for them opened. */
function follow(app, wanted) {
  const mine = lacking(app).filter(e => wanted.has(e.id)); if (!mine.length) return false;
  attach(app, mine, { of: wanted, first: 'Saved in Innoslate. Making the Jira tickets...', left: 'Saved in Innoslate, without a ticket yet. ' });
  return true;
}

/* After a save: the open questions and risks that were just added can have their tickets straight away. */
async function offer(app, ids, beside) {
  try {
    const { connected, use } = await status(app); if (!connected || !use) return;
    const mine = lacking(app).filter(e => ids.includes(e.id)); if (!mine.length) return;
    beside.after(wordBtn('link', mine.length === 1 ? `Create Jira ticket for ${short(mine[0])}` : `Create ${mine.length} Jira tickets`, () => { beside.closest('dialog').close(); attach(app, mine); }));
  } catch { /* the save went well, and the tickets can still be made on the risks page */ }
}

/* The dashboard was opened: a sign-in that has not been used for a while is renewed before it ends. */
ask('awake').catch(() => { /* the pages that show Jira say so themselves */ });

window.Jira = { subsystems, componentOf, openComponents, leadLine, settle, ask, status, who, meet, signIn, signOut, row, panel, isMine, stateOf, ticketOf, addressOf, wordsOf, isOpen, lacking, load, line, attach, owner, follow, offer, statusOf, sprintOf, judged, isLate, daysTo, dayOf, farOf, namers, SHOWS };
})();
