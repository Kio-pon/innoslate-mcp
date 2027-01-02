// One chain: a single requirement, or a user need, in the standard's own picture. Up is why it exists, left is how it is proven, right is what must meet it.
(() => {
const { el, count } = window.OverviewUI;
const { title, short, nameOf, textOf, pageHead, select, relId, mark, iconBtn, byNumber, day } = window.Kit;
const SVG = 'http://www.w3.org/2000/svg', uniq = l => [...new Set(l)].sort(byNumber), REQS = ['requirements', 'system'];
const NAME = { 1: 'Stakeholder requirement', 2: 'System requirement', 3: 'Subsystem requirement' }, PAGE = { 1: 'requirements', 2: 'system', 3: 'subsystem' };
/* What meets a subsystem requirement besides its subsystem goes by its type: [type, box, kind]. */
const MET = [['Functional Requirement', 'Lane action', 'functions'], ['Interface Requirement', 'Conduit', 'connections'], ['Performance Requirement', 'Selected component', 'parts']];

const isReq = g => e => REQS.includes(g.kind(e)), above = (g, e) => uniq([...g.comesFrom(e), ...g.up(e)]), below = (g, e) => uniq([...g.follows(e), ...g.down(e)].filter(isReq(g)));
/* A chain ends at a requirement nothing further is traced from. */
function ends(g) { const all = g.leaves([...g.lists.requirements, ...g.lists.system]), up = new Set(all.flatMap(e => above(g, e))); return all.filter(e => !up.has(e)).sort(byNumber); }

/* The boxes of one chain: { id, name, sub, at: [column, row], items, lack: [words, button, what it does], quiet }. */
function chain(app, e) {
  const { g, S } = app.ctx, edit = window.Kit.review.editAt, add = (kind, from, page = kind) => () => app.create(page, from);
  const to = (list, name, ...kinds) => uniq(list.flatMap(x => x.rels.filter(r => r.relationId === relId(S, name)).map(r => g.byId.get(r.targetId))).filter(t => t && kinds.includes(g.kind(t))));
  /* Everything it comes from and, on the standard, everything that comes from it, but not what else those come from or lead to. */
  const walk = next => { const out = new Set([e]); for (const x of out) next(x).forEach(y => out.add(y)); return out; }, over = walk(x => above(g, x).filter(isReq(g))), under = g.strict ? walk(x => below(g, x)) : new Set([e]), line = new Set([...over, ...under].filter(isReq(g)));
  const at = n => uniq([...line].filter(x => g.levelOf(x) === n)), last = Math.max(...[...line].map(g.levelOf), 0), typed = (l, t) => l.some(x => g.labels(x).includes(t)), first = [1, 2, 3].map(at).find(l => l.length) ?? [];
  const needs = isReq(g)(e) ? uniq([...over].flatMap(x => above(g, x)).filter(x => g.kind(x) === 'needs')) : [e], said = uniq(needs.flatMap(n => window.Linked.sourcesOf(g, n, ['notes', 'files']))), notes = said.filter(x => g.kind(x) === 'notes');
  const source = uniq([...said.filter(x => g.kind(x) === 'files'), ...notes.flatMap(x => [x, g.docOf(x)].filter(Boolean).flatMap(d => window.Linked.sourcesOf(g, d, ['files'])))]);
  const out = [], box = (id, name, col, row, items, lack, more) => out.push({ id, name, at: [col, row], items, lack: lack || null, ...more });

  box('source', 'Source document', 1, 1, source, !source.length && notes.length ? [`${short(notes[0])} has no source document`, 'Link it', () => { const d = g.docOf(notes[0]); app.edit(d ?? notes[0]); }] : null);
  box('said', 'Extracted statement', 2, 1, notes, !notes.length && needs.length && !source.length ? [`${short(needs[0])} rests on nothing anybody said`, 'Link a source', () => window.Kit.review.source(app, needs[0])] : null);
  box('need', 'User need', 2, 2, needs, needs.length ? null : [`${short(first[0])} comes from no user need`, 'Link it', () => edit(app, first[0], 'links')]);
  const checksOf = l => uniq(l.flatMap(x => g.follows(x, 'checks'))), all = [];
  for (const n of [1, 2, 3]) {
    const here = at(n), lower = at(n + 1)[0], upper = at(n - 1)[0], row = n + 2, idle = here.length ? at(n - 1).find(x => under.has(x) && !below(g, x).length) : null, none = x => [`${short(x)} has no ${NAME[n].toLowerCase()} yet`, 'Add one', add('system', [x], PAGE[n])];
    box('r' + n, NAME[n], 2, row, here, idle ? none(idle) : here.length || n > 1 && !line.size ? null : n > last ? none(upper ?? e) : [`${short(lower ?? e)} skips this level`, 'Link it', () => edit(app, lower ?? e, 'links')]);
    const checks = checksOf(here), bare = here.find(x => !checksOf([x]).length); all.push(...checks);
    box('v' + n, 'Verification requirement', 1, row, checks, bare && [`${short(bare)} has no check`, 'Add check', add('checks', [bare])], { sub: 'VR.' + n });
    if (n === 1) { const use = uniq([...to(here, 'satisfied by', 'scenarios'), ...here.flatMap(x => g.follows(x, 'scenarios'))]); box('m1', 'Scenario', 3, row, use, here.length && !use.length && typed(here, 'Functional Requirement') ? [`${short(here[0])} is used in no scenario`, 'Link it', () => edit(app, here[0], 'Used in')] : null); }
    else { const by = uniq(here.flatMap(x => g.carriers(x))), lost = here.find(x => !g.carriers(x).length); box('m' + n, 'Subsystem', 3, row, by.filter(p => !g.labels(p).includes('Selected Component')), lost && [`${short(lost)} belongs to no subsystem`, 'Link it', () => edit(app, lost, 'Met by')]); }
  }
  /* What meets the lowest requirement, by its type. */
  const low = at(3), types = MET.filter(([t]) => typed(low, t)), chosen = [];
  types.forEach(([t, name, kind], i) => {
    const mine = low.filter(x => g.labels(x).includes(t)), has = x => to([x], 'satisfied by', kind).filter(p => kind !== 'parts' || g.labels(p).includes('Selected Component')), got = uniq(mine.flatMap(has)), lost = mine.find(x => !has(x).length); if (kind === 'parts') chosen.push(...got);
    box('t' + i, name, 3, 6 + i, got, lost && [`${short(lost)} has no ${name.toLowerCase()}`, 'Link it', () => edit(app, lost, 'Met by')]);
  });
  if (low.length && !types.length) box('t0', 'Lane action, conduit or selected component', 3, 6, [], [`${short(low[0])} has no type, so nobody can say what meets it`, 'Set type', () => edit(app, low[0], 'Type')]);
  if (chosen.length) { const files = uniq(chosen.flatMap(p => window.Linked.sourcesOf(g, p, ['files']))); box('design', 'Design file', 3, 6 + types.length, files, null, { quiet: 'None yet. Due when the part is built.' }); }
  const numbers = [...at(3), ...at(2)].filter(x => g.labels(x).some(l => ['Performance Requirement', 'Interface Requirement'].includes(l))), behind = x => to([x], 'sourced by', 'studies', 'files'), docs = uniq(numbers.flatMap(behind)), bare = numbers.find(x => !behind(x).length);
  if (numbers.length) box('doc', 'Document behind it', 2, 6, docs, bare && [`${short(bare)} has a number with no source`, 'Link it', () => edit(app, bare, 'Number from')], { sub: 'study, analysis or standard' });
  const tests = uniq(all.flatMap(c => [...g.follows(c, 'tests'), ...g.follows(c, 'validation')])), open = all.find(c => !g.follows(c, 'tests').length && !g.follows(c, 'validation').length);
  box('test', 'Test case', 1, 6, tests, null, { quiet: all.length ? 'None yet. Due after Gate 4.' : 'None yet', note: tests.length && open ? `${short(open)} has no test yet.` : '', state: true });
  const proof = uniq(tests.flatMap(t => window.Linked.sourcesOf(g, t, ['files']))), passed = tests.find(t => g.result(t).status === 'Passed' && !window.Linked.sourcesOf(g, t, ['files']).length);
  box('proof', 'Evidence', 1, 7, proof, passed && [`${short(passed)} passed with no evidence`, 'Add file', () => edit(app, passed, 'links')], { quiet: 'None yet. Comes from running the test.', sub: 'log, photo, signed sheet' });
  return out;
}
/* The arrows, read from the tail: [from, to, words]. */
const arrowsOf = list => { const has = id => list.some(b => b.id === id); return [
  ['said', 'source', 'sourced by'], ['need', 'said', 'traced from'], ['r1', 'need', 'traced from'], ['r2', 'r1', 'traced from'], ['r3', 'r2', 'traced from'],
  ...[1, 2, 3].flatMap(n => [['r' + n, 'v' + n, 'verified by'], ['r' + n, 'm' + n, 'satisfied by']]), ['v3', 'test', 'verified by'], ['test', 'proof', 'sourced by'], ['r3', 'doc', 'sourced by'], ['r3', 't0', 'satisfied by'], ['r3', 't1', 'satisfied by'], ['r3', 't2', 'satisfied by'],
  [list.filter(b => /^t\d$/.test(b.id)).find(b => b.name === 'Selected component')?.id, 'design', 'sourced by'],
].filter(a => has(a[0]) && has(a[1])); };

window.Views.chain = (host, app, params) => {
  const { g } = app.ctx, { needs, requirements, system } = g.lists, lists = g.strict ? [['User needs', needs], ...[1, 2, 3].map(n => [window.Chain.wordsOf(PAGE[n]).title, g.on(PAGE[n])])].map(([name, l]) => [name, g.leaves(l)]).filter(x => x[1].length) : [['', ends(g)]], all = lists.flatMap(x => x[1]), st = app.state.chain ??= {}, WHAT = 'Up is why a requirement exists, left is how it is proven, right is what must meet it.';
  if (!all.length) return void host.append(pageHead('One chain', WHAT), el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h2', { textContent: 'No requirements yet' }), window.Kit.wordBtn('plus', 'Add stakeholder requirement', () => app.create('requirements')))));
  /* The item the button named, or else the one that was open on the tab before. */
  const find = id => id == null ? null : g.byId.get(/^new:/.test(id) ? id : Number(id)), was = g.strict && history.state?.from, asked = find(params.item) ?? find(was?.view === 'spider' ? app.state.spider?.id : was?.params?.item), every = [...(g.strict ? needs : []), ...requirements, ...system], led = every.includes(asked) ? asked : g.strict && asked ? window.Story.nearest(g, asked, x => every.includes(x)).ends[0] : null; if (led) st.id = led.id;   // any other item opens the chain it is on
  const e = every.find(x => x.id === st.id) ?? ends(g)[0] ?? all[0], list = chain(app, e), lacks = list.filter(b => b.lack).length, n = all.indexOf(e), go = x => app.go('chain', { item: x.id });
  const choices = all.includes(e) ? all : [e, ...all], pick = select([], '', { onchange: () => go(choices[pick.selectedIndex]), attrs: { 'aria-label': g.strict ? 'Requirement or user need' : 'Requirement' } }), option = x => new Option(title(x), x.id);
  pick.append(...(all.includes(e) ? [] : [option(e)]), ...lists.flatMap(([label, l]) => label ? [el('optgroup', { label }, ...l.map(option))] : l.map(option))); pick.value = String(e.id);
  const other = () => { const rest = all.filter(x => x !== e); return rest[Math.floor(Math.random() * rest.length)]; };
  const grid = el('div', { className: 'ch' }), svg = document.createElementNS(SVG, 'svg'), nodes = new Map(); svg.setAttribute('aria-hidden', 'true'); const arrows = arrowsOf(list);
  const item = (b, x) => el('li', {}, el('button', { type: 'button', className: 'open', dir: 'auto', title: textOf(x), onclick: () => app.open(x), attrs: { 'data-id': String(x.id), ...(x === e ? { 'aria-current': 'true' } : {}) } }, short(x) === nameOf(x) ? nameOf(x) : `${x.number ? x.number + ' ' : ''}${nameOf(x)}`), b.state ? window.Rounds.text(g, x) : null, mark(x),
    g.strict && x.modified && !window.Draft.isNew(x.id) ? el('span', { className: 'small quiet ch-last', title: 'Last changed', textContent: `${day(x.modified)}${x.modifiedBy ? `, ${x.modifiedBy}` : ''}` }) : null);
  const card = b => {
    if (b.items.includes(e)) b.items = [e, ...b.items.filter(x => x !== e)];   // what the chain is about stands first
    const into = arrows.find(a => a[1] === b.id), FEW = 4, more = b.items.length - FEW, ul = el('ul', {}, ...b.items.slice(0, FEW).map(x => item(b, x)));
    const rest = more > 0 ? el('button', { type: 'button', className: 'plain small', textContent: `${more} more`, onclick: () => { ul.append(...b.items.slice(FEW).map(x => item(b, x))); rest.remove(); } }) : null;
    const c = el('section', { className: 'ch-box' + (b.lack && !b.items.length ? ' none' : ''), attrs: { 'data-box': b.id } }, el('h2', {}, b.name, b.sub ? el('span', { className: 'quiet', textContent: ' ' + b.sub }) : null),
      into ? el('p', { className: 'ch-by small quiet', textContent: `${list.find(x => x.id === into[0]).name}, ${into[2]}` }) : null, b.items.length ? ul : null, rest, b.note ? el('p', { className: 'small quiet', textContent: b.note }) : null,
      b.lack ? el('p', { className: 'ch-lack small' }, el('span', { className: 'warn', textContent: b.lack[0] + '.' }), ' ', el('button', { type: 'button', className: 'plain', textContent: b.lack[1], onclick: b.lack[2], attrs: { 'aria-label': `${b.lack[1]}: ${b.lack[0]}` } })) : !b.items.length ? el('p', { className: 'small quiet', textContent: b.quiet ?? 'None' }) : null);
    c.style.gridColumn = String(b.at[0]); c.style.gridRow = String(b.at[1]); nodes.set(b.id, c); return c;
  };
  /* Read from the evidence down, and at each level the requirement first, then its proof and what meets it. */
  const ORDER = ['source', 'said', 'need', 'r1', 'v1', 'm1', 'r2', 'v2', 'm2', 'r3', 'v3', 'm3', 't0', 't1', 't2', 'design', 'doc', 'test', 'proof'];
  grid.append(svg, ...ORDER.map(id => list.find(b => b.id === id)).filter(Boolean).map(card));
  host.append(pageHead('One chain', WHAT), el('div', { className: 'map-tools' }, el('div', { className: 'map-pick alone' }, pick), iconBtn('back', 'Previous chain', () => go(all[n - 1]), { className: 'box', disabled: n <= 0 }), iconBtn('next', 'Next chain', () => go(all[n + 1]), { className: 'box', disabled: n < 0 || n === all.length - 1 }), all.length > 1 ? el('button', { type: 'button', textContent: 'Pick at random', onclick: () => go(other()) }) : null,
    el('p', { className: lacks ? 'warn' : 'good', attrs: { role: 'status' }, textContent: lacks ? `${count(lacks, 'gap')} in this chain` : 'No gaps in this chain' })), grid);

  const part = (tag, at) => { const x = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(at)) x.setAttribute(k, v); return x; };
  function draw() {
    svg.replaceChildren(); if (getComputedStyle(svg).display === 'none') return;
    const o = grid.getBoundingClientRect(), R = id => { const r = nodes.get(id).getBoundingClientRect(); return { l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top, x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2 }; };
    svg.setAttribute('width', grid.clientWidth); svg.setAttribute('height', grid.clientHeight); svg.append(part('defs', {})); svg.firstChild.innerHTML = '<marker id="ch-head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0 8 4 0 8z"/></marker>';
    for (const [a, b, words] of arrows) {
      const A = R(a), B = R(b), turn = /^t\d$/.test(b); let d, tx, ty, anchor = 'start';
      if (turn) { const x = A.r - 14 - 14 * Number(b[1]), y = B.t + 24; d = `M${x} ${A.b} V${y} H${B.l}`; tx = (A.r + B.l) / 2; ty = y - 7; anchor = 'middle'; }
      else if (Math.abs(A.x - B.x) < 48) { const up = B.y < A.y, y1 = up ? A.t : A.b, y2 = up ? B.b : B.t; d = `M${B.x} ${y1} V${y2}`; tx = B.x + 9; ty = (y1 + y2) / 2 + 4; }
      else { const left = B.x < A.x, x1 = left ? A.l : A.r, x2 = left ? B.r : B.l, y = Math.max(A.t, B.t) + 24; d = `M${x1} ${y} H${x2}`; tx = (x1 + x2) / 2; ty = y - 7; anchor = 'middle'; }
      svg.append(part('path', { d, 'marker-end': 'url(#ch-head)', 'data-arrow': `${a} ${b}` })); const t = part('text', { x: tx, y: ty, 'text-anchor': anchor }); t.textContent = words; svg.append(t);
    }
  }
  new ResizeObserver(draw).observe(grid); draw();
};
window.OneChain = { chain, ends };
})();
