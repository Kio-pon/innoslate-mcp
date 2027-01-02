// The whole path on one line: from a user need on the left to the proof that it was met on the right.
// First every need as one row with a stop for each stage, then one need as a map you can drag, scroll and click.
(() => {
const { el, plainBtn, renderPaged, count } = window.OverviewUI;
const { CHAIN, KINDS, sayStep, sayShort, rank, wordsOf } = window.Chain;
const { title, short, nameOf, textOf, mark, pageHead, select, day } = window.Kit;
const STOPS = { needs: 'Need', requirements: 'Stakeholder requirement', system: 'System requirement', functions: 'Function', parts: 'Part', checks: 'Check', tests: 'Test', validation: 'Validation' };
const SVG = 'http://www.w3.org/2000/svg';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Where a need's path stops, in one sentence. */
function stopText(g, s) {
  const x = s.stop;
  if (!x) return ['Complete through validation', 'good'];
  if (x.state === 'failed') return [`${short(x.failed[0])} failed${g.inRound(x.failed[0])}`, 'bad'];
  if (x.missing.length) { const m = x.missing[0]; return [`Missing: ${short(m)} has no ${x.kind === 'functions' ? g.strict ? 'subsystem' : 'function or part' : KINDS[x.kind].one}${x.missing.length > 1 ? `, and ${x.missing.length - 1} more` : ''}`, 'warn']; }
  if (x.open.length && window.Rounds.unsure(g, x.open)) return [`Reading the result of ${short(x.open[0])}`, 'quiet'];
  if (x.open.length) return [`${short(x.open[0])} ${g.result(x.open[0]).status === 'Not Run' ? window.Rounds.waits(g, [x.open[0]]) : g.sayResult(x.open[0]).replace(/^./, c => c.toLowerCase())}`, 'warn'];
  return [`Incomplete before ${KINDS[x.kind].many}`, 'warn'];
}
/* The user needs an item leads back to. */
function rootsOf(g, e) {
  const seen = new Set([e]), out = [];
  for (const x of seen) { if (g.kind(x) === 'needs') out.push(x); else [...g.comesFrom(x), ...g.parents(x), ...g.up(x)].forEach(y => seen.add(y)); }
  return out;
}

/* The way from any item to the first ones that fit, by its links: { ends, way: what is between them }. A document and the top of a diagram hold everything, so nothing leads through those. */
function nearest(g, e, fits) {
  const from = new Map([[e, null]]), kind = g.kind, through = (x, t) => kind(t) === 'documents' ? x === e && kind(e) === 'files' : kind(x) === 'documents' && x !== e ? kind(t) === 'notes' : !['headings', 'other'].includes(kind(t)) && !g.isTop(t) && !g.isSystem(t);   // from a source document to what was taken from it
  for (let ring = [e]; ring.length;) {
    const ends = ring.filter(fits); if (ends.length) { const way = []; for (let x = from.get(ends[0]); x && x !== e; x = from.get(x)) way.unshift(x); return { ends, way }; }
    const next = []; for (const x of ring) for (const r of x.rels) { const t = g.byId.get(r.targetId); if (t && !from.has(t) && through(x, t) && g.counts(x, t, r, true)) { from.set(t, x); next.push(t); } }
    ring = next;
  }
  return { ends: [], way: [] };
}
/* The user needs whose story an item belongs to. On the standard that is every item: what a need was traced from, a risk, somebody outside the system. */
const storiesOf = (g, e) => { const roots = rootsOf(g, e); return roots.length || !g.strict ? { ends: roots, way: [] } : nearest(g, e, x => g.kind(x) === 'needs'); };
/* What changed last, and is in the story of a need. The coach takes three of these at a gate. */
const LATELY = 20;
function lately(g) {
  const out = []; for (const e of g.shown.filter(e => e.modified && !window.Draft.isNew(e.id) && !['documents', 'headings', 'other'].includes(g.kind(e))).sort((a, b) => b.modified - a.modified)) { const [need] = storiesOf(g, e).ends; if (need) out.push({ e, need }); if (out.length === LATELY) break; }
  return out;
}

/* ---------- every need, one row each ---------- */
function all(host, app) {
  const { g } = app.ctx, st = app.state.story ??= { filter: 'all' }, stories = g.leaves(g.lists.needs).map(g.story), broken = stories.filter(s => s.stop);
  host.append(pageHead('Story', 'Follow each user need from the evidence behind it to validation. Pick one to see its full map.'));
  if (!stories.length) return void host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, window.Kit.icon('needs'), el('h2', { textContent: 'Start with a user need' }), el('p', { textContent: 'Then you can follow it here, from requirements to validation.' }), window.Kit.wordBtn('plus', 'Add first user need', () => app.create('needs'), { className: 'main' }))));
  const row = ({ e, ...s }) => {   // e: the item a chain was picked by
    const [words, tone] = stopText(g, s), at = s.stop ? rank(s.stop.kind) : CHAIN.length;
    return el('button', { type: 'button', className: 'track', onclick: () => app.go('story', { item: (e ?? s.need).id }), attrs: { 'data-need': String(s.need.id), ...(e && { 'data-item': String(e.id) }), 'aria-label': `${e && e !== s.need ? `${title(e)}, in the story of ` : ''}${title(s.need)}. ${words}` } },
      el('span', { className: 'track-need' }, e ? el('span', { className: 'small quiet', dir: 'auto', textContent: `${title(e)}, changed ${day(e.modified)}${e.modifiedBy ? ` by ${e.modifiedBy}` : ''}` }) : null, el('span', { className: 'num', textContent: short(s.need) }), el('span', { className: 'track-text', dir: 'auto', textContent: textOf(s.need) }), el('span', { className: 'small ' + tone, textContent: words })),
      ...s.steps.map((x, i) => el('span', { className: `stop ${x.state}${i < at ? ' run' : ''}`, title: `${STOPS[x.kind]}: ${sayStep(x)}`, attrs: { 'aria-hidden': 'true' } })));
  };
  const list = el('div', { className: 'tracks' }), tabs = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Filter' } });
  const sets = [['all', 'All', stories], ['broken', 'Incomplete', broken], ['done', 'Complete', stories.filter(s => !s.stop)]];
  /* The reviewer's question at a gate: take three chains nobody picked and walk each from the evidence to the proof. */
  const pool = g.strict ? lately(g).map(({ e, need }) => ({ ...g.story(need), e })) : stories, idOf = s => (s.e ?? s.need).id;
  const random = ['three', '3 at random', pool.filter(s => st.picked?.includes(idOf(s)))]; if (pool.length > 3) sets.push(random);
  if (st.filter === 'three' && !(pool.length > 3 && random[2].length)) st.filter = 'all';
  const three = () => { const left = [...pool], out = []; while (out.length < 3) out.push(...left.splice(Math.floor(Math.random() * left.length), 1)); random[2] = pool.filter(s => out.includes(s)); st.picked = out.map(idOf); st.filter = 'three'; draw(); };
  const draw = () => {
    tabs.replaceChildren(...sets.map(([id, label, l]) => el('button', { type: 'button', textContent: id === 'three' ? st.filter === id ? '3 others at random' : label : `${label} (${l.length})`, onclick: () => { if (id === 'three') return three(); st.filter = id; draw(); }, attrs: { 'aria-pressed': String(st.filter === id) } })));
    renderPaged(list, sets.find(x => x[0] === st.filter)[2], el('p', { className: 'quiet', textContent: st.filter === 'done' ? 'No user need has reached validation yet.' : 'No matching user needs.' }), row, { onAnnounce: app.announce });
  };
  draw();
  host.append(el('div', { className: 'panel story-all' }, tabs, el('div', { className: 'track heads', attrs: { 'aria-hidden': 'true' } }, el('span'), ...CHAIN.map(k => el('span', { textContent: STOPS[k] }))), list));
}

/* What a need rests on: the sentences somebody said, and the files those were taken from. */
function evidenceOf(g, need) {
  const own = window.Linked.sourcesOf(g, need, ['notes', 'files']), links = own.map(e => [e, need]);
  for (const e of own) { const d = g.kind(e) === 'notes' && g.docOf(e); if (d) for (const f of window.Linked.sourcesOf(g, d, ['files'])) links.push([f, e]); }
  return { list: [...new Set(links.map(l => l[0]))], links };
}
/* ---------- one need as a map ---------- */
const LIMIT = 24;
function map(host, app, item) {
  const { g } = app.ctx, { ends: roots, way } = storiesOf(g, item), st = app.state.map ??= {};
  if (!roots.length) {
    host.append(pageHead('Story', `${title(item)} is not linked to a user need yet.`), el('div', { className: 'panel' }, el('div', { className: 'first' }, el('p', { textContent: 'Link it to an item in the previous stage to see its full story here.' }), el('button', { type: 'button', className: 'main', textContent: `Link ${short(item)}`, onclick: () => window.Kit.review.editAt(app, item, 'links') }), plainBtn('All user needs', () => app.go('story')))));
    return;
  }
  const need = roots.find(r => r.id === st.root) ?? roots[0], s = g.story(need), [words, tone] = stopText(g, s), needs = g.leaves(g.lists.needs), at = needs.indexOf(need);
  const drawn = new Set(Object.values(s.columns).flat()), on = way.findIndex(x => drawn.has(x)), steps = drawn.has(item) ? [] : on < 0 ? way : way.slice(0, on + 1);   // from there on it is on the map
  const jump = n => app.go('story', { item: n.id });
  const which = select(needs.map(n => [n.id, title(n)]), need.id, { onchange: ev => jump(needs[ev.target.selectedIndex]), attrs: { 'aria-label': 'User need' } });
  host.append(el('header', {}, el('div', {}, el('h1', { tabIndex: -1 }, window.Kit.icon('story'), `Story of ${short(need)}`), el('p', { className: 'lead', dir: 'auto', textContent: textOf(need) }), el('p', { className: tone, textContent: words }), steps.length ? el('p', { className: 'small quiet', id: 'story-way', dir: 'auto' }, `${title(item)} belongs to it through `, ...steps.flatMap((x, i) => [i ? ', then ' : '', el('button', { type: 'button', className: 'ref', dir: 'auto', textContent: title(x), onclick: () => app.open(x) })]), '.') : null), window.Kit.wordBtn('back', 'All user needs', () => app.go('story'), { className: 'plain' })),
    el('div', { className: 'map-tools' }, el('div', { className: 'map-pick' }, which), window.Kit.iconBtn('back', 'Previous user need', () => jump(needs[at - 1]), { className: 'box', disabled: at <= 0 }), window.Kit.iconBtn('next', 'Next user need', () => jump(needs[at + 1]), { className: 'box', disabled: at < 0 || at === needs.length - 1 }),
      s.stop ? el('button', { type: 'button', id: 'to-stop', textContent: 'Jump to gap', onclick: () => toCol(rank(s.stop.kind)) }) : null));

  // columns of cards, in an order that keeps linked cards near each other
  const cards = new Map(), place = new Map(), svg = document.createElementNS(SVG, 'svg'), canvas = el('div', { className: 'canvas' }), pan = el('div', { className: 'map fill', tabIndex: 0, attrs: { role: 'group', 'aria-label': 'Story map from left to right. Drag, scroll, or use arrow keys to move.' } }, canvas);
  svg.setAttribute('aria-hidden', 'true'); canvas.append(svg);
  const changed = e => e.modified && !window.Draft.isNew(e.id) ? el('span', { className: 'small quiet', textContent: `${day(e.modified)}${e.modifiedBy ? `, ${e.modifiedBy}` : ''}`, title: 'Last changed' }) : null;
  const proof = evidenceOf(g, need), first = el('section', { className: 'col ' + (proof.list.length ? 'done' : 'none'), attrs: { 'data-kind': 'evidence', 'aria-label': 'Evidence' } },
    el('div', { className: 'col-head' }, el('button', { type: 'button', className: 'plain', textContent: 'Evidence', onclick: () => app.go('notes') }), el('p', { className: 'small quiet', textContent: proof.list.length ? 'Start' : 'None yet' })),
    ...proof.list.map(e => { const c = el('button', { type: 'button', className: 'card' + (e.id === item.id ? ' here' : ''), onclick: () => app.open(e), attrs: { 'data-id': String(e.id) } }, e.number ? el('span', { className: 'num', textContent: e.number }) : null, el('span', { className: 'card-name', dir: 'auto', textContent: g.kind(e) === 'notes' ? textOf(e) || nameOf(e) : nameOf(e) }), changed(e), mark(e)); cards.set(e.id, c); return c; }),
    proof.list.length ? null : el('div', { className: 'card gap' }, el('span', { textContent: `${short(need)} has no evidence yet` }), window.Kit.iconBtn('link', `Link evidence to ${short(need)}`, () => window.Kit.review.editAt(app, need, 'links'), { tip: 'Link evidence', className: 'go small-btn' })));
  const colEls = s.steps.map((x, i) => {
    const kids = s.columns[x.kind], mid = e => { const p = g.comesFrom(e).map(y => place.get(y.id)).filter(n => n != null); return p.length ? p.reduce((a, b) => a + b, 0) / p.length : 1e9; };
    const order = (i ? kids.map(e => [mid(e), e]).sort((a, b) => a[0] - b[0]).map(p => p[1]) : kids).sort((a, b) => (g.pageOf(a) === 'subsystem') - (g.pageOf(b) === 'subsystem'));
    order.forEach((e, n) => place.set(e.id, n));
    const shown = st.open === `${need.id}${x.kind}` ? order : order.slice(0, LIMIT);
    const card = e => {
      const isTest = x.kind === 'tests' || x.kind === 'validation', c = el('button', { type: 'button', className: 'card' + (e.id === item.id && item !== need ? ' here' : ''), onclick: () => app.open(e), attrs: { 'data-id': String(e.id) } },
        e.number ? el('span', { className: 'num', textContent: e.number }) : null, el('span', { className: 'card-name', dir: 'auto', textContent: nameOf(e) || textOf(e) }), isTest ? window.Rounds.text(g, e) : null, changed(e), mark(e));
      cards.set(e.id, c); return c;
    };
    const what = x.kind === 'functions' ? 'function' : KINDS[x.kind].one;
    const gap = e => { const draw = window.Chain.isDrawn(g, x.kind, g.kind(e)), say = draw ? window.Diagrams.drawnWord(x.kind, g.kind(e)) : `Add ${what}`, c = el('div', { className: 'card gap', attrs: { 'data-gap': String(e.id) } }, el('span', { textContent: `${short(e)} has no ${what} yet` }), window.Kit.iconBtn(draw ? 'diagrams' : 'plus', `${say} for ${short(e)}`, () => app.create(x.kind, [e]), { tip: say, className: 'go small-btn' })); cards.set(`gap:${x.kind}:${e.id}`, c); return c; };
    return el('section', { className: 'col ' + x.state, attrs: { 'data-kind': x.kind, 'aria-label': KINDS[x.kind].title } },
      el('div', { className: 'col-head' }, el('button', { type: 'button', className: 'plain', textContent: KINDS[x.kind].title, onclick: () => app.go(x.kind) }), el('p', { className: 'small quiet', textContent: x.kind === 'needs' ? '' : x.state === 'waiting' ? 'Later stage' : sayShort(x), title: sayStep(x) })),
      ...x.missing.slice(0, 3).map(gap), x.missing.length > 3 ? el('p', { className: 'small warn', textContent: `${x.missing.length - 3} more missing.` }) : null,
      ...shown.flatMap((e, n) => g.pageOf(e) === 'subsystem' && (!n || g.pageOf(shown[n - 1]) !== 'subsystem') ? [el('div', {}, el('button', { type: 'button', className: 'open', textContent: wordsOf('subsystem').title, onclick: () => app.go('subsystem') })), card(e)] : [card(e)]), shown.length < order.length ? el('button', { type: 'button', className: 'plain', textContent: `Show ${order.length - shown.length} more`, onclick: () => { st.open = `${need.id}${x.kind}`; app.refresh(); } }) : null);
  });
  canvas.append(first, ...colEls); host.append(pan); const across = [first, ...colEls];
  const smooth = () => calm() ? 'auto' : 'smooth';
  const toCol = i => { const c = colEls[i]; pan.scrollTo({ left: c.offsetLeft - (pan.clientWidth - c.offsetWidth) / 2, behavior: smooth() }); (c.querySelector('.gap button') ?? c.querySelector('.card'))?.focus({ preventScroll: true }); };

  // the thread
  const inStory = new Set(cards.keys()), edges = proof.links.map(([a, b]) => [a.id, b.id, b === need ? 1 : 0]);
  for (const x of s.steps) {
    for (const e of s.columns[x.kind]) if (cards.has(e.id)) {
      for (const y of g.comesFrom(e)) if (inStory.has(y.id)) edges.push([y.id, e.id, rank(x.kind) - rank(g.kind(y))]);
      for (const c of g.down(e)) if (inStory.has(c.id)) edges.push([e.id, c.id, 0]);
    }
    for (const e of x.missing) if (cards.has(`gap:${x.kind}:${e.id}`) && cards.has(e.id) && rank(x.kind) - rank(g.kind(e)) === 1) edges.push([e.id, `gap:${x.kind}:${e.id}`, 1, true]);
  }
  // A link that skips stages is left out when the same two items are already joined step by step.
  const next = new Map(); for (const [a, b, , broken] of edges) if (!broken) next.set(a, [...(next.get(a) ?? []), b]);
  const joined = (a, b) => { const seen = new Set(), go = (x, d) => (next.get(x) ?? []).some(y => (y === b && d > 0) || (!seen.has(y) && (seen.add(y), go(y, d + 1)))); return go(a, 0); };
  const paths = edges.filter(([a, b, skip]) => skip < 2 || !joined(a, b)).map(([a, b, skip, broken]) => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('pathLength', '1'); if (broken) p.classList.add('broken'); if (skip > 1) p.classList.add('far'); p.style.setProperty('--i', String(Math.max(0, rank(g.kind(g.byId.get(a) ?? need))))); svg.append(p); return { a, b, p, skip, broken: !!broken }; });
  function draw() {
    const o = canvas.getBoundingClientRect();
    svg.setAttribute('width', canvas.scrollWidth); svg.setAttribute('height', canvas.scrollHeight);
    for (const { a, b, p, skip } of paths) {
      const A = cards.get(a).getBoundingClientRect(), B = cards.get(b).getBoundingClientRect(), y1 = A.top - o.top + Math.min(22, A.height / 2), y2 = B.top - o.top + Math.min(22, B.height / 2);
      if (!skip) { const x = A.left - o.left; p.setAttribute('d', `M${x} ${y1} h-10 V${y2} h10`); continue; }
      const x1 = A.right - o.left, x2 = B.left - o.left, m = Math.min(60, (x2 - x1) / 2);
      if (skip > 1) { const c = (x2 - x1) * .35; p.setAttribute('d', `M${x1} ${y1} C${x1 + c} ${y1} ${x2 - c} ${y2} ${x2} ${y2}`); }   // straight across, behind the cards of the stages it skips
      else p.setAttribute('d', `M${x1} ${y1} C${x1 + m} ${y1} ${x2 - m} ${y2} ${x2} ${y2}`);
    }
  }
  new ResizeObserver(draw).observe(canvas); draw();
  if (app.state.mapSeen !== need.id) { app.state.mapSeen = need.id; svg.classList.add('drawing'); }

  // pointing at a card lights up the items it is linked to, and nothing else: not what those are linked to, and not a gap
  function light(id) {
    const near = id == null ? [] : paths.filter(e => (e.a === id || e.b === id) && (!e.broken || String(id).startsWith('gap:'))), on = new Set(id == null ? [] : [id, ...near.flatMap(e => [e.a, e.b])]);
    canvas.classList.toggle('lit', id != null);
    for (const [k, c] of cards) c.classList.toggle('on', on.has(k));
    for (const e of paths) e.p.classList.toggle('on', near.includes(e));
  }
  const idOf = t => { const c = t.closest?.('.card'); return c ? [...cards].find(([, v]) => v === c)?.[0] : null; };
  canvas.addEventListener('pointerover', ev => light(idOf(ev.target))); canvas.addEventListener('pointerleave', () => light(idOf(document.activeElement)));
  canvas.addEventListener('focusin', ev => light(idOf(ev.target))); canvas.addEventListener('focusout', () => light(null));

  // drag to move, with a small threshold so a click on a card stays a click
  let from = null, moved = false;
  pan.addEventListener('pointerdown', ev => { if (ev.pointerType === 'mouse' && ev.button === 0) { from = { x: ev.clientX, y: ev.clientY, l: pan.scrollLeft, t: pan.scrollTop }; moved = false; } });
  pan.addEventListener('pointermove', ev => {
    if (!from) return;
    const dx = ev.clientX - from.x, dy = ev.clientY - from.y;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    if (!moved) { moved = true; pan.setPointerCapture(ev.pointerId); pan.classList.add('dragging'); }
    pan.scrollLeft = from.l - dx; pan.scrollTop = from.t - dy;
  });
  const drop = () => { from = null; pan.classList.remove('dragging'); };
  pan.addEventListener('pointerup', drop); pan.addEventListener('pointercancel', drop);
  pan.addEventListener('click', ev => { if (moved) { ev.stopPropagation(); ev.preventDefault(); moved = false; } }, true);
  pan.addEventListener('dragstart', ev => ev.preventDefault());
  pan.addEventListener('keydown', ev => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key], c = document.activeElement.closest('.card');
    if (!step) return;
    if (!c) { if (step[0]) { ev.preventDefault(); pan.scrollBy({ left: step[0] * 160, behavior: smooth() }); } return; }
    ev.preventDefault();
    const col = c.closest('.col'), inCol = x => [...x.querySelectorAll('.card')], y = c.getBoundingClientRect().top;
    let to = null;
    if (step[1]) to = inCol(col)[inCol(col).indexOf(c) + step[1]];
    else for (let i = across.indexOf(col) + step[0]; across[i] && !to; i += step[0]) to = inCol(across[i]).sort((a, b) => Math.abs(a.getBoundingClientRect().top - y) - Math.abs(b.getBoundingClientRect().top - y))[0];
    if (to) { (to.matches('button') ? to : to.querySelector('button')).focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest', inline: 'center', behavior: smooth() }); }
  });
  if (st.for === `${need.id}` && st.left) { pan.scrollLeft = st.left; } else if (item !== need) requestAnimationFrame(() => cards.get(item.id)?.scrollIntoView({ block: 'nearest', inline: 'center' }));
  pan.addEventListener('scroll', () => { st.for = `${need.id}`; st.left = pan.scrollLeft; }, { passive: true });
}

window.Views = Object.assign(window.Views ?? {}, {
  story(host, app, params) {
    const id = params.item, e = id != null ? app.ctx.g.byId.get(/^new:/.test(id) ? id : Number(id)) : null;
    e ? map(host, app, e) : all(host, app);
  },
});
window.Story = { nearest, storiesOf, lately };
})();
