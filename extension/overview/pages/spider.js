// Spider diagram: one item in the middle and only what it is linked to directly. Press a neighbour and it moves to the middle.
// Innoslate's own spider opens every level at once. Here one level shows at a time, and the way back stays above it.
(() => {
const { el, count, fmtNum } = window.OverviewUI;
const { KINDS, kindOn } = window.Chain;
const { title, nameOf, textOf, pageHead, icon, iconBtn, wordBtn, mark, picker, byNumber } = window.Kit;
const SVG = 'http://www.w3.org/2000/svg', FEW = 4, ROW = [76, 120], WIDE = 760;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* The Innoslate diagram that says most about a kind. The others of an item are in Innoslate's own Open menu, and most of them stay empty until somebody draws. */
const THERE = { requirements: ['requirement', 'Requirement diagram'], system: ['requirement', 'Requirement diagram'], checks: ['requirement', 'Requirement diagram'], functions: ['action', 'Action diagram'], scenarios: ['action', 'Action diagram'], parts: ['physicalio', 'Physical I/O diagram'] };
/* The direct links of an item, one group for each link and kind. An item linked twice stands in both groups, each link once. */
function linksOf(app, e) {
  const { g, S } = app.ctx, groups = new Map();
  for (const r of e.rels) {
    const to = g.byId.get(r.targetId); if (!to || to === e) continue;
    const words = S.relationName(r.relationId), kind = g.kind(to), key = `${words}|${kind}`, x = groups.get(key) ?? { key, words, kind, items: [] };
    if (!x.items.includes(to)) x.items.push(to); groups.set(key, x);
  }
  const at = k => { const i = Object.keys(KINDS).indexOf(k); return i < 0 ? 99 : i; };
  return [...groups.values()].map(x => ({ ...x, items: x.items.sort(byNumber) })).sort((a, b) => a.words.localeCompare(b.words) || at(a.kind) - at(b.kind));
}
const gapOf = n => Math.min(ROW[1], Math.max(ROW[0], 440 / Math.ceil(n / 2)));
/* Where n boxes stand around the middle: half on each side, on an oval, a few far apart, many close together. -> [x from the middle, y from the middle] */
function around(n, width, box) {
  const right = Math.ceil(n / 2), left = n - right, gap = gapOf(n), out = [], reach = width / 2 - box / 2;
  for (const [many, side] of [[right, 1], [left, -1]]) for (let i = 0; i < many; i++) {
    const row = side > 0 ? i : many - 1 - i, y = (row - (many - 1) / 2) * gap, bend = Math.abs(y) / (right * gap / 2 + gap * .6);
    out.push([side * Math.max(box / 2 + 12, reach * Math.sqrt(1 - bend * bend)), y]);
  }
  return out;
}

window.Views.spider = (host, app, params) => {
  const { g } = app.ctx, st = app.state.spider ??= { way: [], open: new Set() }, asked = params.item != null ? g.byId.get(/^new:/.test(params.item) ? params.item : Number(params.item)) : null;
  const first = g.byId.get(app.state.chain?.id) ?? [...g.leaves(g.lists.requirements), ...g.leaves(g.lists.needs), ...g.items].find(x => x.rels.length), e = asked ?? g.byId.get(st.id) ?? first;
  host.append(pageHead('Spider diagram', 'One item and everything linked to it directly. Press a neighbour to move to it.'));
  if (!e) return void host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h2', { textContent: 'Nothing is linked yet' }), wordBtn('plus', 'Add user need', () => app.create('needs')))));
  if (st.id !== e.id) {   // going back to an item that is on the way already cuts the way off there
    const was = st.id, i = st.way.indexOf(e.id); st.way = i >= 0 ? st.way.slice(0, i) : g.byId.get(was) ? [...st.way, was].slice(-6) : st.way; st.from = was; st.id = e.id; st.open.clear();
  }
  const go = x => app.go('spider', { item: x.id }), way = st.way.map(id => g.byId.get(id)).filter(Boolean), groups = linksOf(app, e), total = groups.reduce((n, x) => n + x.items.length, 0);
  const owed = window.Gaps.find(app).filter(f => f.e === e);

  /* ---------- the boxes ---------- */
  const nodes = [];   // { n, id, cls }
  const put = (n, id, cls) => { nodes.push({ n, id, cls }); return n; };
  for (const x of groups) {
    /* The one you came from is never behind "more". */
    const list = [...x.items].sort((a, b) => (b.id === st.from) - (a.id === st.from)), all = st.open.has(x.key) || list.length <= FEW + 1, shown = all ? list : list.slice(0, FEW);
    for (const t of shown) put(el('button', { type: 'button', className: 'sp-box' + (t.id === st.from ? ' from' : ''), title: textOf(t), onclick: () => go(t), attrs: { 'data-id': String(t.id), 'aria-label': `${x.words} ${title(t)}` } },
      el('span', { className: 'small quiet', textContent: x.words }), el('span', { className: 'sp-name', dir: 'auto' }, icon(window.Kit.pageIconOf(g.pageOf(t))), el('span', { className: 'clamp2', textContent: title(t) }))), t.id, 'link');
    if (!all) put(el('button', { type: 'button', className: 'sp-box sp-more', onclick: () => { st.open.add(x.key); app.refresh(); }, attrs: { 'data-more': x.key } },
      el('span', { className: 'small quiet', textContent: x.words }), el('span', { textContent: `${fmtNum(list.length - FEW)} more ${(KINDS[kindOn(x.kind)] ?? KINDS.other).many}` })), x.key, 'link');
  }
  for (const { e: on, rule } of owed) { const say = rule.name(1).replace(/^./, c => c.toUpperCase()); put(el('button', { type: 'button', className: 'sp-box sp-lack', onclick: () => rule.fix(app, on), attrs: { 'data-rule': rule.id } }, el('span', { className: 'small warn', textContent: say }), el('span', { textContent: window.Gaps.buttonOf(rule, g, on) })), rule.id, 'lack'); }

  const text = textOf(e), K = KINDS[g.kind(e)] ?? KINDS.other;
  const mid = el('section', { className: 'sp-mid', attrs: { 'data-id': String(e.id), 'aria-label': title(e) } }, el('p', { className: 'small quiet', textContent: K.one.replace(/^./, c => c.toUpperCase()) }), el('h2', { dir: 'auto' }, title(e), ' ', mark(e)),
    text && text !== nameOf(e) ? el('p', { className: 'small clamp3', dir: 'auto', textContent: text }) : null, el('div', { className: 'row-acts' }, wordBtn('edit', 'Edit', () => app.edit(e), { attrs: { 'aria-label': `Edit ${title(e)}` } }), typeof e.id === 'number' && !window.Draft.isNew(e.id) ? (([screen, words]) => wordBtn('open', words, () => app.under(`diagrams/${screen}/${e.id}`, `${words} of ${title(e)}`).catch(x => app.announce(connector.saying(x, "Innoslate didn't open its diagram. Try again."))), { attrs: { 'aria-label': `${words} of ${title(e)}, in Innoslate`, 'data-tip': 'In Innoslate' } }))(THERE[g.kind(e)] ?? ['spider', 'Full spider diagram']) : null));
  const web = el('div', { className: 'sp' }), svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('aria-hidden', 'true');
  web.append(svg, mid, el('ul', {}, ...nodes.map(x => el('li', {}, x.n))));
  const find = picker({ label: 'Show another item', hint: 'Show another item', items: () => app.ctx.items, onPick: go }), back = way.at(-1);
  host.append(el('div', { className: 'map-tools' }, back ? iconBtn('back', `Back to ${title(back)}`, () => go(back), { className: 'box', id: 'sp-back' }) : null, el('div', { className: 'map-pick' }, find), el('p', { className: owed.length ? 'warn' : 'quiet', attrs: { role: 'status' }, textContent: `${total ? count(total, 'direct link') : 'Linked to nothing yet'}${owed.length ? `, ${fmtNum(owed.length)} missing` : ''}` })),
    way.length ? el('nav', { className: 'sp-way small', attrs: { 'aria-label': 'The way here' } }, ...way.flatMap(x => [el('button', { type: 'button', className: 'plain', dir: 'auto', textContent: title(x), onclick: () => go(x) }), el('span', { className: 'quiet', textContent: '›', attrs: { 'aria-hidden': 'true' } })]), el('span', { dir: 'auto', textContent: title(e) })) : '', web);

  /* ---------- where they stand ---------- */
  const line = ([x, y], cls) => { const p = document.createElementNS(SVG, 'line'); for (const [k, v] of Object.entries({ x1: 0, y1: 0, x2: x, y2: y })) p.setAttribute(k, v); if (cls) p.setAttribute('class', cls); return p; };
  let places = new Map();
  function draw() {
    const width = web.clientWidth, wide = width >= WIDE; web.classList.toggle('wide', wide); svg.replaceChildren(); places = new Map();
    if (!wide) { web.style.height = ''; for (const { n } of nodes) n.parentElement.style.translate = ''; return; }
    /* The box in the middle can be taller than a row, so the sides keep clear of it by their width alone. */
    const box = 220, middle = mid.offsetWidth, at = around(nodes.length, width, box), rows = Math.ceil(nodes.length / 2), height = Math.max(rows * gapOf(nodes.length) + 24, mid.offsetHeight + 40), clear = middle / 2 + box / 2 + 28;
    web.style.height = height + 'px'; svg.setAttribute('viewBox', `${-width / 2} ${-height / 2} ${width} ${height}`); svg.setAttribute('width', width); svg.setAttribute('height', height);
    nodes.forEach(({ n, id, cls }, i) => {
      let [x, y] = at[i]; if (Math.abs(y) < mid.offsetHeight / 2 + ROW[0] / 2) x = Math.sign(x) * Math.max(Math.abs(x), Math.min(clear, width / 2 - box / 2));
      n.parentElement.style.translate = `calc(${x}px - 50%) calc(${y}px - 50%)`; places.set(id, [x, y]); svg.append(line([x, y], n.classList.contains('from') ? 'from' : cls === 'lack' ? 'lack' : ''));
    });
  }
  new ResizeObserver(draw).observe(web); draw();

  /* The neighbour that was pressed moves to the middle, and the one before it to its new place. Nothing else moves. */
  const was = app.state.spiderAt; app.state.spiderAt = { id: e.id, places };
  if (asked && was && was.id !== e.id && !calm() && web.classList.contains('wide')) {
    const old = was.places.get(e.id), now = places.get(was.id), ease = { duration: 220, easing: 'cubic-bezier(.2, 0, 0, 1)' };
    if (old) mid.animate([{ transform: `translate(${old[0]}px, ${old[1]}px)` }, { transform: 'none' }], ease);
    for (const { n, id } of nodes) n.parentElement.animate(id === was.id && now ? [{ transform: `translate(${-now[0]}px, ${-now[1]}px)` }, { transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }], ease);
    svg.animate([{ opacity: 0 }, { opacity: 1 }], ease);
  }
};
window.Spider = { linksOf, around };
})();
