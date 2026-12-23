// Opens the project, draws the list of pages and the bar with unsaved changes, and shows one page at a time.
(() => {
const { $, el, plainBtn, count } = window.OverviewUI;
const { computeWording, analyzeProject } = window.OverviewModel;
const { CHAIN, KINDS, sayStep } = window.Chain;
const WIDGETS = window.OverviewWidgets, VIEWS = window.Views = window.Views ?? {};

let home = '', wordingMap = new Map(), wordingFor = null, view = 'overview', params = {};
const scope = { unDoc: 'all', srDoc: 'all' };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const idOf = v => /^new:/.test(v) ? v : Number(v);   // from the value of a select
const announce = msg => { $('ov-status').textContent = msg; };

/* What every page gets. ctx: { base: items as saved, items: with the unsaved changes, g: graph, S: schema, comments, project, P: documents } */
const app = {
  ctx: null, state: {}, kit: window.Kit, announce,
  go(to, p = {}) { view = to; params = p; const q = new URLSearchParams(location.search); for (const k of ['view', 'item', 'filter']) q.delete(k); if (to !== 'overview') q.set('view', to); for (const [k, v] of Object.entries(p)) if (v != null) q.set(k, v); history.pushState({ view, params }, '', `?${q}${location.hash}`); show(true); },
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
  newDocNumber(kind) { const K = KINDS[kind], pre = K.doc.prefix ?? K.prefix, n = app.ctx.items.map(e => new RegExp(`^${pre}\\.(\\d+)$`).exec(e.number)?.[1]).filter(Boolean).map(Number); return `${pre}.${Math.max(0, ...n) + 1}`; },
  /* The number a new item would get in that document. Tests and validations are numbered across suites. */
  numberIn(kind, doc) {
    const { g } = app.ctx, byDoc = KINDS[kind].doc && !KINDS[kind].doc.prefix;
    return g.nextNumber(kind, !byDoc ? null : doc === 'new' ? { number: app.newDocNumber(kind) } : g.byId.get(idOf(doc)));
  },
  ensureDoc(kind, doc) {
    const { S } = app.ctx, K = KINDS[kind].doc, artifact = S.classId('Artifact');
    if (doc !== 'new') return idOf(doc);
    return Draft.add({ classId: artifact, number: app.newDocNumber(kind), name: K.name, labelIds: [S.label(K.label, artifact)].filter(Boolean) });
  },
  address(e) { const { g } = app.ctx, k = g.kind(e); return `${home}/${k === 'documents' ? (g.isSuite(e) ? 'test-center' : 'documents') : 'database/entity'}/${e.id}`; },
  openIn: e => connector.leave(app.address(e)),
  screen: path => connector.leave(`${home}/${path}`),
  jumpTo(id) { $(id)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); },
  // used by the overview
  openWrite(p = {}) { connector.switchTo('page.html', p); },
  openDoc: id => connector.leave(`${home}/documents/${id}`),
  writeForNeed(need) { app.openWrite({ action: 'addreq', undoc: need.docId, srdoc: scope.srDoc !== 'all' ? scope.srDoc : (app.ctx.P.requirements.docs.at(-1)?.id ?? 'new'), need: String(need.id) }); },
};

function rebuild() {
  const m = app.model, items = Draft.apply(m.items);
  app.ctx = { base: m.items, items, S: m.schema, comments: m.comments, project: m.project, home, g: window.Graph.build(items, m.schema), P: connector.viewOf(items) };
}

/* ---------- the overview, made of widgets ---------- */
function renderScope(P) {
  const several = P.needs.docs.length > 1 || P.requirements.docs.length > 1;
  $('scope').hidden = !several;
  if (!several) { scope.unDoc = scope.srDoc = 'all'; return; }
  const fill = (sel, docs, val) => {
    sel.replaceChildren(new Option('All documents', 'all'), ...docs.map(d => new Option(`${d.number}  ${d.name}`, String(d.id))));
    sel.value = [...sel.options].some(o => o.value === String(val)) ? String(val) : 'all';
    return sel.value;
  };
  scope.unDoc = fill($('f-un'), P.needs.docs, scope.unDoc);
  scope.srDoc = fill($('f-sr'), P.requirements.docs, scope.srDoc);
}
async function overview(entering) {
  const { P, g } = app.ctx, first = !CHAIN.some(k => g.lists[k].length);
  if (first) { $('scope').hidden = true; $('widgets').replaceChildren(...VIEWS.guide.first(app)); return; }
  if (wordingFor !== app.ctx) { const at = app.ctx; wordingMap = await computeWording(P, f => connector.check(f)); if (at !== app.ctx) return; wordingFor = at; }
  renderScope(P);
  const ctx = { ...analyzeProject(P, wordingMap, scope), g }, mount = $('widgets');
  mount.classList.toggle('enter', entering);
  mount.replaceChildren(...WIDGETS.map((w, i) => {
    const section = el('section', { attrs: { 'data-widget': w.id } });
    section.style.setProperty('--i', String(Math.min(i, 3)));
    w.render(section, ctx, app);
    return section;
  }));
}

/* ---------- the list of pages ---------- */
const GROUPS = [
  ['', [['overview', 'Overview'], ['story', 'Story'], ['guide', 'How it works']]],
  ['From need to proof', CHAIN.map(k => [k, KINDS[k].title])],
  ['Look across', [['matrix', 'Traceability matrix'], ['measures', 'Progress and measures']]],
  ['Decide', [['studies', 'Trade studies'], ['risks', 'Risks and open questions']]],
  ['Keep', [['documents', 'Documents and files'], ['all', 'All items']]],
];
const STATE_WORDS = { done: 'done', part: 'partly done', none: 'not started', waiting: 'not started', failed: 'a test failed' };
function pages() {
  const { g } = app.ctx, steps = new Map(g.overall().map(s => [s.kind, s]));
  $('pages').replaceChildren(...GROUPS.map(([name, list]) => el('div', { className: name === GROUPS[1][0] ? 'thread' : '' }, name ? el('h2', { textContent: name }) : null, el('ul', {}, ...list.map(([id, label]) => {
    const s = steps.get(id), b = el('button', { type: 'button', onclick: () => { menu(false); app.go(id); }, attrs: { 'data-page': id, 'aria-current': id === view ? 'page' : undefined } }, el('span', { textContent: label }), s ? el('span', { className: 'n', textContent: String(g.lists[id].length) }) : null);
    if (id !== view) b.removeAttribute('aria-current');
    if (s) { b.title = sayStep(s); b.append(el('span', { className: 'sr-only', textContent: `, ${STATE_WORDS[s.state]}` })); }
    return el('li', { className: s ? s.state : '' }, b);
  })))));
}
function menu(open) { $('pages').classList.toggle('open', open); $('menu').setAttribute('aria-expanded', String(open)); if (open) $('pages').querySelector('[aria-current]')?.focus(); }

function bar() {
  const n = Draft.size();
  $('bar').hidden = !n; document.body.classList.toggle('has-bar', !!n);
  if (n) $('bar').firstChild.replaceChildren(el('p', { textContent: `${count(n, 'change')} not in Innoslate yet` }),
    Draft.canUndo() ? el('button', { type: 'button', textContent: 'Undo last', onclick: () => { Draft.undo(); app.refresh(); announce('Undone.'); } }) : null, el('button', { type: 'button', className: 'main', id: 'save', textContent: 'Preview and save', onclick: app.save }));
}

async function show(entering) {
  const page = VIEWS[view] ? view : 'overview', main = $('view'), y = scrollY;
  pages(); bar();
  $('ov').hidden = $('ov-head').hidden = page !== 'overview'; main.hidden = page === 'overview';
  if (page === 'overview') await overview(entering);
  else { const keep = document.activeElement?.closest?.('#view') ? document.activeElement.id : ''; main.replaceChildren(); main.dataset.view = page; VIEWS[page](main, app, params); if (keep) $(keep)?.focus(); }
  if (entering) { scrollTo(0, 0); (page === 'overview' ? $('title') : main.querySelector('h1'))?.focus({ preventScroll: true }); } else scrollTo(0, y);
}

function connect(msg, cls = '') { $('work').hidden = $('menu').hidden = $('find').hidden = true; $('connect').hidden = false; $('cmsg').textContent = msg; $('cmsg').className = cls; $('retry').hidden = false; }
async function load(fresh) {
  try {
    if (!home) { home = await connector.address(); Draft.open(home); const q = new URLSearchParams(location.search); view = q.get('view') ?? 'overview'; params = Object.fromEntries(q); }
    const first = !app.model;
    app.model = await connector.model({ fresh });
    if (first || fresh) Draft.rebase(app.model.items);
    rebuild();
    $('connect').hidden = true; $('work').hidden = $('menu').hidden = $('find').hidden = false;
    $('proj').textContent = app.ctx.project;
    if (first) $('find').append(window.Kit.picker({ label: 'Find anything in the project', hint: 'Find an item', items: () => app.ctx.items, onPick: e => app.edit(e) }));
    await show(first);
    if (fresh) announce('Project reloaded.');
  } catch (e) { if (!e.reconnect && app.ctx) console.error(e); connect(e.message, 'bad'); }
}

$('back').onclick = () => connector.leave(null);
$('menu').onclick = () => menu(!$('pages').classList.contains('open'));
$('skip').onclick = () => ($('view').hidden ? $('ov') : $('view')).focus();
$('retry').onclick = () => { $('retry').hidden = true; $('cmsg').className = ''; $('cmsg').textContent = 'Reading your project.'; load(false); };
$('reload').onclick = async ev => { ev.target.disabled = true; await load(true); ev.target.disabled = false; };
$('f-un').onchange = ev => { scope.unDoc = ev.target.value; overview(false); announce('Updated user needs document filter.'); };
$('f-sr').onchange = ev => { scope.srDoc = ev.target.value; overview(false); announce('Updated requirements document filter.'); };
addEventListener('popstate', ev => { view = ev.state?.view ?? 'overview'; params = ev.state?.params ?? {}; if (app.ctx) show(true); });
addEventListener('keydown', ev => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); $('find').querySelector('input')?.focus(); } });
load(false);
})();
