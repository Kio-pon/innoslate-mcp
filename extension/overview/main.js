// Thin dashboard controller: reads the cached project once, renders scope filters, and mounts OverviewWidgets.
(() => {
const { $, el } = window.OverviewUI;
const { computeWording, analyzeProject } = window.OverviewModel;
const WIDGETS = window.OverviewWidgets;

let P = null, home = '', wordingMap = new Map();
const scope = { unDoc: 'all', srDoc: 'all' };

function announce(msg) {
  const r = $('ov-status');
  if (r) r.textContent = msg;
}

const app = {
  announce,
  openWrite(params = {}) { connector.switchTo('page.html', params); },
  openDoc(docId) { connector.leave(`${home}/documents/${docId}`); },
  defaultSrDoc() { return scope.srDoc !== 'all' ? scope.srDoc : (P.requirements.docs.at(-1)?.id ?? 'new'); },
  writeForNeed(need) { app.openWrite({ action: 'addreq', undoc: need.docId, srdoc: app.defaultSrDoc(), need: String(need.id) }); },
  jumpTo(id) { document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); },
};

function renderScope() {
  const show = P.needs.docs.length > 1 || P.requirements.docs.length > 1;
  $('scope').hidden = !show;
  if (!show) { scope.unDoc = 'all'; scope.srDoc = 'all'; return; }
  const fill = (sel, docs, val) => {
    sel.replaceChildren(new Option('All documents', 'all'), ...docs.map(d => new Option(`${d.number}  ${d.name}`, String(d.id))));
    sel.value = [...sel.options].some(o => o.value === String(val)) ? String(val) : 'all';
    return sel.value;
  };
  scope.unDoc = fill($('f-un'), P.needs.docs, scope.unDoc);
  scope.srDoc = fill($('f-sr'), P.requirements.docs, scope.srDoc);
}

function renderDashboard(firstMount) {
  renderScope();
  const ctx = analyzeProject(P, wordingMap, scope);
  const mount = $('widgets');
  if (firstMount) mount.classList.add('enter');
  else mount.classList.remove('enter');

  const frag = document.createDocumentFragment();
  for (let i = 0; i < WIDGETS.length; i++) {
    const w = WIDGETS[i];
    const section = el('section', { attrs: { 'data-widget': w.id } });
    section.style.setProperty('--i', String(Math.min(i, 3)));
    w.render(section, ctx, app);
    frag.append(section);
  }
  mount.replaceChildren(frag);
}

function showConnect(msg, cls = '') {
  $('work').hidden = true; $('connect').hidden = false;
  $('cmsg').textContent = msg; $('cmsg').className = cls;
  $('retry').hidden = false;
}

async function load(fresh) {
  try {
    if (!home) home = await connector.address();
    const firstMount = !P;
    P = await connector.project({ fresh });
    wordingMap = await computeWording(P, f => connector.check(f));
    $('connect').hidden = true; $('work').hidden = false;
    $('proj').textContent = P.project;
    renderDashboard(firstMount);
    if (fresh) announce('Project reloaded.');
  } catch (e) {
    showConnect(e.message, 'bad');
  }
}

$('back').onclick = () => connector.leave(null);
$('retry').onclick = () => { $('retry').hidden = true; $('cmsg').className = ''; $('cmsg').textContent = 'Reading your project.'; load(false); };
$('reload').onclick = async ev => { ev.target.disabled = true; await load(true); ev.target.disabled = false; };
$('f-un').onchange = ev => { scope.unDoc = ev.target.value; renderDashboard(false); announce('Updated user needs document filter.'); };
$('f-sr').onchange = ev => { scope.srDoc = ev.target.value; renderDashboard(false); announce('Updated requirements document filter.'); };

load(false).then(() => { if (!$('work').hidden) $('title').focus(); });
})();
