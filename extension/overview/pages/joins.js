// The action diagrams, the physical I/O diagram and the context diagram show the same things passing. This compares them, from the links that drawing makes.
// The findings are on Check the project. Diagrams gets the steps with the subsystems in them.
(() => {
const { el, plainBtn, count, renderPaged } = window.OverviewUI;
const { title, nameOf, short, mark, byNumber, andList } = window.Kit;
const uniq = l => [...new Set(l)], call = e => nameOf(e) || short(e);

const cache = new WeakMap();
function read(g, S) {
  if (cache.has(g)) return cache.get(g);
  const P = window.Diagrams.project({ ctx: { g, S } }), x = window.Gaps.look(g, S), flow = e => g.kind(e) === 'flows';
  /* Who stands on a diagram for a part: the subsystem it is in, the system, or a person or system outside. */
  const sides = new Map(), side = e => { if (!sides.has(e.id)) { const seen = new Set([e]); let at = null; for (const p of seen) { if (x.whole(p) || g.isOutside(p) || x.subsystem(p)) { at = p; break; } g.parents(p).forEach(q => seen.add(q)); } sides.set(e.id, at); } return sides.get(e.id); };
  const sidesOf = list => uniq(list.map(side).filter(Boolean)), doers = fns => sidesOf(fns.flatMap(P.who));
  const conns = P.conns.map(c => ({ ...c, at: sidesOf(c.ends) })), joining = (a, b) => conns.filter(c => c.at.includes(a) && c.at.includes(b));
  /* One input or output, with what it is a part of and its own parts. */
  const kin = f => { const out = new Set([f]); for (const way of [g.parents, g.children]) { const queue = [f]; for (const e of queue) for (const y of way(e)) if (flow(y) && !out.has(y)) { out.add(y); queue.push(y); } } return out; };
  const carries = (c, f) => { const k = kin(f); return c.carries.some(y => k.has(y.e)); };
  const outer = g.isOutside, whole = x.whole, sub = e => !outer(e) && !whole(e);

  /* What passes between two sides with no connection that carries it. The system and its own subsystems are two looks at one thing, and what passes outside the system is not ours. */
  const uncarried = [];
  for (const { e, from, to } of P.flows) {
    const seen = new Set(), lost = [];
    for (const a of doers(from)) for (const b of doers(to)) {
      const key = [a.id, b.id].sort().join(); if (a === b || seen.has(key) || outer(a) && outer(b) || whole(a) && !outer(b) || whole(b) && !outer(a)) continue;
      seen.add(key); const by = joining(a, b); if (!by.some(c => carries(c, e))) lost.push({ a, b, by });
    }
    if (lost.length) uncarried.push({ e, lost });
  }
  /* What crosses the boundary on one of the two diagrams and not on the other. The context diagram is only asked for more once something is drawn between the subsystems. */
  const boundary = [], begun = conns.some(c => c.at.some(sub) && c.carries.length), told = new Set(uncarried.map(u => u.e));
  for (const o of g.lists.parts.filter(outer)) {
    const near = conns.filter(c => c.at.includes(o)), inner = near.filter(c => c.at.some(sub)), context = near.filter(c => c.at.some(whole)), all = l => uniq(l.flatMap(c => c.carries.map(f => f.e)));
    for (const f of all(inner)) if (!context.some(c => carries(c, f))) boundary.push({ e: f, o, on: 'physical' });
    if (!context.length) for (const c of inner) if (!c.carries.length) boundary.push({ e: c.e, o, on: 'physical' });
    if (begun) for (const f of all(context)) if (!told.has(f) && !inner.some(c => carries(c, f))) boundary.push({ e: f, o, on: 'context' });
  }
  /* A lane action stands inside a step, also when a choice or a loop is between the two. */
  const acts = g.lists.functions.filter(e => !g.isTop(e) && !x.block(e)), stepOf = e => { const seen = new Set([e]); for (const a of seen) for (const p of g.parents(a)) { if (g.kind(p) !== 'functions' || g.isTop(p)) continue; if (!x.block(p)) return p; seen.add(p); } return null; };
  const lanes = acts.map(e => ({ e, step: stepOf(e), by: doers([e]) }));
  const shared = lanes.filter(l => l.by.length > 1 && l.by.some(sub) || l.step && l.by.length === 1 && whole(l.by[0]) && lanes.some(m => m.step === l.step && m.by.some(sub)));
  /* The steps of the system, each with the actions of every subsystem in it. */
  const steps = lanes.filter(l => !l.step && l.by.some(b => !outer(b))).map(({ e }) => { const own = lanes.filter(l => l.step === e), by = uniq(own.flatMap(l => l.by)).filter(sub).sort(byNumber); return { e, opened: own.length > 0, lanes: by.map(s => ({ s, n: own.filter(l => l.by.includes(s)).length })) }; }).sort((a, b) => byNumber(a.e, b.e));
  const idle = x.ours.filter(s => x.subsystem(s) && !lanes.some(l => l.by.includes(s))).sort(byNumber);
  const r = { uncarried, boundary, shared, steps, idle, conns, flows: P.flows, whole };
  cache.set(g, r); return r;
}

/* The three diagrams, each opened in Innoslate where the fix is drawn. */
const open = (app, e, screen) => window.Diagrams.drawItem(app, e && !window.Draft.isNew(e.id) ? e : null, screen);
const physical = ['Open physical I/O diagram', app => open(app, app.ctx.g.rootOf('parts'), 'physicalio')];
const context = ['Open context diagram', app => { const { g } = app.ctx, frames = g.items.filter(g.isFrame).sort(byNumber); open(app, frames.find(f => g.children(f).some(g.isSystem)) ?? frames.at(-1), 'physicalio'); }];
const action = e => ['Open action diagram', app => open(app, app.ctx.g.parents(e).find(p => ['functions', 'scenarios'].includes(app.ctx.g.kind(p))), 'action')];

const strict = look => (g, S) => g.strict ? look(read(g, S), g) : [];
const merge = list => { const m = new Map(); for (const [e, note, own] of list) m.has(e) ? m.get(e)[1] += ' ' + note : m.set(e, [e, note, own]); return [...m.values()]; };
const FOUND = window.Kit.review.also([
  ['uncarried', 2, n => `${count(n, 'input or output passes', 'inputs and outputs pass')} between two sides with no connection carrying ${n === 1 ? 'it' : 'them'}`, 'Put it on the connection that joins the two. Pick the one you have from Existing, so it stays one item.', '', null,
    strict(r => r.uncarried.map(({ e, lost }) => [e, lost.map(({ a, b, by }) => `From ${call(a)} to ${call(b)}. ${by.length ? `${andList(by.slice(0, 2).map(c => call(c.e)))} ${by.length === 1 ? 'joins' : 'join'} them but ${by.length === 1 ? 'does' : 'do'} not carry it.` : 'No connection joins them.'}`).join(' '), lost.some(l => r.whole(l.a) || r.whole(l.b)) ? context : physical]))],
  ['boundary', 2, n => `${count(n, 'item crosses', 'items cross')} the boundary on one diagram and not on the other`, 'The physical I/O diagram crosses the boundary only where the context diagram does.', '', null,
    strict(r => merge(r.boundary.map(({ e, o, on }) => on === 'physical' ? [e, `Goes to or from ${call(o)} on the physical I/O diagram. Not on the context diagram.`, context] : [e, `Goes to or from ${call(o)} on the context diagram. No subsystem is connected to it.`, physical])))],
  ['shared-lane', 2, n => `${count(n, 'action is', 'actions are')} not in the lane of one subsystem`, 'Split an action that two subsystems share, until each part has one lane.', '', null,
    strict(r => r.shared.map(({ e, by }) => [e, `Done by ${andList(by.map(call))}.`, action(e)]))],
  ['hollow', 2, n => `${count(n, 'connection leads', 'connections lead')} nowhere or ${n === 1 ? 'carries' : 'carry'} nothing`, 'Connect both ends, and put on it what passes through.', '', null,
    strict(r => r.conns.filter(c => c.e.rels.length).map(c => [c.e, [c.ends.length > 1 ? '' : c.ends.length ? `Only joined to ${call(c.ends[0])}.` : 'Joins nothing.', c.carries.length ? '' : 'Carries nothing.'].filter(Boolean).join(' '), c.at.some(r.whole) ? context : physical]).filter(x => x[1]))],
  ['stray', 2, n => `${count(n, 'input or output has', 'inputs and outputs have')} no action at one end`, 'Every input or output is sent by one action and used by another.', '', null,
    strict((r, g) => r.flows.filter(f => f.e.rels.length && !(f.from.length && f.to.length)).map(f => { const known = [...f.from, ...f.to][0]; return [f.e, [f.from.length ? '' : 'No action sends it.', f.to.length ? '' : 'No action uses it.'].filter(Boolean).join(' '), known ? action(known) : ['Open diagrams', app => app.go('diagrams')]]; }))],
]);

/* For Diagrams: the steps of the system, who has a lane in each, and what the diagrams do not agree on. */
function panel(app) {
  const { g, S } = app.ctx; if (!g.strict) return null;
  const r = read(g, S); if (!r.steps.length || !(r.idle.length || r.steps.some(s => s.lanes.length))) return null;
  const ids = new Set(FOUND), off = window.Kit.review.find(app).filter(f => ids.has(f.id) && f.list.length), list = el('ul', { className: 'ck-items' });
  renderPaged(list, r.steps, null, ({ e, opened, lanes }) => el('li', { className: 'ck-item', attrs: { 'data-id': String(e.id) } }, el('div', {}, el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.go('diagrams', { item: e.id, type: 'LML_ACTION' }) }),
    el('p', { className: 'small quiet', dir: 'auto', textContent: lanes.length ? lanes.map(l => `${call(l.s)}: ${count(l.n, 'action')}`).join('. ') + '.' : opened ? 'No subsystem has an action in it.' : 'Not opened yet.' }), mark(e)),
    window.Draft.isNew(e.id) ? null : el('div', { className: 'ck-acts' }, el('button', { type: 'button', textContent: 'Draw lanes', onclick: () => open(app, e, 'action'), attrs: { 'aria-label': `Draw lanes: ${title(e)}` } }))), { pageSize: 24, onAnnounce: app.announce });
  return el('section', { className: 'panel', attrs: { 'data-group': 'lanes' } }, el('div', {}, el('h2', { textContent: 'Subsystems in each step' }), el('p', { className: 'quiet dg-text', textContent: 'Low-level action diagrams. Open a step only where you need to see which subsystem does what.' })),
    off.length ? el('ul', { className: 'hi-gaps' }, ...off.map(f => el('li', {}, el('span', { className: 'warn', textContent: f.name(f.list.length) + '.' }), ' ', plainBtn(f.list.length === 1 ? 'Show it' : 'Show them', () => app.go('check', { filter: f.id }), `Show: ${f.name(f.list.length)}`)))) : null,
    list, r.idle.length ? el('p', { className: 'small quiet', dir: 'auto', textContent: `No action in any step: ${andList(r.idle.map(call))}. Housing, power and other support need none.` }) : null);
}
window.Joins = { read, panel };
})();
