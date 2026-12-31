// Opens the project, draws the list of pages and the bar with unsaved changes, and shows one page at a time.
(() => {
const { $, el, plainBtn, count, fmtNum } = window.OverviewUI;
const { CHAIN, KINDS, sayStep } = window.Chain;
const VIEWS = window.Views = window.Views ?? {};

let home = '', view = 'overview', params = {};
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isNewDoc = v => v === 'new' || /^doc:/.test(v);
const idOf = v => /^new:/.test(v) ? v : Number(v);   // from the value of a select
const announce = msg => { $('ov-status').textContent = msg; };

/* What every page gets. ctx: { base: items as saved, items: with the unsaved changes, g: graph, S: schema, comments, project } */
const app = {
  ctx: null, state: {}, kit: window.Kit, announce,
  go(to, p = {}) { view = to; params = p; const q = new URLSearchParams(location.search); for (const k of ['view', 'item', 'filter', 'type']) q.delete(k); if (to !== window.View.home()) q.set('view', to); for (const [k, v] of Object.entries(p)) if (v != null) q.set(k, v); history.pushState({ view, params }, '', `?${q}${location.hash}`); show(true); },
  refresh() { rebuild(); show(false); },
  async reload(fresh) { const at = Date.now(); app.model = await connector.model({ fresh }); app.readAt = at; app.refresh(); },
  edit(item, more) { if (app.ctx.g.kind(item) === 'report') return window.Report.open(app, item, more); window.Kit.form(app, { kind: app.ctx.g.kind(item), item, ...more }); },
  /* from: items the new one starts out linked to */
  create(kind, from = [], preset, doc) {
    const { g, S } = app.ctx, links = [];
    if (kind === 'validation') from = [...new Set(from.flatMap(e => g.kind(e) === 'needs' ? g.checksOf(e) : [e]))];   // a need is validated through the checks of its requirements
    for (const e of from) { const l = window.Linked.tie(S, kind, g.kind(e)); if (l) links.push({ rel: l.rel, to: e.id }); }
    window.Kit.form(app, { kind, links, preset, doc });
  },
  record: test => window.Kit.record(app, test),
  save: done => { if (stale) app.refresh(); window.DrawSave.settle(app); window.Kit.save(app, done); },
  /* The drawing page writes to the draft at every step. The bar follows at once, the rest of the page when it is needed. The stage report does the same at every letter. counted: something new is in the draft, so the bar needs to know what it is. */
  wrote(counted) { stale = true; if (counted) rebuild(); bar(); },
  /* doc is an id, 'new' for the usual document of that kind, or 'doc:SUBSYS' for one of its others. */
  newDoc(kind, doc = 'new') {
    const K = KINDS[kind], D = K.doc, other = D.also?.find(([pre]) => doc === 'doc:' + pre), [pre, name] = other ?? [D.number ?? D.prefix ?? K.prefix, app.grouped(kind) ? D.plan : D.name];
    return { pre, name };
  },
  /* VR.2 is the number of one document, so a second one of its sort gets a number that says no level. more: numbers that are promised already. */
  newDocNumber(kind, doc, more = []) {
    const { g } = app.ctx, D = KINDS[kind].doc, { pre } = app.newDoc(kind, doc), fixed = /^(.*)\.\d+$/.exec(pre), has = n => more.includes(n) || app.ctx.items.some(e => e.number === n);
    if (fixed && !has(pre)) return pre;
    const stem = fixed?.[1] ?? pre; let n = Math.max(g.count(stem), fixed ? 2 + (D.also?.length ?? 0) : 1);
    while (has(`${stem}.${n}`)) n++;
    return `${stem}.${n}`;
  },
  /* A project with a test plan, or with no tests in it yet, keeps its tests in groups. Older ones number them in a row, in a suite or in none. */
  grouped(kind) { const { g } = app.ctx; return !!KINDS[kind].doc?.prefix && (!!g.plan() || !g.lists.documents.some(g.isSuite) && !g.ownStyle('tests') && !g.ownStyle('validation')); },
  /* The next group of the test plan. The phases of building and testing come back as often as the project needs, so the second one says so. */
  newGroup(kind, more = []) {
    const { g } = app.ctx, plan = g.plan(), D = KINDS[kind].doc, stem = plan?.number || app.newDocNumber(kind, 'new'), same = plan ? g.groups(plan).filter(x => x.name.startsWith(D.group)).length : 0; let n = g.count(stem);
    while (more.includes(`${stem}.${n}`)) n++;
    return { number: `${stem}.${n}`, name: same ? `${D.group} ${same + 1}` : D.group };
  },
  /* The number a new item would get in that document. */
  numberIn(kind, doc) {
    const { g } = app.ctx, at = KINDS[kind].doc ? isNewDoc(doc) ? { number: app.newDocNumber(kind, doc) } : g.byId.get(idOf(doc)) : null;
    if (app.grouped(kind) && !(at && 'id' in at && g.isGroup(at))) { const usual = doc !== 'new' && g.docsFor(kind, false).at(-1); return g.nextNumber(kind, usual || app.newGroup(kind)); }
    const n = g.nextNumber(kind, at), m = at && !('id' in at) && n === at.number && /^(.*?)(\d+)$/.exec(n);   // the suite that is made along with it takes the first free number
    return m ? m[1] + (Number(m[2]) + 1) : n;
  },
  ensureDoc(kind, doc) { return isNewDoc(doc) ? window.Homes.make(app, kind, { number: app.newDocNumber(kind, doc), name: app.newDoc(kind, doc).name }) : idOf(doc); },
  /* Where a new item goes and the link that puts it there: { id, rel }. For a test that is a group of the test plan, made with the plan when they are missing.
     as: the number and name the student gave a new one, the file it is taken from, and a plan made a moment ago. */
  homeFor(kind, doc, as = {}) {
    const { g, S } = app.ctx, rel = S.relation(KINDS[kind].doc.link).id, inside = S.relation('decomposes').id;
    if (!isNewDoc(doc)) { const id = idOf(doc), e = g.byId.get(id); return { id, rel: e && g.isGroup(e) ? inside : rel }; }
    if (!app.grouped(kind)) return { id: window.Homes.make(app, kind, { number: app.newDocNumber(kind, doc), name: app.newDoc(kind, doc).name, ...as }), rel };
    const { number, name } = { ...app.newGroup(kind), ...as }, plan = g.plan()?.id ?? as.plan ?? app.ensureDoc(kind, 'new'), id = Draft.add({ classId: S.classId('Test Case'), number, name });
    Draft.link(id, rel, plan, S.back(rel), true);
    return { id, rel: inside, plan };
  },
  address(e) { const { g } = app.ctx, k = g.kind(e); return `${home}/${k === 'documents' ? (g.isSuite(e) ? 'test-center' : 'documents') : 'database/entity'}/${e.id}`; },
  openIn: e => connector.leave(app.address(e)),
  screen: path => connector.leave(`${home}/${path}`),
  /* The same, with this page kept as it is behind a thin bar. The project may be changed there, so it is read again on the way back, and drawn again only when it was. changed: called after that. */
  async under(path, words, changed) {
    await connector.show(`${home}/${path}`, words);
    addEventListener('focus', async () => { try { if ((await connector.model()).items !== app.model.items) { await app.reload(); changed?.(); } } catch { /* the next read says what is wrong */ } }, { once: true });
  },
  jumpTo(id) { $(id)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); },
  // used by the overview
  openWrite(p = {}) { connector.switchTo('page.html', p); },
  load: fresh => load(fresh),
};

/* Many projects hold more than one piece of work, each with its own user needs document. The student can look at one of them at a time. */
const focusKey = () => 'project-focus:' + home;
const REST = { id: 'rest', number: '', name: 'Items linked to none of these' };
const pieces = g => g.lists.documents.filter(d => g.lists.needs.some(n => g.docOf(n) === d));
function focused(g, items, schema) {
  let id = null; try { id = localStorage.getItem(focusKey()); } catch { /* private window */ }
  const docs = pieces(g), all = docs.length > 1 ? [...docs, REST] : [], doc = all.find(d => String(d.id) === id);
  app.pieces = all; app.focus = doc ?? null;
  if (!doc) return g;
  const near = new Set(doc === REST ? docs.flatMap(d => [...g.around(d)]) : g.around(doc));
  return window.Graph.build(items, schema, new Set(items.filter(e => e.draft || near.has(e.id) === (doc !== REST)).map(e => e.id)), spent, window.Rounds.earlier(app));   // what is in draft always shows
}
app.look = id => { try { id ? localStorage.setItem(focusKey(), id) : localStorage.removeItem(focusKey()); } catch { /* it lasts as long as the page */ } app.refresh(); announce(app.focus ? `Showing ${window.Kit.title(app.focus)}.` : 'Showing the whole project.'); };

/* A number is given once. The highest one under each stem is kept on this computer with the item that had it, so deleting that item in Innoslate does not free its number. */
let spent = new Map(), counted = null;
function countNumbers(items) {
  if (counted === items) return;
  counted = items;
  const key = 'project-numbers:' + home, ids = new Set(items.map(e => e.id)), now = new Map(); let kept = null;
  for (const e of items) { const m = /^(.*\D)(\d+)$/.exec(e.number.trim()), stem = m?.[1].toUpperCase(), n = Number(m?.[2]); if (m && !(now.get(stem)?.[0] >= n)) now.set(stem, [n, e.id]); }
  try { kept = JSON.parse(localStorage.getItem(key)); } catch { /* private window, or not ours */ }
  if (Array.isArray(kept)) for (const [stem, n, id] of kept) if (typeof stem === 'string' && Number.isFinite(n) && !ids.has(id) && !(now.get(stem)?.[0] >= n)) now.set(stem, [n, id]);
  spent = new Map([...now].map(([stem, [n]]) => [stem, n]));
  try { localStorage.setItem(key, JSON.stringify([...now].map(([stem, x]) => [stem, ...x]))); } catch { /* it lasts as long as the page */ }
}

let stale = false, leave = null;
function rebuild() {
  stale = false;
  const m = app.model; window.Report.settle(m); const items = Draft.apply(m.items);
  window.Chain.fit(m.schema); countNumbers(m.items);
  const whole = window.Graph.build(items, m.schema, null, spent, window.Rounds.earlier(app));
  app.ctx = { base: m.items, items, S: m.schema, comments: m.comments, project: m.project, home, g: focused(whole, items, m.schema) };
  app.has = window.Flow.counts(whole);   // of the whole project, also while only one document is shown
  window.Kit.use(app.ctx.g);
}

/* ---------- the list of pages ---------- */
/* Text a student left unsaved on the earlier writing page. Its way in stays until that is saved or removed. */
function oldDraft() { try { const d = JSON.parse(localStorage.getItem('innoslate-guided:' + home))?.draft; return !!d && [...(d.needs ?? []), ...(d.rows ?? [])].some(x => x.text?.trim()); } catch { return false; } }
const everything = () => window.View.get() === 'instructor' || window.Flow.all();
/* The path as it stands, and what the last change opened in it. */
let was = null, fresh = [];
app.pages = () => window.Flow.list(app.has, { all: everything(), here: view, comments: app.ctx.comments.length });
app.shut = page => app.pages().flatMap(x => x.pages).find(p => p.id === window.Flow.homeOf(page) && !p.open);
function opened(list) {
  const now = window.Flow.open(list), kinds = window.Flow.PATH.map(p => p[0]);
  fresh = was && !everything() ? now.filter(id => kinds.includes(id) && !was.includes(id)) : [];
  was = now;
  if (!fresh.length) return;
  const before = $('ov-status').textContent;   // said after what the change itself has to say
  queueMicrotask(() => { const said = $('ov-status').textContent; announce(`${said === before ? '' : said + ' '}Open now: ${window.Kit.andList(fresh.map(k => KINDS[k].title))}.`); });
}
function pages() {
  const { g } = app.ctx, steps = new Map(g.overall().map(s => [s.kind, s])), F = window.Flow, list = app.pages(), here = F.homeOf(view);
  opened(list);
  const pick = app.pieces.length > 1 ? window.Kit.select([['', 'Whole project'], ...app.pieces.map(d => [d.id, window.Kit.title(d)])], app.focus?.id ?? '', { id: 'look', onchange: ev => app.look(ev.target.value) }) : null;
  const said = window.Comments.open(app), waits = id => id === 'comments' && said.n ? el('span', { className: `n${said.late ? ' bad' : ''}` }, String(said.n), el('span', { className: 'sr-only', textContent: ` open${said.late ? `, ${said.late} late` : ''}` })) : null;
  const line = ({ id, title, open, says }, path) => {
    const s = steps.get(id), n = path && g.lists[id].length, b = el('button', { type: 'button', onclick: () => { menu(false); id === 'write' ? app.openWrite() : app.go(id); }, attrs: { 'data-page': id } }, window.Kit.icon(window.Kit.pageIconOf(id)), el('span', { textContent: title }), path ? n || open ? el('span', { className: 'n', textContent: fmtNum(n) }) : null : waits(id));
    if (id === here) b.setAttribute('aria-current', 'page');
    const [tone, now] = s && open ? window.Gaps.stateOf(app, s) : [], words = open ? now : says;
    if (words) { b.title = open ? sayStep(s) : says; b.append(el('span', { className: 'sr-only', textContent: `, ${open ? words.toLowerCase() : words}` })); }
    return el('li', { className: [s && open ? s.state === 'done' && tone !== 'good' ? 'part' : s.state : '', open ? '' : 'later', fresh.includes(id) ? 'fresh' : ''].filter(Boolean).join(' ') }, b);
  };
  const more = window.View.get() !== 'instructor' && (F.all() || F.open(list).length < F.open(F.list(app.has, { all: true })).length)
    ? el('button', { type: 'button', className: 'plain', id: 'all-pages', textContent: F.all() ? 'Show only what I need now' : 'Show all pages', onclick: () => { F.showAll(!F.all()); app.refresh(); $('all-pages')?.focus(); } }) : null;
  const extra = [...(oldDraft() ? [{ id: 'write', title: 'Unsaved requirements', open: true }] : []), ...window.View.pages().map(([id, title]) => ({ id, title, open: true }))];
  /* Whose view this is stands in the bar above. A longer word about it, or a way to sign in, stays in the list. */
  const as = window.View.what(app), long = as.matches('.look'), last = x => x.name === 'foot';
  $('leave').querySelector('.view-as')?.remove(); if (!long) $('back').after(as);
  $('pages').replaceChildren(...[long ? as : null, pick ? el('div', { className: 'look' }, el('label', { htmlFor: 'look', textContent: 'Show' }), pick) : null].filter(Boolean),
    ...[...(extra.length ? [{ name: '', pages: extra }] : []), ...list].flatMap(x => [last(x) ? more : null, el('div', { className: x.path ? 'thread' : last(x) ? 'foot' : '' }, x.name && !last(x) ? el('h2', { textContent: x.name }) : null, el('ul', {}, ...x.pages.map(p => line(p, x.path))))]).filter(Boolean));
}
/* Every page by its name and by other words people use for it. */
const findable = () => window.Flow.list(app.has, { all: true }).flatMap(x => x.pages).flatMap(p => (window.Flow.TABS[p.id] ?? [[p.id, p.title]]).map(([page, words]) => ({ page, title: page === p.id ? p.title : `${p.title}: ${words.toLowerCase()}`, also: window.Flow.ALSO[page] })));
/* Pages that share a line in the list are tabs of each other. */
function tabs() {
  const list = window.Flow.TABS[window.Flow.homeOf(view)]; if (!list) return null;
  return el('nav', { className: 'page-tabs', attrs: { 'aria-label': 'Views of this page' } }, ...list.map(([id, words]) => el('button', { type: 'button', textContent: words, onclick: () => app.go(id), attrs: { 'data-tab': id, ...(id === view ? { 'aria-current': 'page' } : {}) } })));
}
function menu(open) { $('pages').classList.toggle('open', open); $('menu').setAttribute('aria-expanded', String(open)); if (open) $('pages').querySelector('[aria-current]')?.focus(); }

/* How tall the draft bar is, for everything that has to stay clear of it. */
function foot() { const h = $('bar').offsetHeight; if (h) document.documentElement.style.setProperty('--foot', h + 'px'); }
/* "1 user need in draft" when that is all it is. A document the dashboard adds by itself is not counted, the preview names it. */
function drafted(n) {
  const made = app.ctx.g.items.filter(e => Draft.isNew(e.id)), docs = made.filter(e => app.ctx.g.kind(e) === 'documents').length, kinds = [...new Set(made.map(e => app.ctx.g.kind(e)))].filter(k => k !== 'documents'), K = kinds.length === 1 && KINDS[kinds[0]];
  if (made.length < n || !kinds.length) return `${count(n - (kinds.length ? docs : 0), 'change')} in draft`;
  if (made.every(app.ctx.g.isFrame)) return `${count(n, 'context diagram')} in draft`;
  return `${K ? count(n - docs, K.one, K.many) : count(n - docs, 'new item')} in draft`;
}
function bar() {
  const n = Draft.size(), lost = Draft.lost();
  const full = Draft.unkept() ? el('p', { className: 'warn', textContent: 'This browser cannot keep your draft. Save before you close this page.' }) : null;
  if (!n && !lost) $('bar').classList.remove('came'); else if ($('bar').hidden && $('view').firstChild) $('bar').classList.add('came');   // not when the dashboard opens with a draft in it
  $('bar').hidden = !n && !lost; document.body.classList.toggle('has-bar', !!(n || lost));
  if (lost) return $('bar').firstChild.replaceChildren(el('p', { className: 'warn', textContent: `${count(lost, 'change')} from an older draft could not be opened.${n ? ` The other ${fmtNum(n)} ${n === 1 ? 'is' : 'are'} still here.` : ''}` }), el('button', { type: 'button', textContent: 'OK', onclick: () => { Draft.seen(); bar(); } }));
  if (n) $('bar').firstChild.replaceChildren(...[el('p', { textContent: drafted(n) }), full,
    Draft.canUndo() && view !== 'draw' ? el('button', { type: 'button', textContent: 'Undo', onclick: () => { Draft.undo(); app.refresh(); announce('Undone.'); } }) : null, el('button', { type: 'button', className: 'main', id: 'save', textContent: 'Preview and save', onclick: () => app.save() })].filter(Boolean));
  foot();
}

/* One page that cannot be drawn must not take the others with it. */
const failed = e => el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h1', { textContent: 'This page could not open', tabIndex: -1 }), el('p', { textContent: connector.saying(e, 'This page could not read something in the project. Your draft is still here and Innoslate was not changed. The other pages still work.') }), el('button', { type: 'button', className: 'main', textContent: 'Read the project again', onclick: () => load(true) })));
function show(entering) {
  leave?.(); leave = null; if (stale) rebuild();
  const page = VIEWS[view] ? view : window.View.home(), main = $('view'), y = scrollY;
  if (page !== 'welcome') window.Welcome.end(app);
  pages(); bar();
  window.Kit.on(page);
  const was = document.activeElement?.closest?.('#view'), title = was && document.activeElement.tagName === 'H1', keep = was ? document.activeElement.id : ''; main.replaceChildren(); main.dataset.view = page;
  try { const after = VIEWS[page](main, app, params); if (page === 'draw') leave = after; } catch (e) { main.replaceChildren(failed(e)); }
  const t = tabs(); if (t) main.prepend(t);
  if (keep) $(keep)?.focus(); else if (title) main.querySelector('h1')?.focus({ preventScroll: true });
  if (entering) { $('pages').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }); scrollTo(0, 0); main.querySelector('h1')?.focus({ preventScroll: true }); } else scrollTo(0, y);
  window.Rounds.read(app);   // after the page is there, so a slow answer holds nobody up
}

function connect(msg, cls = '') { $('work').hidden = $('menu').hidden = $('find').hidden = true; $('connect').hidden = false; $('cmsg').textContent = msg; $('cmsg').className = cls; $('retry').hidden = false; }
/* Nothing of the project is read or shown before somebody is signed in. */
function gate() {
  $('work').hidden = $('menu').hidden = $('find').hidden = $('connect').hidden = true; $('gate').hidden = false;
  window.Welcome.gate($('gate'), app, () => { $('gate').hidden = true; $('connect').hidden = false; $('cmsg').className = ''; $('cmsg').textContent = 'Loading project...'; $('retry').hidden = true; if (home) { view = window.View.home(); params = {}; } load(false); });
}
app.lock = async () => { await window.View.check(); gate(); };
async function load(fresh) {
  const slow = setTimeout(() => { if (!$('connect').hidden) $('cmsg').textContent = 'Innoslate is answering slowly. Still loading...'; }, 8000);
  try {
    if (!home) { await window.View.ready; if (window.View.locked) return gate(); home = await connector.address(); Draft.open(home); const q = new URLSearchParams(location.search); view = q.get('view') ?? window.View.home(); params = Object.fromEntries(q); }
    const first = !app.model, at = Date.now(); if (first || fresh) window.View.place();
    if (first) await window.Kit.arrived(app).catch(() => {});   // the save window looks once more
    app.model = await connector.model({ fresh }); app.readAt = at;
    if (first || fresh) { window.Report.settle(app.model); Draft.rebase(app.model.items); }
    rebuild();
    if (first) { await Promise.race([Promise.all([window.Jira.status(app).catch(() => {}), window.View.placed]), new Promise(r => setTimeout(r, 1500))]); if (!params.view) view = window.Welcome.due(app) ? 'welcome' : window.View.home(); }
    $('connect').hidden = true; $('work').hidden = $('menu').hidden = $('find').hidden = false;
    if (first) $('find').append(window.Kit.picker({ label: 'Find anything in the project', hint: 'Find an item or a page', items: () => app.ctx.items, pages: findable, onPick: e => e.page ? app.go(e.page) : app.edit(e) }));
    show(first);
    window.View.start(app);
    if (fresh) announce('Project reloaded.');
  } catch (e) { connect(connector.saying(e, 'This page could not open your project. Try again reads all of it from Innoslate once more. Your draft is still here and Innoslate was not changed.'), 'bad'); } finally { clearTimeout(slow); }
}

/* The bars above and below grow with the text size. Everything that sticks to them follows. */
new ResizeObserver(() => { document.documentElement.style.setProperty('--top', $('leave').offsetHeight + 'px'); }).observe($('leave'));
new ResizeObserver(foot).observe($('bar'));
$('back').onclick = () => connector.leave(null);
$('menu').onclick = () => menu(!$('pages').classList.contains('open'));
$('skip').onclick = () => $('view').focus();
$('retry').onclick = () => { $('retry').hidden = true; $('cmsg').className = ''; $('cmsg').textContent = 'Loading project...'; load(true); };
/* The other tab wrote to the draft. Fewer changes than before means that it saved them, so what is new in the project is read too. */
addEventListener('storage', () => { const n = Draft.size(); if (app.ctx && Draft.fresh()) Draft.size() < n ? app.reload().catch(app.refresh) : app.refresh(); });
addEventListener('popstate', ev => { const q = new URLSearchParams(location.search); view = ev.state?.view ?? q.get('view') ?? window.View.home(); params = ev.state?.params ?? Object.fromEntries(q); if (app.ctx) show(true); });
addEventListener('keydown', ev => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); $('find').querySelector('input')?.focus(); } });
load(false);
})();
