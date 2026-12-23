// Everything the student has changed but not saved. Pages show the project with these changes on top; nothing here reaches Innoslate until the save.
(() => {
const EMPTY = { create: [], update: [], link: [], unlink: [], seq: 0 };
let d = structuredClone(EMPTY), past = [], place = '';

const isNew = id => typeof id === 'string';
const size = () => d.create.length + d.update.length + d.link.filter(l => !l.quiet).length + d.unlink.length;
function store() { try { size() ? localStorage.setItem(place, JSON.stringify(d)) : localStorage.removeItem(place); } catch { /* private window: the draft lives as long as the page */ } }
function change(fn) { past.push(JSON.stringify(d)); if (past.length > 100) past.shift(); fn(); store(); }

const Draft = {
  isNew, size,
  open(home) { place = 'project-draft:' + home; past = []; try { d = { ...structuredClone(EMPTY), ...JSON.parse(localStorage.getItem(place)) }; } catch { d = structuredClone(EMPTY); } },
  canUndo: () => past.length > 0,
  undo() { if (past.length) { d = JSON.parse(past.pop()); store(); } },
  clear() { change(() => { d = structuredClone(EMPTY); }); past = []; },
  /* Several changes that belong together, undone in one step. */
  batch(fn) { const n = past.length, before = JSON.stringify(d); fn(); past.length = n; past.push(before); },
  add(item) {   // { classId, number, name, html, labelIds, attrs } -> its temporary id
    const key = `new:${++d.seq}`;
    change(() => d.create.push({ labelIds: [], attrs: {}, html: '', ...item, key }));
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
  link(from, rel, to, back, quiet = false) {
    const same = l => (l.a === from && l.rel === rel && l.b === to) || (l.a === to && l.rel === back && l.b === from);
    change(() => { const n = d.unlink.length; d.unlink = d.unlink.filter(l => !same(l)); if (d.unlink.length === n && !d.link.some(same)) d.link.push({ a: from, rel, b: to, back, quiet }); });
  },
  unlink(from, rel, to, back) {
    const same = l => (l.a === from && l.rel === rel && l.b === to) || (l.a === to && l.rel === back && l.b === from);
    change(() => { const n = d.link.length; d.link = d.link.filter(l => !same(l)); if (d.link.length === n && !d.unlink.some(same)) d.unlink.push({ a: from, rel, b: to, back }); });
  },
  drop(key) { change(() => { d.create = d.create.filter(c => c.key !== key); d.link = d.link.filter(l => l.a !== key && l.b !== key); }); },
  data: () => d,
  /* After somebody else changed an item: keep what the student typed, on top of the new version. */
  rebase(items) {
    const byId = new Map(items.map(e => [e.id, e])), there = id => isNew(id) || byId.has(id);
    d.update = d.update.filter(u => byId.has(u.id)); for (const u of d.update) u.version = byId.get(u.id).version;
    d.link = d.link.filter(l => there(l.a) && there(l.b)); d.unlink = d.unlink.filter(l => there(l.a) && there(l.b));
    store();
  },
  forSave: () => ({ create: d.create, update: d.update, link: d.link.map(l => [l.a, l.rel, l.b]), unlink: d.unlink.map(l => [l.a, l.rel, l.b]) }),
  /* The project as it will be after the save. */
  apply(items) {
    if (!size()) return items;
    const all = new Map(items.map(e => [e.id, e])), touch = (id, mark) => { const e = all.get(id); if (e) { const c = { ...e, rels: e.rels.slice(), draft: e.draft ?? mark }; all.set(id, c); return c; } };
    for (const c of d.create) all.set(c.key, { ...c, id: c.key, rels: [], draft: 'new' });
    for (const u of d.update) { const e = touch(u.id, 'changed'); if (e) Object.assign(e, u.set, { attrs: { ...e.attrs, ...u.set.attrs } }); }
    for (const l of d.link) if (all.has(l.a) && all.has(l.b)) { const mark = l.quiet ? undefined : 'linked'; touch(l.a, mark).rels.push({ relationId: l.rel, targetId: l.b }); touch(l.b, mark).rels.push({ relationId: l.back, targetId: l.a }); }
    for (const l of d.unlink) for (const [a, r, b] of [[l.a, l.rel, l.b], [l.b, l.back, l.a]]) { const e = touch(a, 'linked'); if (e) e.rels = e.rels.filter(x => x.relationId !== r || x.targetId !== b); }
    return [...all.values()];
  },
};
window.Draft = Draft;
})();
