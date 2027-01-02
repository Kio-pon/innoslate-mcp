// Does in the browser what the local server does for the page: read the project, check the wording, preview, save.
// Requests are sent by the student's own Innoslate page, so they use the login that is already there.
(() => {
const DOCS = { SR: 'Stakeholder Requirements Document', UN: 'User Needs Document' }, DOC_LABEL = 'Requirements Document';
const DANGLING = new Set('a an the of to in on at for with by from and or each every within when that which if is are was were be has have its their'.split(' '));
const MULTI_WS = /\s{2,}|[^\S ]/;   // also the special spaces that come with text pasted from Word
const text = v => { const s = String(v ?? '').trim(); return s && MULTI_WS.test(s) ? s.replace(/\s+/g, ' ') : s; };
const norm = v => text(v).toLowerCase();
const numCmp = new Intl.Collator('en', { numeric: true }).compare;
const byNumber = (a, b) => numCmp(a.number || '~', b.number || '~') || a.id - b.id;
/* An error whose message is written for the student. Any other error is a fault of ours, and its message is never shown. */
const problem = (message, extra) => Object.assign(new Error(message), { told: true }, extra);
function saying(e, otherwise = 'Something went wrong on this page. Your draft is still here and nothing changed in Innoslate.') {
  if (e?.told) return e.message;
  console.error(e);
  return otherwise;
}
let at = null;   // { org, api, pid } of the project this page was opened for

/* ---------- requests, made by the Innoslate page underneath (launcher.js) ---------- */
const tab = chrome.tabs?.getCurrent();
/* Firefox gives a page that is shown inside a website no tabs, so there the background passes the message on (background.js). */
const pass = async message => { const r = await chrome.runtime.sendMessage({ pass: message }); if (!r) throw new Error('nobody answered'); return r.value; };
async function tell(message) {
  try { return await (tab ? chrome.tabs.sendMessage((await tab).id, message) : pass(message)); } catch { throw problem("Innoslate didn't answer. Go back to Innoslate and reload.", { reconnect: true }); }
}
async function send(requests) {
  const rows = await tell({ requests });
  if (rows.some(r => r.status === 401)) throw problem('Your Innoslate login expired. Sign in again and reopen this page. Your draft is still here.', { reconnect: true });
  if (rows.some(r => r.status === 403)) {
    if (requests.some(r => r.method)) throw problem('Your Innoslate account can read this project but not change it, so nothing was saved. Your draft is still here. Ask the project owner to let you edit.');
    throw problem("Your Innoslate account can't open this. Sign in with another account, or ask the project owner for access.", { reconnect: true });
  }
  return rows;
}
async function get(url) {
  const [r] = await send([{ url }]);
  if (!r.status) throw problem("Innoslate didn't answer. Check your internet connection, then try again.");
  if (r.status !== 200) throw problem(`Innoslate returned error ${r.status}. Try again.`);
  try { return JSON.parse(r.text); } catch { throw problem("Innoslate sent an answer this page can't read. Reload Innoslate, check that you're signed in, and try again.", { reconnect: true }); }
}
const one = r => { const j = r.status === 200 && JSON.parse(r.text); return Array.isArray(j) ? j[0] : j || undefined; };
async function getMany(ids) {
  ids = [...new Set(ids)];
  const rows = ids.length ? await send(ids.map(i => ({ url: `${at.api}/entities/${i}` }))) : [];
  return new Map(ids.map((id, n) => [id, one(rows[n])]).filter(([, e]) => e));
}
async function searchPage(query, offset, pid = at.pid) {
  return get(`${at.api}/entities?projectId=${pid}&query=${encodeURIComponent(query)}&limit=500&offset=${offset}`);
}
async function finishSearch(query, firstPage, totalHint, pid) {
  if (firstPage.length < 500) return firstPage;
  const out = firstPage.slice();
  if (Number.isFinite(totalHint) && totalHint > 500) {
    const offsets = [];
    for (let off = 500; off < totalHint; off += 500) offsets.push(off);
    const pages = await Promise.all(offsets.map(off => searchPage(query, off, pid)));
    for (const p of pages) out.push(...p);
    if (!pages.length || pages.at(-1).length < 500) return out;
  }
  for (let page; !page || page.length === 500;) out.push(...page = await searchPage(query, out.length, pid));
  return out;
}

/* ---------- the project's own names for things ---------- */
const schemaCache = new WeakMap();
function schemaOf(raw) {
  const cached = schemaCache.get(raw);
  if (cached) return cached;
  const list = k => Array.isArray(raw[k]) ? raw[k] : Object.values(raw[k] ?? {});
  const classesList = list('classes'), relsList = list('relations'), labelsList = list('labels'), propsList = list('properties');
  const classes = new Map(classesList.map(c => [c.id, c]));
  const classByName = new Map(classesList.map(c => [norm(c.name), c]));
  const relByName = new Map(relsList.map(r => [norm(r.name), r]));
  const relsById = new Map(relsList.map(r => [r.id, r]));
  const idOf = v => v?.id ?? v, parentOf = c => c.parent?.id ?? c.parent ?? c.parentId ?? c.superClassId;
  const relByInv = new Map();
  for (const r of relsList) { const inv = idOf(r.inverseId ?? r.inverse); if (inv != null) relByInv.set(inv, r.id); }
  const famCache = new Map();
  const family = id => {
    let f = famCache.get(id);
    if (f) return f;
    f = [];
    for (let c = classes.get(id); c && !f.includes(c.id); c = classes.get(parentOf(c))) f.push(c.id);
    famCache.set(id, f);
    return f;
  };
  const fits = (l, id) => !l.classIds?.length || family(id).some(f => l.classIds.includes(f));
  const relCache = new Map();
  const s = {
    classId(name) {
      const c = classByName.get(norm(name));
      if (!c) throw problem(`This Innoslate project doesn't have "${name}".`);
      return c.id;
    },
    relation(name) {
      const key = norm(name);
      let res = relCache.get(key);
      if (res) return res;
      const r = relByName.get(key);
      if (!r) throw problem(`This Innoslate project doesn't have "${name}".`);
      res = { id: r.id, back: idOf(r.inverseId ?? r.inverse) ?? relByInv.get(r.id) };
      relCache.set(key, res);
      return res;
    },
    label: (name, id) => { const own = labelsList.filter(l => fits(l, id)), n = norm(name), bare = v => norm(v).replaceAll(' ', ''); return (own.find(l => norm(l.name) === n) ?? own.find(l => bare(l.name) === bare(n)))?.id; },   // typed by hand in some projects, so "NotesDocument" is found too
    labels: id => labelsList.filter(l => fits(l, id)).map(l => l.name).sort(),
    property: (name, id) => { const n = norm(name), f = family(id); return propsList.find(p => norm(p.name) === n && f.includes(p.classId))?.id; },
    propertyId: name => { const n = norm(name); return propsList.find(p => norm(p.name) === n && p.classId == null)?.id ?? propsList.find(p => norm(p.name) === n)?.id; },   // a property of a link belongs to no class
    linkProperty: (rel, name) => (relsById.get(rel)?.propertyIds ?? []).map(id => s.propertyById(id)).find(p => p && norm(p.name) === norm(name))?.id,   // several links have a property of the same name, each with its own id
    propertyById: id => propsList.find(p => String(p.id) === String(id)),
    propertyName: id => s.propertyById(id)?.name,
    family,
    className: id => classes.get(id)?.name ?? '',
    classes: classesList.filter(c => !c.isHidden && !c.isAbstract),
    roots: classesList.filter(c => !classes.has(parentOf(c))),
    labelNames: new Map(labelsList.map(l => [l.id, l.name])),
    relationName: id => relsById.get(id)?.name ?? '',
    back: id => idOf(relsById.get(id)?.inverseId ?? relsById.get(id)?.inverse) ?? relByInv.get(id),
    /* Every property of a class, the ones it inherits included, except those Innoslate fills in itself. */
    properties: id => propsList.filter(p => family(id).includes(p.classId) && !p.isHidden && !/^QUALITY/.test(p.type)).sort((a, b) => family(id).indexOf(b.classId) - family(id).indexOf(a.classId) || a.order - b.order),
    relationsFrom(from) {
      const out = new Set(family(from).flatMap(f => (classes.get(f)?.localTargetRelations ?? []).map(r => r.targetRelationId)));
      return relsList.filter(r => !out.size || out.has(r.id)).sort((a, b) => a.name.localeCompare(b.name));
    },
    /* The links Innoslate's own rules offer from one class to another. Its save accepts any link, so this is the only check. */
    allowed(from, to) {
      const out = new Set(), targetsOf = family(to);
      let known = false;
      for (const f of family(from)) for (const r of classes.get(f)?.localTargetRelations ?? []) { known = true; if (targetsOf.includes(r.targetClassId)) out.add(r.targetRelationId); }
      return known ? [...out].filter(id => relsById.has(id)) : null;   // null: this project does not say
    },
  };
  schemaCache.set(raw, s);
  return s;
}

/* ---------- reading ---------- */
let _decEl;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function unescapeHtml(s) {
  if (!s.includes('&')) return s;
  let needDom = false;
  const fast = s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, code) => {
    if (code[0] === '#') {
      const cp = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    const hit = ENTITIES[code];
    if (hit !== undefined) return hit;
    needDom = true;
    return m;
  });
  if (!needDom) return fast;
  _decEl ??= document.createElement('textarea');
  _decEl.innerHTML = fast.replace(/</g, '&lt;');
  return _decEl.value;
}
function plain(h) {
  if (!h) return '';
  const t = h.replace(/<\/(td|th)>/g, ' | ').replace(/<\/(tr|p|li|h\d|div)>|<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '');
  return unescapeHtml(t).replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
const targets = (e, rel) => {
  const rels = e.rels;
  if (!rels?.length) return [];
  const out = [];
  for (let i = 0; i < rels.length; i++) if (rels[i].relationId === rel) out.push(rels[i].targetId);
  return out;
};
function nextIndex(number, numbers) {
  const prefix = number + '.', plen = prefix.length;
  let max = 0;
  for (let i = 0; i < numbers.length; i++) {
    const n = numbers[i];
    if (n && n.startsWith(prefix)) {
      const rest = n.slice(plen);
      if (/^\d+$/.test(rest)) { const v = Number(rest); if (v > max) max = v; }
    }
  }
  return max + 1;
}
/* What is kept of an item. Everything else is fetched again right before a save. */
/* The order of the steps inside an action, as its diagram in Innoslate has them. A choice comes before what follows from it. */
function stepsOf(first) {
  const out = [], walk = n => { for (; n; n = n.successor) { if (n.entityGlobalId) out.push(n.entityGlobalId); Object.values(n.branches ?? {}).forEach(walk); } };
  walk(first);
  return out;
}
const drawnOf = e => ({ gid: e.globalId, ...(e.controlStep && { steps: stepsOf(e.controlStep) }), ...(e.controlType && e.controlType !== 'SERIAL' && { controlType: e.controlType }) });
const slim = e => ({ id: e.id, ...drawnOf(e), classId: e.classId, number: e.number ?? '', name: e.name ?? '', html: e.description ?? '', labelIds: e.labelIds ?? [], attrs: e.attrs ?? {},
  rels: (e.rels ?? []).map(r => ({ relationId: r.relationId, targetId: r.targetId, ...(r.attrs && Object.keys(r.attrs).length && { attrs: r.attrs }) })), created: e.created, modified: e.modified, modifiedBy: e.modifiedBy, version: e.version,
  /* The diagrams Innoslate has drawn of this item, by type: the key of the picture it keeps of each. */
  diagrams: Object.fromEntries(Object.entries(e.diagrams ?? {}).map(([type, d]) => [type, { image: d?.imageId ?? null, modified: d?.modified ?? null }])) });
const FIRST = ['Artifact', 'Statement', 'Action', 'Asset'];   // nearly every project has these, so their first page is asked for together with the schema
const classQuery = name => /\W/.test(name) ? `class:"${name}"` : `class:${name}`;

async function read() {
  const [schema, info, counts, log, notes, ...first] = await Promise.all([
    get(`${at.papi}/schema`), get(at.papi), get(`${at.papi}/entities/counts?class=true&label=false`).catch(() => null), changes(100), comments(),
    ...FIRST.map(n => searchPage(classQuery(n), 0)),
  ]);
  const s = schemaOf(schema), early = new Map(FIRST.map((n, i) => [n, first[i]]));
  // A search for a class also finds its subclasses in Innoslate 4.15. The subclasses are searched too when an older server leaves them out.
  const countOf = root => counts ? Object.entries(counts).reduce((n, [id, c]) => n + (s.family(Number(id)).includes(root.id) ? Number(c) : 0), 0) : null;
  // Search may lag behind a save, so anything changed in the last ten minutes is also read directly.
  const recent = (log ?? []).filter(c => c.date > Date.now() - 600000), gone = new Set(recent.filter(c => c.type === 'DELETE').map(c => c.id));
  const whole = async c => { const n = countOf(c); return n === 0 && !early.has(c.name) ? [] : finishSearch(classQuery(c.name), early.get(c.name) ?? await searchPage(classQuery(c.name), 0), n); };
  const [direct, ...lists] = await Promise.all([getMany(recent.map(c => c.id)), ...s.roots.map(whole)]);
  const pool = new Map();
  const keep = e => { if (e?.id != null && !gone.has(e.id) && (e.projectId == null || e.projectId === at.pid)) pool.set(e.id, slim(e)); };
  for (const list of lists) list.forEach(keep);
  const missed = s.classes.filter(c => !s.roots.includes(c) && Number(counts?.[c.id]) > 0 && ![...pool.values()].some(e => e.classId === c.id));
  for (const list of await Promise.all(missed.map(c => finishSearch(classQuery(c.name), [], null)))) list.forEach(keep);
  for (const e of direct.values()) keep(e);
  return { schema, project: info.name || at.org + ' ' + at.pid, items: [...pool.values()], comments: notes ?? [] };
}
/* The project as it is known, with what others changed since then read again: the items on the list of changes, and whatever those were or are linked to.
   null when that is not certain to give the same as reading all of it. */
async function catchUp() {
  const MOST = 60, log = await changes(MOST), before = known.newest, news = log?.filter(c => c.date > before) ?? [];
  if (!news.length || news.length === log.length) return null;   // the list has to reach back to what is known
  const items = new Map(known.items.map(e => [e.id, e])), last = new Map(), read = new Map(), schema = schemaOf(known.schema);
  for (const c of news) if (!last.has(c.id)) last.set(c.id, c.type);
  const gone = new Set([...last].filter(([, type]) => type === 'DELETE').map(([id]) => id)), joined = e => new Set((e?.rels ?? []).map(r => `${r.relationId}:${r.targetId}`));
  let ask = [...last.keys()].filter(id => !gone.has(id)); for (const id of gone) for (const r of items.get(id)?.rels ?? []) if (items.has(r.targetId)) ask.push(r.targetId);
  for (let round = 0; round < 2; round++) {
    ask = [...new Set(ask)].filter(id => !gone.has(id) && !read.has(id)); if (ask.length > MOST) return null;
    const back = await getMany(ask), next = [];
    for (const id of ask) {
      const e = back.get(id); if (!e) return null;
      if (e.projectId != null && e.projectId !== at.pid) continue;
      if (!schema.className(e.classId) || (e.labelIds ?? []).some(l => !schema.labelNames.has(l))) return null;   // a class or a label that is new as well
      const was = joined(items.get(id)), now = joined(e); for (const [a, b] of [[was, now], [now, was]]) for (const k of a) if (!b.has(k)) next.push(Number(k.split(':')[1]));
      read.set(id, slim(e));
    }
    ask = next;
  }
  for (const id of gone) items.delete(id); for (const [id, e] of read) items.set(id, e);
  return { ...known, newest: log[0].date, items: [...items.values()] };
}
/* null when they could not be read. */
async function comments() {
  const [r] = await send([{ url: `${at.papi}/comments` }]);
  try { const list = JSON.parse(r.text); return r.status === 200 && Array.isArray(list) ? list.map(c => ({ id: c.id, entityId: c.entityId, resolved: !!c.resolved, by: c.createdBy, date: c.created, changedBy: c.modifiedBy, changed: c.modified, text: plain(c.description) })) : null; } catch { return null; }
}

/* What the "Write requirements" page needs: the user needs documents and the requirements documents with what is in them. */
function viewOf({ schema, project, items }) {
  const s = schemaOf(schema), pool = new Map(items.map(e => [e.id, e])), artifact = s.classId('Artifact');
  const sourceOf = s.relation('source of').id, child = s.relation('decomposed by').id, traced = s.relation('traced from').id;
  const docs = items.filter(a => a.classId === artifact && /^(SR|UN)\.\d+$/.test(a.number)).map(a => {
    const seen = new Set([a.id]), inside = [], queue = targets(a, sourceOf);
    for (let i = 0; i < queue.length; i++) {
      const e = !seen.has(queue[i]) && pool.get(queue[i]);
      seen.add(queue[i]);
      if (e) { inside.push(e); queue.push(...targets(e, child)); }
    }
    return { id: a.id, number: a.number, name: a.name, items: inside.sort(byNumber).map(e => ({ id: e.id, number: e.number, name: e.name, text: plain(e.html) || e.name, from: targets(e, traced) })) };
  });
  const kinds = s.labels(s.classId('Requirement')).filter(l => l.endsWith('Requirement') && !l.startsWith('Verification'));
  return { project, requirements: group('SR', docs), needs: group('UN', docs), kinds: kinds.length ? kinds : ['Functional Requirement'] };
}
function group(prefix, docs) {
  const pre = prefix + '.';
  docs = docs.filter(d => d.number.startsWith(pre)).sort(byNumber)
    .map(d => ({ id: d.id, number: d.number, name: d.name, next: nextIndex(d.number, d.items.map(i => i.number)), items: d.items.slice().sort(byNumber) }));
  return { docs, new_number: `${prefix}.${nextIndex(prefix, docs.map(d => d.number))}` };
}

/* ---------- read once, then only when the project has changed ---------- */
let known = null, persistTimer = null, dirtyPersist = false;
function flushSession() {
  if (!dirtyPersist) return;
  dirtyPersist = false;
  if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
  try { known ? sessionStorage.setItem('project', JSON.stringify(known)) : sessionStorage.removeItem('project'); } catch { /* too big to keep: read again next time */ }
}
function remember(k) {
  known = k;
  if (!k) {
    dirtyPersist = false;
    if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
    try { sessionStorage.removeItem('project'); } catch {}
    return;
  }
  dirtyPersist = true;
  if (!persistTimer) persistTimer = setTimeout(flushSession, 0);
}
window.addEventListener('pagehide', flushSession);

async function changes(limit) {   // newest first
  const [r] = await send([{ url: `${at.papi}/entities/changes?limit=${limit}&offset=0` }]);
  try { const list = JSON.parse(r.text); return r.status === 200 && Array.isArray(list) ? list : null; } catch { return null; }
}
const LAYOUT = 9;   // raise this whenever what remember() keeps changes shape
async function current(fresh) {
  if (!known) try { known = JSON.parse(sessionStorage.getItem('project')); } catch { /* read it */ }
  if (known?.layout !== LAYOUT || known.home !== at.home) known = null;   // another project, or a copy kept by another version of the extension: read the project again
  const pending = changes(1).then(list => list && (list[0]?.date ?? 0));   // asked before reading, so a change made during the read is noticed next time
  if (known && !fresh) {
    const newest = await pending; if (newest !== null && known.newest === newest) return known;
    const caught = newest && known.newest ? await catchUp() : null; if (caught) { remember(caught); return known; }
  }
  const [newest, all] = await Promise.all([pending, read()]);
  remember({ layout: LAYOUT, home: at.home, newest, ...all });
  return known;
}
const seenViews = new WeakMap();
const view = k => { let v = seenViews.get(k); if (!v) seenViews.set(k, v = viewOf(k)); return v; };
/* After a save, put what was read back into what is known, unless somebody else changed something in the meantime. */
function absorb(back, list) {
  const before = known.newest, newer = list?.filter(c => c.date > before) ?? [];
  const complete = list && (newer.length < list.length || !before);
  if (!complete || !newer.length || newer.some(c => !back.has(c.id))) return remember(null);
  const items = known.items.map(e => back.has(e.id) ? slim(back.get(e.id)) : e), had = new Set(known.items.map(e => e.id));
  for (const [id, e] of back) if (!had.has(id)) items.push(slim(e));
  remember({ ...known, newest: newer[0].date, items });
}

/* ---------- wording checks (RULES comes from lint.py when the extension is built) ---------- */
const COMPILED_RULES = RULES.map(([p, l, w]) => [new RegExp(p), l, w]);
const UNIT_RE = new RegExp(UNIT, 'gi');
const DIGIT_RE = /\d/;
const VERB_RE = /\b(?:shall|must|should)\b/g;
const SENT_CHECK_RE = /[.!?]\s/;
const SENT_SPLIT_RE = /(?<=[.;!?])\s+/;
const COMPOUND_RE = /\b(?:shall|must|should)\b[^.]*\b(and|or)\b[^.]*\b(shall|must|should|display|allow|record|send|store|show|provide|generate|notify)\b/i;
const START_RE = /^(the|each|every|all|when|while|if|where|upon|after|before|during|in)\b/;
const NON_ASCII_RE = /[^\x00-\x7f]/;
const ASCII_KEY_RE = /[^a-z0-9_]+/g;
const KEY_RE = /[^\p{L}\p{N}_]+/gu;
const TBD_RE = /\btbd\b/;
const findingCache = new Map();

function shortName(v) {
  const w = text(v).replace(/^(the\s+)?(system|product|solution)\s+(?:shall|must|should)\s+/i, '').replace(/^(.{3,}?[.!?]["”’)]?)\s+\p{Lu}.*$/su, '$1').replace(/\.+$/, '').split(/\s+/), cut = w.length > 8;
  w.length = Math.min(w.length, 8);
  if (cut && w.length > 1 && /^\d[\d.,]*%?$/.test(w.at(-1))) w.pop();   // "within 1" without its unit says less than nothing
  while (w.length > 1 && DANGLING.has(w.at(-1).toLowerCase().replace(/^[,;]+|[,;]+$/g, ''))) w.pop();
  let s = w.join(' ').replace(/[,;]+$/, '').slice(0, 120);
  if (s.split('"').length % 2 === 0) s = s.replace(/"(?=[^"]*$)/, '');   // a quote that was cut off, or closed after the last word kept
  if (s.includes('“') !== s.includes('”')) s = s.replace(/[“”]/, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function singleFindings(t, hasRationale) {
  const cacheKey = hasRationale ? '1\0' + t : '0\0' + t;
  let cached = findingCache.get(cacheKey);
  if (cached) return cached;
  const f = [], add = (level, text) => f.push({ level, text }), low = t.toLowerCase();
  /* One verb, used once: shall or must when it binds, should for a goal. */
  const verbs = low.match(VERB_RE) ?? [], used = [...new Set(verbs)];
  if (!verbs.length && !/\b(will|may|might|could|ought)\b/.test(low)) add('error', 'missing "shall" or "must"');
  else if (verbs.length > 1) add('error', used.length > 1 ? `says ${used.map(v => `"${v}"`).join(' and ')}; use one of them, once` : `has "${used[0]}" ${verbs.length} times; split it into ${verbs.length} requirements`);
  if (t.includes(';') || (SENT_CHECK_RE.test(t) && t.split(SENT_SPLIT_RE).filter(x => x.trim()).length > 1)) add('error', 'use one sentence per requirement');
  if (verbs.length && COMPOUND_RE.test(t)) add('warning', '"and"/"or" may combine two requirements; split them if you\'d test them separately');
  let words = 1;
  for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) === 32) words++;
  if (words > 40) add('warning', `${words} words; cut it to 40 or fewer`);
  for (let i = 0; i < COMPILED_RULES.length; i++) {
    const [re, level, why] = COMPILED_RULES[i], m = re.exec(low);
    if (m) add(level, `'${m[0]}': ${why}`);
  }
  if (!hasRationale) {
    if (DIGIT_RE.test(t)) {
      UNIT_RE.lastIndex = 0;
      for (let m; (m = UNIT_RE.exec(t));) add('warning', `Say under "Why?" where "${m[0]}" comes from. If nobody knows yet, write TBD.`);
    }
    if (low.includes('tbd') && TBD_RE.test(low)) add('warning', 'TBD has no rationale; add an open question for it');
  }
  if (!START_RE.test(low)) add('warning', 'start with the subject ("The system shall ...") or a condition ("When ..., the system shall ...")');
  const key = (NON_ASCII_RE.test(low) ? low.replace(KEY_RE, ' ') : low.replace(ASCII_KEY_RE, ' ')).trim();
  cached = { base: f, key };
  if (findingCache.size > 4000) findingCache.clear();
  findingCache.set(cacheKey, cached);
  return cached;
}
function findings(t, rationale, seen, number, need) {
  const { base, key } = singleFindings(t, !!rationale);
  const dup = seen.has(key);
  if (!dup) seen.set(key, number);
  if (need && !dup) return base;
  const out = need ? base.slice() : [{ level: 'error', text: 'pick a user need to link to' }, ...base];
  if (dup) out.push({ level: 'error', text: 'duplicate of ' + seen.get(key) });
  return out;
}

/* ---------- writing ---------- */
const html = t => `<p>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`;
/* Numbers come from the project as it is now, never from this page. */
async function plan(form) {
  const project = await current(), { needs: unDocs, requirements: srDocs, kinds } = view(project), s = schemaOf(project.schema), items = [], links = [];
  const needs = form.needs.map(n => ({ key: n.key, text: text(n.text) })).filter(n => n.text);
  const rows = form.rows.map(r => ({ text: text(r.text), kind: r.kind, rationale: text(r.rationale), need: r.need })).filter(r => r.text || r.rationale);
  if (!rows.length && !needs.length) throw problem('Add a user need or requirement first.');
  const artCls = s.classId('Artifact'), stmtCls = s.classId('Statement'), reqCls = s.classId('Requirement');
  const make = (key, classId, number, name, more = {}) => { const e = { key, classId, number, name, description: '', labelIds: [], attrs: {}, ...more }; items.push(e); return key; };
  const document = (group, prefix, id) => {
    const d = group.docs.find(d => d.id === id);
    if (d) return { ref: d.id, number: d.number, next: d.next };
    if (id !== 'new') throw problem('That document is no longer in the project. Reload the project.');
    const label = s.label(DOC_LABEL, artCls);
    return { ref: make(prefix.toLowerCase() + '-doc', artCls, group.new_number, DOCS[prefix], { labelIds: label ? [label] : [] }), number: group.new_number, next: 1 };
  };
  const refs = new Map();
  for (const d of unDocs.docs) for (const n of d.items) refs.set(String(n.id), n.id);
  if (needs.length) {
    const d = document(unDocs, 'UN', form.un_doc);
    needs.forEach((n, i) => { refs.set(n.key, make('need-' + n.key, stmtCls, `${d.number}.${d.next + i}`, shortName(n.text), { description: html(n.text) })); links.push(['need-' + n.key, 'sourced by', d.ref]); });
  }
  const d = rows.length && document(srDocs, 'SR', form.sr_doc), why = s.property('Rationale', reqCls);
  const kindSet = new Set(kinds), kindLabelCache = new Map();
  rows.forEach((r, i) => {
    const number = `${d.number}.${d.next + i}`;
    if (!r.text) throw problem(number + ' has a rationale but no text.');
    if (!refs.has(r.need)) throw problem(number + ' must link to an existing user need.');
    let label = kindLabelCache.get(r.kind);
    if (label === undefined) { label = kindSet.has(r.kind) ? s.label(r.kind, reqCls) : null; kindLabelCache.set(r.kind, label ?? null); }
    const key = make('req-' + number, reqCls, number, shortName(r.text), { description: html(r.text), labelIds: label ? [label] : [], attrs: r.rationale && why ? { [why]: r.rationale } : {} });
    links.push([key, 'sourced by', d.ref], [key, 'traced from', refs.get(r.need)]);
  });
  const token = JSON.stringify([at.pid, items, links]);
  if (form.confirm && form.confirm !== token) {   // a save after a preview: say which number went to somebody else
    let had = []; try { had = JSON.parse(form.confirm)[1].filter(i => i.number).map(i => [i.key, i.number]); } catch { /* not a token of ours */ }
    const used = new Map(project.items.map(e => [e.number, e])), gone = had.find(([, n]) => used.has(n)), e = gone && used.get(gone[1]), next = items.find(i => i.key === gone?.[0])?.number ?? items[had.findIndex(h => h === gone)]?.number;
    if (e) throw problem(`${tookIt(e)}. Nothing was saved.${next && next !== e.number ? ` Yours is ${next} now.` : ''} Check the preview again, then save.`, { stale: true });
  }
  return { s, items, links, token };
}
/* ---------- two people, one number ---------- */
const tookIt = e => `${e.modifiedBy || 'Somebody'} used ${e.number} for "${e.name || shortName(plain(e.html ?? e.description)) || 'an item with no name'}"`;
/* wants: [[id or key, number, waited]]. waited: the number was free when the item was held back from an earlier save, so whoever has it now took it since. before: the project the student was looking at. Finds the numbers somebody else took since then, and moves ours to the next free ones, in the same order. */
function takenSince(before, now, wants) {
  const key = n => text(n).toLowerCase(), mine = new Set(wants.map(w => w[0])), had = new Map(before.items.map(e => [e.id, key(e.number)])), used = new Map();
  for (const e of now.items) { const k = key(e.number); if (k && !mine.has(e.id) && (!used.has(k) || had.get(e.id) !== k)) used.set(k, e); }
  const taken = wants.map(w => [used.get(key(w[1])), w[2]]).filter(([e, waited]) => e && (waited || had.get(e.id) !== key(e.number))).map(([e]) => e);
  if (!taken.length) return null;
  const moved = [], busy = new Set(used.keys()), hit = new Set(taken.map(e => key(e.number)));
  for (let [id, number] of [...wants].sort((a, b) => numCmp(a[1], b[1]))) {
    const from = number; for (const m of moved) if (number.startsWith(m[1] + '.')) number = m[2] + number.slice(m[1].length);
    const m = /^(.*?)(\d+)$/.exec(number);
    /* A number that was a repeat before this is the student's own choice. */
    if (m && busy.has(key(number)) && (hit.has(key(number)) || !used.has(key(number)))) for (let n = Number(m[2]); busy.has(key(number));) number = m[1] + String(++n).padStart(m[2].length, '0');
    busy.add(key(number)); if (number !== from) moved.push([id, from, number]);
  }
  return { taken: [...new Set(taken)], moved };
}
function relSetOf(e) {
  const set = new Set();
  for (const r of e?.rels ?? []) set.add(r.relationId + ':' + r.targetId);
  return set;
}
const same = (a, b) => (a ?? '') === (b ?? '') || JSON.stringify(a) === JSON.stringify(b);
async function store({ s, items, links, updates = [], unlinks = [], sending }) {
  const existingIds = [...links, ...unlinks].flatMap(l => [l[0], l[2]]).concat(updates.map(u => u.id)).filter(t => typeof t === 'number');
  const [existing, ids] = await Promise.all([getMany(existingIds), allocate(items.length)]);
  const all = new Map(existing);
  const relSets = new Map();
  for (const e of existing.values()) relSets.set(e, relSetOf(e));
  items.forEach(({ key, ...e }, i) => {
    const obj = { id: ids[i].id, globalId: ids[i].globalId, projectId: at.pid, ...e, rels: [], controlType: 'SERIAL', branches: [], diagrams: {},
      isArchived: false, isLocked: false, isRedacted: false, createdIn: 0, modifiedIn: 0, linkedLabelId: 0 };
    all.set(key, obj);
    relSets.set(obj, new Set());
  });
  for (const u of updates) {
    const e = all.get(u.id);
    if (!e) throw problem(`${u.was} was deleted while you were working. Nothing was saved.`, { stale: true, details: [] });
    if (e.isLocked) throw problem(`${u.was} is locked in Innoslate. Unlock it there first. Nothing was saved.`, { details: [] });
    if (u.version != null && e.version != null && e.version !== u.version) throw problem(`${e.modifiedBy || 'Somebody'} edited ${u.was} while you were working. Nothing was saved. Reload and look at their version first.`, { stale: true, details: [] });
    const { attrs, ...rest } = u.set;
    Object.assign(e, rest, { attrs: { ...e.attrs, ...attrs } });
  }
  // Innoslate refuses a link that is not written, or not removed, on both of its ends in the same save.
  const ends = (list, change) => list.map(([from, name, to, of]) => {
    const rel = typeof name === 'number' ? { id: name, back: s.back(name) } : s.relation(name), a = all.get(from), b = all.get(to);
    if (!a || !b) throw problem('A linked item was removed while you were editing. Reload the project.', { details: [] });
    change(a, rel.id, b, of); change(b, rel.back, a, of);
    return { name: typeof name === 'number' ? s.relationName(name) : name, rel, a, b, of };
  });
  const added = ends(links, (e, id, other, of) => {
    const k = id + ':' + other.id, set = relSets.get(e);
    if (!set.has(k)) { set.add(k); (e.rels ??= []).push({ relationId: id, targetId: other.id, attrs: { ...of } }); }
    else if (of) { const r = e.rels.find(r => r.relationId === id && r.targetId === other.id); r.attrs = { ...r.attrs, ...of }; }
  });
  const removed = ends(unlinks, (e, id, other) => { e.rels = (e.rels ?? []).filter(r => r.relationId !== id || r.targetId !== other.id); });
  const payload = [...all.values()];
  sending?.(Object.fromEntries(items.map((i, n) => [i.key, ids[n].id])));
  const [saved] = await send([{ method: 'POST', url: `${at.api}/entities`, body: JSON.stringify(payload) }]);
  if (!saved.status) throw problem("Innoslate didn't answer, so some of this may already be saved. Reload the project and look before you save again.", { details: [], unsure: true });
  if (saved.status === 400 && /changed by somebody else/i.test(saved.text)) throw problem('Somebody saved the same item just before you. Nothing of yours was saved. Reload and look at their version first.', { stale: true, details: [] });   // two saves at the same moment
  if (saved.status !== 200) throw problem(`Innoslate couldn't save that (error ${saved.status}).`, { details: [plain(saved.text).slice(0, 300)] });

  // Read everything back and compare it with what was sent, in parallel with checking project changes.
  const written = payload.map(e => e.id);
  const [back, changeList] = await Promise.all([getMany(written), changes(Math.min(500, written.length + 5))]);
  const problems = [], made = items.map(i => ({ ...i, id: all.get(i.key).id }));
  const backRelSets = new Map();
  for (const [id, e] of back) backRelSets.set(id, relSetOf(e));
  const compare = (id, title, want) => {
    const got = back.get(id), say = t => problems.push(`${title}: ${t}`);
    if (!got) return say('not found after saving');
    if (['number', 'name', 'classId'].some(k => k in want && !same(got[k], want[k]))) say('number, name, or type differs');
    if ('description' in want && plain(got.description) !== plain(want.description)) say('text differs');
    if (want.labelIds && String([...(got.labelIds ?? [])].sort()) !== String([...want.labelIds].sort())) say('labels differ');
    for (const [k, v] of Object.entries(want.attrs ?? {})) if (!same(got.attrs?.[k], v)) say(`${s.propertyName(k) || 'a field'} differs`);
  };
  for (const e of made) compare(e.id, `${e.number} ${e.name}`, e);
  for (const u of updates) compare(u.id, u.was, u.set);
  const holds = ({ rel, a, b }) => [backRelSets.get(a.id)?.has(rel.id + ':' + b.id), backRelSets.get(b.id)?.has(rel.back + ':' + a.id)];
  for (const l of added) if (!holds(l).every(Boolean)) problems.push(`${l.a.number} ${l.name} ${l.b.number}: link missing`);
  /* Innoslate answers that all is well when it leaves out what a link says, so that is compared too. Only text: a yes or no may come back in another form. */
  const says = (from, rel, to, k) => back.get(from.id)?.rels?.find(r => r.relationId === rel && r.targetId === to.id)?.attrs?.[k];
  for (const { rel, a, b, of } of added) for (const [k, v] of Object.entries(of ?? {})) if (typeof v === 'string' && !(same(says(a, rel.id, b, k), v) && same(says(b, rel.back, a, k), v))) problems.push(`${a.number} ${a.name} in ${b.number} ${b.name}: ${s.propertyName(k)} differs`);
  for (const l of removed) if (holds(l).some(Boolean)) problems.push(`${l.a.number} ${l.name} ${l.b.number}: link still present`);
  return { made, problems, back, changeList };
}
async function allocate(count) {
  if (!count) return [];
  const [r] = await send([{ method: 'POST', url: `${at.api}/allocate_ids?type=entity&count=${count}` }]);
  const ids = r.status === 200 ? JSON.parse(r.text) : [];
  if (ids.length < count) throw problem(r.status ? `Innoslate couldn't add the new items (error ${r.status}). Nothing was saved.` : "Innoslate didn't answer. Nothing was saved. Check your internet connection, then try again.", { details: [] });
  return ids;
}
/* Save a plan, then keep what was read back. If anything is unclear, forget what is known so the next look is a fresh one. */
async function commit(p) {
  let result; const before = known?.newest ?? 0;
  try { result = await store(p); } catch (e) { remember(null); throw e; }
  /* Between the last look and the save there is still a moment. Whatever others saved in it is read back, and a number that now exists twice is told. */
  const ours = new Map([...result.made, ...(p.updates ?? []).filter(u => u.set.number).map(u => ({ id: u.id, number: u.set.number }))].filter(e => e.number).map(e => [e.number, e.id]));
  const others = ours.size ? [...new Set((result.changeList ?? []).filter(c => c.date > before && c.type !== 'DELETE' && !result.back.has(c.id)).map(c => c.id))] : [];
  if (others.length) try {
    for (const e of (await getMany(others)).values()) if (ours.has(e.number)) result.problems.push(`${tookIt(e)} at the same moment, so two items now have that number. Open "Check the project" to give one of them the next free number.`);
  } catch { /* the save itself went well: the page finds the repeat when it reads the project again */ }
  if (result.problems.length) remember(null); else try { absorb(result.back, result.changeList); } catch { remember(null); }
  return result;
}

/* ---------- any change to any item, for the project pages ----------
   changes: { create: [{ key, classId, number, name, html, labelIds, asks, attrs }], update: [{ id, version, set: { number, name, html, labelIds, attrs } }],
              link: [[from, relationId, to]], unlink: [[from, relationId, to]], label: [{ name, classId }], later: like create }   from and to are ids, or keys of items being created
   later: new items that stay in the draft. They are not saved, only their numbers are looked at. */
let behind = null;   // what the page last read, and what the project is now
async function planChanges({ create = [], update = [], link = [], unlink = [], label = [], later = [] }) {
  const last = known, project = await current(), s = schemaOf(project.schema), byId = new Map(project.items.map(e => [e.id, e])), wrong = [];
  const labelOk = (id, classId) => s.labels(classId).includes(s.labelNames.get(id));
  const checkAttrs = (attrs, title) => {
    for (const [k, v] of Object.entries(attrs ?? {})) {
      const p = s.propertyById(k);
      if (!p) wrong.push(`${title} uses a field this Innoslate project doesn't have.`);
      else if (v == null || v === '') continue;
      else if (p.type === 'ENUMERATION' && !p.typeParameters?.choices?.includes(v)) wrong.push(`${title}: "${v}" isn't an option for ${p.name}.`);
      else if (['PERCENT', 'NUMBER', 'DATETIME'].includes(p.type) && !Number.isFinite(v)) wrong.push(`${title}: ${p.name} must be a number.`);
      else if (p.type === 'PERCENT' && (v < 0 || v > 100)) wrong.push(`${title}: ${p.name} must be between 0 and 100.`);
    }
  };
  const described = ({ html, ...rest }) => html === undefined ? rest : { ...rest, description: html };
  const items = create.map(c => {
    const title = `${c.number} ${c.name}`.trim();
    if (!s.className(c.classId)) wrong.push(`${title} uses a class this Innoslate project doesn't have.`);
    if (!c.name?.trim()) wrong.push(`${c.number || 'A new item'} needs a name.`);
    if (c.labelIds?.some(l => !labelOk(l, c.classId))) wrong.push(`${title} has a label that isn't allowed for its type.`);
    checkAttrs(c.attrs, title);
    return { key: c.key, classId: c.classId, number: text(c.number), name: text(c.name), description: c.html ?? '', labelIds: c.labelIds ?? [], attrs: c.attrs ?? {}, ...(c.asks && { asks: c.asks }) };
  });
  const keys = new Map(items.map(i => [i.key, i]));
  /* The number of a section of the stage report says which section it is, so it never moves on to the next free one. Whoever comes second reads the project again and adds to the item that is there. */
  const fixed = new Set(create.filter(c => c.fixed).map(c => c.key)), first = items.map(i => fixed.has(i.key) && project.items.find(e => e.number === i.number && e.classId === i.classId)).find(Boolean);
  if (first) throw problem(`${tookIt(first)} while you were writing. Nothing is saved yet.`, { stale: true });
  const updates = [];
  for (const u of update) {
    const e = byId.get(u.id);
    if (!e) throw problem('An item you edited is no longer in the project. Undo that edit and check again.', { stale: true });
    const was = `${e.number} ${e.name}`.trim();
    if (e.version !== u.version) throw problem(`${e.modifiedBy || 'Somebody'} edited ${was} since you loaded the project. Undo your edit to see their version.`, { stale: true });
    if ('name' in u.set && !u.set.name.trim()) wrong.push(`${was} needs a name.`);
    checkAttrs(u.set.attrs, was);
    updates.push({ id: u.id, version: u.version, was, set: described(u.set) });
  }
  const end = ref => keys.get(ref) ?? byId.get(ref), has = (a, rel, b) => typeof a === 'number' && typeof b === 'number' && byId.get(a).rels.some(r => r.relationId === rel && r.targetId === b);
  const links = link.filter(([a, rel, b, of]) => {
    const from = end(a), to = end(b);
    if (!from || !to) throw problem('An item you linked is no longer in the project. Undo that link and check again.', { stale: true });
    if (a === b) wrong.push(`${from.number || from.name} can't be linked to itself.`);
    else if (s.allowed(from.classId, to.classId)?.includes(rel) === false) wrong.push(`Innoslate doesn't allow a "${s.relationName(rel)}" link from ${from.number || from.name} to ${to.number || to.name}.`);
    return !!of || !has(a, rel, b);
  });
  const unlinks = unlink.filter(([a, rel, b]) => byId.has(a) && byId.has(b) && has(a, rel, b));
  if (wrong.length) throw problem(wrong[0], { details: wrong });
  if (!items.length && !updates.length && !links.length && !unlinks.length && !label.length) throw problem('No changes to save.');
  /* Somebody saved since the page last read the project. A number they took is not used twice: the page gets the next free ones and shows a new preview. It keeps being said until the page has read the project again. */
  if (last && last !== project) behind = { before: last, now: project }; else if (behind?.now !== project) behind = null;
  /* Two people started the same document at the same time, like when one sets the project up and another has an empty page open. It is one document, so nobody gets a second one under the next number. */
  const knew = new Set((behind?.before ?? project).items.map(e => e.id)), alike = (c, e) => !knew.has(e.id) && e.classId === c.classId && e.number === text(c.number) && e.name.trim().toLowerCase() === text(c.name).toLowerCase() && (s.className(c.classId) === 'Artifact' || (e.html ?? '') === (c.html ?? ''));
  const join = create.flatMap(c => { const e = !c.fixed && project.items.find(e => alike(c, e)); return e ? [[c.key, e.id]] : []; });
  if (join.length) { const e = byId.get(join[0][1]); throw problem(`${e.modifiedBy || 'Somebody'} made ${e.number} ${e.name}${join.length > 1 ? ` and ${join.length - 1} more of yours` : ''} while you were working. Nothing is saved yet.`, { stale: true, join }); }
  const both = takenSince(behind?.before ?? project, project, [...[...create, ...later].filter(c => !c.fixed).map(c => [c.key, text(c.number), c.waited]), ...updates.map(u => [u.id, u.set.number])].filter(w => w[1]));
  if (both) {
    const { taken, moved } = both, now = moved.map(m => m[2]);
    throw problem(`${taken.slice(0, 2).map(tookIt).join(' and ')}${taken.length > 2 ? `, and ${taken.length - 2} more numbers are taken too` : ''}.${!now.length ? '' : now.length === 1 ? ` Yours is ${now[0]} now.` : ` Your ${now.length} items now have the numbers ${now[0]} to ${now.at(-1)}.`} Nothing is saved yet.`, { stale: true, renumber: moved.map(m => [m[0], m[2]]) });
  }
  return { s, items, updates, links, unlinks, label, token: JSON.stringify([at.pid, items, updates, links, unlinks, label]) };
}

/* ---------- a label the project does not have yet ----------
   A new item asks for it by name (asks), or the project gets it for later (label). Innoslate offers an Artifact label as a document type when its name ends in " Document". */
const lacking = p => [...new Map([...p.items.flatMap(i => (i.asks ?? []).map(name => ({ name, classId: i.classId }))), ...p.label].map(a => [`${a.classId} ${a.name}`, a])).values()].filter(a => p.s.label(a.name, a.classId) == null);
/* A new label is no change of an item, so the list of changes does not tell of it. known stays the same object: its items are not read again here. */
async function readLabels(p) { const schema = await get(`${at.papi}/schema`); p.s = schemaOf(schema); if (known) { known.schema = schema; remember(known); } }
/* Gives every item the labels it asks for, and makes the missing ones. Called before the items are saved, so a refusal leaves nothing half done. */
async function giveLabels(p) {
  let left = lacking(p);
  if (left.length) {
    const names = left.map(a => `"${a.name}"`).join(' and '), safe = 'Nothing was saved and your draft is still here.';
    const post = async (url, body) => {
      let r; try { [r] = await send([{ method: 'POST', url, ...(body && { body: JSON.stringify(body) }) }]); }
      catch (e) { throw e.reconnect ? e : problem(`This project has no ${names} type yet, and your Innoslate account isn't allowed to add it. Ask the project owner to add it in Innoslate: Schema Editor, Labels, New Label, class ${[...new Set(left.map(a => p.s.className(a.classId)))].join(' or ')}. ${safe}`, { refused: left }); }   // without reconnect it is a 403
      if (r.status !== 200) throw problem(`${r.status ? `Innoslate couldn't add the ${names} type (error ${r.status}).` : "Innoslate didn't answer."} ${safe} Try again.`);
      return r;
    };
    const ids = JSON.parse((await post(`${at.api}/allocate_ids?type=label&count=${left.length}`)).text);
    await readLabels(p); left = lacking(p);   // right before making one: a teammate may have just done it
    if (left.length) {
      await post(`${at.papi}/schema`, { classes: [], relations: [], labels: left.map((a, i) => ({ ...ids[i], projectId: at.pid, isHidden: false, isLinkedLabel: false, name: a.name, classIds: [a.classId] })), properties: [] });
      await readLabels(p); if (lacking(p).length) throw problem(`Innoslate didn't keep the ${names} type. ${safe} Try again.`);
    }
  }
  p.items = p.items.map(({ asks, ...i }) => asks ? { ...i, labelIds: [...i.labelIds, ...asks.map(name => p.s.label(name, i.classId))] } : i);
}

/* What this account may do in a project, as Innoslate lists it: rights()('write_schema') for the one that is open, rights()('write', id) for another. Asked once. */
let granted = null;
async function rights() {
  granted ??= get(`${at.api.split('/o/')[0]}/user`).then(me => new Set(me.permissions ?? []), e => { granted = null; throw e; });
  const all = await granted; return (what, pid = at.pid) => all.has(`organization:${at.org}:project:${pid}:${what}`);
}
/* ---------- one document in another project ----------
   Only the page Settings writes outside the project that is open, and only the document with the settings. */
const inside = pid => `${at.api}/p/${pid}`;
/* The other projects this account can change: [{ id, name }]. */
async function otherProjects() { const may = await rights(); return (await get(`${at.api}/p`)).filter(p => p.id !== at.pid && may('write', p.id)).map(p => ({ id: p.id, name: p.name })).sort((a, b) => a.name.localeCompare(b.name)); }
/* The documents with exactly that name there, the oldest first, and the schema there. */
async function documentsIn(pid, name) {
  const [found, schema] = await Promise.all([get(`${at.api}/entities?projectId=${pid}&query=${encodeURIComponent(`"${name}"`)}&limit=500&offset=0`), get(`${inside(pid)}/schema`)]);
  return { docs: found.filter(e => e.projectId === pid && e.name.trim() === name).sort((a, b) => a.id - b.id).map(slim), schema: schemaOf(schema) };
}
/* Writes the text of that document there. was: the document as it was shown, or null to make it. */
async function writeDocumentIn(pid, name, html, was, classId) {
  const fail = why => { throw problem(why, { details: [] }); }; let e;
  if (was) {
    e = (await getMany([was.id])).get(was.id);
    if (!e || e.version !== was.version) fail('Somebody changed the settings there in the meantime. Tick the project again to see them.');
    if (e.isLocked) fail('The settings document there is locked in Innoslate.');
    e = { ...e, description: html };
  } else {
    const [id] = await allocate(1);
    e = { id: id.id, globalId: id.globalId, projectId: pid, classId, number: '', name, description: html, labelIds: [], attrs: {}, rels: [], controlType: 'SERIAL', branches: [], diagrams: {}, isArchived: false, isLocked: false, isRedacted: false, createdIn: 0, modifiedIn: 0, linkedLabelId: 0 };
  }
  const [r] = await send([{ method: 'POST', url: `${at.api}/entities`, body: JSON.stringify([e]) }]);
  if (!r.status) fail("Innoslate didn't answer. Open that project and look before you try again.");
  if (r.status !== 200) fail(`Innoslate couldn't save that (error ${r.status}).`);
  const back = (await getMany([e.id])).get(e.id); if (!back || back.projectId !== pid || plain(back.description) !== plain(html)) fail('The settings there are not what was sent. Open that project and look.');
}

/* Gives labels another name: [{ id, name }]. Gives back the names that did not get through. Only an account that may write the schema can do this. */
async function renameLabels(list, pid = at.pid) {
  if (!list.length) return [];
  try {
    const raw = await get(`${inside(pid)}/schema`), all = Array.isArray(raw.labels) ? raw.labels : Object.values(raw.labels ?? {}), labels = list.flatMap(({ id, name }) => all.filter(l => l.id === id).map(l => ({ ...l, name })));
    const [r] = await send([{ method: 'POST', url: `${inside(pid)}/schema`, body: JSON.stringify({ classes: [], relations: [], labels, properties: [] }) }]);
    if (r.status !== 200) return list.map(l => l.name);
    if (pid === at.pid) await readLabels({}); return [];
  } catch { return list.map(l => l.name); }
}

/* Whether an item already says all that a change of it says. */
const says = (e, { html, attrs = {}, ...rest }) => (html === undefined || plain(e.html) === plain(html)) && Object.entries(attrs).every(([k, v]) => same(e.attrs[k], v)) && Object.entries(rest).every(([k, v]) => same(e[k], v));

async function writeComment(method, c) {
  const [r] = await send([{ method, url: `${at.api}/comments`, body: JSON.stringify([c]) }]);
  if (r.status !== 200) throw problem(r.status ? `Couldn't post that comment (error ${r.status}).` : "Innoslate didn't answer. Reload the project to see if your comment is there before you post it again.", { unsure: !r.status });
  const all = await comments(), k = await current(); if (all) remember({ ...k, comments: all });
  return one(r);
}
async function commentOf(id) {
  const c = (await get(`${at.papi}/comments`)).find(c => c.id === id);
  if (!c) throw problem('That comment is gone.');
  return c;
}
const paragraphs = t => String(t ?? '').split(/\n+/).map(text).filter(Boolean).map(html).join('');

/* Who somebody is, from the address of their Innoslate account. 'other' is any address that is not from Habib, 'hidden' an account without one. */
function addressOf(email) {
  const [name, host] = String(email ?? '').trim().toLowerCase().split('@');
  if (!host) return 'hidden';
  if (host === 'st.habib.edu.pk') return /^[a-z]{2}\d{5}$/.test(name) ? 'student' : 'other';
  return ['habib.edu.pk', 'sse.habib.edu.pk'].includes(host) ? 'instructor' : 'other';
}
/* People who get the coach's view in every project and may switch. Each line is the SHA-256 of "silsila:" and the address in small letters, because this code is public. It only changes what is shown: what they may do in a project is up to Innoslate. */
const LISTED = ['b75a84d7e955da4e9caf48ed1e4549d5b3a186ee0713ff4e3c7cd2b374d02162'];
async function isListed(email) {
  if (!email) return false;
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('silsila:' + String(email).trim().toLowerCase()));
  return LISTED.includes([...new Uint8Array(sum)].map(b => b.toString(16).padStart(2, '0')).join(''));
}
/* The role in a project, from the list of what this account may do in all of them ("organization:demo:project:6410:write"). '' when the list says nothing about it. */
function roleIn(permissions, pid) {
  const may = new Set((Array.isArray(permissions) ? permissions : []).map(p => String(p).split(':')).filter(p => p[2] === 'project' && p[3] === String(pid)).map(p => p[4]));
  return may.has('write_schema') ? 'Owner' : may.has('write') ? 'Collaborator' : may.has('review') ? 'Reviewer' : may.has('read') ? 'Viewer' : '';
}

/* ---------- Innoslate's own checker ---------- */
/* The severities Innoslate has until a project sets its own. A check in neither list is not run. */
const nos = (name, ...ns) => ns.map(n => `${name}.${n}`);
const SHIPPED = {
  error: [...nos('Action', 3, 8, 17, 18), ...nos('Asset', 3, 8), ...nos('Conduit', 5), ...nos('IO', 1, 8, 10), ...nos('Requirement', 1, 8)],
  warning: [...nos('Action', 1, 4, 6, 7, 9, 10, 11, 12, 13), ...nos('Asset', 1, 4, 6, 7, 9, 10, 11, 12, 13, 14, 15), ...nos('Conduit', 1, 2, 6, 7, 8, 9), ...nos('Global', 1, 2, 3, 4, 5, 6), ...nos('IO', 4, 5, 6, 7, 9), ...nos('Requirement', 2, 3, 4, 5, 6, 7, 9)],
  ignore: [],
};
const CHECKED = ['Action', 'Asset', 'Conduit', 'Input/Output', 'Requirement', 'Artifact', 'Statement'];
/* The items a finding is about, as they are now. A long list is read by class, which takes fewer requests. */
async function foundIn(ids, pid) {
  const got = new Map(); if (ids.length > 120) for (const list of await Promise.all(CHECKED.map(c => searchPage(classQuery(c), 0, pid).then(first => finishSearch(classQuery(c), first, null, pid)).catch(() => [])))) for (const e of list) got.set(e.id, e);
  for (const [id, e] of await getMany(ids.filter(id => !got.has(id)))) got.set(id, e);
  return got;
}

window.connector = {
  async address() {
    const href = new URLSearchParams(location.search).get('home') || await tell('where');
    const m = href.match(/^(https?:\/\/[^/]+)\/([^/]+)\/p\/(\d+)/);
    if (!m) throw problem('Go back to Innoslate and open a project first.');
    at = { org: m[2], pid: Number(m[3]), api: `${m[1]}/api/v4/o/${m[2]}`, papi: `${m[1]}/api/v4/o/${m[2]}/p/${m[3]}`, home: m[0] };
    return at.home;
  },
  /* The signed-in person in this project: { by: what their address says, listed, role: its name, team: whether somebody else is a Collaborator }. null when Innoslate does not say. The address and the permissions stay in this function, and nothing is kept. */
  async member() {
    try {
      const [me, users, roles] = (await tell({ requests: [`${at.api.split('/o/')[0]}/user`, `${at.papi}/users`, `${at.api}/roles`].map(url => ({ url })) })).map(r => r.status === 200 ? JSON.parse(r.text) : null);
      if (!me) return null;
      const named = u => roles?.find(r => r.id === u?.roleId)?.name ?? '';
      return { by: addressOf(me.email), listed: await isListed(me.email).catch(() => false), role: roleIn(me.permissions, at.pid) || named(users?.find(u => u.username === me.username)), team: !!users?.some(u => u.username !== me.username && named(u) === 'Collaborator') };
    } catch { return null; }
  },
  /* What the checker flags in a project, with the severities set there: { found: [{ no, level, id, number, name, related, info }], levelOf }. It runs on Innoslate's server and changes nothing. Left out, as in Innoslate: an item that is gone, and one somebody pressed Ignore on. */
  async checker({ id = at.pid, preferences } = {}) {
    const url = `${at.api}/p/${id}`, set = preferences ?? (await get(url)).preferences ?? {}, own = k => { const v = set[`INTELLIGENCE_${k}S_TO_CHECK`]; return Array.isArray(v) ? v : null; }, had = { error: own('ERROR'), warning: own('WARNING'), ignore: own('IGNORE') };
    const level = new Map(Object.entries(SHIPPED).flatMap(([k, list]) => list.map(no => [no, k]))); for (const [k, list] of Object.entries(had)) if (list) { for (const [no, was] of level) if (was === k) level.delete(no); }
    for (const [k, list] of Object.entries(had)) for (const no of list ?? []) level.set(no, k);
    const of = k => [...level].filter(x => x[1] === k).map(x => x[0]), [r] = await tell({ requests: [{ method: 'POST', url: `${url}/intelligence`, body: JSON.stringify({ errorsToCheck: of('error'), warningsToCheck: of('warning'), ignoresToCheck: of('ignore') }) }] });
    if (r.status === 401 || r.status === 403) throw problem("Your Innoslate account can't run the checker in this project.");
    let issues = null; try { issues = JSON.parse(r.text).result.issues; } catch { /* not an answer */ } if (r.status !== 200 || !Array.isArray(issues)) throw problem("Innoslate's checker didn't answer. Try again.");
    issues = issues.filter(x => ['error', 'warning'].includes(level.get(x.number))); const items = await foundIn([...new Set(issues.map(x => x.entityId))], id);
    return { levelOf: no => level.get(no) ?? 'off', found: issues.flatMap(x => { const e = items.get(x.entityId); return e && e.metadata?.[`intelligence_ignore_${x.number}`] !== true ? [{ no: x.number, level: level.get(x.number), id: e.id, number: e.number ?? '', name: e.name ?? '', related: x.relatedEntityIds ?? [], info: typeof x.info === 'string' ? x.info : '' }] : []; }) };
  },
  /* Every project this account can open, from one request: { id, name, role, folder, modified, by, preferences }. Only the id and the name are sure to be there. */
  async projects() {
    const [list, [folders, me]] = await Promise.all([get(`${at.api}/p`), tell({ requests: [`${at.api}/folders`, `${at.api.split('/o/')[0]}/user`].map(url => ({ url })) }).then(rows => rows.map(r => { try { return r.status === 200 ? JSON.parse(r.text) : null; } catch { return null; } }))]);
    const called = new Map((Array.isArray(folders) ? folders : []).map(f => [f.id, f.name])), person = u => typeof u === 'string' ? u : u?.username ?? '';
    return list.map(p => ({ id: p.id, name: p.name || `Project ${p.id}`, role: roleIn(me?.permissions, p.id), folder: called.get(p.folder?.id ?? p.folder) ?? p.folder?.name ?? '', modified: p.modified, by: person(p.modifiedBy), preferences: p.preferences }));
  },
  /* Everything in another project, to count what is missing there by the same rules as in the open one: { schema, items }. */
  async itemsOf(pid) {
    const papi = `${at.api}/p/${pid}`, [raw, counts] = await Promise.all([get(`${papi}/schema`), get(`${papi}/entities/counts?class=true&label=false`).catch(() => null)]), schema = schemaOf(raw);
    const many = root => counts && schema.family(root.id).reduce((n, id) => n + Number(counts[id] ?? 0), 0), all = async root => many(root) === 0 ? [] : finishSearch(classQuery(root.name), await searchPage(classQuery(root.name), 0, pid), many(root), pid);
    return { schema, items: [...new Map((await Promise.all(schema.roots.map(all))).flat().map(e => [e.id, slim(e)])).values()] };
  },
  /* Another project in the same tab, on a page of the dashboard. Innoslate underneath stays where it is until somebody goes back to it. */
  openProject(pid, view) { flushSession(); const q = new URLSearchParams({ home: at.home.replace(/\d+$/, pid), view }); location.assign(`${location.pathname}?${q}${location.hash}`); },
  /* Back to Innoslate. It is taken along when the dashboard went to another project. */
  async back() { const now = await tell('where').catch(() => ''); return window.connector.leave(now && !`${now}/`.startsWith(at.home + '/') ? `${at.home}/dashboard` : null); },
  project: async ({ fresh } = {}) => view(await current(fresh)),
  cachedView: () => (known?.home === at?.home ? view(known) : null),
  /* Everything in the project: { project, items, comments, schema }. The same object is returned until something changes. */
  async model({ fresh } = {}) {
    /* A new comment is no change of an item, so Innoslate's list of changes does not tell of it. Comments are asked for every time. */
    const [read, notes] = await Promise.all([current(fresh), comments()]); let k = read;
    if (notes && JSON.stringify(notes) !== JSON.stringify(k.comments)) remember(k = { ...k, comments: notes });
    return { key: k, home: at.home, project: k.project, items: k.items, comments: k.comments ?? [], schema: schemaOf(k.schema) }; },
  plain,
  says,
  stepsOf,
  saying,
  renameLabels,
  otherProjects,
  documentsIn,
  writeDocumentIn,
  rights,
  shortName,
  toHtml: paragraphs,
  /* adds: the labels the save will make. */
  async previewChanges(c) { const p = await planChanges(c); if (lacking(p).length) await readLabels(p); return { token: p.token, adds: lacking(p).map(a => a.name) }; },
  /* sending: called with temporary id -> real id right before the items go out. */
  async saveChanges(c, token, sending) {
    const p = await planChanges(c);
    if (token !== p.token) throw problem('Something changed since this preview loaded. Check the updated preview, then save.', { stale: true });
    await giveLabels(p);
    if (!p.items.length && !p.updates.length && !p.links.length && !p.unlinks.length) { sending({}); return { ok: true, problems: [], items: [] }; }
    const { problems, back } = await commit({ ...p, sending });
    return { ok: !problems.length, problems, items: [...back.values()].map(slim) };
  },
  /* These items as Innoslate has them this moment, without the ones that are not there. */
  async look(ids) {
    const rows = await send(ids.map(id => ({ url: `${at.api}/entities/${id}` })));
    if (rows.some(r => !r.status || r.status >= 500)) throw problem("Innoslate didn't answer. Check your internet connection, then try again.", { unsure: true });
    return rows.map(one).filter(Boolean).map(slim);
  },
  /* ---------- the project as it was ---------- */
  /* The named copies of documents that Innoslate keeps, and the items of one of them as they were. */
  baselines: () => get(`${at.papi}/baselines`),
  async snapshot(id) { return (await get(`${at.papi}/baselines/${id}/snapshot`)).map(slim); },
  /* Every change after a moment, newest first. Each has the item as it was before that change, also when the change was a deletion. */
  async changesSince(date, pid = at.pid) {
    const out = [];
    for (let page; !page || page.length && page.at(-1).date > date;) out.push(...page = await get(`${at.api}/p/${pid}/entities/changes?limit=1000&offset=${out.length}`));
    return out.filter(c => c.date > date);
  },
  /* Comments are saved on their own, straight away, the way Innoslate does it. */
  async comment(entityId, words) { return (await writeComment('POST', { projectId: at.pid, entityId, description: paragraphs(words), state: 'created' }))?.id; },
  /* The last lines of a comment that is there already. ticket: the address of its ticket, always the very last. day: the line with the date, null to take it away, nothing to leave it. was: what that line says now. */
  async markComment(id, { ticket, day, was }) {
    const c = await commentOf(id), has = plain(c.description).split('\n').map(l => l.trim()); let d = c.description;
    if (day !== undefined && day !== was) {
      const old = was && has.includes(was) ? d.lastIndexOf(was) : -1;
      if (old >= 0 && day) d = d.slice(0, old) + day + d.slice(old + was.length);
      else if (old >= 0) { const end = d.indexOf('</p>', old); d = d.slice(0, d.lastIndexOf('<p', old)) + d.slice(end < 0 ? old + was.length : end + 4); }
      else if (day && !has.includes(day)) { const last = d.lastIndexOf('<p'), at = ticket === undefined && last >= 0 && /^https?:\/\/\S+$/.test(plain(d.slice(last)).trim()) ? last : d.length; d = d.slice(0, at) + html(day) + d.slice(at); }
    }
    if (ticket && !has.includes(ticket)) d += html(ticket);
    if (d !== c.description) await writeComment('PUT', { ...c, description: d });
  },
  async resolveComment(id) {
    const c = await commentOf(id);
    await writeComment('PUT', { ...c, resolved: true, state: 'resolved' });
  },
  async upload(file) {
    if (file.size > 40e6) throw problem(`${file.name} is over 40 MB. Upload it on the item page in Innoslate.`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    let raw = '';
    for (let i = 0; i < bytes.length; i += 32768) raw += String.fromCharCode(...bytes.subarray(i, i + 32768));
    const r = await tell({ upload: { url: `${at.papi}/files`, name: file.name, type: file.type, data: btoa(raw) } });
    if (!r) throw problem('The extension updated. Reload it in chrome://extensions, reload Innoslate, and upload again.');
    if (r.status !== 200) throw problem(r.status ? `Couldn't upload ${file.name} (error ${r.status}).` : `Innoslate didn't answer, so ${file.name} wasn't uploaded. Try again.`);
    return [].concat(JSON.parse(r.text))[0].key;
  },
  fileInfo: async keys => { const rows = keys.length ? await send(keys.map(k => ({ url: `${at.api}/files/${encodeURIComponent(k)}` }))) : []; return new Map(keys.map((k, i) => [k, one(rows[i])]).filter(([, f]) => f)); },
  /* A picture from Innoslate as a data: address, or null when there is none. Innoslate only serves it to its own pages. */
  async picture(key, dark) { return (await tell({ picture: `${at.api}/files/${encodeURIComponent(key)}/serve${dark ? '?theme=dark' : ''}` })) ?? null; },
  async download(key, name) { if (!(await tell({ download: { url: `${at.api}/files/${encodeURIComponent(key)}/download`, name } }))) throw problem('The extension updated. Reload it in chrome://extensions, reload Innoslate, and download again.'); },
  async check(form) {
    const seen = new Map(), src = form.rows, out = new Array(src.length);
    for (let i = 0; i < src.length; i++) {
      const r = src[i], t = text(r.text);
      out[i] = t ? findings(t, text(r.rationale), seen, r.number || 'row ' + (i + 1), r.need) : [];
    }
    return { rows: out };
  },
  async preview(form) { const p = await plan(form); return { token: p.token, items: p.items, warnings: [] }; },
  async save(form) {
    const p = await plan(form);
    if (form.confirm !== p.token) throw problem('Something changed since this preview loaded. Check the updated preview, then save.', { stale: true });
    const { made, problems } = await commit(p), kind = made.some(i => i.key.startsWith('req-')) ? 'sr' : 'un', doc = made.find(i => i.key === kind + '-doc')?.id ?? form[kind + '_doc'];
    return { ok: !problems.length, problems, open: `${at.home}/documents/${doc}`, items: made.map(i => ({ key: i.key, id: i.id, number: i.number })) };
  },
  leave: url => { flushSession(); return tell({ leave: url }); },
  /* One of Innoslate's own screens, with this page kept as it is behind a thin bar. words: what the bar says there. An Innoslate page from before an update does not know this and answers nothing. */
  async show(url, words) { flushSession(); if (await tell({ show: { url, words, back: location.search + location.hash } }) == null) await tell({ leave: url }); },
  switchTo(page, params = {}) {
    flushSession();
    const qs = new URLSearchParams();
    const home = new URLSearchParams(location.search).get('home') || at?.home || '';
    if (home) qs.set('home', home);
    for (const [k, v] of Object.entries(params)) if (v != null && v !== '') qs.set(k, String(v));
    const title = page === 'overview.html' ? 'Project overview' : 'Write requirements';
    tell({ title }).catch(() => {});
    location.assign(`${chrome.runtime.getURL(page)}?${qs}${location.hash}`);
  },
};
})();
