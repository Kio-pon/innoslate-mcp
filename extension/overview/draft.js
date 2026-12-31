// Everything the student has changed but not saved. Pages show the project with these changes on top; nothing here reaches Innoslate until the save.
(() => {
const EMPTY = { create: [], update: [], link: [], unlink: [], seq: 0, sent: {}, went: {} };   // sent: temporary id -> the id it has in Innoslate, if the last save arrived. went: id -> the drawing that save had of it
let made = {};   // temporary id -> { id, version } of what this browser saved. A window that was open in another tab meanwhile still has the temporary one
let d = structuredClone(EMPTY), past = [], place = '', lost = 0, kept = null, unkept = false;   // kept: what this browser has stored, as far as this page knows. unkept: it would not take the last change

const isNew = id => typeof id === 'string';
const size = (x = d) => x.create.length + x.update.length + x.link.filter(l => !l.quiet).length + x.unlink.length;
function store() {
  const now = size() ? JSON.stringify(d) : null;
  try { now ? localStorage.setItem(place, now) : localStorage.removeItem(place); kept = now; unkept = false; } catch { unkept = !!now; }   // full, or a private window: the draft lives as long as the page, and the bar says so
}
/* What each entry of a kept draft must look like. A draft from another version of the extension, or a damaged one, keeps the entries that still make sense. */
const end = v => typeof v === 'string' || Number.isFinite(v), ends = l => end(l?.a) && end(l?.b) && Number.isFinite(l.rel) && Number.isFinite(l.back), object = v => !!v && typeof v === 'object' && !Array.isArray(v);
const drawing = w => w === undefined || object(w) && object(w.layouts) && Object.values(w.layouts).every(t => typeof t === 'string') && typeof w.from === 'string' && (w.chain === undefined || object(w.chain));
const FITS = {
  create: c => typeof c?.key === 'string' && Number.isFinite(c.classId) && ['number', 'name', 'html'].every(k => typeof c[k] === 'string') && Array.isArray(c.labelIds) && (c.asks === undefined || Array.isArray(c.asks) && c.asks.every(n => typeof n === 'string')) && object(c.attrs) && drawing(c.drawing),
  update: u => Number.isFinite(u?.id) && object(u.set) && (!('attrs' in u.set) || object(u.set.attrs)) && (!('labelIds' in u.set) || Array.isArray(u.set.labelIds)) && drawing(u.set.drawing),
  link: ends, unlink: ends,
};
const last = () => Math.max(0, ...Object.keys(made).map(k => Number(k.split(':')[1]) || 0));   // no key is used twice, also when the draft was empty in between
/* The id an item has now. */
const real = id => isNew(id) && !d.create.some(c => c.key === id) ? made[id]?.id ?? id : id;
function read() {
  d = structuredClone(EMPTY); lost = 0; kept = null;
  try { const was = JSON.parse(localStorage.getItem(place + ':made')); made = object(was) ? Object.fromEntries(Object.entries(was).filter(([, x]) => Number.isFinite(x?.id))) : {}; } catch { /* what this page knows stays */ }
  d.seq = last();
  try { kept = localStorage.getItem(place); } catch { return; }
  if (!kept) return;
  let was; try { was = JSON.parse(kept); } catch { was = null; }
  for (const k in FITS) { const list = Array.isArray(was?.[k]) ? was[k] : []; d[k] = list.filter(FITS[k]); lost += list.length - d[k].length; }
  if (!was || (!size() && !lost)) lost ||= was && Object.keys(FITS).every(k => Array.isArray(was[k])) ? 0 : 1;
  d.seq = Math.max(last(), Number(was?.seq) || 0, ...d.create.map(c => Number(c.key.split(':')[1]) || 0));
  if (object(was?.sent)) d.sent = Object.fromEntries(Object.entries(was.sent).filter(([, id]) => Number.isFinite(id)));
  if (object(was?.went)) d.went = Object.fromEntries(Object.entries(was.went).filter(([, w]) => object(w) && drawing(w)));
  if (lost) try { localStorage.setItem(place + ':unread', kept); } catch { /* nowhere to put it */ }
}
/* Another tab may have changed or saved the draft. Every change begins from what is stored, so no tab overwrites another. While the browser refuses to store, only this page has all of it. */
function fresh() {
  let now; try { now = localStorage.getItem(place); } catch { return false; }
  if (now === kept || unkept) return false;
  const { seq } = d; read(); d.seq = Math.max(d.seq, seq); past = []; return true;
}
/* An earlier state of the draft. What went to Innoslate since then stays known. */
function restore(was) { const { seq, sent, went } = d; d = JSON.parse(was); d.seq = Math.max(d.seq, seq); d.sent = sent; d.went = went; }
let open = 0;   // inside a batch: one step to undo and one write, however many changes
const remember = was => { past.push(was); if (past.length > 100) past.shift(); };
/* The item as its drawing in the draft leaves it. */
function drawn(e) {
  const w = e.drawing; if (!w) return;
  if (w.chain) { e.chain = w.chain; e.steps = window.connector.stepsOf(w.chain); } if (w.ours) e.ours = w.ours;
  e.diagrams = { ...e.diagrams }; for (const [type, layout] of Object.entries(w.layouts)) e.diagrams[type] = { image: null, modified: null, ...e.diagrams[type], layout };
}
function change(fn) { if (open) return void fn(); fresh(); remember(JSON.stringify(d)); fn(); store(); }

const Draft = {
  isNew, size, real,
  open(home) { place = 'project-draft:' + home; past = []; read(); },
  unkept: () => unkept, fresh,
  /* How many changes of a kept draft could not be opened. */
  lost: () => lost, seen() { lost = 0; store(); },
  canUndo: () => past.length > 0,
  undo() { fresh(); if (past.length) { restore(past.pop()); store(); } },
  /* A save begins. now: the part of the draft that goes out. Gives back what the save calls with the ids its new items get, right before it is sent.
     All of it stays in the draft, marked, until it is known to have arrived. The page can be closed in between. */
  sending(now) {
    const out = new Set(Object.keys(FITS).flatMap(k => now[k])); for (const k in FITS) for (const x of d[k]) if (out.has(x)) x.sent = true; else delete x.sent;
    d.went = Object.fromEntries(now.update.filter(u => u.set.drawing).map(u => [u.id, u.set.drawing]));
    store(); return ids => { fresh(); d.sent = ids; store(); };
  },
  /* The items to look at to know whether an earlier save arrived. None when every save was answered. */
  unsure: () => [...new Set([...Object.values(d.sent), ...Object.keys(d.went).map(Number), ...d.update.filter(u => u.sent).map(u => u.id), ...[...d.link, ...d.unlink].filter(l => l.sent).flatMap(l => [l.a, l.b])])].filter(id => !isNew(id)),
  /* Takes out of the draft what is in Innoslate now. items: those items as they were read back. sure: Innoslate confirmed the save. Without that, a new item that is there says that all of the save arrived, because Innoslate saves all or nothing.
     What was changed after it was sent stays, as a change of the saved item. Gives { done, ids }: whether the save arrived, and temporary id -> real id. */
  landed(items, sure = false) {
    fresh();
    const { says, drawnMark } = window.connector, byId = new Map(items.map(e => [e.id, e])), ids = Object.fromEntries(Object.entries(d.sent).filter(([, id]) => sure || byId.has(id))), all = sure || Object.keys(ids).length > 0;
    const moved = l => ({ ...l, a: ids[l.a] ?? l.a, b: ids[l.b] ?? l.b }), tied = l => !!byId.get(l.a)?.rels.some(r => r.relationId === l.rel && r.targetId === l.b && Object.entries(l.of ?? {}).every(([k, v]) => typeof v !== 'string' || r.attrs?.[k] === v)), out = (l, so) => l.sent && !isNew(l.a) && !isNew(l.b) && (all || so);
    /* A drawing names its boxes in text, with the temporary ids of the new ones. */
    const named = v => JSON.parse(JSON.stringify(v).replace(/"new:\d+(?=\\*")/g, k => byId.get(ids[k.slice(1)])?.gid ? '"' + byId.get(ids[k.slice(1)]).gid : k));
    const since = d.create.filter(c => c.key in ids && !c.sent).flatMap(c => {
      const id = ids[c.key], e = byId.get(id), set = Object.fromEntries(['number', 'name', 'html', 'attrs', ...(c.asks ? [] : ['labelIds']), ...(c.branches ? ['branches'] : [])].filter(k => !e || !says(e, { [k]: c[k] })).map(k => [k, c[k]]));
      if (e && c.drawing && !says(e, { drawing: named(c.drawing) })) set.drawing = { ...c.drawing, from: drawnMark(e) };
      return Object.keys(set).length ? [{ id, version: e?.version, set }] : [];
    });
    /* A drawing that went on after it was sent goes on from the one that arrived, or it would look as if somebody else had changed it. */
    const came = id => { const e = byId.get(Number(id)); return !!e && says(e, { drawing: named(d.went[id]) }); };
    for (const u of d.update) if (u.set.drawing && !u.sent && d.went[u.id] && came(u.id)) u.set.drawing.from = drawnMark(byId.get(u.id));
    const next = { create: d.create.filter(c => !(c.key in ids)).map(c => all ? { ...c, waited: true } : c), update: [...d.update.filter(u => !(u.sent && (all || byId.has(u.id) && says(byId.get(u.id), u.set)))), ...since], link: d.link.map(moved).filter(l => !out(l, tied(l))), unlink: d.unlink.map(moved).filter(l => !out(l, !tied(l))) };
    const done = all || !Object.keys(d.sent).length && !Object.keys(FITS).some(k => next[k].some(x => x.sent)) && Object.keys(d.went).every(came);
    if (done) {
      for (const x of [...next.create, ...next.update.map(u => u.set)]) if (x.drawing) x.drawing = named(x.drawing);
      Object.assign(made, Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, { id, version: byId.get(id)?.version }])));
      try { localStorage.setItem(place + ':made', JSON.stringify(Object.fromEntries(Object.entries(made).slice(-500)))); } catch { /* only this page knows then */ }   // before the draft, because that is what the other tab waits for
      d = { ...next, seq: d.seq, sent: {}, went: {} }; past = []; store();
    }
    return { done, ids };
  },
  /* Innoslate refused to add some labels: { now, later }. What asks for one waits, with the new items inside it and every link to those. The rest can be saved now.
     refused: [{ name, classId }]. REL: the ids of the links that say where an item is kept. */
  part(refused, { parent, source }) {
    const docs = new Set(d.create.filter(c => c.asks?.some(n => refused.some(r => r.name === n && r.classId === c.classId))).map(c => c.key)), waits = new Set(docs);
    const kept = d.link.flatMap(l => [[l.a, l.rel, l.b], [l.b, l.back, l.a]]).filter(([, rel, to]) => rel === parent || rel === source && docs.has(to));   // [item, link, what it is kept in]
    for (let n = 0; n !== waits.size;) { n = waits.size; for (const [e, , to] of kept) if (isNew(e) && waits.has(to)) waits.add(e); }
    /* An item that moves into something that waits stays where it is until then, or it would be in no document at all. */
    const stays = (e, rel) => kept.some(k => k[0] === e && k[1] === rel && waits.has(k[2])), held = l => waits.has(l.a) || waits.has(l.b), split = (list, wait) => [list.filter(x => !wait(x)), list.filter(wait)];
    const create = split(d.create, c => waits.has(c.key)), link = split(d.link, held), unlink = split(d.unlink, l => held(l) || stays(l.a, l.rel) || stays(l.b, l.back));
    return { now: { create: create[0], update: d.update, link: link[0], unlink: unlink[0] }, later: { create: create[1], update: [], link: link[1], unlink: unlink[1] } };
  },
  /* Several changes that belong together, undone in one step. step: false for what the dashboard puts right by itself, which is no step of the student. */
  batch(fn, step = true) {
    if (open) return fn();
    fresh(); const before = JSON.stringify(d); open++;
    try { fn(); } catch (e) { restore(before); throw e; } finally { open--; }
    if (step) remember(before); store();
  },
  add(item) {   // { classId, number, name, html, labelIds, asks, attrs } -> its temporary id. asks: names of labels the project does not have yet
    const key = item.key ?? `new:${d.seq + 1}`;
    change(() => { d.seq = Math.max(d.seq, Number(key.slice(4))); d.create.push({ labelIds: [], attrs: {}, html: '', ...item, key }); });
    return key;
  },
  edit(item, set) {
    change(() => {
      const id = real(item.id), version = id === item.id ? item.version : made[item.id].version, c = d.create.find(c => c.key === id);
      if (c) { delete c.sent; return void Object.assign(c, set, { attrs: { ...c.attrs, ...set.attrs } }); }
      let u = d.update.find(u => u.id === id);
      if (!u) d.update.push(u = { id, version, set: {} });
      delete u.sent; Object.assign(u.set, set, set.attrs ? { attrs: { ...u.set.attrs, ...set.attrs } } : {});
    });
  },
  /* quiet: a link that only files a new item in its document, so it is not counted as a change of its own. */
  link(from, rel, to, back, quiet = false, of) {   // of: what the link itself says, like Trigger
    const same = l => (l.a === from && l.rel === rel && l.b === to) || (l.a === to && l.rel === back && l.b === from);
    change(() => { from = real(from); to = real(to); const n = d.unlink.length; d.unlink = d.unlink.filter(l => !same(l)); const had = d.link.find(same); if (had) { if (of) { had.of = of; delete had.sent; } } else if (d.unlink.length === n || of) d.link.push({ a: from, rel, b: to, back, quiet, ...(of && { of }) }); });
  },
  /* What the link says is as Innoslate has it again. there: the link itself is in Innoslate too, so nothing of it is left to save. */
  unsay(from, rel, to, back, there) {
    const same = l => (l.a === from && l.rel === rel && l.b === to) || (l.a === to && l.rel === back && l.b === from);
    change(() => { from = real(from); to = real(to); if (there) d.link = d.link.filter(l => !same(l)); else { const had = d.link.find(same); if (had) { delete had.of; delete had.sent; } } });
  },
  unlink(from, rel, to, back) {
    const same = l => (l.a === from && l.rel === rel && l.b === to) || (l.a === to && l.rel === back && l.b === from);
    change(() => { from = real(from); to = real(to); const n = d.link.length; d.link = d.link.filter(l => !same(l)); if (d.link.length === n && !d.unlink.some(same)) d.unlink.push({ a: from, rel, b: to, back }); });
  },
  drop(key) { change(() => { d.create = d.create.filter(c => c.key !== key); d.link = d.link.filter(l => l.a !== key && l.b !== key); }); },
  data: () => d,
  /* For the drawing page, which writes all it has changed on top of the draft it began with. joined: one more letter of the same word, so one step to undo. */
  mark: () => JSON.stringify(d),
  redraw(mark, fn, joined) { if (joined && past.length) { const first = past.pop(); this.batch(() => { this.back(mark); fn(); }); past.pop(); remember(first); } else this.batch(() => { this.back(mark); fn(); }); },
  back(mark) { change(() => restore(mark)); },
  /* After somebody else changed an item: keep what the student typed, on top of the new version. */
  rebase(items) {
    fresh();
    const byId = new Map(items.map(e => [e.id, e])), there = id => isNew(id) || byId.has(id);
    d.update = d.update.filter(u => byId.has(u.id)); for (const u of d.update) u.version = byId.get(u.id).version;
    d.link = d.link.filter(l => there(l.a) && there(l.b)); d.unlink = d.unlink.filter(l => there(l.a) && there(l.b));
    store();
  },
  forSave: ({ now, later } = { now: d }) => ({ create: now.create, update: now.update, link: now.link.map(l => l.of ? [l.a, l.rel, l.b, l.of] : [l.a, l.rel, l.b]), unlink: now.unlink.map(l => [l.a, l.rel, l.b]), later: later?.create }),
  /* The project as it will be after the save. */
  apply(items) {
    if (!size()) return items;
    const all = new Map(items.map(e => [e.id, e])), touch = (id, mark) => { const e = all.get(id); if (e) { const c = { ...e, rels: e.rels.slice(), draft: e.draft ?? mark }; all.set(id, c); return c; } };
    for (const c of d.create) { const e = { ...c, id: c.key, gid: c.key, rels: [], draft: 'new' }; drawn(e); all.set(c.key, e); }
    for (const u of d.update) { const e = touch(u.id, 'changed'); if (e) Object.assign(e, u.set, { attrs: { ...e.attrs, ...u.set.attrs } }), drawn(e); }
    for (const l of d.link) if (all.has(l.a) && all.has(l.b)) { const put = (e, relationId, targetId) => { e.rels = e.rels.filter(r => r.relationId !== relationId || r.targetId !== targetId); e.rels.push({ relationId, targetId, ...(l.of && { attrs: l.of }) }); }; put(touch(l.a, l.quiet ? undefined : 'linked'), l.rel, l.b); put(touch(l.b), l.back, l.a); }
    for (const l of d.unlink) for (const [a, r, b, m] of [[l.a, l.rel, l.b, 'linked'], [l.b, l.back, l.a]]) { const e = touch(a, m); if (e) e.rels = e.rels.filter(x => x.relationId !== r || x.targetId !== b); }
    return [...all.values()];
  },
};
window.Draft = Draft;
})();
