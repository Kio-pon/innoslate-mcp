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
  go(to, p = {}) { view = to; params = p; const q = new URLSearchParams(location.search); for (const k of ['view', 'item', 'filter', 'type']) q.delete(k); if (to !== 'overview') q.set('view', to); for (const [k, v] of Object.entries(p)) if (v != null) q.set(k, v); history.pushState({ view, params }, '', `?${q}${location.hash}`); show(true); },
  refresh() { rebuild(); show(false); },
  async reload(fresh) { app.model = await connector.model({ fresh }); app.refresh(); },
  edit(item, more) { window.Kit.form(app, { kind: app.ctx.g.kind(item), item, ...more }); },
  /* from: items the new one starts out linked to */
  create(kind, from = [], preset) {
    const { g, S } = app.ctx, links = [];
    for (const e of from) { const l = window.Chain.linkFor(kind, g.kind(e)); if (l) links.push({ rel: S.relation(l[2]).id, to: e.id }); }
    window.Kit.form(app, { kind, links, preset });
  },
  record: test => window.Kit.record(app, test),
  save: () => window.Kit.save(app),
  /* doc is an id, 'new' for the usual document of that kind, or 'doc:FR' for one of its others. */
  newDoc(kind, doc = 'new') { const K = KINDS[kind], other = K.doc.also?.find(([pre]) => doc === 'doc:' + pre); return other ? { pre: other[0], name: other[1] } : { pre: K.doc.prefix ?? K.prefix, name: K.doc.name }; },
  newDocs: kind => ['new', ...(KINDS[kind].doc.also ?? []).map(([pre]) => 'doc:' + pre)].map(v => [v, `New document: ${app.newDocNumber(kind, v)} ${app.newDoc(kind, v).name}`]),
  newDocNumber(kind, doc) { const { pre } = app.newDoc(kind, doc), n = app.ctx.items.map(e => new RegExp(`^${pre}\\.(\\d+)$`).exec(e.number)?.[1]).filter(Boolean).map(Number); return `${pre}.${Math.max(0, ...n) + 1}`; },
  /* The number a new item would get in that document. Tests and validations are numbered across suites. */
  numberIn(kind, doc) {
    const { g } = app.ctx, byDoc = KINDS[kind].doc && !KINDS[kind].doc.prefix;
    return g.nextNumber(kind, !byDoc ? null : isNewDoc(doc) ? { number: app.newDocNumber(kind, doc) } : g.byId.get(idOf(doc)));
  },
  ensureDoc(kind, doc) {
    const { S } = app.ctx, K = KINDS[kind].doc, artifact = S.classId('Artifact');
    if (!isNewDoc(doc)) return idOf(doc);
    return Draft.add({ classId: artifact, number: app.newDocNumber(kind, doc), name: app.newDoc(kind, doc).name, labelIds: [S.label(K.label, artifact)].filter(Boolean) });
  },
  address(e) { const { g } = app.ctx, k = g.kind(e); return `${home}/${k === 'documents' ? (g.isSuite(e) ? 'test-center' : 'documents') : 'database/entity'}/${e.id}`; },
  openIn: e => connector.leave(app.address(e)),
  screen: path => connector.leave(`${home}/${path}`),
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
  return window.Graph.build(items, schema, new Set(items.filter(e => e.draft || near.has(e.id) === (doc !== REST)).map(e => e.id)));   // what is in draft always shows
}
app.look = id => { try { id ? localStorage.setItem(focusKey(), id) : localStorage.removeItem(focusKey()); } catch { /* it lasts as long as the page */ } app.refresh(); announce(app.focus ? `Showing ${window.Kit.title(app.focus)}.` : 'Showing the whole project.'); };

function rebuild() {
  const m = app.model, items = Draft.apply(m.items);
  app.ctx = { base: m.items, items, S: m.schema, comments: m.comments, project: m.project, home, g: focused(window.Graph.build(items, m.schema), items, m.schema) };
  window.Kit.use(app.ctx.g);
}

/* ---------- the list of pages ---------- */
const GROUPS = [
  ['', [['overview', 'Overview'], ['story', 'Story'], ['handin', 'What to hand in'], ['check', 'Check the project'], ['guide', 'How it works']]],
  ['Sources', [['notes', KINDS.notes.title], ['scenarios', KINDS.scenarios.title]]],
  ['Project stages', CHAIN.map(k => [k, KINDS[k].title])],
  ['Across the project', [['matrix', 'Traceability matrix'], ['diagrams', 'Diagrams'], ['measures', 'Progress and measures']]],
  ['Decisions and risks', [['studies', 'Trade studies'], ['risks', 'Risks and open questions']]],
  ['Files and exports', [['documents', 'Documents and files'], ['all', 'All items'], ['screens', 'Innoslate screens']]],
];
const STATE_WORDS = { done: 'done', part: 'in progress', none: 'not started', waiting: 'not started', failed: 'a test failed' };
/* Text a student left unsaved on the earlier writing page. Its way in stays until that is saved or removed. */
function oldDraft() { try { const d = JSON.parse(localStorage.getItem('innoslate-guided:' + home))?.draft; return !!d && [...(d.needs ?? []), ...(d.rows ?? [])].some(x => x.text?.trim()); } catch { return false; } }
function pages() {
  const { g } = app.ctx, steps = new Map(g.overall().map(s => [s.kind, s]));
  const pick = app.pieces.length > 1 ? window.Kit.select([['', 'Whole project'], ...app.pieces.map(d => [d.id, window.Kit.title(d)])], app.focus?.id ?? '', { id: 'look', onchange: ev => app.look(ev.target.value) }) : null;
  const old = oldDraft() ? [['', [['write', 'Unsaved requirements']]]] : [];
  $('pages').replaceChildren(...(pick ? [el('div', { className: 'look' }, el('label', { htmlFor: 'look', textContent: 'Show' }), pick)] : []), ...[...old, ...GROUPS].map(([name, list]) => el('div', { className: name === 'Project stages' ? 'thread' : '' }, name ? el('h2', { textContent: name }) : null, el('ul', {}, ...list.map(([id, label]) => {
    const s = steps.get(id), b = el('button', { type: 'button', onclick: () => { menu(false); id === 'write' ? app.openWrite() : app.go(id); }, attrs: { 'data-page': id, 'aria-current': id === view ? 'page' : undefined } }, window.Kit.icon(window.Kit.pageIconOf(id)), el('span', { textContent: label }), s || name === 'Sources' ? el('span', { className: 'n', textContent: String(g.lists[id].length) }) : null);
    if (id !== view) b.removeAttribute('aria-current');
    if (s) { b.title = sayStep(s); b.append(el('span', { className: 'sr-only', textContent: `, ${STATE_WORDS[s.state]}` })); }
    return el('li', { className: s ? s.state : '' }, b);
  })))));
}
function menu(open) { $('pages').classList.toggle('open', open); $('menu').setAttribute('aria-expanded', String(open)); if (open) $('pages').querySelector('[aria-current]')?.focus(); }

function bar() {
  const n = Draft.size(), lost = Draft.lost();
  $('bar').hidden = !n && !lost; document.body.classList.toggle('has-bar', !!(n || lost));
  if (lost) return $('bar').firstChild.replaceChildren(el('p', { className: 'warn', textContent: `${count(lost, 'change')} from an older draft could not be opened.${n ? ` The other ${fmtNum(n)} ${n === 1 ? 'is' : 'are'} still here.` : ''}` }), el('button', { type: 'button', textContent: 'OK', onclick: () => { Draft.seen(); bar(); } }));
  if (n) $('bar').firstChild.replaceChildren(...[el('p', { textContent: `${count(n, 'change')} in draft` }),
    Draft.canUndo() ? el('button', { type: 'button', textContent: 'Undo', onclick: () => { Draft.undo(); app.refresh(); announce('Undone.'); } }) : null, el('button', { type: 'button', className: 'main', id: 'save', textContent: 'Preview and save', onclick: app.save })].filter(Boolean));
}

/* One page that cannot be drawn must not take the others with it. */
const failed = e => el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h1', { textContent: 'This page could not open', tabIndex: -1 }), el('p', { textContent: connector.saying(e, 'Something in the project tripped it up. Your draft is still here and Innoslate was not changed. The other pages still work.') }), el('button', { type: 'button', className: 'main', textContent: 'Read the project again', onclick: () => load(true) })));
function show(entering) {
  const page = VIEWS[view] ? view : 'overview', main = $('view'), y = scrollY;
  pages(); bar();
  window.Kit.on(page);
  const keep = document.activeElement?.closest?.('#view') ? document.activeElement.id : ''; main.replaceChildren(); main.dataset.view = page;
  try { VIEWS[page](main, app, params); } catch (e) { main.replaceChildren(failed(e)); }
  if (keep) $(keep)?.focus();
  if (entering) { $('pages').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }); scrollTo(0, 0); main.querySelector('h1')?.focus({ preventScroll: true }); } else scrollTo(0, y);
}

function connect(msg, cls = '') { $('work').hidden = $('menu').hidden = $('find').hidden = true; $('connect').hidden = false; $('cmsg').textContent = msg; $('cmsg').className = cls; $('retry').hidden = false; }
async function load(fresh) {
  const slow = setTimeout(() => { if (!$('connect').hidden) $('cmsg').textContent = 'Innoslate is answering slowly. Still loading...'; }, 8000);
  try {
    if (!home) { home = await connector.address(); Draft.open(home); const q = new URLSearchParams(location.search); view = q.get('view') ?? 'overview'; params = Object.fromEntries(q); }
    const first = !app.model;
    app.model = await connector.model({ fresh });
    if (first || fresh) Draft.rebase(app.model.items);
    rebuild();
    $('connect').hidden = true; $('work').hidden = $('menu').hidden = $('find').hidden = false;
    if (first) $('find').append(window.Kit.picker({ label: 'Find anything in the project', hint: 'Find an item', items: () => app.ctx.items, onPick: e => app.edit(e) }));
    show(first);
    if (fresh) announce('Project reloaded.');
  } catch (e) { connect(connector.saying(e, 'This page could not open your project. Try again reads all of it from Innoslate once more. Your draft is still here and Innoslate was not changed.'), 'bad'); } finally { clearTimeout(slow); }
}

/* The bars above and below grow with the text size. Everything that sticks to them follows. */
new ResizeObserver(() => { document.documentElement.style.setProperty('--top', $('leave').offsetHeight + 'px'); }).observe($('leave'));
new ResizeObserver(() => { const h = $('bar').offsetHeight; if (h) document.documentElement.style.setProperty('--foot', h + 'px'); }).observe($('bar'));
$('back').onclick = () => connector.leave(null);
$('menu').onclick = () => menu(!$('pages').classList.contains('open'));
$('skip').onclick = () => $('view').focus();
$('retry').onclick = () => { $('retry').hidden = true; $('cmsg').className = ''; $('cmsg').textContent = 'Loading project...'; load(true); };
addEventListener('popstate', ev => { view = ev.state?.view ?? 'overview'; params = ev.state?.params ?? {}; if (app.ctx) show(true); });
addEventListener('keydown', ev => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); $('find').querySelector('input')?.focus(); } });
load(false);
})();
