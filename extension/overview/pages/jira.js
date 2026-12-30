// The Jira page: which tickets need a look this week, what has no ticket yet, and the connection itself at the end.
(() => {
const { el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { pageHead, field, select, wordBtn, iconBtn, icon, title, andList, dialog } = window.Kit;
const CONNECTED_APPS = 'https://id.atlassian.com/manage-profile/apps', MOST = 20;
const link = (textContent, href, label) => el('a', { href, target: '_blank', rel: 'noopener', textContent, attrs: label ? { 'aria-label': label } : undefined });
const quiet = textContent => el('p', { className: 'small quiet', textContent });
const time = at => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/* part: only the connection, for the first visit. */
window.Views = Object.assign(window.Views ?? {}, { jira(host, app, { part } = {}) {
  const J = window.Jira, st = J.stateOf(app), home = app.ctx.home, now = st.status, use = now?.use, working = now?.ready && now.connected && use, left = J.lacking(app), rows = J.judged(app);
  const box = el('div', { className: 'jira-page' });
  /* What the last press led to. It outlives one drawing of the page, not a later visit. */
  const said = st.said && Date.now() - st.said.at < 8000 && !(st.error && st.said.tone === 'good') ? st.said : null, say = el('p', { className: said?.tone ?? '', textContent: said?.words ?? '', attrs: { role: 'status' } });
  const tell = (tone, words) => { st.said = { tone, words, at: Date.now() }; say.className = tone; say.textContent = words; };
  const again = () => { st.at = 0; app.refresh(); };
  const failed = e => { tell('bad', connector.saying(e, 'Something went wrong while talking to Jira.')); if (e.gone) again(); };
  /* Runs one thing at a time, with its button off until it is over. */
  const run = (b, words, fn) => async () => { b.disabled = true; tell('quiet', words); try { await fn(); } catch (e) { failed(e); } finally { b.disabled = false; } };
  const panel = (id, ...kids) => el('section', { className: 'panel', id, attrs: { 'aria-labelledby': `${id}-h` } }, ...kids.filter(Boolean));
  const signInBtn = words => { const b = el('button', { type: 'button', className: 'main', id: 'jira-connect', textContent: words }); b.onclick = run(b, 'Finish signing in to Jira in the window that opened.', async () => { await J.ask('connect'); st.picking = false; st.who = st.asking = null; await window.View.check(); J.who(app).catch(() => {}); tell('good', 'You are signed in to Jira.'); st.read = 0; again(); }); return b; };

  const reload = working ? iconBtn('reload', 'Read Jira again', () => { reload.disabled = true; J.load(app, true); }, { id: 'jira-reload', className: 'box' }) : null;
  const all = working && left.length ? wordBtn('link', `Create ${count(Math.min(MOST, left.length), 'ticket')}`, () => J.attach(app, left.slice(0, MOST)), { id: 'jira-all', className: 'main' }) : null;
  host.append(...(part ? [] : [pageHead('Jira', 'Every open question and risk gets one Jira ticket. The ticket says who owns it and by when.', reload, all)]), box);
  J.load(app);

  if (!now) box.append(panel('jira-wait', el('h2', { id: 'jira-wait-h', textContent: 'Your team\'s tickets' }), Object.assign(say, st.error ? { className: 'bad', textContent: st.error } : { className: 'quiet', textContent: 'Reading Jira...' }), st.error ? el('div', {}, el('button', { type: 'button', textContent: 'Try again', onclick: () => { st.error = ''; again(); } })) : null));
  else if (!now.ready) box.append(panel('jira-setup', el('h2', { id: 'jira-setup-h', textContent: 'Jira is not set up yet' }), el('p', { textContent: 'This copy of the extension has no Jira app behind it. Everything else works without it.' }), quiet('For whoever sets it up, the callback address is:'), el('p', { className: 'small', textContent: now.redirect })));
  else if (!now.connected) box.append(signIn());
  else if (!use) box.append(connection(true));
  else box.append(...[tickets(), without(), connection(st.picking)].filter(Boolean));

  /* ---------- signing in, the first time and after it ended ---------- */
  function signIn() {
    const over = now.ended || use && st.error, have = rows.length ? quiet(`${count(rows.length, 'item')} here already ${rows.length === 1 ? 'has a ticket' : 'have a ticket'}. Sign in to see who owns ${rows.length === 1 ? 'it' : 'them'} and what is late.`) : null;
    if (over) return panel('jira-in', el('h2', { id: 'jira-in-h', textContent: 'Sign in with Jira again' }),
      el('p', { textContent: now.ended ? `Your Jira sign-in ended${new Date(now.ended).toDateString() === new Date().toDateString() ? '' : ` on ${window.Kit.day(now.ended)}`}. Atlassian does this after 90 days without use, when your password changes, or when the extension's access was removed.` : st.error }),
      el('p', { textContent: 'Nothing is lost. The tickets, their links and the Jira project you picked are all still there.' }), have, el('div', {}, signInBtn('Sign in with Jira')), say);
    return panel('jira-in', el('h2', { id: 'jira-in-h', textContent: 'Sign in with Jira' }), el('p', { textContent: 'You sign in once on Atlassian\'s own page and stay signed in. This extension never sees your password.' }),
      el('ul', { className: 'jira-gives' }, ...['See who owns each ticket, how far it is and when it is due, beside your risks and open questions.', 'Create a ticket for each of them in your own name, with links both ways.', 'Nothing in Jira changes until you press a button for it.'].map(textContent => el('li', {}, icon('check'), el('span', { textContent })))),
      have, el('div', {}, signInBtn('Sign in with Jira')), quiet('Use the account you open your team\'s Jira with. When Atlassian asks which site, pick your team\'s.'), say);
  }

  /* ---------- the tickets ---------- */
  function tickets() {
    const site = use.site.url, head = el('div', { className: 'sechead' }, el('div', {}, el('h2', { id: 'jira-tickets-h', textContent: 'Tickets' }), el('p', { className: 'small quiet' }, `Tickets go to ${use.project.name} (${use.project.key}) as ${use.type.name}. `, link('Open the project in Jira', `${site}/browse/${use.project.key}`))), st.read ? quiet(`Read from Jira at ${time(st.read)}`) : null);
    const trouble = st.error ? el('div', { className: 'jira-trouble' }, el('p', { className: 'line warn' }, icon('alert'), el('span', { textContent: `${st.error}${st.read ? ` Below is what Jira said at ${time(st.read)}.` : ''}` })), el('button', { type: 'button', textContent: 'Try again', onclick: ev => { ev.target.disabled = true; J.load(app, true); } })) : null;
    if (!rows.length) return panel('jira-tickets', head, say, trouble, left.length ? el('p', { textContent: 'No tickets yet. Create the first ones below.' })
      : el('div', { className: 'first' }, el('p', { textContent: 'No open questions or risks yet. Once you add one, it can get a ticket here.' }), el('button', { type: 'button', textContent: 'Go to risks and open questions', onclick: () => app.go('risks') })));

    const me = st.who?.id, tabs = [['open', 'Open', r => !r.shut], ['look', 'Needs a look', r => r.look], ['mine', 'Mine', r => !r.shut && !!me && r.now?.ownerId === me], ['closed', 'Closed', r => r.shut]];
    const bar = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Filter' } }), list = el('div', { className: 'jt-body' }), NONE = 'none', owners = [...new Map(rows.filter(r => r.now?.owner).map(r => [r.now.ownerId, r.now.owner])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
    st.tab ??= 'open'; st.owner ??= '';
    const who = owners.length > 1 ? select([['', 'Everybody'], ...owners, ...(rows.some(r => r.now && !r.now.owner) ? [[NONE, 'No owner yet']] : [])], st.owner, { id: 'jira-owner', attrs: { 'aria-label': 'Owner' } }) : null;
    if (st.owner && st.tab !== 'mine' && who?.value !== st.owner) st.owner = '';
    const draw = told => {
      const of = r => !who || st.tab === 'mine' || !st.owner || (st.owner === NONE ? r.now && !r.now.owner : r.now?.ownerId === st.owner), test = tabs.find(t => t[0] === st.tab)[2], hits = rows.filter(r => test(r) && of(r));
      bar.replaceChildren(...tabs.map(([id, words, f]) => [id, words, rows.filter(f).length]).filter(([id, , n]) => n || id === 'open' || id === st.tab).map(([id, words, n]) => el('button', { type: 'button', textContent: `${words} (${fmtNum(n)})`, onclick: () => { st.tab = id; draw(true); bar.querySelector('[aria-pressed=true]').focus(); }, attrs: { 'aria-pressed': String(id === st.tab) } })));
      if (who) who.disabled = st.tab === 'mine';
      renderPaged(list, hits, el('p', { className: 'quiet', textContent: st.owner && st.tab !== 'mine' ? 'None for this owner.' : { open: 'No open tickets.', look: 'Nothing needs a look.', mine: 'No open ticket is assigned to you.', closed: 'No closed tickets yet.' }[st.tab] }), row, { onAnnounce: app.announce });
      if (told) app.announce(`Showing ${count(hits.length, 'ticket')}.`);
    };
    if (who) who.onchange = () => { st.owner = who.value; draw(true); };
    draw();
    return panel('jira-tickets', head, say, trouble, el('div', { className: 'bar' }, bar, who), el('div', { className: 'jt' }, el('div', { className: 'jt-row jt-head small quiet', attrs: { 'aria-hidden': 'true' } }, ...['Question or risk', 'Ticket', 'Owner', 'Due'].map(textContent => el('span', { textContent }))), list));
  }
  function row({ e, t, now: j, why, look }) {
    const cell = (name, ...kids) => el('div', { className: 'jt-cell' }, el('span', { className: 'jt-name small quiet', textContent: name }), el('div', {}, ...kids.filter(Boolean))), said = (tone, textContent) => el('p', { className: tone, textContent }), far = j && J.farOf(j);
    return el('article', { className: 'jt-row', attrs: { 'data-id': String(e.id) } },
      el('div', { className: 'jt-what' }, icon(app.ctx.g.kind(e)), el('div', {}, el('button', { type: 'button', className: 'open', dir: 'auto', id: `jt-${e.id}`, textContent: title(e), onclick: () => app.edit(e), attrs: { 'aria-label': `Open ${title(e)}` } }), why ? el('p', { className: `small line ${look ? 'warn' : 'quiet'}` }, icon('alert'), el('span', { textContent: why })) : null)),
      cell('Ticket', el('p', {}, link(j?.key ?? t.key, j ? `${use.site.url}/browse/${j.key}` : t.url, `Open ${j?.key ?? t.key} in Jira`)), j?.status ? said(`small ${j.closed ? 'good' : ''}`.trim(), J.statusOf(j)) : null, j?.sprint ? said('small quiet', J.sprintOf(j).replace(/^s/, 'S')) : null, j && j.key !== t.key ? said('small quiet', `Was ${t.key}`) : null),
      cell('Owner', j ? said(j.owner ? '' : j.closed ? 'quiet' : 'warn', j.owner || (j.closed ? 'No owner' : 'No owner yet')) : said('quiet', 'Not known')),
      cell('Due', j ? said(j.due || j.closed ? 'tabular' : 'warn', j.due ? J.dayOf(j.due) : j.closed ? 'No date' : 'No date yet') : said('quiet', 'Not known'), far ? said(`small ${far[0]}`, far[1][0].toUpperCase() + far[1].slice(1)) : null));
  }

  /* ---------- what has none ---------- */
  function without() {
    const draft = window.Draft.data().create.filter(c => ['Risk', 'Issue'].some(n => app.ctx.S.classId(n) === c.classId)).length, note = draft ? quiet(`${count(draft, 'new one', 'new ones')} in your draft can get a ticket once ${draft === 1 ? 'it is' : 'they are'} saved.`) : null;
    if (!left.length) return rows.length ? panel('jira-none', el('h2', { id: 'jira-none-h', textContent: 'Without a ticket' }), el('p', { className: 'line good' }, icon('done'), el('span', { textContent: 'Every open question and risk has a ticket.' })), note) : null;
    const line = e => el('li', {}, icon(app.ctx.g.kind(e)), el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.edit(e) }), plainBtn('Create ticket', () => J.attach(app, [e]), `Create Jira ticket for ${title(e)}`));
    const list = el('ul', { className: 'list jira-left' }, ...left.slice(0, MOST).map(line));
    const more = left.length > MOST ? el('div', { className: 'line' }, plainBtn(`Show all ${fmtNum(left.length)}`, () => { list.append(...left.slice(MOST).map(line)); more.remove(); }), quiet(`Tickets are created up to ${MOST} at a time.`)) : null;
    return panel('jira-none', el('h2', { id: 'jira-none-h', textContent: `Without a ticket (${fmtNum(left.length)})` }), list, more, note);
  }

  /* ---------- the connection ---------- */
  function connection(picking) {
    const p = panel('jira-connection', el('h2', { id: 'jira-connection-h', textContent: 'Connected to Jira' }));
    const facts = [['Site', use && link(use.site.name, use.site.url)], ['Project', use && `${use.project.name} (${use.project.key})`], ['New tickets are', use && use.type.name], ['Signed in as', st.who?.name]].filter(f => f[1]);
    const out = plainBtn('Disconnect Jira', () => leave());
    if (!picking) {
      const change = el('button', { type: 'button', id: 'jira-change', textContent: 'Change project', onclick: () => { st.picking = true; app.refresh(); document.getElementById('jira-connection').scrollIntoView({ block: 'nearest' }); document.getElementById('jira-connection-h').focus(); } });
      p.append(el('dl', { className: 'facts' }, ...facts.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { dir: 'auto' }, v)])), el('div', { className: 'jira-foot' }, change, out)); return p;
    }
    p.firstChild.tabIndex = -1;
    const wait = el('p', { className: 'quiet', textContent: 'Reading your Jira projects...' }), foot = el('div', { className: 'jira-foot' }, use ? plainBtn('Keep the project as it is', () => { st.picking = false; app.refresh(); document.getElementById('jira-change')?.focus(); }) : null, out);
    p.append(el('p', { textContent: use ? `New tickets go to ${use.project.name} now. If you change that, the tickets you already have stay where they are and stay linked.` : 'Pick where the tickets of this Innoslate project go. Your teammates pick for themselves, so choose the same one.' }), wait, ...(use ? [] : [say]), foot);
    choose().then(fields => wait.replaceWith(...fields)).catch(e => { wait.remove(); failed(e); });
    return p;
  }

  async function choose() {
    const sites = await J.ask('sites');
    if (!sites.length) return [el('p', { className: 'warn', textContent: 'Your account has no Jira site this extension was allowed to use. Sign in again and pick your team\'s site.' }), el('div', {}, signInBtn('Sign in again'))];
    const site = select(sites.map(s => [s.id, s.name]), use?.site.id ?? sites[0].id), words = el('input', { type: 'search', autocomplete: 'off', placeholder: 'Type part of its name' });
    const project = select([], ''), type = select([], ''), save = el('button', { type: 'button', className: 'main', textContent: 'Use this project' }), names = { projects: [], types: [] };
    const lacks = el('p', { className: 'small warn', attrs: { role: 'status' }, hidden: true });
    const fill = (box, list, now) => { box.replaceChildren(...list.map(([value, textContent]) => el('option', { value, textContent }))); if (list.some(([v]) => v === now)) box.value = now; };
    /* A kind of ticket Jira would refuse, because it requires something only Jira can fill in. */
    const warn = () => { const t = names.types.find(x => x.id === type.value); lacks.hidden = !t?.needs.length; lacks.textContent = t?.needs.length ? `${t.name} also needs ${andList(t.needs)}, which can only be filled in Jira. Make the ticket there and join it here, or pick another kind.` : ''; };
    let turn = 0;   // an answer that comes after a newer question is dropped
    async function readTypes() {
      const mine = ++turn; save.disabled = true;
      const list = project.value ? await J.ask('types', { cloud: site.value, project: project.value }) : []; if (mine !== turn) return;
      names.types = list; fill(type, list.map(t => [t.id, t.needs.length ? `${t.name} (needs ${andList(t.needs)})` : t.name]), use?.type.id ?? (list.find(t => t.name === 'Task' && !t.needs.length) ?? list.find(t => !t.needs.length))?.id); warn(); save.disabled = !list.length;
      if (project.value && !list.length) tell('warn', 'You cannot make tickets in this project. Pick another one, or ask its lead to let you.'); else if (say.className === 'warn') tell('', '');
    }
    async function readProjects() {
      const mine = ++turn; save.disabled = true;
      const list = await J.ask('projects', { cloud: site.value, words: words.value.trim() }); if (mine !== turn) return;
      names.projects = list;
      /* The first of several projects would be a guess. The one the tickets here are in already is not. */
      const at = sites.find(s => s.id === site.value).url, likely = use?.site.id === site.value ? use.project.key : rows.filter(r => r.t.host === new URL(at).host).map(r => r.t.key.replace(/-\d+$/, '')).find(k => list.some(p => p.key === k));
      fill(project, [...(list.length > 1 && !likely ? [['', 'Pick a project']] : []), ...list.map(p => [p.key, `${p.name} (${p.key})`])], likely); if (!list.length) tell('warn', 'No Jira project found that you can make tickets in.');
      await readTypes();
    }
    let timer; words.oninput = () => { clearTimeout(timer); timer = setTimeout(() => readProjects().catch(failed), 350); };
    site.onchange = () => { words.value = ''; readProjects().catch(failed); }; project.onchange = () => readTypes().catch(failed); type.onchange = warn;
    save.onclick = run(save, 'Saving...', async () => {
      const s = sites.find(x => x.id === site.value), p = names.projects.find(x => x.key === project.value), t = names.types.find(x => x.id === type.value);
      await J.ask('choose', { home, use: { site: s, project: p, type: { id: t.id, name: t.name } } }); st.picking = false; tell('good', `Tickets now go to ${p.name}.`); again();
    });
    await readProjects();
    return [sites.length > 1 ? field('Jira site', site) : null, names.projects.length >= 50 ? field('Find a project', words) : null, field('Jira project', project), field('Kind of ticket', type), lacks, el('div', {}, save)].filter(Boolean);
  }

  /* ---------- leaving ---------- */
  function leave() {
    const d = dialog('', 'Disconnect Jira'), note = el('p', { className: 'bad', attrs: { role: 'alert' } }), stay = el('button', { type: 'button', className: 'main', textContent: 'Stay connected', onclick: () => d.close() }), go = el('button', { type: 'button', id: 'jira-out', textContent: 'Disconnect', disabled: true });
    const part = (words, ...items) => el('div', { className: 'jira-part' }, el('h3', { textContent: words }), el('ul', {}, ...items.map(i => el('li', {}, i))));
    go.onclick = async () => { go.disabled = true; try { await J.signOut(app); d.close(); } catch (e) { note.textContent = connector.saying(e); go.disabled = false; } };
    d.append(el('h2', { textContent: 'Disconnect Jira?' }), el('div', { className: 'jira-parts' },
      part('What stops', 'You are signed out of Jira in this browser, for every Innoslate project you open here.', 'The dashboard closes until you sign in again. Innoslate itself still opens.'),
      part('What stays', 'Changes you have not saved yet.', 'Every ticket, and the links between Jira and Innoslate.', 'The Jira project you picked, so signing in again brings everything back.', 'Your teammates\' own connections.'),
      part('What you do yourself', el('span', {}, 'The extension keeps its permission at Atlassian until you remove it there. Open ', link('Connected apps', CONNECTED_APPS), ' in your Atlassian account and remove Innoslate overview.'))),
      note, el('div', { className: 'acts' }, stay, go));
    d.showModal(); stay.focus(); setTimeout(() => { go.disabled = false; }, 700);   // the second press of a double click must not land on it
  }
} });
})();
