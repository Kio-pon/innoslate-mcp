// The project as it was on an earlier day, and what is new, changed or gone since then. Draws nothing.
// Innoslate keeps every change with the item as it was before it. So the whole project can be put back together for any day, also functions, parts, risks and items that were deleted.
// A baseline is the official copy of one document. Where there is one, its items are taken from it.
(() => {
const { KINDS } = window.Chain;
const { textOf, nameOf, ownName, short, day, FIELD_WORDS, byNumber } = window.Kit;

/* ---------- which day ---------- */
/* { id, name, date, copies: [baseline], gate }. date: the moment, in milliseconds. copies: the baselines that belong to it, one for each document. */
const dayStart = text => new Date(text + 'T00:00').getTime(), isoDay = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const onDay = text => ({ id: 'day:' + text, name: day(dayStart(text)), date: dayStart(text), copies: [] });
const gateOf = name => Number(/\bgate\s*(\d)\b/i.exec(name)?.[1]) || null;
/* Baselines of several documents that have the same name were made for the same occasion. Of one document the newest counts. A test round is a baseline too, but no milestone. */
function occasions(list) {
  const by = new Map();
  for (const b of [...list].sort((a, b) => b.created - a.created)) {
    const key = b.name.trim().toLowerCase(), at = by.get(key) ?? by.set(key, { id: 'base:' + key, name: `${b.name.trim()}, ${day(b.created)}`, date: b.created, copies: [], gate: gateOf(b.name) }).get(key);
    if (!at.copies.some(c => c.key === b.key)) at.copies.push(b);
  }
  return [...by.values()];
}
/* When a file for a gate was last made in this browser. It is all a team without baselines has to go by, besides picking a day. */
const filed = app => 'project-gate-made:' + app.ctx.home;
const readFiled = app => { try { return JSON.parse(localStorage.getItem(filed(app))) ?? {}; } catch { return {}; } };
const handedIn = (app, gate) => { try { localStorage.setItem(filed(app), JSON.stringify({ ...readFiled(app), [gate]: Date.now() })); } catch { /* private window */ } };
const byFile = app => Object.entries(readFiled(app)).filter(([, t]) => Number.isFinite(t)).map(([gate, t]) => ({ id: 'file:' + gate, name: `your last file for Gate ${gate}, ${day(t)}`, date: t, copies: [], gate: Number(gate) }));

const kept = new WeakMap();   // for each state of the project: what has been read already
const store = app => { const k = app.model.key; return kept.get(k) ?? kept.set(k, new Map()).get(k); };
/* Reads once, and gives the answer straight away the next time: { now } or { soon }. */
function once(app, key, read) {
  const s = store(app); let x = s.get(key);
  if (!x) { s.set(key, x = {}); x.soon = read().then(v => (x.now = v, v), e => { s.delete(key); throw e; }); }
  return x;
}
/* Every day to choose from, newest first. closed: Innoslate did not show its baselines. */
function points(app) {
  const x = once(app, 'baselines', () => connector.baselines().then(list => ({ list: occasions(list.filter(b => !window.Rounds.isRound(b))), closed: false }), () => ({ list: [], closed: true }))), all = v => ({ ...v, list: [...v.list, ...byFile(app)].sort((a, b) => b.date - a.date) });
  return x.now ? { now: all(x.now) } : { soon: x.soon.then(all) };
}
/* The last milestone: for the file of a gate, the newest one of an earlier gate. */
const last = (list, gate) => { const by = list.filter(p => p.gate && (!gate || p.gate < gate)); return by.find(p => p.copies.length) ?? by[0] ?? (gate ? null : list[0]) ?? null; };
/* The same day on the page and in the window of the gate file, once somebody has picked one. */
const picked = (app, list) => { const p = app.state.since; return p && (list.find(x => x.id === p.id) ?? (p.id.startsWith('day:') ? p : null)); };

/* ---------- the project then ---------- */
const DRAWN = new Set(['DIAGRAM_LAYOUT', 'CONTROL_STEP', 'BRANCHES']);
const value = v => { try { return v == null ? null : JSON.parse(v); } catch { return v; } };
/* An item as the history describes it: a list of single facts. */
function itemOf(id, facts) {
  const one = type => facts.find(f => f.type === type)?.value ?? '', all = type => facts.filter(f => f.type === type && f.value !== 'REMOVED');
  return { id, classId: Number(one('CLASS_ID')), number: one('NUMBER'), name: one('NAME'), html: one('DESCRIPTION'), labelIds: all('LABEL').map(f => f.identifiers[0]), attrs: Object.fromEntries(all('ATTRIBUTE').map(f => [f.identifiers[0], value(f.value)])),
    rels: all('RELATIONSHIP').map(f => ({ relationId: f.identifiers[0], targetId: f.identifiers[1] })), diagrams: {} };
}
/* items: the project as it is saved now. rows: every change since the day, newest first. copies: the items of its baselines. */
function rebuild(items, rows, date, copies = []) {
  const first = new Map(), drawn = new Set(), then = new Map();
  for (const c of rows) { first.set(c.id, c); if ((c.changes ?? []).some(f => DRAWN.has(f.type))) drawn.add(c.id); }   // the oldest one since that day stays
  for (const [id, c] of first) if (c.type !== 'CREATE' && c.originalState?.length) then.set(id, itemOf(id, c.originalState));
  for (const e of items) if (!first.has(e.id) && !(e.created > date)) then.set(e.id, e);
  const known = new Set([...items.map(e => e.id), ...first.keys()]);
  for (const e of copies) if (known.has(e.id)) then.set(e.id, e);   // a copied project also brings baselines with the numbers of the old project's items: those say nothing about this one
  return { items: [...then.values()], drawn };
}
const then = (app, since) => once(app, 'then:' + since.id + since.date, async () => {
  const [rows, ...copies] = await Promise.all([connector.changesSince(since.date), ...since.copies.map(c => connector.snapshot(c.id))]);
  await window.Rounds.ready();   // which results the tests had, then and now
  return { ...rebuild(app.model.items, rows, since.date, copies.flat()), date: since.date };
});

/* ---------- numbers a gate has approved ---------- */
/* The number every item had in the newest baseline that holds it. Read after the page is drawn, once for each reading of the project. Baselines of a copied project name documents that are not here, and those are left out. */
const shots = new Map(), shot = id => shots.get(id) ?? shots.set(id, connector.snapshot(id).catch(e => { shots.delete(id); throw e; })).get(id);
let held = '';
function hold(app) {
  const x = once(app, 'approved', async () => {
    const here = new Set(app.model.items.map(e => String(e.id))), list = (await connector.baselines()).filter(b => !window.Rounds.isRound(b) && here.has(String(b.key))).sort((a, b) => a.created - b.created), all = new Map();
    for (const [b, items] of await Promise.all(list.map(async b => [b, await shot(b.id)]))) for (const e of items) if (e.number.trim()) all.set(e.id, { number: e.number.trim(), name: nameOf(e), in: b.name.trim() || 'A baseline' });
    return all;
  });
  x.soon.then(all => {
    const now = app.ctx.home + JSON.stringify([...all]); if (now === held) return;
    const was = held; held = now; window.Naming.hold(all); app.recount(); if (all.size || was) window.Rounds.redraw(app);
  }, () => { /* the milestones page says that the baselines are closed */ });
}

/* ---------- what is different ---------- */
/* In the order of the course. A document is only the cover of its items, and a heading only their title, so neither is listed. */
const ORDER = [...window.Flow.PATH.map(p => p[0]), ...Object.keys(KINDS)].filter((k, i, all) => all.indexOf(k) === i && !['documents', 'headings'].includes(k));
const TITLED = new Set(['studies', 'files']);   // their text is a table or a remark, so they go by their name
const flat = t => String(t ?? '').replace(/\s+/g, ' ').trim();
const sayOf = (e, kind) => TITLED.has(kind) || !textOf(e) ? nameOf(e) : (KINDS[kind].nameExample || ownName(e)) && textOf(e) !== nameOf(e) ? `${nameOf(e)}. ${textOf(e)}` : textOf(e);

/* { added, changed, removed }, each a list of { e, kind, one, was, diffs: [{ what, was, now, unkept }] }. unkept: Innoslate does not say what it was. */
function compare(app, was) {
  const { S } = app.ctx, g = window.Graph.build(app.ctx.items, S, null, undefined, window.Rounds.earlier(app)), old = window.Graph.build(was.items, S, null, undefined, window.Rounds.asOf(was.date)), links = window.Office.linkReader({ ctx: { g, S } }), oldLinks = window.Office.linkReader({ ctx: { g: old, S } });
  const out = { added: [], changed: [], removed: [] }, place = x => ORDER.indexOf(x.kind), sorted = l => l.sort((a, b) => place(a) - place(b) || byNumber(a.e, b.e)), linked = kind => window.Office.TEMPLATES.includes(kind) ? window.Office.linkColumns(kind) : [];
  const labels = (x, e) => x.labels(e).map(window.Chain.ownLabel).sort().join(', '), field = (x, e, n) => flat(window.Office.valueText(x.attr(e, n)));
  for (const e of app.ctx.items) {
    const kind = g.kind(e), b = old.byId.get(e.id); if (!ORDER.includes(kind)) continue;
    if (!b) { out.added.push({ e, kind, one: g.callOf(e), from: linked(kind).slice(0, 1).flatMap(c => links(kind)(e, c.key).map(x => x.item)) }); continue; }
    if (b === e) continue;
    const diffs = [], add = (what, was, now) => { if (was !== now) diffs.push({ what, was, now }); };
    add('Number', b.number.trim(), e.number.trim());
    const texts = [flat(textOf(b)), flat(textOf(e))];
    if (texts[0] === texts[1] || KINDS[kind].nameExample || ownName(e)) add('Name', flat(b.name), flat(e.name));
    add('Text', ...texts);
    for (const c of linked(kind)) {   // one column can hold links that mean different things, so each is told by its own word
      const read = (x, reader, item) => reader(kind)(item, c.key).map(l => [l.item, c.to.get(x.kind(l.item))?.word ?? c.head]), x = read(old, oldLinks, b), y = read(g, links, e), of = (l, w) => l.filter(z => z[1] === w).map(z => z[0]).sort(byNumber), ids = l => l.map(z => z.id).join();
      for (const w of new Set([...x, ...y].map(z => z[1]))) if (ids(of(x, w)) !== ids(of(y, w))) diffs.push({ what: w === 'From' ? 'Comes from' : w, was: of(x, w).map(short).join(', '), now: of(y, w).map(short).join(', ') });
    }
    add(KINDS[kind].labelTitle ?? 'Type', labels(old, b), labels(g, e));
    /* A test round empties the live plan. That is no change of the results, so those are compared by the rule for results. */
    const test = ['tests', 'validation'].includes(kind), then = test && old.result(b), now = test && g.result(e);
    if (test && then.status !== now.status) add('Status', old.sayResult(b), g.sayResult(e));
    if (test) add(FIELD_WORDS['Actual Result'], flat(then.actual), flat(now.actual));
    for (const n of [...(KINDS[kind].fields ?? []), ...(KINDS[kind].unasked ?? [])]) if (!test || !['Status', 'Actual Result'].includes(n)) add(FIELD_WORDS[n] ?? n, field(old, b, n), field(g, e, n));
    if (kind === 'files' && g.attr(e, 'File') !== old.attr(b, 'File')) diffs.push({ what: 'File', unkept: true, now: 'Another file was uploaded.' });
    if (was.drawn.has(e.id)) diffs.push({ what: 'Diagram', unkept: true, now: 'Redrawn. Compare it in Innoslate.' });
    if (diffs.length) out.changed.push({ e, kind, one: g.callOf(e), was: b, diffs });
  }
  for (const b of was.items) if (!g.byId.has(b.id) && ORDER.includes(old.kind(b))) out.removed.push({ e: b, kind: old.kind(b), one: old.callOf(b) });
  Object.values(out).forEach(sorted);
  return out;
}
/* What is different since that day, drafts included: { now } or { soon }. */
function since(app, day) {
  const x = then(app, day), say = was => { const seen = app.ctx.compared ??= new Map(); if (!seen.has(day.id)) seen.set(day.id, compare(app, was)); return seen.get(day.id); };
  return x.now ? { now: say(x.now) } : { soon: x.soon.then(say) };
}
const total = d => d.added.length + d.changed.length + d.removed.length;
const words = d => total(d) ? window.Kit.andList([[d.added, 'new'], [d.changed, 'changed'], [d.removed, 'removed']].filter(([l]) => l.length).map(([l, w]) => `${window.OverviewUI.fmtNum(l.length)} ${w}`)) : 'nothing changed';

/* ---------- as tables, for a file ---------- */
const upper = s => s[0].toUpperCase() + s.slice(1), what = x => upper(x.one);
/* marks: words that went are struck out and new ones are bold. A list for Excel has plain cells. */
function sections(d, marks = true) {
  const cells = (was, now) => !marks || !was || !now ? [was || 'Nothing', now || 'Nothing'] : [window.Office.wordsGone(was, now).map(r => ({ t: r.t, s: r.out })), window.Office.wordsGone(now, was).map(r => ({ t: r.t, b: r.out }))];
  return [
    { title: 'New', head: ['Number', 'What it is', 'What it says', 'Comes from'], rows: d.added.map(x => [x.e.number, what(x), sayOf(x.e, x.kind), x.from.map(short).join(', ')]) },
    { title: 'Changed', text: marks ? 'Removed words are crossed out. New words are bold.' : '', head: ['Number', 'What it is', 'What changed', 'Before', 'Now'], rows: d.changed.flatMap(x => x.diffs.map(f => [short(x.e), what(x), f.what, ...(f.unkept ? ['Not kept', f.now] : cells(f.was, f.now))])) },
    { title: 'Removed', head: ['Number', 'What it is', 'What it said'], rows: d.removed.map(x => [x.e.number, what(x), sayOf(x.e, x.kind)]) },
  ].filter(s => s.rows.length);
}
window.Past = { hold, points, last, picked, onDay, isoDay, since, then, rebuild, compare, total, words, sections, handedIn, sayOf, what };
})();
