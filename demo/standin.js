// Stands in for Innoslate and Jira, so the dashboard's own pages work without a login. build.py puts this file and the practice project (PRACTICE) in front of them.
// The pages reach both only through chrome.runtime.sendMessage, so that is all there is to answer. Everything stays in this tab.
// It answers what tests/fake_innoslate.py and tests/fake_jira.py answer, for what the pages ask. What they refuse is left out: those tests already show that the pages send nothing wrong.
(() => {
if (top === self) location.replace('index.html');   // the guides stand around this page
const KEPT = 'practice', base = 'https://practice.invalid', { org, pid, user, schema } = PRACTICE, O = `/api/v4/o/${org}`, P = `${O}/p/${pid}`, copy = x => structuredClone(x);
/* What the dashboard remembers in the browser (the draft, who looked at what) lives as long as the project it is about: in this tab. */
Object.defineProperty(window, 'localStorage', { get: () => sessionStorage });

/* ---------- the project ---------- */
const DATED = new Set(['created', 'modified', 'date']);
function begin() {
  const p = copy(PRACTICE), late = Date.now() - p.now, day = n => { const d = new Date(Date.now() + n * 86400000); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
  (function move(x) { if (x && typeof x === 'object') for (const k in x) DATED.has(k) && typeof x[k] === 'number' ? x[k] += late : move(x[k]); })([p.items, p.changes, p.comments, p.baselines, p.snapshots]);
  const people = [{ id: 'a', name: 'Student A' }, { id: 'b', name: 'Student B' }], day0 = Date.now() - 6 * 86400000;
  const tickets = p.jira.tickets.map(t => ({ ...t, due: day(t.due), created: day0, updated: day0, moved: day0, sprint: 'Sprint 1' }));
  return { items: Object.fromEntries(p.items.map(e => [e.id, e])), changes: p.changes, comments: p.comments, baselines: p.baselines, snapshots: p.snapshots, files: p.files, labels: [], next: p.next,
    jira: { connected: true, role: 'student', people, tickets: Object.fromEntries(tickets.map(t => [t.key, t])), use: { site: p.jira.site, project: p.jira.project, type: { id: '1', name: 'Task' } } } };
}
let S; try { S = JSON.parse(sessionStorage.getItem(KEPT)); } catch { /* start with a fresh one */ }
if (!S) { S = begin(); sessionStorage.setItem('dashboard-welcome', 'seen'); }
const keep = () => { try { sessionStorage.setItem(KEPT, JSON.stringify(S)); } catch { /* a big file: the project lasts until the page is loaded again */ } };

/* ---------- Innoslate ---------- */
const list = k => schema[k], named = (k, name) => list(k).find(x => x.name === name), inverse = new Map(list('relations').map(r => [r.id, r.inverseId])), above = new Map(list('classes').map(c => [c.id, c.parentId ?? c.parent]));
const family = id => { const out = []; for (; above.has(id) && !out.includes(id); id = above.get(id)) out.push(id); return out; };
const isAction = e => family(e.classId).includes(named('classes', 'Action').id), PARTS = named('relations', 'decomposed by').id;
const allocate = n => Array.from({ length: n }, () => ({ id: ++S.next, globalId: 'I_' + S.next.toString(16).toUpperCase().padStart(12, '0') }));
/* An item as a list of single facts, the way Innoslate's history keeps it. */
const facts = e => !e ? [] : [...[['CLASS_ID', 'classId'], ['NUMBER', 'number'], ['NAME', 'name'], ['DESCRIPTION', 'description']].map(([type, k]) => ({ type, value: String(e[k] || '') })), ...e.labelIds.map(x => ({ type: 'LABEL', identifiers: [x], value: 'ADDED' })),
  ...Object.entries(e.attrs).map(([k, v]) => ({ type: 'ATTRIBUTE', identifiers: [Number(k)], ...(v != null && { value: JSON.stringify(v) }) })), ...e.rels.map(r => ({ type: 'RELATIONSHIP', identifiers: [r.relationId, r.targetId], value: 'ADDED' }))];
function change(was, now, date) {
  const before = facts(was), after = facts(now), has = (l, f) => l.some(x => JSON.stringify(x) === JSON.stringify(f));
  const gone = before.filter(f => ['LABEL', 'RELATIONSHIP'].includes(f.type) && !has(after, f)).map(f => ({ ...f, value: 'REMOVED' }));
  return { id: now.id, username: user, date, type: was ? 'UPDATE' : 'CREATE', originalState: before, changes: [...after.filter(f => !has(before, f)), ...gone] };
}
/* The order of the steps: a child that is not in it comes last, one that is no longer a child goes out, and an item sent without an order has none left. */
function steps(e, had) {
  if (!isAction(e)) return;
  const node = (type, entityGlobalId = null, successor = null) => ({ id: crypto.randomUUID(), entityGlobalId, type, successor, branches: null, branchAssets: null, isGroup: false });
  const kids = new Map(e.rels.filter(r => r.relationId === PARTS).map(r => S.items[r.targetId]).filter(k => k && isAction(k)).map(k => [k.globalId, k])), theirs = new Set(Object.values(S.items).map(x => x.globalId)), seen = new Set();
  const walk = n => {
    if (!n) return n;
    const id = n.entityGlobalId;
    if (theirs.has(id) && !kids.has(id) && n.type === 'SERIAL') return walk(n.successor);
    seen.add(id);
    if (n.branches) n.branches = Object.fromEntries(Object.entries(n.branches).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, walk(v)]));
    if (n.type === 'END') return [...kids.keys()].filter(k => !seen.has(k)).reverse().reduce((after, k) => node(kids.get(k).controlType || 'SERIAL', k, after), n);
    n.successor = walk(n.successor);
    return n;
  };
  if (e.controlStep) e.controlStep = walk(e.controlStep); else if (had) e.controlStep = node('START', null, node('END'));
}
function save(sent) {
  const now = Math.max(Date.now(), (S.changes[0]?.date ?? 0) + 1), key = (id, r) => `${id} ${r.relationId} ${r.targetId}`, all = l => new Map(l.flatMap(e => e.rels.map(r => [key(e.id, r), r.attrs ?? {}])));
  const said = all(sent.map(e => S.items[e.id]).filter(Boolean)), says = all(sent), had = new Set(sent.filter(e => S.items[e.id]?.controlStep).map(e => e.id));
  S.changes.unshift(...sent.map(e => change(S.items[e.id], e, now)));
  for (const e of copy(sent)) {
    const was = S.items[e.id];
    for (const r of e.rels) {   // what a link says changes only when both of its ends say the same
      const far = says.get(`${r.targetId} ${inverse.get(r.relationId)} ${e.id}`) ?? {};
      r.attrs = { ...said.get(key(e.id, r)), ...Object.fromEntries(Object.entries(r.attrs ?? {}).filter(([k, v]) => v != null && v !== '' && far[k] === v)) };
    }
    S.items[e.id] = { ...e, isArchived: false, version: (was?.version ?? 0) + 1, created: was?.created ?? now, createdBy: was?.createdBy ?? user, modified: now, modifiedBy: user };
  }
  for (const e of sent) steps(S.items[e.id], had.has(e.id));
  return sent.map(e => S.items[e.id]);
}
function search(q) {
  const m = /class:"([^"]+)"|class:(\S+)/.exec(q), cls = m && named('classes', m[1] ?? m[2])?.id, words = q.replace(m?.[0] ?? '', '').replace(/order:\S+/, '').replace(/"/g, ' ').toLowerCase().split(/\s+/).filter(Boolean);
  return Object.values(S.items).filter(e => (!m || family(e.classId).includes(cls)) && words.every(w => `${e.name} ${e.number} ${e.description.replace(/<[^>]+>/g, '')}`.toLowerCase().includes(w))).sort((a, b) => a.id - b.id);
}
function comment(c) {
  let old = S.comments.find(x => x.id === c.id); const now = Date.now();
  if (old) Object.assign(old, { resolved: c.resolved, description: c.description ?? old.description }); else S.comments.push(old = { id: 700 + S.comments.length, entityId: c.entityId, projectId: pid, resolved: false, description: c.description, created: now, createdBy: user });
  return Object.assign(old, { modified: now, modifiedBy: user });
}
const info = key => { const f = S.files[key]; return f && { key, name: f.name, mime: f.mime, size: f.size }; }, dataUrl = f => `data:${f.mime || 'application/octet-stream'};base64,${f.data}`;
/* The addresses the pages ask for: [method, address, answer]. */
const ANSWERS = [
  ['GET', `${O}/p`, () => [{ id: pid, name: PRACTICE.name, modified: S.changes[0]?.date, modifiedBy: S.changes[0]?.username }]],
  ['GET', `${O}/folders`, () => []],
  ['GET', P, () => ({ id: pid, name: PRACTICE.name, description: '' })],
  ['GET', `${P}/schema`, () => ({ ...schema, labels: [...schema.labels, ...S.labels] })],
  ['POST', `${P}/schema`, (q, body) => { S.labels.push(...body.labels); return {}; }],
  ['GET', `${P}/entities/counts`, () => { const n = {}; for (const e of Object.values(S.items)) n[e.classId] = (n[e.classId] ?? 0) + 1; return n; }],
  ['GET', `${P}/entities/changes`, q => S.changes.slice(+q.get('offset'), +q.get('offset') + +q.get('limit'))],
  ['GET', `${P}/baselines`, () => S.baselines],
  ['GET', `${P}/baselines/([^/]+)/snapshot`, (q, body, id) => S.snapshots[id]],
  ['GET', `${P}/comments`, () => S.comments],
  ['GET', `${P}/users`, () => PRACTICE.users],
  ['GET', `${O}/roles`, () => PRACTICE.roles],
  ['GET', '/api/v4/user', () => ({ username: user, email: S.jira.role === 'instructor' ? 'coach@habib.edu.pk' : 'ab12345@st.habib.edu.pk' })],
  ['GET', `${O}/entities`, q => search(q.get('query')).slice(+q.get('offset'), +q.get('offset') + +q.get('limit'))],
  ['POST', `${O}/entities`, (q, body) => save(body)],
  ['GET', `${O}/entities/([^/]+)`, (q, body, id) => S.items[id] ? [S.items[id]] : []],
  ['POST', `${P}/intelligence`, (q, body) => {   // two of its checks are enough to practise with
    const all = Object.values(S.items), run = [...body.errorsToCheck, ...body.warningsToCheck], name = e => schema.classes.find(c => c.id === e.classId)?.name, hits = { 'Global.6': all.filter(e => !e.rels?.length), 'Action.18': all.filter(e => name(e) === 'Action' && !e.rels?.some(r => ['Requirement'].includes(name(S.items[r.targetId] ?? {})))) };
    return { filePath: '', result: { checksRan: run, classCountsById: {}, duration: 1, startDate: Date.now(), issues: Object.entries(hits).filter(([no]) => run.includes(no)).flatMap(([no, list]) => list.map(e => ({ id: `${no}@${e.id}`, number: no, entityId: e.id, relatedEntityIds: [] }))) } };
  }],
  ['POST', `${O}/allocate_ids`, q => allocate(+q.get('count'))],
  ['POST', `${O}/comments`, (q, body) => body.map(comment)],
  ['PUT', `${O}/comments`, (q, body) => body.map(comment)],
  ['GET', `${O}/files/([^/]+)`, (q, body, key) => info(key)],
];
function request({ method = 'GET', url, body }) {
  const u = new URL(url), q = u.searchParams;
  for (const [how, path, answer] of ANSWERS) {
    const m = how === method && new RegExp(`^${path}$`).exec(u.pathname); if (!m) continue;
    const value = answer(q, body && JSON.parse(body), decodeURIComponent(m[1] ?? '')); if (method !== 'GET') keep();
    return value === undefined ? { status: 404, text: '{}' } : { status: 200, text: JSON.stringify(value) };
  }
  console.error('The practice project has no answer for', method, u.pathname);
  return { status: 404, text: '{}' };
}
/* Whatever would lead out of the practice project. The page around this one says what would happen for real. */
const outside = what => { parent.postMessage({ outside: what }, '*'); return true; };
/* What the screens of screens.js read and write. */
const INSIDE = named('relations', 'decomposes').id;
const STORE = {
  item: id => S.items[id], property: (e, name) => schema.properties.find(p => p.name === name && family(e.classId).includes(p.classId)), save: l => { save(l); keep(); },
  inside: e => e.rels.filter(r => r.relationId === PARTS).map(r => S.items[r.targetId]).filter(x => x && x.classId === e.classId),
  blank: (up, n) => ({ ...copy(up), ...allocate(1)[0], number: `${up.number}.${n}`, name: '', description: '', labelIds: [], attrs: {}, rels: [], diagrams: {} }),
  link: (up, made) => [{ ...copy(up), rels: [...up.rels, ...made.map(e => ({ relationId: PARTS, targetId: e.id, attrs: {} }))] }, ...made.map(e => ({ ...e, rels: [{ relationId: INSIDE, targetId: up.id, attrs: {} }] }))],
};
const fileOf = url => S.files[decodeURIComponent(/\/files\/([^/?]+)/.exec(url)[1])];
function innoslate(m) {
  if (m === 'where') return `${base}/${org}/p/${pid}`;
  if (m.requests) return m.requests.map(request);
  if (m.upload) { const { name, type, data } = m.upload, key = `${pid}-${allocate(1)[0].id}`; S.files[key] = { name, mime: type, size: atob(data).length, data }; keep(); return { status: 200, text: JSON.stringify([{ key, name, mimeType: type, projectId: pid }]) }; }
  if (m.picture) { const f = fileOf(m.picture); return f && /^image\//.test(f.mime) ? dataUrl(f) : null; }
  if (m.download) { const f = fileOf(m.download.url); if (f?.data) Object.assign(document.createElement('a'), { href: dataUrl(f), download: m.download.name }).click(); return !!f; }
  if (m.show) return SCREENS.open(new URL(m.show.url).pathname, m.show.words, STORE) ?? outside(m.show.words || 'Innoslate');
  if ('leave' in m) return outside('Innoslate');
  return true;
}
addEventListener('click', ev => { const a = ev.target.closest?.('a[href]'); if (a && /^https?:$/.test(a.protocol) && a.origin !== location.origin) { ev.preventDefault(); outside(/\/browse\//.test(a.href) ? 'Jira' : /practice\.invalid/.test(a.href) ? 'Innoslate' : a.href); } }, true);

/* ---------- Jira, answered at the same place as extension/jira.js ---------- */
const no = (message, more) => { throw Object.assign(new Error(message), more); }, TASK = { id: '1', name: 'Task' };
const status = () => { const { connected, use } = S.jira; return { ready: true, connected, mark: connected ? 'practice' : '', ended: null, use, redirect: '' }; }, address = key => `${PRACTICE.jira.site.url}/browse/${key}`;
const JOBS = {
  status, awake: () => null, written: () => null, sites: () => [PRACTICE.jira.site], projects: () => [PRACTICE.jira.project], types: () => [{ ...TASK, needs: [] }],
  connect() { S.jira.connected = true; return status(); }, disconnect() { S.jira.connected = false; return status(); }, choose({ use }) { S.jira.use = use; return status(); },
  me: () => ({ id: 'a', name: 'Student A', ...(S.jira.role === 'instructor' && { id: 'coach', name: 'Coach' }) }),
  form: () => ({ people: S.jira.people, owner: true, due: true, text: true, unread: false, must: { owner: false, due: false }, open: {}, missing: [] }),
  create({ item, owner, due }) {
    const now = Date.now(), key = `ALERT-${1 + Math.max(0, ...Object.keys(S.jira.tickets).map(k => +k.split('-')[1]))}`;
    S.jira.tickets[key] = { key, name: item.name, owner: owner ?? '', status: 'To Do', stage: 'new', due: due ?? '', created: now, updated: now, moved: now, sprint: '' };
    return { key, url: address(key), warning: '' };
  },
  join({ key }) { return S.jira.tickets[key] ? { key, url: address(key), warning: '' } : no('Jira could not find that, or your account cannot see it.'); },
  tickets: ({ keys }) => Object.fromEntries(keys.map(k => S.jira.tickets[k]).filter(Boolean).map(t => [t.key, { ...t, ownerId: t.owner, owner: S.jira.people.find(p => p.id === t.owner)?.name ?? '', closed: t.stage === 'done' }])),
};
function jira(job, more) { try { const value = JOBS[job](more ?? {}); keep(); return { value }; } catch (e) { return { error: e.message }; } }

const chrome = { runtime: { id: 'practice', getURL: page => new URL(page, location.href).href, sendMessage: async m => structuredClone(m.jira ? jira(m.jira, m.with) : { value: await innoslate(m.pass) }) } };
Object.defineProperty(window, 'chrome', { value: chrome });
/* For the guides. as: who is looking, 'student' or 'instructor'. id: the item with that number. */
window.Practice = { as(role) { S.jira.role = role; keep(); }, id: number => Object.values(S.items).find(e => number && e.number === number)?.id };
if (!sessionStorage.getItem(KEPT)) keep();
})();
