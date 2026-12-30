// From a changed drawing to whole Innoslate items, and to the sentences a person reads before saving.
window.DrawSave = (() => {
const M = window.DrawModel, L = window.DrawLayout;
const wordOf = { Action: 'Step', Asset: 'Part', 'Input/Output': 'Input or output', Conduit: 'Connection', Requirement: 'Requirement' };
const nameOf = e => [e.number, e.name].filter(Boolean).join(' ') || `${wordOf[e.cls].toLowerCase()} with no name`;

/* The new order in words: Start, a, b, (Yes: c; No: d), end. */
function orderWords(s) {
  const say = seq => seq.map(n => {
    if (n.raw) return 'a shape kept from Innoslate'; const e = n.item != null ? s.items[n.item] : null, own = e ? e.name || e.number || 'a step with no name' : '';
    return n.paths ? `${own ? own + ' ' : 'at the same time '}(${n.paths.map(p => { const label = e?.names.find(x => x.id === p.id)?.name || (p.lane != null ? s.items[p.lane].name : ''); return `${label ? label + ': ' : ''}${say(p.seq) || 'nothing yet'}`; }).join('; ')})` : own;
  }).join(', then ');
  return say(s.flow.seq) || 'no steps';
}
/* An item of the dashboard in the shape the drawing model reads. A new one has no id of Innoslate yet, so its key stands for it. */
const rawOf = i => ({ id: i.id, globalId: i.gid ?? i.id, classId: i.classId, number: i.number, name: i.name, description: i.html, labelIds: i.labelIds, rels: i.rels, controlType: i.controlType, branches: i.branches, controlStep: i.chain, diagrams: i.diagrams, metadata: { [M.OURS]: i.ours }, version: i.version });
const KIND_OF = Object.fromEntries(Object.entries(M.KIND).map(([k, v]) => [v.type, k]));
/* items: the project with the draft on top. Gives the drawing of one item, with every box in its place. */
function open(items, S, id, kind) {
  const raws = items.map(rawOf), gids = new Map(raws.map(e => [e.id, e.globalId])), gid = i => gids.get(i) ?? i, o = M.open(raws, S, id, kind);
  return { state: { ...L.fromInnoslate(o.state, o.layout, gid), next: window.Draft.data().seq + 1 }, notes: o.notes, gid, raws };
}

/* Puts everything the drawing has changed into the dashboard's draft, on top of what the draft held when the drawing was opened. The dashboard previews and saves it like any other change. */
function toDraft({ S, item, raws, gid, began, was, now, measure, joined }) {
  const Draft = window.Draft, t = M.tidy(now), c = M.changes(was, t), version = new Map(raws.map(e => [e.id, e.version])), labelIds = (names, classId) => names.map(n => S.label(n, classId)).filter(l => l != null);
  const html = text => text ? text.split('\n').map(line => `<p>${line.replace(/[&<>]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[x])}</p>`).join('') : '', branches = (names, old = []) => names.map((b, order) => ({ ...old.find(o => o.id === b.id), id: b.id, name: b.name, order }));
  const trigger = S.propertyId(M.TRIGGER), old = item.drawing, did = structuredClone(old?.did ?? { made: [], tied: [], cut: [] });
  Draft.redraw(began, () => {
    const gone = new Set(did.made.filter(id => was.items[id] && !t.items[id]));   // only what was made here: a new item from another page stays in the draft
    gone.forEach(id => Draft.drop(id)); did.made = did.made.filter(id => !gone.has(id));
    for (const e of c.create) { const classId = S.classId(e.cls); Draft.add({ key: e.id, classId, number: e.number.trim(), name: e.name.trim(), html: html(e.text), labelIds: labelIds(e.labels, classId), ...(e.type !== 'SERIAL' && { controlType: e.type, branches: branches(e.names) }) }); did.made.push(e.id); }
    for (const { id, set } of c.update) { const r = raws.find(e => e.id === id); Draft.edit({ id, version: version.get(id) }, { ...('number' in set && { number: set.number.trim() }), ...('name' in set && { name: set.name.trim() }), ...('text' in set && { html: html(set.text) }), ...('labels' in set && { labelIds: [...r.labelIds.filter(l => !S.labelNames.has(l)), ...labelIds(set.labels, r.classId)] }), ...('names' in set && { branches: branches(set.names, r.branches) }) }); }
    for (const l of c.unlink) if (!gone.has(l.a) && !gone.has(l.b)) { const r = S.relation(M.RELS[l.rel][0]); Draft.unlink(l.a, r.id, l.b, r.back); did.cut.push([l.a, r.id, l.b, r.back]); }
    for (const l of c.link) { const r = S.relation(M.RELS[l.rel][0]); Draft.link(l.a, r.id, l.b, r.back, l.rel === 'inside' && M.isNew(l.b), l.rel === 'into' && trigger != null ? { [trigger]: l.waits !== false } : undefined); if (!l.again) did.tied.push([l.a, r.id, l.b, r.back]); }
    const drawing = { from: old?.from ?? (M.isNew(item.id) ? '' : window.connector.drawnMark(item)), layouts: { ...old?.layouts }, ...(old?.chain && { chain: old.chain }), ...(old?.ours && { ours: old.ours }), did }; let drew = false;
    const places = (s, m) => JSON.stringify(L.toInnoslate(s, L.run(s, m), gid));
    if (t.kind === 'action' && c.order) { drawing.chain = M.flowToChain(t.flow, gid); drew = true; }
    if (t.kind === 'usecase' && [...c.link, ...c.unlink].some(l => l.rel === 'inside' && l.a === t.root)) {   // every child of an action is also one of its steps
      const o = M.open(raws, S, t.root, 'action'), a = M.followKids(L.fromInnoslate(o.state, o.layout, gid), t); drawing.chain = M.flowToChain(a.flow, gid); if (item.diagrams?.LML_ACTION) drawing.layouts.LML_ACTION = places(a); drew = true;
    }
    if (c.order || c.moved.length || (t.kind !== 'action' && c.create.length + c.link.length + c.unlink.length)) { drawing.layouts[M.KIND[t.kind].type] = places(t, measure); drew = true; }
    if (c.notes || c.aims) { drawing.ours = { v: 1, notes: t.notes.map(({ id, ...n }) => n), aims: Object.fromEntries(Object.entries(t.aims).filter(([io]) => t.items[io]).map(([io, ends]) => [gid(M.idOf(io)), ends.map(gid)])) }; drew = true; }
    if (drew || c.create.length + c.link.length + c.unlink.length) Draft.edit(item, { drawing });
  }, joined);
  return c.size;
}
/* Takes a drawing out of the draft again, with the items and the links that came with it. Other changes stay. */
function drop(item) {
  const { Draft } = window, did = item.drawing?.did, at = (list, [a, rel, b]) => list.some(l => l.a === a && l.rel === rel && l.b === b); if (!did) return;
  Draft.batch(() => {
    for (const l of did.tied) if (at(Draft.data().link, l)) Draft.unlink(...l); for (const l of did.cut) if (at(Draft.data().unlink, l)) Draft.link(...l); did.made.forEach(k => Draft.drop(k));
    const d = Draft.data(), c = d.create.find(c => c.key === item.id); if (c) delete c.drawing; else { const u = d.update.find(u => u.id === item.id); if (u) { delete u.set.drawing; if (!Object.keys(u.set).length) d.update.splice(d.update.indexOf(u), 1); } }
  });
}
/* Right before a preview. A step added or taken away on another page is put into the order too, last, the way Innoslate does it. */
function settle(app) {
  const { S, items } = app.ctx; let moved = false;
  for (const item of items) if (item.drawing?.chain) {
    const { state, gid } = open(items, S, item.id, 'action'), chain = M.flowToChain(state.flow, gid), named = n => n ? [n.entityGlobalId ?? null, named(n.successor), Object.entries(n.branches ?? {}).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, named(v)])] : null;
    if (JSON.stringify(named(chain)) === JSON.stringify(named(item.drawing.chain))) continue;
    window.Draft.edit(item, { drawing: { ...item.drawing, chain, layouts: { ...item.drawing.layouts, LML_ACTION: JSON.stringify(L.toInnoslate(state, L.run(state), gid)) } } }); moved = true;
  }
  if (moved) app.refresh();
}
/* What the preview says about a drawing. */
function about(app, id) {
  const { base, items, S } = app.ctx, w = items.find(e => e.id === id)?.drawing, out = [], names = l => l.map(nameOf).join(', '); if (!w) return out;
  for (const type of new Set([...(w.chain ? ['LML_ACTION'] : []), ...Object.keys(w.layouts)])) {
    const kind = KIND_OF[type]; if (!kind) continue; const now = open(items, S, id, kind).state, was = base.some(e => e.id === id) ? open(base, S, id, kind).state : null;
    const on = s => !s ? [] : s.kind === 'action' ? [...M.actionsIn(s), ...M.flowsOf(s).map(f => f.id)] : s.kind === 'parts' ? [...M.net(s).nodes.map(x => x.id), ...M.net(s).lines.map(l => l.io).filter(x => x != null)] : M.cases(s).nodes.map(x => x.id), here = new Set(on(now)), off = [...new Set(on(was))].filter(x => !here.has(x));
    if (kind === 'action') out.push(w.chain ? `Order of the steps: ${orderWords(now)}` : 'Places of the boxes'); else out.push(`${M.KIND[kind].name}: ${on(now).length ? names(on(now).map(x => now.items[x])) : 'nothing on it'}`);
    if (off.length) out.push(`Off this diagram, kept in the project: ${names(off.map(x => was.items[x]))}`);
  }
  if (w.ours) out.push(w.ours.notes.length ? `Notes on the drawing: ${w.ours.notes.length}` : 'No notes on the drawing');
  return out;
}
return { open, toDraft, drop, settle, about, nameOf, orderWords };
})();
