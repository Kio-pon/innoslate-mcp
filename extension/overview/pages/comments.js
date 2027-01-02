// Comments with a person and a date. The words are Innoslate's, the person and the date are the Jira ticket's.
// The ticket's address is the last line of the comment, and the comment's address goes on the ticket.
// The date is also a line of the comment, for whoever has no Jira. That line is a copy, so Jira's date is the one that counts, and a page that shows the copy says so.
(() => {
const { el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { pageHead, field, select, area, picker, wordBtn, icon, title, short, day, dialog, KINDS } = { ...window.Kit, KINDS: window.Chain.KINDS };

/* ---------- what a comment is ---------- */
const lines = c => c.text.split('\n'), ticketOf = c => window.Jira.addressOf(lines(c).at(-1));
/* The line with the date is written the same way in every language and browser, so that everybody's extension can read it. */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], LINE = new RegExp(`^To do by (\\d{1,2}) (${MONTHS.join('|')}) (\\d{4})$`);
const lineFor = due => { const [y, m, d] = due.split('-').map(Number); return `To do by ${d} ${MONTHS[m - 1]} ${y}`; };
const lineOf = c => { const l = lines(c).at(ticketOf(c) ? -2 : -1)?.trim() ?? ''; return LINE.test(l) ? l : null; };
const dayIn = c => { const m = LINE.exec(lineOf(c) ?? ''); return m && `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; };
const wordsOf = c => { const t = ticketOf(c), d = lineOf(c); return t || d ? lines(c).slice(0, -(!!t + !!d)).join('\n').trim() || `No words, only a ${t ? 'ticket' : 'date'}` : c.text; };
/* Innoslate keeps comments in one row, without saying which one answers which. So an answer begins with the words of its question, which a reader in Innoslate understands too. */
const quote = c => wordsOf(c).replace(/\s+/g, ' ').replace(/"/g, "'").trim().slice(0, 80).trim(), ANSWER = /^Reply to "(.+)"$/, askedIn = c => ANSWER.exec(lines(c)[0].trim())?.[1];
const answerTo = (c, words) => `Reply to "${quote(c)}"\n${words}`;
const questionOf = (app, c) => { const q = askedIn(c); return q ? app.ctx.comments.filter(x => x !== c && x.entityId === c.entityId && x.date <= c.date && !askedIn(x) && quote(x) === q).sort((a, b) => b.date - a.date)[0] ?? null : null; };
const repliesTo = (app, c) => app.ctx.comments.filter(x => x.entityId === c.entityId && questionOf(app, x) === c).sort((a, b) => a.date - b.date);
/* The answers under a question, as read there. */
const answers = (app, c) => repliesTo(app, c).map(x => el('div', { className: 'cm-answer' }, el('p', { className: 'small quiet', textContent: `${x.by || 'Somebody'} replied${x.date ? `, ${day(x.date)}` : ''}` }), el('p', { className: 'cm-words', dir: 'auto', textContent: wordsOf(x).split('\n').slice(1).join('\n').trim() })));
/* A question that is closed takes its answers with it. */
const close = async (app, c) => { const open = repliesTo(app, c).filter(x => !x.resolved); await connector.resolveComment(c.id); for (const x of open) await connector.resolveComment(x.id); };
const entityOf = (app, c) => app.ctx.g.byId.get(c.entityId), onWhat = e => e ? title(e) : 'an item that is no longer in the project';
/* Innoslate has no address for one comment. The item's own opens the right screen, and the number behind it keeps two comments on one item apart. */
const addressOf = (app, c) => { const e = entityOf(app, c); return `${e ? app.address(e) : `${app.ctx.home}/database/entity/${c.entityId}`}?comment=${c.id}`; };

/* Where a comment stands, most pressing first. shut: nothing is left to do, here or in Jira. */
function judge(app, c) {
  const J = window.Jira, st = J.stateOf(app), use = st.status?.use, on = st.status?.connected && use, e = entityOf(app, c), t = ticketOf(c), until = dayIn(c), here = on && t?.host === new URL(use.site.url).host, now = here ? st.tickets[t.key] : null;
  const is = (rank, tone = 'quiet', say = '', more) => ({ c, e, t, now, day: until, rank, tone, say, shut: false, ...more });
  if (c.resolved) return now && !now.closed ? is(6, 'warn', `Resolved here, but ${now.key} is still open in Jira. Close it there.`) : is(9, 'good', `Resolved${c.changedBy ? ` by ${c.changedBy}` : ''}${c.changed ? `, ${day(c.changed)}` : ''}`, { shut: true });
  if (!t) return until && J.daysTo(until) < 0 ? is(0, 'bad', '', { late: true }) : is(until ? 3 : 5);   // without a ticket the comment's own date is the only one
  if (!on) return is(4, 'quiet', `${until ? 'Jira says who should fix it, and may have a newer date.' : 'Jira shows who should fix it and by when.'} ${st.status?.connected ? 'Pick your team\'s Jira project' : 'Sign in'} to see it.`, { signIn: st.status?.connected ? 'Pick a Jira project' : 'Sign in with Jira' });
  if (!here) return is(4, 'quiet', 'Its ticket is on another Jira site.');
  if (!st.asked.has(t.key)) return is(4);
  if (!now) return is(2, 'warn', "Its ticket wasn't found in Jira, or is hidden from your account.");
  /* A ticket can be closed without anything being changed. */
  const same = e && !e.draft && e.modified && c.date && e.modified < c.date;
  if (now.closed) return is(1, same ? 'warn' : 'good', same ? `Done in Jira, but ${short(e)} has not changed since this comment. Check it, then resolve it here.` : 'Done in Jira. Somebody has to check it and resolve it here.', { check: true });
  /* Somebody moved the date in Jira. Whoever has no Jira still reads the old one, until somebody presses the button. */
  const old = until === (now.due || null) ? '' : !until ? "This date isn't in the comment, so people without Jira can't see it." : now.due ? `The comment still says ${J.dayOf(until)}. Jira has the newer date.` : `Jira has no date any more. The comment still says ${J.dayOf(until)}.`;
  return J.isLate(now) ? is(0, 'bad', '', { late: true, old }) : is(3, 'quiet', '', { old });
}
function judged(app) {
  const seen = app.focus ? new Set(app.ctx.g.shown.map(e => e.id)) : null;   // the student may look at one part of the project
  return app.ctx.comments.filter(c => (!seen || seen.has(c.entityId)) && !questionOf(app, c)).map(c => judge(app, c)).sort((a, b) => a.rank - b.rank || (a.now?.due || '9').localeCompare(b.now?.due || '9') || b.c.date - a.c.date);
}
const isMine = (app, r) => { const me = window.Jira.stateOf(app).who?.id; return !!me && r.now?.ownerId === me && !r.now.closed && !r.c.resolved; };
/* For the list of pages: how many are open, and whether one is late. */
function open(app) { const list = judged(app).filter(r => !r.c.resolved); return { n: list.length, late: list.filter(r => r.late).length }; }

/* Who and by when, in one line, for the places where a comment is only mentioned. full: how far the ticket is too, where nothing else on the page says it. */
function facts(app, c, full) {
  const J = window.Jira, r = judge(app, c), far = r.now && J.farOf(r.now), say = (tone, textContent) => el('span', { className: tone, textContent });
  if (!r.t && !r.say && !r.day) return null;
  const parts = [r.t ? el('a', { href: r.t.url, target: '_blank', rel: 'noopener', textContent: r.now?.key ?? r.t.key, attrs: { 'aria-label': `Open ${r.t.key} in Jira` } }) : null, full && r.now?.status ? say(r.now.closed ? 'good' : '', J.statusOf(r.now)) : null, r.now ? r.now.owner ? say('', `for ${r.now.owner}${full && isMine(app, r) ? ' (you)' : ''}`) : say('warn', 'for nobody yet') : null, (r.now ? r.now.due : r.day) ? say('', `by ${J.dayOf(r.now ? r.now.due : r.day)}`) : null, far ? say(...far) : null].filter(Boolean);
  return el('div', { className: 'cm-facts small' }, parts.length ? el('p', {}, ...parts.flatMap((p, i) => i ? [', ', p] : [p])) : null, r.say ? say(r.tone, r.say) : null);
}

/* ---------- one comment as something a ticket can be made for ---------- */
function thing(app, c) {
  const e = entityOf(app, c), what = e ? short(e) : 'an item';
  return { id: `c${c.id}`, label: `Comment on ${what}: ${wordsOf(c)}`, url: addressOf(app, c), now: () => app.ctx.comments.find(x => x.id === c.id), ticketOf, gone: 'This comment is no longer in Innoslate.',
    refuse: now => now.resolved ? "This comment is already resolved, so it doesn't need a ticket." : '', called: 'this comment',
    item: now => ({ comment: true, number: e?.number ?? '', name: `Comment on ${what}: ${wordsOf(now)}`, text: `${wordsOf(now)}\n${now.by} wrote this on ${onWhat(e)}.`, url: addressOf(app, c) }),
    write: async (url, due) => { const now = app.ctx.comments.find(x => x.id === c.id) ?? c; await connector.markComment(c.id, { ticket: url, was: lineOf(now), ...(due ? { day: lineFor(due) } : {}) }); await app.reload(); } };
}
const giveDate = (app, c, more) => window.Jira.attach(app, [thing(app, c)], more);

/* ---------- writing one ---------- */
/* item: what it is about, or nothing yet. owner: who it is probably for, by their Jira ID. What was typed is kept until it is posted, also when the window is closed. */
function write(app, { item = null, words = '', owner = '', done } = {}) {
  const J = window.Jira, kept = app.state.comment ?? {}, was = !item || kept.item === item.id ? kept : {}, d = dialog('wide', 'Write a comment'), err = el('p', { className: 'bad', attrs: { role: 'alert' } }), say = el('p', { className: 'quiet', attrs: { role: 'status' } });
  let about = item ?? app.ctx.g.byId.get(was.item) ?? null, room = null, busy = false, posted = false;
  const text = area(words || was.words || '', { rows: 3, placeholder: 'Example: 5 seconds has no source. Say who gave this number.' }), who = select([['', 'Nobody yet']], ''), due = el('input', { type: 'date', value: was.due ?? '', min: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) });
  const go = el('button', { type: 'button', className: 'main', textContent: 'Post comment' }), back = el('button', { type: 'button', textContent: 'Not now', onclick: () => d.close() }), on = el('div', { className: 'cm-on' }), dated = el('div', { className: 'cm-dated' });
  const wants = () => !!room && !dated.hidden && !!(who.value || due.value), name = () => { go.textContent = wants() ? 'Post and create ticket' : 'Post comment'; err.textContent = ''; };
  function drawOn() {
    const items = () => app.ctx.g.items.filter(e => !window.Draft.isNew(e.id)).sort((a, b) => (app.ctx.g.kind(b) === 'documents') - (app.ctx.g.kind(a) === 'documents') || window.Kit.byNumber(a, b));
    on.replaceChildren(about ? el('p', {}, el('span', { className: 'quiet', textContent: 'On ' }), el('strong', { dir: 'auto', textContent: title(about) }), item ? null : plainBtn('Pick another', () => { about = null; drawOn(); on.querySelector('input').focus(); }))
      : el('div', { className: 'field' }, el('span', { className: 'flabel', textContent: 'What is it about?' }), picker({ label: 'Find an item or a whole document', items, onPick: e => { about = e; err.textContent = ''; drawOn(); text.focus(); }, hint: 'Find an item or a whole document' })));
  }
  /* Without Jira a comment is still a comment. Its date can be added later. */
  /* The day can always be said. Who it is for needs Jira. */
  function noJira(words, button) { dated.replaceChildren(el('div', { className: 'jira-asks' }, field('By when', due)), el('p', { className: 'small quiet' }, words), ...(button ? [el('div', {}, plainBtn(button, () => { d.close(); app.go('jira'); }))] : [])); }
  function askJira() {
    dated.replaceChildren(el('p', { className: 'small quiet', textContent: 'Asking Jira who can fix it...' }));   // the day comes with the answer, so that it does not move under somebody's hands
    J.status(app).then(async ({ ready, connected, use }) => {
      if (!ready) return noJira("Jira isn't set up in this copy, so you can add a date, but not a person.");
      if (!connected || !use) return noJira(`To say who should fix it, ${connected ? 'pick your team\'s Jira project' : 'sign in with Jira'} first. What you typed stays here. You can also post now, with or without a date.`, connected ? 'Pick a Jira project' : 'Sign in with Jira');
      const r = await J.ask('form', { home: app.ctx.home, items: [] });
      if (r.missing.length || !r.due) return noJira(`A ${use.type.name} in Jira ${r.due ? `also needs ${window.Kit.andList(r.missing)}` : 'has no due date'}, so you can't create a ticket from here. Post the comment, or pick another kind of ticket on the Jira page.`, 'Go to the Jira page');
      room = r; who.append(...r.people.map(p => new Option(p.name, p.id))); const first = was.owner || owner; if (r.people.some(p => p.id === first)) who.value = first;
      dated.replaceChildren(el('div', { className: 'jira-asks' }, r.owner ? field('Who should fix it', who) : null, field('By when', due)), el('p', { className: 'small quiet', textContent: `With a date, this also creates a Jira ticket in ${use.project.name} in your name. Whoever you pick gets an email from Jira.` })); name();
    }).catch(e => noJira(`${connector.saying(e)} You can post the comment now, with or without a date.`, e.gone ? 'Sign in with Jira' : ''));
  }
  for (const x of [text, who, due]) x.addEventListener('input', name);
  go.onclick = async () => {
    const t = text.value.trim(), date = wants(), stop = (words, x) => { err.textContent = words; x?.focus(); };
    if (!about) return stop('Pick what the comment is about first.', on.querySelector('input'));
    if (!t) return stop('Write the comment first.', text);
    if (date && (!due.value || due.validity.badInput)) return stop('Pick a date too, so they know by when.', due);
    if (due.validity.badInput) return stop("That isn't a date. Pick one, or leave it empty.", due);
    if (due.value && J.daysTo(due.value) < 0) return stop('That date has passed. Pick today or later.', due);
    busy = go.disabled = back.disabled = true; say.textContent = 'Posting to Innoslate...';
    const known = new Set(app.ctx.comments.map(c => c.id)), full = due.value && !dated.hidden ? `${t}\n${lineFor(due.value)}` : t; let c;
    try { const id = await connector.comment(about.id, full); await app.reload(); c = app.ctx.comments.find(x => x.id === id); }
    catch (e) {   // an answer that got lost: look before anybody posts it again
      if (e.unsure) await app.reload(true).catch(() => {});
      c = e.unsure ? app.ctx.comments.find(x => !known.has(x.id) && x.entityId === about.id && x.text.replace(/\s+/g, ' ') === full.replace(/\s+/g, ' ')) : null;
      if (!c) { say.textContent = ''; stop(e.unsure ? "Innoslate didn't answer, and your comment wasn't posted. Try again." : connector.saying(e, "Couldn't post your comment. Try again.")); busy = go.disabled = back.disabled = false; return; }
    }
    posted = true; app.state.comment = null; busy = false; d.close(); (app.state.said ??= {}).last = { tone: 'good', words: `Your comment on ${short(about)} is posted.`, at: Date.now() }; app.refresh(); done?.(); J.settle();
    if (date && c) giveDate(app, c, { owner: who.value, due: due.value, first: 'Your comment is in Innoslate. Creating its ticket...', done }); else app.announce('Comment posted.');
  };
  d.addEventListener('cancel', ev => { if (busy) ev.preventDefault(); });
  d.addEventListener('close', () => { if (!posted) app.state.comment = text.value.trim() ? { item: about?.id, words: text.value, owner: who.value, due: due.value } : null; });
  d.append(el('h2', { textContent: 'Write a comment' }), el('div', { className: 'cm-write' }, on, field('What needs to change?', text), dated), err, say, el('div', { className: 'acts' }, go, back));
  drawOn(); askJira(); d.showModal(); (about ? text : on.querySelector('input')).focus();
}

/* ---------- one row, the same on every page ---------- */
function resolve(app, r, b) {
  const st = app.state.said ??= {};
  return async () => {
    b.disabled = true;
    try { await close(app, r.c); st.last = r.now && !r.now.closed ? { tone: 'warn', words: `Resolved here. ${r.now.key} is still open in Jira, so close it there too.`, at: Date.now() } : { tone: 'good', words: `Comment resolved. It is on the Comments page, under Resolved.`, at: Date.now() }; await app.reload(); window.Jira.settle(); app.announce(st.last.words); }
    catch (e) { b.disabled = false; st.last = { tone: 'bad', words: connector.saying(e, "Couldn't resolve the comment. Try again."), at: Date.now() }; app.refresh(); }
  };
}
/* Puts Jira's date in the comment. Nobody's comment changes without this press. */
function update(app, r) {
  const b = plainBtn('Update the comment', async () => {
    const st = app.state.said ??= {}, due = r.now.due; b.disabled = true;
    try { await connector.markComment(r.c.id, { was: lineOf(r.c), day: due ? lineFor(due) : null }); st.last = { id: r.c.id, tone: 'good', words: due ? `The comment now says ${window.Jira.dayOf(due)}.` : 'The old date is gone from the comment.', at: Date.now() }; await app.reload(); window.Jira.settle(); app.announce(st.last.words); }
    catch (e) { b.disabled = false; st.last = { id: r.c.id, tone: 'bad', words: connector.saying(e, "Couldn't update the comment. Try again."), at: Date.now() }; app.refresh(); }
  }, `Update the comment on ${onWhat(r.e)}`);
  return b;
}
function row(app, r) {
  const J = window.Jira, { c, e, t, now: j } = r, name = `comment on ${e ? short(e) : 'an item'}`, due = j ? j.due : r.day, far = j ? J.farOf(j) : due && !t ? J.farOf({ due }) : due && J.daysTo(due) < 0 ? ['warn', 'that date has passed'] : null, p = (tone, textContent) => el('p', { className: tone, textContent }), cell = (words, ...kids) => el('div', { className: 'jt-cell' }, el('span', { className: 'jt-name small quiet', textContent: words }), el('div', {}, ...kids.filter(Boolean)));
  const st = J.stateOf(app).status, done = plainBtn('Resolve', null, `Resolve ${name}`); done.onclick = resolve(app, r, done);
  const acts = c.resolved ? [] : [e ? plainBtn('Reply', () => { app.state.reply = c.id; app.open(e, { focus: 'comments' }); }, `Reply to comment on ${onWhat(e)}`) : null, done, !t && st?.connected && st.use && e ? plainBtn(r.day ? 'Add a person' : 'Add a person and a date', () => giveDate(app, c, r.day ? { due: r.day, wait: true } : undefined), `Add a person${r.day ? '' : ' and a date'} to the ${name}`) : null, r.old ? update(app, r) : null, r.signIn ? plainBtn(r.signIn, () => app.go('jira')) : null].filter(Boolean);
  return el('article', { className: 'jt-row cm', attrs: { 'data-comment': String(c.id) } },
    el('div', { className: 'jt-what' }, icon('comment'), el('div', {}, el('p', { className: 'small quiet' }, `${c.by || 'Somebody'} on `, e ? el('button', { type: 'button', className: 'ref', dir: 'auto', textContent: title(e), onclick: () => app.open(e, { focus: 'comments' }) }) : onWhat(e), c.date ? `, ${day(c.date)}` : ''),
      el('p', { className: 'cm-words', dir: 'auto', textContent: wordsOf(c) }), ...answers(app, c), r.say ? el('p', { className: `small ${r.tone}`, textContent: r.say }) : null, r.old ? el('p', { className: `small ${r.day ? 'warn' : 'quiet'}`, textContent: r.old }) : null, toldOn(app, c), acts.length ? el('div', { className: 'cm-acts' }, ...acts) : null)),
    cell('Ticket', t ? el('p', {}, el('a', { href: j ? `${st.use.site.url}/browse/${j.key}` : t.url, target: '_blank', rel: 'noopener', textContent: j?.key ?? t.key, attrs: { 'aria-label': `Open ${j?.key ?? t.key} in Jira` } })) : p('quiet', 'None'), j?.status ? p(`small ${j.closed ? 'good' : ''}`.trim(), J.statusOf(j)) : null),
    cell('For', t ? p(j ? j.owner ? '' : 'warn' : 'quiet', j ? j.owner || 'Nobody yet' : 'Not known') : p('quiet', 'Everybody'), isMine(app, r) ? p('small quiet', 'That is you') : null),
    cell('By when', t ? p(due ? 'tabular' : j ? 'warn' : 'quiet', due ? J.dayOf(due) : j ? 'No date yet' : 'Not known') : p(due ? 'tabular' : 'quiet', due ? J.dayOf(due) : 'No date'), far && !c.resolved ? p(`small ${far[0]}`, far[1][0].toUpperCase() + far[1].slice(1)) : null));
}
const table = (app, list, none, more) => { const body = el('div', { className: 'jt-body' }); renderPaged(body, list, el('p', { className: 'quiet', textContent: none }), r => row(app, r), { onAnnounce: app.announce, ...more }); return el('div', { className: 'jt' }, el('div', { className: 'jt-row jt-head small quiet', attrs: { 'aria-hidden': 'true' } }, ...['Comment', 'Ticket', 'For', 'By when'].map(textContent => el('span', { textContent }))), body); };
/* What a press on one comment did to it. It stands where the button was, until something else is pressed. */
const toldOn = (app, c) => { const s = app.state.said?.last; return s?.id === c.id ? el('p', { className: `small ${s.tone}`, textContent: s.words, attrs: { role: 'status' } }) : null; };
/* What the last press led to, for a moment. */
function told(app) { const s = app.state.said?.last; return s && !s.id && Date.now() - s.at < 8000 ? el('p', { className: s.tone, textContent: s.words, attrs: { role: 'status' } }) : null; }
/* The date of a comment comes from Jira, so a page that shows one says when Jira could not be asked. */
function trouble(app) { const J = window.Jira, st = J.stateOf(app); return st.error && st.status?.connected ? el('div', { className: 'jira-trouble' }, el('p', { className: 'line warn' }, icon('alert'), el('span', { textContent: `${st.error} ${st.read ? 'Dates and people may be out of date.' : 'Dates and people are missing until then.'}` })), el('button', { type: 'button', textContent: 'Try again', onclick: ev => { ev.target.disabled = true; J.load(app, true); } })) : null; }

/* The same comment on Home, where every line it takes pushes "Do this next" down: one line when it is short, with the same buttons at the end. */
function brief(app, r) {
  const { c, e } = r, acts = row(app, r).querySelector('.cm-acts'), said = facts(app, c, true), old = r.old ? el('p', { className: `small ${r.day ? 'warn' : 'quiet'}`, textContent: r.old }) : null;
  return el('article', { className: 'jt-row cm brief', attrs: { 'data-comment': String(c.id) } }, icon('comment'),
    el('div', {}, el('p', {}, el('span', { className: 'cm-words', dir: 'auto', textContent: wordsOf(c).trim() }), e ? el('button', { type: 'button', className: 'ref small', dir: 'auto', textContent: title(e), onclick: () => app.open(e, { focus: 'comments' }) }) : el('span', { className: 'small quiet', textContent: `On ${onWhat(e)}` }), el('span', { className: 'small quiet', textContent: `${c.by || 'Somebody'}${c.date ? `, ${day(c.date)}` : ''}` })), ...[said, old, toldOn(app, c)].filter(Boolean)), acts);
}
/* On Home, under "Your project so far", while there is a comment to work on. */
function panel(app) {
  const list = judged(app).filter(r => !r.c.resolved); if (!list.length && !told(app)) return null;
  const mine = list.filter(r => isMine(app, r)).length, late = list.filter(r => r.late).length, check = list.filter(r => r.check).length, say = [[mine, 'for you', ''], [late, 'late', 'bad'], [check, 'waiting to be checked', '']].filter(x => x[0]).flatMap(([n, words, tone], i) => [...(i ? [', '] : []), el('span', { className: tone, textContent: `${fmtNum(n)} ${words}` })]);
  return el('section', { className: 'panel', id: 'comments', attrs: { 'aria-labelledby': 'comments-h' } }, el('div', { className: 'sechead' }, el('div', { className: 'cm-head' }, el('h2', { id: 'comments-h', className: 'panel-head' }, icon('comment'), `Open comments (${fmtNum(list.length)})`), say.length ? el('p', { className: 'small quiet' }, ...say, '.') : null), plainBtn('Show all', () => app.go('comments'), 'Show all comments')), told(app), trouble(app), ...list.slice(0, 2).map(r => brief(app, r)));
}

window.Views = Object.assign(window.Views ?? {}, { comments(host, app) {
  const J = window.Jira, st = app.state.comments ??= { tab: 'open' }, rows = judged(app), tabs = [['open', 'To work on', r => !r.shut], ['mine', 'For you', r => isMine(app, r)], ['late', 'Late', r => r.late], ['check', 'To check', r => r.check], ['shut', 'Resolved', r => r.shut]];
  J.load(app);
  host.append(pageHead('Comments', 'What your instructors and teammates want changed, who should do it, and by when.', wordBtn('comment', 'Write a comment', () => write(app), { className: 'main', id: 'add-comment' })));
  if (!rows.length) return void host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, icon('comment'), el('h2', { textContent: 'No comments yet' }), el('p', { textContent: 'A comment can be on one item or a whole document. Comments written in Innoslate show up here too.' }))));
  const bar = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Filter' } }), box = el('div', {}), docs = [...new Set(rows.map(r => r.e && (app.ctx.g.kind(r.e) === 'documents' ? r.e : app.ctx.g.docOf(r.e))).filter(Boolean))].sort(window.Kit.byNumber);
  const doc = docs.length > 1 ? select([['', 'All documents'], ...docs.map(d => [d.id, title(d)])], st.doc ?? '', { id: 'comment-doc', attrs: { 'aria-label': 'Document' } }) : null;
  const draw = said => {
    const of = r => !doc?.value || r.e && (String(r.e.id) === doc.value || String(app.ctx.g.docOf(r.e)?.id) === doc.value), some = rows.filter(of), hits = some.filter(tabs.find(t => t[0] === st.tab)[2]);
    bar.replaceChildren(...tabs.map(([id, words, f]) => [id, words, some.filter(f).length]).filter(([id, , n]) => n || id === 'open' || id === st.tab).map(([id, words, n]) => el('button', { type: 'button', textContent: `${words} (${fmtNum(n)})`, onclick: () => { st.tab = id; draw(true); bar.querySelector('[aria-pressed=true]').focus(); }, attrs: { 'aria-pressed': String(id === st.tab) } })));
    box.replaceChildren(table(app, hits, { open: 'Nothing left to work on.', mine: 'No open comments for you.', late: 'Nothing is late.', check: 'Nothing to check.', shut: 'Nothing resolved yet.' }[st.tab])); if (said) app.announce(`Showing ${count(hits.length, 'comment')}.`);
  };
  if (doc) doc.onchange = () => { st.doc = doc.value; draw(true); };
  draw();
  host.append(el('section', { className: 'panel', attrs: { 'aria-label': 'Comments' } }, ...[told(app), trouble(app), el('div', { className: 'bar' }, bar, doc), box].filter(Boolean)));
} });
window.Comments = { ticketOf, wordsOf, quote, answerTo, questionOf, answers, close, judged, judge, open, facts, write, giveDate, panel, row, table, told, trouble, isMine };
})();
