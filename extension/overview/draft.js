// Everything the student has changed but not saved. Pages show the project with these changes on top; nothing here reaches Innoslate until the save.
(() => {
const EMPTY = { create: [], update: [], link: [], unlink: [], seq: 0 };
let d = structuredClone(EMPTY), past = [], place = '', lost = 0;

const isNew = id => typeof id === 'string';
const size = () => d.create.length + d.update.length + d.link.filter(l => !l.quiet).length + d.unlink.length;
function store() { try { size() ? localStorage.setItem(place, JSON.stringify(d)) : localStorage.removeItem(place); } catch { /* private window: the draft lives as long as the page */ } }
/* What each entry of a kept draft must look like. A draft from another version of the extension, or a damaged one, keeps the entries that still make sense. */
const end = v => typeof v === 'string' || Number.isFinite(v), ends = l => end(l?.a) && end(l?.b) && Number.isFinite(l.rel) && Number.isFinite(l.back), object = v => !!v && typeof v === 'object' && !Array.isArray(v);
const drawing = w => w === undefined || object(w) && object(w.layouts) && Object.values(w.layouts).every(t => typeof t === 'string') && typeof w.from === 'string' && (w.chain === undefined || object(w.chain));
const FITS = {
  create: c => typeof c?.key === 'string' && Number.isFinite(c.classId) && ['number', 'name', 'html'].every(k => typeof c[k] === 'string') && Array.isArray(c.labelIds) && (c.asks === undefined || Array.isArray(c.asks) && c.asks.every(n => typeof n === 'string')) && object(c.attrs) && drawing(c.drawing),
  update: u => Number.isFinite(u?.id) && object(u.set) && (!('attrs' in u.set) || object(u.set.attrs)) && (!('labelIds' in u.set) || Array.isArray(u.set.labelIds)) && drawing(u.set.drawing),
  link: ends, unlink: ends,
};
function read() {
  d = structuredClone(EMPTY); lost = 0;
  let kept = null;
  try { kept = localStorage.getItem(place); } catch { return; }
  if (!kept) return;
  let was; try { was = JSON.parse(kept); } catch { was = null; }
  for (const k in FITS) { const list = Array.isArray(was?.[k]) ? was[k] : []; d[k] = list.filter(FITS[k]); lost += list.length - d[k].length; }
  if (!was || (!size() && !lost)) lost ||= was && Object.keys(FITS).every(k => Array.isArray(was[k])) ? 0 : 1;
  d.seq = Math.max(0, Number(was?.seq) || 0, ...d.create.map(c => Number(c.key.split(':')[1]) || 0));
  if (lost) try { localStorage.setItem(place + ':unread', kept); } catch { /* nowhere to put it */ }
}
let open = 0;   // inside a batch: one step to undo and one write, however many changes
const remember = was => { past.push(was); if (past.length > 100) past.shift(); };
/* The item as its drawing in the draft leaves it. */
function drawn(e) {
  const w = e.drawing; if (!w) return;
  if (w.chain) { e.chain = w.chain; e.steps = window.connector.stepsOf(w.chain); } if (w.ours) e.ours = w.ours;
  e.diagrams = { ...e.diagrams }; for (const [type, layout] of Object.entries(w.layouts)) e.diagrams[type] = { image: null, modified: null, ...e.diagrams[type], layout };
}
function change(fn) { if (open) return void fn(); remember(JSON.stringify(d)); fn(); store(); }

const Draft = {
  isNew, size,
  open(home) { place = 'project-draft:' + home; past = []; read(); },
  /* How many changes of a kept draft could not be opened. */
  lost: () => lost, seen() { lost = 0; store(); },
  canUndo: () => past.length > 0,
  undo() { if (past.length) { d = JSON.parse(past.pop()); store(); } },
  clear() { const { seq } = d; change(() => { d = { ...structuredClone(EMPTY), seq }; }); past = []; },   // a key is never used twice, so nothing can be filed under an item that took the place of another
  /* Several changes that belong together, undone in one step. step: false for what the dashboard puts right by itself, which is no step of the student. */
  batch(fn, step = true) {
    if (open) return fn();
    const before = JSON.stringify(d); open++;
    try { fn(); } catch (e) { d = JSON.parse(before); throw e; } finally { open--; }
    if (step) remember(before); store();
  },
  add(item) {   // { classId, number, name, html, labelIds, asks, attrs } -> its temporary id. asks: names of labels the project does not have yet
    const key = item.key ?? `new:${d.seq + 1}`;
    change(() => { d.seq = Math.max(d.seq, Number(key.slice(4))); d.create.push({ labelIds: [], attrs: {}, html: '', ...item, key }); });
    return key;
  },
  edit(item, set) {
    change(() => {
      const c = d.create.find(c => c.key === item.id);
      if (c) return void Object.assign(c, set, { attrs: { ...c.attrs, ...set.attrs } });
      let u = d.update.find(u => u.id === item.id);
      if (!u) d.update.push(u = { id: item.id, version: item.version, set: {} });
      Object.assign(u.set, set, set.attrs ? { attrs: { ...u.set.attrs, ...set.attrs } } : {});
    });
  },
  /* quiet: a link that only files a new item in its document, so it is not counted as a change of its own. */
  link(from, rel, to, back, quiet = false, of) {   // of: what the link itself says, like Trigger
    const same = l => (l.a === from && l.rel === rel && l.b === to) || (l.a === to && l.rel === back && l.b === from);
    change(() => { const n = d.unlink.length; d.unlink = d.unlink.filter(l => !same(l)); const had = d.link.find(same); if (had) { if (of) had.of = of; } else if (d.unlink.length === n || of) d.link.push({ a: from, rel, b: to, back, quiet, ...(of && { of }) }); });
  },
  unlink(from, rel, to, back) {
    const same = l => (l.a === from && l.rel === rel && l.b === to) || (l.a === to && l.rel === back && l.b === from);
    change(() => { const n = d.link.length; d.link = d.link.filter(l => !same(l)); if (d.link.length === n && !d.unlink.some(same)) d.unlink.push({ a: from, rel, b: to, back }); });
  },
  drop(key) { change(() => { d.create = d.create.filter(c => c.key !== key); d.link = d.link.filter(l => l.a !== key && l.b !== key); }); },
  data: () => d,
  /* For the drawing page, which writes all it has changed on top of the draft it began with. joined: one more letter of the same word, so one step to undo. */
  mark: () => JSON.stringify(d),
  redraw(mark, fn, joined) { if (joined && past.length) { const first = past.pop(); this.batch(() => { this.back(mark); fn(); }); past.pop(); remember(first); } else this.batch(() => { this.back(mark); fn(); }); },
  back(mark) { change(() => { const { seq } = d; d = JSON.parse(mark); d.seq = Math.max(d.seq, seq); }); },
  /* After somebody else changed an item: keep what the student typed, on top of the new version. */
  rebase(items) {
    const byId = new Map(items.map(e => [e.id, e])), there = id => isNew(id) || byId.has(id);
    d.update = d.update.filter(u => byId.has(u.id)); for (const u of d.update) u.version = byId.get(u.id).version;
    d.link = d.link.filter(l => there(l.a) && there(l.b)); d.unlink = d.unlink.filter(l => there(l.a) && there(l.b));
    store();
  },
  forSave: () => ({ create: d.create, update: d.update, link: d.link.map(l => l.of ? [l.a, l.rel, l.b, l.of] : [l.a, l.rel, l.b]), unlink: d.unlink.map(l => [l.a, l.rel, l.b]) }),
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
