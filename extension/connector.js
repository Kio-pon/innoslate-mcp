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
function saying(e, otherwise = 'Something went wrong on this page. Your draft is still here and Innoslate was not changed.') {
  if (e?.told) return e.message;
  console.error(e);
  return otherwise;
}
let at = null;   // { org, api, pid } of the project this page was opened for

/* ---------- requests, made by the Innoslate page underneath (launcher.js) ---------- */
const tab = chrome.tabs.getCurrent();
async function tell(message) {
  try { return await chrome.tabs.sendMessage((await tab).id, message); } catch { throw problem('Innoslate is not responding. Go back to Innoslate and reload.', { reconnect: true }); }
}
async function send(requests) {
  const rows = await tell({ requests });
  if (rows.some(r => r.status === 401 || r.status === 403)) throw problem('Your Innoslate login expired. Sign in again and reopen this page. Your draft is still here.', { reconnect: true });
  return rows;
}
async function get(url) {
  const [r] = await send([{ url }]);
  if (!r.status) throw problem('Innoslate did not answer. Check your internet connection, then try again.');
  if (r.status !== 200) throw problem(`Innoslate returned error ${r.status}. Try again.`);
  try { return JSON.parse(r.text); } catch { throw problem('Innoslate sent an answer this page cannot read. Reload Innoslate, check that you are signed in, and try again.', { reconnect: true }); }
}
const one = r => { const j = r.status === 200 && JSON.parse(r.text); return Array.isArray(j) ? j[0] : j || undefined; };
async function getMany(ids) {
  ids = [...new Set(ids)];
  const rows = ids.length ? await send(ids.map(i => ({ url: `${at.api}/entities/${i}` }))) : [];
  return new Map(ids.map((id, n) => [id, one(rows[n])]).filter(([, e]) => e));
}
async function searchPage(query, offset) {
  return get(`${at.api}/entities?projectId=${at.pid}&query=${encodeURIComponent(query)}&limit=500&offset=${offset}`);
}
async function finishSearch(query, firstPage, totalHint) {
  if (firstPage.length < 500) return firstPage;
  const out = firstPage.slice();
  if (Number.isFinite(totalHint) && totalHint > 500) {
    const offsets = [];
    for (let off = 500; off < totalHint; off += 500) offsets.push(off);
    const pages = await Promise.all(offsets.map(off => searchPage(query, off)));
    for (const p of pages) out.push(...p);
    if (!pages.length || pages.at(-1).length < 500) return out;
  }
  for (let page; !page || page.length === 500;) out.push(...page = await searchPage(query, out.length));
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
      if (!c) throw problem(`This Innoslate project does not have "${name}".`);
      return c.id;
    },
    relation(name) {
      const key = norm(name);
      let res = relCache.get(key);
      if (res) return res;
      const r = relByName.get(key);
      if (!r) throw problem(`This Innoslate project does not have "${name}".`);
      res = { id: r.id, back: idOf(r.inverseId ?? r.inverse) ?? relByInv.get(r.id) };
      relCache.set(key, res);
      return res;
    },
    label: (name, id) => { const n = norm(name); return labelsList.find(l => norm(l.name) === n && fits(l, id))?.id; },
    labels: id => labelsList.filter(l => fits(l, id)).map(l => l.name).sort(),
    property: (name, id) => { const n = norm(name), f = family(id); return propsList.find(p => norm(p.name) === n && f.includes(p.classId))?.id; },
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
const slim = e => ({ id: e.id, ...(e.controlStep && { gid: e.globalId, steps: stepsOf(e.controlStep) }), classId: e.classId, number: e.number ?? '', name: e.name ?? '', html: e.description ?? '', labelIds: e.labelIds ?? [], attrs: e.attrs ?? {},
  rels: (e.rels ?? []).map(r => ({ relationId: r.relationId, targetId: r.targetId })), created: e.created, modified: e.modified, modifiedBy: e.modifiedBy, version: e.version,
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
  return { schema, project: info.name || at.org + ' ' + at.pid, items: [...pool.values()], comments: notes };
}
async function comments() {
  const [r] = await send([{ url: `${at.papi}/comments` }]);
  try { const list = JSON.parse(r.text); return r.status === 200 && Array.isArray(list) ? list.map(c => ({ id: c.id, entityId: c.entityId, resolved: !!c.resolved, by: c.createdBy, date: c.created, text: plain(c.description) })) : []; } catch { return []; }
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
const LAYOUT = 4;   // raise this whenever what remember() keeps changes shape
async function current(fresh) {
  const pending = changes(1);   // asked before reading, so a change made during the read is noticed next time
  if (!known) try { known = JSON.parse(sessionStorage.getItem('project')); } catch { /* read it */ }
  if (known?.layout !== LAYOUT) known = null;   // a copy kept by another version of the extension: read the project again
  const list = await pending, newest = list && (list[0]?.date ?? 0);
  if (fresh || newest === null || known?.home !== at.home || known.newest !== newest) remember({ layout: LAYOUT, home: at.home, newest, ...await read() });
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
const SHALL_RE = /\bshall\b/gi;
const SENT_CHECK_RE = /[.!?]\s/;
const SENT_SPLIT_RE = /(?<=[.;!?])\s+/;
const COMPOUND_RE = /\bshall\b[^.]*\b(and|or)\b[^.]*\b(shall|display|allow|record|send|store|show|provide|generate|notify)\b/i;
const START_RE = /^(the|each|every|all|when|while|if|where|upon|after|before|during|in)\b/;
const NON_ASCII_RE = /[^\x00-\x7f]/;
const ASCII_KEY_RE = /[^a-z0-9_]+/g;
const KEY_RE = /[^\p{L}\p{N}_]+/gu;
const TBD_RE = /\btbd\b/;
const findingCache = new Map();

function shortName(v) {
  const w = text(v).replace(/^(the\s+)?(system|product|solution)\s+shall\s+/i, '').replace(/\.+$/, '').split(/\s+/), cut = w.length > 8;
  w.length = Math.min(w.length, 8);
  if (cut && w.length > 1 && /^\d[\d.,]*%?$/.test(w.at(-1))) w.pop();   // "within 1" without its unit says less than nothing
  while (w.length > 1 && DANGLING.has(w.at(-1).toLowerCase().replace(/^[,;]+|[,;]+$/g, ''))) w.pop();
  const s = w.join(' ').replace(/[,;]+$/, '').slice(0, 120);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function singleFindings(t, hasRationale) {
  const cacheKey = hasRationale ? '1\0' + t : '0\0' + t;
  let cached = findingCache.get(cacheKey);
  if (cached) return cached;
  const f = [], add = (level, text) => f.push({ level, text }), low = t.toLowerCase();
  let shalls = 0;
  if (low.includes('shall')) { SHALL_RE.lastIndex = 0; while (SHALL_RE.exec(t)) shalls++; }
  if (!shalls) add('error', 'missing "shall"');
  else if (shalls > 1) add('error', `has ${shalls} "shall" statements; split into ${shalls} requirements`);
  if (t.includes(';') || (SENT_CHECK_RE.test(t) && t.split(SENT_SPLIT_RE).filter(x => x.trim()).length > 1)) add('error', 'use one sentence per requirement');
  if (shalls && COMPOUND_RE.test(t)) add('warning', '"and"/"or" may combine two requirements; split them if they are tested separately');
  let words = 1;
  for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) === 32) words++;
  if (words > 40) add('warning', `${words} words; trim it under 40`);
  for (let i = 0; i < COMPILED_RULES.length; i++) {
    const [re, level, why] = COMPILED_RULES[i], m = re.exec(low);
    if (m) add(level, `'${m[0]}': ${why}`);
  }
  if (!hasRationale) {
    if (DIGIT_RE.test(t)) {
      UNIT_RE.lastIndex = 0;
      for (let m; (m = UNIT_RE.exec(t));) add('warning', `"${m[0]}" has no source; cite it in the rationale or use TBD`);
    }
    if (low.includes('tbd') && TBD_RE.test(low)) add('warning', 'TBD has no rationale; track it with an open question');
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
  const out = need ? base.slice() : [{ level: 'error', text: 'select a user need to link to' }, ...base];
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
/* wants: [[id or key, number]]. before: the project the student was looking at. Finds the numbers somebody else took since then, and moves ours to the next free ones, in the same order. */
function takenSince(before, now, wants) {
  const key = n => text(n).toLowerCase(), mine = new Set(wants.map(w => w[0])), had = new Map(before.items.map(e => [e.id, key(e.number)])), used = new Map();
  for (const e of now.items) { const k = key(e.number); if (k && !mine.has(e.id) && (!used.has(k) || had.get(e.id) !== k)) used.set(k, e); }
  const taken = wants.map(w => used.get(key(w[1]))).filter(e => e && had.get(e.id) !== key(e.number));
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
async function store({ s, items, links, updates = [], unlinks = [] }) {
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
  const ends = (list, change) => list.map(([from, name, to]) => {
    const rel = typeof name === 'number' ? { id: name, back: s.back(name) } : s.relation(name), a = all.get(from), b = all.get(to);
    if (!a || !b) throw problem('A linked item was removed while you were editing. Reload the project.', { details: [] });
    change(a, rel.id, b); change(b, rel.back, a);
    return { name: typeof name === 'number' ? s.relationName(name) : name, rel, a, b };
  });
  const added = ends(links, (e, id, other) => {
    const k = id + ':' + other.id, set = relSets.get(e);
    if (!set.has(k)) { set.add(k); (e.rels ??= []).push({ relationId: id, targetId: other.id, attrs: {} }); }
  });
  const removed = ends(unlinks, (e, id, other) => { e.rels = (e.rels ?? []).filter(r => r.relationId !== id || r.targetId !== other.id); });
  const payload = [...all.values()];
  const [saved] = await send([{ method: 'POST', url: `${at.api}/entities`, body: JSON.stringify(payload) }]);
  if (!saved.status) throw problem('Innoslate did not answer, so some of this may already be saved. Reload the project and look before you save again.', { details: [] });
  if (saved.status !== 200) throw problem(`Innoslate could not save that (error ${saved.status}).`, { details: [plain(saved.text).slice(0, 300)] });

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
  for (const l of removed) if (holds(l).some(Boolean)) problems.push(`${l.a.number} ${l.name} ${l.b.number}: link still present`);
  return { made, problems, back, changeList };
}
async function allocate(count) {
  if (!count) return [];
  const [r] = await send([{ method: 'POST', url: `${at.api}/allocate_ids?type=entity&count=${count}` }]);
  const ids = r.status === 200 ? JSON.parse(r.text) : [];
  if (ids.length < count) throw problem(r.status ? `Innoslate could not create new item IDs (error ${r.status}). Nothing was saved.` : 'Innoslate did not answer. Nothing was saved. Check your internet connection, then try again.', { details: [] });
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
   changes: { create: [{ key, classId, number, name, html, labelIds, attrs }], update: [{ id, version, set: { number, name, html, labelIds, attrs } }],
              link: [[from, relationId, to]], unlink: [[from, relationId, to]] }   from and to are ids, or keys of items being created */
let behind = null;   // what the page last read, and what the project is now
async function planChanges({ create = [], update = [], link = [], unlink = [] }) {
  const last = known, project = await current(), s = schemaOf(project.schema), byId = new Map(project.items.map(e => [e.id, e])), wrong = [];
  const labelOk = (id, classId) => s.labels(classId).includes(s.labelNames.get(id));
  const checkAttrs = (attrs, title) => {
    for (const [k, v] of Object.entries(attrs ?? {})) {
      const p = s.propertyById(k);
      if (!p) wrong.push(`${title} uses a field not found in this Innoslate project.`);
      else if (v == null || v === '') continue;
      else if (p.type === 'ENUMERATION' && !p.typeParameters?.choices?.includes(v)) wrong.push(`${title}: "${v}" is not a valid option for ${p.name}.`);
      else if (['PERCENT', 'NUMBER', 'DATETIME'].includes(p.type) && !Number.isFinite(v)) wrong.push(`${title}: ${p.name} must be a number.`);
      else if (p.type === 'PERCENT' && (v < 0 || v > 100)) wrong.push(`${title}: ${p.name} must be between 0 and 100.`);
    }
  };
  const described = ({ html, ...rest }) => html === undefined ? rest : { ...rest, description: html };
  const items = create.map(c => {
    const title = `${c.number} ${c.name}`.trim();
    if (!s.className(c.classId)) wrong.push(`${title} uses a class not found in this Innoslate project.`);
    if (!c.name?.trim()) wrong.push(`${c.number || 'A new item'} needs a name.`);
    if (c.labelIds?.some(l => !labelOk(l, c.classId))) wrong.push(`${title} has a label not allowed for its type.`);
    checkAttrs(c.attrs, title);
    return { key: c.key, classId: c.classId, number: text(c.number), name: text(c.name), description: c.html ?? '', labelIds: c.labelIds ?? [], attrs: c.attrs ?? {} };
  });
  const keys = new Map(items.map(i => [i.key, i]));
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
  const links = link.filter(([a, rel, b]) => {
    const from = end(a), to = end(b);
    if (!from || !to) throw problem('An item you linked is no longer in the project. Undo that link and check again.', { stale: true });
    if (a === b) wrong.push(`${from.number || from.name} cannot be linked to itself.`);
    else if (s.allowed(from.classId, to.classId)?.includes(rel) === false) wrong.push(`Innoslate does not allow a "${s.relationName(rel)}" link from ${from.number || from.name} to ${to.number || to.name}.`);
    return !has(a, rel, b);
  });
  const unlinks = unlink.filter(([a, rel, b]) => byId.has(a) && byId.has(b) && has(a, rel, b));
  if (wrong.length) throw problem(wrong[0], { details: wrong });
  if (!items.length && !updates.length && !links.length && !unlinks.length) throw problem('No changes to save.');
  /* Somebody saved since the page last read the project. A number they took is not used twice: the page gets the next free ones and shows a new preview. It keeps being said until the page has read the project again. */
  if (last && last !== project) behind = { before: last, now: project }; else if (behind?.now !== project) behind = null;
  const both = behind && takenSince(behind.before, project, [...items.map(i => [i.key, i.number]), ...updates.map(u => [u.id, u.set.number])].filter(w => w[1]));
  if (both) {
    const { taken, moved } = both, now = moved.map(m => m[2]);
    throw problem(`${taken.slice(0, 2).map(tookIt).join(' and ')}${taken.length > 2 ? `, and ${taken.length - 2} more numbers are taken too` : ''}.${!now.length ? '' : now.length === 1 ? ` Yours is ${now[0]} now.` : ` Your ${now.length} items moved on to ${now[0]} up to ${now.at(-1)}.`} Nothing is saved yet.`, { stale: true, renumber: moved.map(m => [m[0], m[2]]) });
  }
  return { s, items, updates, links, unlinks, token: JSON.stringify([at.pid, items, updates, links, unlinks]) };
}

async function writeComment(method, c) {
  const [r] = await send([{ method, url: `${at.api}/comments`, body: JSON.stringify([c]) }]);
  if (r.status !== 200) throw problem(r.status ? `Could not post that comment (error ${r.status}).` : 'Innoslate did not answer. Reload the project to see if your comment is there before you post it again.');
  remember({ ...(await current()), comments: await comments() });
}

window.connector = {
  async address() {
    const href = new URLSearchParams(location.search).get('home') || await tell('where');
    const m = href.match(/^(https?:\/\/[^/]+)\/([^/]+)\/p\/(\d+)/);
    if (!m) throw problem('Go back to Innoslate and open a project first.');
    at = { org: m[2], pid: Number(m[3]), api: `${m[1]}/api/v4/o/${m[2]}`, papi: `${m[1]}/api/v4/o/${m[2]}/p/${m[3]}`, home: m[0] };
    return at.home;
  },
  project: async ({ fresh } = {}) => view(await current(fresh)),
  cachedView: () => (known?.home === at?.home ? view(known) : null),
  /* Everything in the project: { project, items, comments, schema }. The same object is returned until something changes. */
  async model({ fresh } = {}) { const k = await current(fresh); return { key: k, home: at.home, project: k.project, items: k.items, comments: k.comments ?? [], schema: schemaOf(k.schema) }; },
  plain,
  saying,
  shortName,
  toHtml: t => String(t ?? '').split(/\n+/).map(text).filter(Boolean).map(html).join(''),
  async previewChanges(c) { return { token: (await planChanges(c)).token }; },
  async saveChanges(c, token) {
    const p = await planChanges(c);
    if (token !== p.token) throw problem('Something changed since this preview loaded. Check the updated preview, then save.', { stale: true });
    const { made, problems } = await commit(p);
    return { ok: !problems.length, problems, ids: Object.fromEntries(made.map(m => [m.key, m.id])) };
  },
  /* Comments are saved on their own, straight away, the way Innoslate does it. */
  async comment(entityId, words) { await writeComment('POST', { projectId: at.pid, entityId, description: html(text(words)), state: 'created' }); },
  async resolveComment(id) {
    const c = (await get(`${at.papi}/comments`)).find(c => c.id === id);
    if (!c) throw problem('That comment is gone.');
    await writeComment('PUT', { ...c, resolved: true, state: 'resolved' });
  },
  async upload(file) {
    if (file.size > 40e6) throw problem(`${file.name} is over 40 MB. Upload it on the item page in Innoslate.`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    let raw = '';
    for (let i = 0; i < bytes.length; i += 32768) raw += String.fromCharCode(...bytes.subarray(i, i + 32768));
    const r = await tell({ upload: { url: `${at.papi}/files`, name: file.name, type: file.type, data: btoa(raw) } });
    if (!r) throw problem('The extension updated. Reload it in chrome://extensions, reload Innoslate, and upload again.');
    if (r.status !== 200) throw problem(r.status ? `Could not upload ${file.name} (error ${r.status}).` : `Innoslate did not answer, so ${file.name} was not uploaded. Try again.`);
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
