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
const problem = (message, extra) => Object.assign(new Error(message), extra);
let at = null;   // { org, api, pid } of the project this page was opened for

/* ---------- requests, made by the Innoslate page underneath (launcher.js) ---------- */
const tab = chrome.tabs.getCurrent();
async function tell(message) {
  try { return await chrome.tabs.sendMessage((await tab).id, message); } catch { throw problem('Innoslate is not responding. Go back and reload the page.', { reconnect: true }); }
}
async function send(requests) {
  const rows = await tell({ requests });
  if (rows.some(r => r.status === 401 || r.status === 403)) throw problem('Your Innoslate login has ended. Go back, log in, and open this page again. Your draft is kept.', { reconnect: true });
  return rows;
}
async function get(url) {
  const [r] = await send([{ url }]);
  if (r.status !== 200) throw problem(`Innoslate answered with error ${r.status}. Try again.`);
  return JSON.parse(r.text);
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
  const idOf = v => v?.id ?? v;
  const relByInv = new Map();
  for (const r of relsList) { const inv = idOf(r.inverseId ?? r.inverse); if (inv != null) relByInv.set(inv, r.id); }
  const famCache = new Map();
  const family = id => {
    let f = famCache.get(id);
    if (f) return f;
    f = [];
    for (let c = classes.get(id); c && !f.includes(c.id); c = classes.get(c.parent?.id ?? c.parent ?? c.parentId ?? c.superClassId)) f.push(c.id);
    famCache.set(id, f);
    return f;
  };
  const fits = (l, id) => !l.classIds?.length || family(id).some(f => l.classIds.includes(f));
  const relCache = new Map();
  const s = {
    classId(name) {
      const c = classByName.get(norm(name));
      if (!c) throw problem(`This project has no "${name}" in its schema.`);
      return c.id;
    },
    relation(name) {
      const key = norm(name);
      let res = relCache.get(key);
      if (res) return res;
      const r = relByName.get(key);
      if (!r) throw problem(`This project has no "${name}" in its schema.`);
      res = { id: r.id, back: idOf(r.inverseId ?? r.inverse) ?? relByInv.get(r.id) };
      relCache.set(key, res);
      return res;
    },
    label: (name, id) => { const n = norm(name); return labelsList.find(l => norm(l.name) === n && fits(l, id))?.id; },
    labels: id => labelsList.filter(l => fits(l, id)).map(l => l.name).sort(),
    property: (name, id) => { const n = norm(name), f = family(id); return propsList.find(p => norm(p.name) === n && f.includes(p.classId))?.id; },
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
async function read() {
  // Wave 1: fetch schema, project info, class counts, and first page (500) of Artifacts/Statements/Requirements all in parallel.
  // Wave 2 (only if any class exceeds 500 items): fetch all remaining 500-item pages in parallel using counts.
  const [schema, info, counts, art0, stmt0, req0, log] = await Promise.all([
    get(`${at.papi}/schema`), get(at.papi),
    get(`${at.papi}/entities/counts?class=true&label=false`).catch(() => null),
    searchPage('class:Artifact', 0), searchPage('class:Statement', 0), searchPage('class:Requirement', 0), changes(100),
  ]);
  const s = schemaOf(schema);
  const hint = cls => { try { const n = Number(counts?.[String(s.classId(cls))]); return Number.isFinite(n) ? n : null; } catch { return null; } };
  // Search may lag behind a save, so anything changed in the last ten minutes is also read directly.
  const recent = (log ?? []).filter(c => c.date > Date.now() - 600000), gone = new Set(recent.filter(c => c.type === 'DELETE').map(c => c.id));
  const [direct, ...lists] = await Promise.all([
    getMany(recent.map(c => c.id)),
    finishSearch('class:Artifact', art0, hint('Artifact')),
    finishSearch('class:Statement', stmt0, hint('Statement')),
    finishSearch('class:Requirement', req0, hint('Requirement')),
  ]);
  const latest = list => list.filter(e => !direct.has(e.id) && !(gone.has(e.id)));
  const [artifacts, statements, requirements] = lists.map(latest), artifactClass = s.classId('Artifact');
  for (const e of direct.values()) (e.classId === artifactClass ? artifacts : statements).push(e);
  const found = artifacts.filter(a => /^(SR|UN)\.\d+$/.test(a.number ?? '')).sort(byNumber);
  const pool = new Map();
  for (const list of [artifacts, statements, requirements]) {
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e && e.id != null && (e.projectId == null || e.projectId === at.pid)) pool.set(e.id, e);
    }
  }
  const missingArts = found.filter(a => !Array.isArray(a.rels)).map(a => a.id);
  if (missingArts.length) for (const [id, e] of await getMany(missingArts)) pool.set(id, e);

  const sourceOf = s.relation('source of').id, child = s.relation('decomposed by').id, traced = s.relation('traced from').id;
  const states = found.map(a => {
    const doc = pool.get(a.id) ?? a;
    return { a, seen: new Set([doc.id]), frontier: targets(doc, sourceOf), items: [] };
  });
  for (;;) {
    const missing = [];
    for (const st of states) {
      const next = [];
      for (const id of st.frontier) {
        if (st.seen.has(id)) continue;
        st.seen.add(id);
        next.push(id);
        if (!pool.has(id)) missing.push(id);
      }
      st.frontier = next;
    }
    if (missing.length) for (const [id, e] of await getMany(missing)) pool.set(id, e);
    let more = false;
    for (const st of states) {
      const next = [];
      for (const id of st.frontier) {
        const e = pool.get(id);
        if (!e) continue;
        st.items.push(e);
        const kids = targets(e, child);
        if (kids.length) { for (let i = 0; i < kids.length; i++) next.push(kids[i]); more = true; }
      }
      st.frontier = next;
    }
    if (!more) break;
  }
  const docs = states.map(({ a, items }) => ({
    id: a.id, number: a.number, name: a.name ?? '',
    items: items.sort(byNumber).map(e => ({ id: e.id, number: e.number ?? '', name: e.name ?? '', text: plain(e.description) || e.name || '', from: targets(e, traced) })),
  }));
  const kinds = s.labels(s.classId('Requirement')).filter(l => l.endsWith('Requirement') && !l.startsWith('Verification'));
  return { schema, view: { project: info.name || at.org + ' ' + at.pid, requirements: group('SR', docs), needs: group('UN', docs), kinds: kinds.length ? kinds : ['Functional Requirement'] } };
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
async function current(fresh) {
  const pending = changes(1);   // asked before reading, so a change made during the read is noticed next time
  if (!known) try { known = JSON.parse(sessionStorage.getItem('project')); } catch { /* read it */ }
  const list = await pending, newest = list && (list[0]?.date ?? 0);
  if (fresh || newest === null || known?.home !== at.home || known.newest !== newest) remember({ home: at.home, newest, ...await read() });
  return known;
}
/* After a save, add the new items to what is known, unless somebody else changed something in the meantime. */
function addSaved({ s, links }, made, written, list) {
  const before = known.newest, newer = list?.filter(c => c.date > before) ?? [];
  const complete = list && (newer.length < list.length || !before), ours = new Set(written);
  if (!complete || !newer.length || newer.some(c => !ours.has(c.id))) return remember(null);
  const idByKey = new Map(made.map(m => [m.key, m.id]));
  const id = ref => idByKey.get(ref) ?? ref;
  const artifact = s.classId('Artifact');
  const docs = [...known.view.requirements.docs, ...known.view.needs.docs].map(d => ({ ...d, items: d.items.slice() }));
  const docById = new Map(docs.map(d => [d.id, d]));
  for (const m of made) if (m.classId === artifact) { const d = { id: m.id, number: m.number, name: m.name, items: [] }; docs.push(d); docById.set(d.id, d); }
  const linksByFrom = new Map();
  for (const l of links) { let arr = linksByFrom.get(l[0]); if (!arr) linksByFrom.set(l[0], arr = []); arr.push(l); }
  for (const m of made) {
    if (m.classId === artifact) continue;
    const own = linksByFrom.get(m.key) ?? [];
    const from = [];
    let docRef;
    for (const l of own) {
      if (l[1] === 'traced from') from.push(id(l[2]));
      else if (l[1] === 'sourced by') docRef = id(l[2]);
    }
    docById.get(docRef).items.push({ id: m.id, number: m.number, name: m.name, text: plain(m.description) || m.name, from });
  }
  remember({ ...known, newest: newer[0].date, view: { ...known.view, requirements: group('SR', docs), needs: group('UN', docs) } });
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
  const w = text(v).replace(/^(the\s+)?(system|product|solution)\s+shall\s+/i, '').replace(/\.+$/, '').split(/\s+/).slice(0, 8);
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
  if (!shalls) add('error', "say what the system shall do, using the word 'shall'");
  else if (shalls > 1) add('error', `${shalls} 'shall's, split into ${shalls} requirements`);
  if (t.includes(';') || (SENT_CHECK_RE.test(t) && t.split(SENT_SPLIT_RE).filter(x => x.trim()).length > 1)) add('error', 'more than one sentence');
  if (shalls && COMPOUND_RE.test(t)) add('warning', "'and'/'or' may join two requirements");
  let words = 1;
  for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) === 32) words++;
  if (words > 40) add('warning', `${words} words, keep it under 40`);
  for (let i = 0; i < COMPILED_RULES.length; i++) {
    const [re, level, why] = COMPILED_RULES[i], m = re.exec(low);
    if (m) add(level, `'${m[0]}': ${why}`);
  }
  if (!hasRationale) {
    if (DIGIT_RE.test(t)) {
      UNIT_RE.lastIndex = 0;
      for (let m; (m = UNIT_RE.exec(t));) add('warning', `'${m[0]}' is a value; cite its source in the rationale or use TBD`);
    }
    if (low.includes('tbd') && TBD_RE.test(low)) add('warning', 'TBD with no rationale; track it with an Issue');
  }
  if (!START_RE.test(low)) add('warning', "start with the subject ('The system shall ...') or a condition ('When ..., the system shall ...')");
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
  const out = need ? base.slice() : [{ level: 'error', text: 'pick the user need this comes from' }, ...base];
  if (dup) out.push({ level: 'error', text: 'same text as ' + seen.get(key) });
  return out;
}

/* ---------- writing ---------- */
const html = t => `<p>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`;
/* Numbers come from the project as it is now, never from this page. */
async function plan(form) {
  const { schema, view } = await current(), s = schemaOf(schema), items = [], links = [];
  const needs = form.needs.map(n => ({ key: n.key, text: text(n.text) })).filter(n => n.text);
  const rows = form.rows.map(r => ({ text: text(r.text), kind: r.kind, rationale: text(r.rationale), need: r.need })).filter(r => r.text || r.rationale);
  if (!rows.length && !needs.length) throw problem('Write a user need or a requirement first.');
  const artCls = s.classId('Artifact'), stmtCls = s.classId('Statement'), reqCls = s.classId('Requirement');
  const make = (key, classId, number, name, more = {}) => { const e = { key, classId, number, name, description: '', labelIds: [], attrs: {}, ...more }; items.push(e); return key; };
  const document = (group, prefix, id) => {
    const d = group.docs.find(d => d.id === id);
    if (d) return { ref: d.id, number: d.number, next: d.next };
    if (id !== 'new') throw problem('The document you picked is no longer in the project. Reload the project.');
    const label = s.label(DOC_LABEL, artCls);
    return { ref: make(prefix.toLowerCase() + '-doc', artCls, group.new_number, DOCS[prefix], { labelIds: label ? [label] : [] }), number: group.new_number, next: 1 };
  };
  const refs = new Map();
  for (const d of view.needs.docs) for (const n of d.items) refs.set(String(n.id), n.id);
  if (needs.length) {
    const d = document(view.needs, 'UN', form.un_doc);
    needs.forEach((n, i) => { refs.set(n.key, make('need-' + n.key, stmtCls, `${d.number}.${d.next + i}`, shortName(n.text), { description: html(n.text) })); links.push(['need-' + n.key, 'sourced by', d.ref]); });
  }
  const d = rows.length && document(view.requirements, 'SR', form.sr_doc), why = s.property('Rationale', reqCls);
  const kindSet = new Set(view.kinds), kindLabelCache = new Map();
  rows.forEach((r, i) => {
    const number = `${d.number}.${d.next + i}`;
    if (!r.text) throw problem(number + ' has a rationale but no text.');
    if (!refs.has(r.need)) throw problem(number + ' needs a user need that still exists.');
    let label = kindLabelCache.get(r.kind);
    if (label === undefined) { label = kindSet.has(r.kind) ? s.label(r.kind, reqCls) : null; kindLabelCache.set(r.kind, label ?? null); }
    const key = make('req-' + number, reqCls, number, shortName(r.text), { description: html(r.text), labelIds: label ? [label] : [], attrs: r.rationale && why ? { [why]: r.rationale } : {} });
    links.push([key, 'sourced by', d.ref], [key, 'traced from', refs.get(r.need)]);
  });
  return { s, items, links, token: JSON.stringify([at.pid, items, links]) };
}
function relSetOf(e) {
  const set = new Set();
  for (const r of e?.rels ?? []) set.add(r.relationId + ':' + r.targetId);
  return set;
}
async function store({ s, items, links }) {
  const existingIds = links.map(l => l[2]).filter(t => typeof t === 'number');
  const [existing, [r]] = await Promise.all([
    getMany(existingIds),
    send([{ method: 'POST', url: `${at.api}/allocate_ids?type=entity&count=${items.length}` }]),
  ]);
  const ids = r.status === 200 ? JSON.parse(r.text) : [];
  if (ids.length < items.length) throw problem(`Innoslate did not give out new item ids (error ${r.status}). Nothing was saved.`, { details: [] });
  const all = new Map(existing);
  const relSets = new Map();
  for (const e of existing.values()) relSets.set(e, relSetOf(e));
  items.forEach(({ key, ...e }, i) => {
    const obj = { id: ids[i].id, globalId: ids[i].globalId, projectId: at.pid, ...e, rels: [], controlType: 'SERIAL', branches: [], diagrams: {},
      isArchived: false, isLocked: false, isRedacted: false, createdIn: 0, modifiedIn: 0, linkedLabelId: 0 };
    all.set(key, obj);
    relSets.set(obj, new Set());
  });
  // Innoslate refuses a link that is not written on both of its ends in the same save.
  const ends = links.map(([from, name, to]) => {
    const rel = s.relation(name), a = all.get(from), b = all.get(to);
    if (!b) throw problem('A linked item was removed while you were writing. Reload the project.', { details: [] });
    for (const [e, id, other] of [[a, rel.id, b], [b, rel.back, a]]) {
      const k = id + ':' + other.id, set = relSets.get(e);
      if (!set.has(k)) { set.add(k); (e.rels ??= []).push({ relationId: id, targetId: other.id, attrs: {} }); }
    }
    return { name, rel, a, b };
  });
  const payload = [...all.values()];
  const [saved] = await send([{ method: 'POST', url: `${at.api}/entities`, body: JSON.stringify(payload) }]);
  if (saved.status !== 200) throw problem(`Innoslate refused the save (error ${saved.status}).`, { details: [plain(saved.text).slice(0, 300)] });

  // Read everything back and compare it with what was sent, in parallel with checking project changes.
  const written = payload.map(e => e.id);
  const [back, changeList] = await Promise.all([
    getMany(written),
    changes(Math.min(500, written.length + 5)),
  ]);
  const problems = [], made = items.map(i => ({ ...i, id: all.get(i.key).id }));
  const backRelSets = new Map();
  for (const [id, e] of back) backRelSets.set(id, relSetOf(e));
  for (const e of made) {
    const got = back.get(e.id), say = t => problems.push(`${e.number} ${e.name}: ${t}`);
    if (!got) { say('not found after the save'); continue; }
    if (got.number !== e.number || got.name !== e.name || got.classId !== e.classId) say('number, name or type is different');
    if (plain(got.description) !== plain(e.description)) say('text is different');
    if (String([...(got.labelIds ?? [])].sort()) !== String([...e.labelIds].sort())) say('labels are different');
    for (const [k, v] of Object.entries(e.attrs)) if (got.attrs?.[k] !== v) say('rationale is different');
  }
  for (const { name, rel, a, b } of ends) {
    if (!backRelSets.get(a.id)?.has(rel.id + ':' + b.id) || !backRelSets.get(b.id)?.has(rel.back + ':' + a.id)) {
      problems.push(`${a.number} ${name} ${b.number}: link is missing`);
    }
  }
  return { made, problems, written, changeList };
}

window.connector = {
  async address() {
    const href = new URLSearchParams(location.search).get('home') || await tell('where');
    const m = href.match(/^(https?:\/\/[^/]+)\/([^/]+)\/p\/(\d+)/);
    if (!m) throw problem('Go back and open one of your Innoslate projects first.');
    at = { org: m[2], pid: Number(m[3]), api: `${m[1]}/api/v4/o/${m[2]}`, papi: `${m[1]}/api/v4/o/${m[2]}/p/${m[3]}`, home: m[0] };
    return at.home;
  },
  project: async ({ fresh } = {}) => (await current(fresh)).view,
  cachedView: () => (known?.home === at?.home ? known.view : null),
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
    if (form.confirm !== p.token) throw problem('The project or your list changed since the preview. Look at the new preview, then save.', { stale: true });
    let result;
    try { result = await store(p); } catch (e) { remember(null); throw e; }   // unclear what was stored, so look again
    const { made, problems, written, changeList } = result, kind = made.some(i => i.key.startsWith('req-')) ? 'sr' : 'un', doc = made.find(i => i.key === kind + '-doc')?.id ?? form[kind + '_doc'];
    if (problems.length) remember(null); else try { addSaved(p, made, written, changeList); } catch { remember(null); }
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
