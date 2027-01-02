// One stage beside the one it comes from: every item stands next to what it belongs to, with the lines between them.
// The same code draws every step, from evidence and user needs to validation. Chain.fromOf says what comes from what.
(() => {
const { el, count, fmtNum, plainBtn } = window.OverviewUI;
const { KINDS, fromOf, linkFor, oldLink, kindOn, wordsOf } = window.Chain;
const { title, short, textOf, nameOf, ownName, byNumber, icon, iconBtn, wordBtn, mark, dialog, area, select } = window.Kit;
const BATCH = 40, SVG = 'http://www.w3.org/2000/svg', LINE = 24;   // LINE: how far down a card its line starts
const named = kind => !!wordsOf(kind).nameExample, uniq = l => [...new Set(l)];
const say = (kind, e) => [named(kind) || ownName(e) ? nameOf(e) : '', textOf(e)].filter((x, i, l) => x && l.indexOf(x) === i);

/* The link a new item of this kind gets to its source, and its other end. */
function tie(S, kind, from) {
  const r = linkFor(kind, from) ? null : linkFor(from, kind), l = r ? null : linkFor(kind, from) ?? oldLink(kind, from);
  if (!l && !r) return null;
  const rel = l ? S.relation(l[2]).id : S.back(S.relation(r[2]).id);
  return { rel, back: S.back(rel) };
}
/* Everything of those kinds an item is linked to, whatever the link is called. Of its own kind only what is above it. */
const sourcesOf = (g, e, kinds) => uniq(e.rels.map(r => g.byId.get(r.targetId)).filter(x => x && x.id !== e.id && kinds.includes(g.kind(x)) && (g.kind(x) !== g.kind(e) || g.up(e).includes(x)))).sort(byNumber);
/* What the items of a page can come from. A function can answer a requirement of either level, and one of a subsystem comes from the level above. */
/* On the standard a function answers a requirement of a subsystem, and a system requirement is met by subsystems. */
const srcOn = (g, page, k) => g.strict && page === 'functions' && k === 'system' ? 'subsystem' : window.Chain.srcOn(page, k);
const pool = (g, page, k) => window.Chain.PAGES[srcOn(g, page, k)] || window.Chain.PAGES[page] ? g.on(srcOn(g, page, k)) : g.sources(k);
/* Requirements one level down hang under the system requirement they come from. */
const isSub = page => kindOn(page) === 'system' && wordsOf(page).level === 3;
/* An item with everything above or below it. */
const line = (g, e, way) => { const out = new Set([e]); for (const x of out) g[way](x).forEach(y => out.add(y)); return out; };

/* ---------- choosing what something comes from ---------- */
/* Tick items from a list. kinds: pages, and the subsystem requirements stand beside the system ones. not: what cannot be picked. onDone gets the ones that were added and the ones that were taken away. */
function choose(app, { name, kinds: asked, picked, not = new Set(), low = false, onDone }) {
  const { g } = app.ctx, kinds = asked.flatMap(k => k === 'system' && g.on('subsystem').length ? [k, 'subsystem'] : [k]).filter(k => !(low && k === 'system' && g.on('subsystem').length)), was = new Set(picked), now = new Set(picked), d = dialog('choose', name), first = kinds.find(k => g.on(k).some(e => was.has(e.id))) ?? kinds.find(k => g.on(k).length) ?? kinds[0];
  let kind = first;
  const search = el('input', { type: 'search', placeholder: 'Number or word', attrs: { 'aria-label': 'Search' } }), list = el('ul', { className: 'choose-list' }), sum = el('p', { className: 'small quiet', attrs: { role: 'status' } });
  const tabs = kinds.length > 1 ? el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Type' } }) : null;
  const total = () => { sum.textContent = now.size ? `Picked: ${[...now].map(id => g.byId.get(id)).filter(Boolean).sort(byNumber).slice(0, 8).map(short).join(', ')}${now.size > 8 ? ` and ${now.size - 8} more` : ''}` : 'Nothing picked'; };
  function draw() {
    tabs?.replaceChildren(...kinds.map(k => el('button', { type: 'button', textContent: wordsOf(k).title, onclick: () => { kind = k; draw(); }, attrs: { 'aria-pressed': String(k === kind) } })));
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean), hits = (kind === 'notes' ? g.sources(kind) : g.on(kind)).filter(e => !not.has(e) && words.every(w => (title(e) + ' ' + textOf(e)).toLowerCase().includes(w)));
    hits.sort((a, b) => was.has(b.id) - was.has(a.id));   // the ones it already has stand first
    list.replaceChildren(...hits.slice(0, 200).map(e => {
      const box = el('input', { type: 'checkbox', checked: now.has(e.id), onchange: () => { box.checked ? now.add(e.id) : now.delete(e.id); total(); } }), [head, more] = say(kind, e);
      return el('li', {}, el('label', {}, box, el('span', { dir: 'auto' }, e.number ? el('b', { className: 'num', textContent: e.number + ' ' }) : null, head ?? 'No text yet', more ? el('span', { className: 'small quiet clamp', textContent: more }) : null)));
    }), ...(hits.length > 200 ? [el('li', { className: 'quiet', textContent: `${fmtNum(hits.length - 200)} more. Search to find them.` })] : []), ...(hits.length ? [] : [el('li', { className: 'quiet', textContent: words.length ? 'Nothing matches.' : `No ${wordsOf(kind).many} yet.` })]));
  }
  let timer; search.oninput = () => { clearTimeout(timer); timer = setTimeout(draw, 120); };
  d.append(el('h2', { textContent: name }), ...[tabs, search, list, sum].filter(Boolean), el('div', { className: 'acts' },
    el('button', { type: 'button', className: 'main', textContent: 'Done', onclick: () => { d.close(); onDone([...now].filter(id => !was.has(id)), [...was].filter(id => !now.has(id))); } }), el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() })));
  draw(); total(); d.showModal(); search.focus();
}
/* The links made a moment ago. Their lines are drawn, the others are simply there. since: when the first one started, because the lines are made again whenever something moves. */
let made = { of: new Set() };
/* Put links between items into the draft, or take them out, as one change. */
function join(app, pairs, gone = []) {
  const { g, S } = app.ctx;
  if (!pairs.length && !gone.length) return;
  window.Draft.batch(() => {
    for (const [e, x] of pairs) { const t = tie(S, g.kind(e), g.kind(x)); if (t) window.Draft.link(e.id, t.rel, x.id, t.back); }
    for (const [e, x] of gone) for (const r of e.rels.filter(r => r.targetId === x.id)) window.Draft.unlink(e.id, r.relationId, x.id, S.back(r.relationId));
  });
  made = { of: new Set(pairs.flatMap(([e, x]) => [`${e.id} ${x.id}`, `${x.id} ${e.id}`])) };
  app.refresh(); app.announce(pairs.length + gone.length === 1 ? 'Link changed in draft.' : `${count(pairs.length + gone.length, 'link')} changed in draft.`);
}
function chooseSources(app, e) {
  const { g } = app.ctx, from = fromOf(g, g.pageOf(e)), have = sourcesOf(g, e, from), at = id => g.byId.get(id);
  choose(app, { name: `Where does ${short(e)} come from?`, kinds: from, picked: have.map(x => x.id), not: line(g, e, 'down'), onDone: (more, less) => join(app, more.map(id => [e, at(id)]), less.map(id => [e, at(id)])) });
}
function chooseTargets(app, page, s) {
  const { g } = app.ctx, have = g.on(page).filter(e => e.rels.some(r => r.targetId === s.id)), at = id => g.byId.get(id);
  choose(app, { name: `Which ${wordsOf(page).many} come from ${short(s)}?`, kinds: [page], picked: have.map(x => x.id), not: line(g, s, 'up'), onDone: (more, less) => join(app, more.map(id => [at(id), s]), less.map(id => [at(id), s])) });
}

/* ---------- the groups ---------- */
/* Each source with the items that come from it. An item with several sources stands in full beside the first and as a short line beside the others. */
function group(app, page, src, hits, { gaps, narrowed }) {
  const { g } = app.ctx, kind = kindOn(page), sub = isSub(page), here = window.Chain.PAGES[page] ? new Set(g.on(page)) : null, inHits = new Set(hits), of = new Map(), full = new Set(), own = new Map(hits.map(e => [e.id, sourcesOf(g, e, [src]).filter(s => here ? !here.has(s) : g.pageOf(s) !== page)]));   // one that comes from another one here stands under it
  for (const e of hits) for (const s of own.get(e.id)) of.has(s.id) ? of.get(s.id).push(e) : of.set(s.id, [e]);
  const docs = new Map(), place = e => { const d = g.docOf(e); if (!docs.has(d)) docs.set(d, d ? 0 : 1); return d; };
  const sources = [...pool(g, page, src)], seen = new Set(sources.map(e => e.id));
  for (const id of of.keys()) if (!seen.has(id)) sources.push(g.byId.get(id));   // outside the part on screen, but linked to it
  sources.forEach(place);
  const order = [...docs.keys()].sort((a, b) => (!a - !b) || (a ? g.byLevel(a, b) || byNumber(a, b) || a.id - b.id : 0)), rank = new Map(order.map((d, i) => [d, i]));
  sources.sort((a, b) => rank.get(g.docOf(a)) - rank.get(g.docOf(b)) || byNumber(a, b));
  const nest = (e, depth, out) => { full.add(e); out.push({ e, depth }); for (const c of sub ? g.down(e) : g.children(e)) if (inHits.has(c) && !full.has(c) && g.kind(c) === kind && !own.get(c.id).length) nest(c, depth + 1, out); };
  const tested = src === 'checks' && ['tests', 'validation'].includes(kind);   // either one closes a check, and only a check of a stakeholder requirement asks for a validation
  const wants = tested ? ['tests', 'validation'] : kind === 'functions' ? ['functions', 'parts'] : kind === 'checks' ? g.CHECKED : [kind], needy = !['notes', 'files', 'tests', 'scenarios'].includes(src) && !(kind === 'scenarios') && !['flows', 'connections'].includes(kind) && !(sub && src !== 'system');
  const list = [], idle = [];
  for (const s of sources) {
    const mine = of.get(s.id) ?? [], out = [];
    for (const e of mine.sort(byNumber)) full.has(e) ? out.push({ e, short: true }) : nest(e, 0, out);
    const missing = needy && !mine.length && !(tested && kind === 'validation' && !g.comesFrom(s, 'requirements').length) && g.leaves([s]).length > 0 && !(wordsOf(page).direct ? false : sub ? g.split(s) : g.reaches(s, wants));
    if (gaps ? missing : mine.length || (missing && !narrowed)) list.push({ s, doc: g.docOf(s), items: out, missing });
    else if (!narrowed && !gaps) idle.push({ s, doc: g.docOf(s), items: [], missing: false });
  }
  const left = gaps ? [] : hits.filter(e => !full.has(e)), other = [], loose = [];
  for (const e of left) (g.alone(e) && !sourcesOf(g, e, fromOf(g, page)).length ? loose : other).push(e);
  return { list, idle, loose, other, docs: order.length };
}
/* How many sources still have nothing that answers them. */
function gapCount(app, page, src) { return group(app, page, src, app.ctx.g.on(page), { gaps: true }).list.length; }
/* The kind of source to start with: the one most items are linked to, or the first one there is. */
function usual(app, kind) {
  const { g } = app.ctx, n = Object.fromEntries(fromOf(g, kind).map(k => [k, 0]));
  for (const e of g.on(kind)) for (const r of e.rels) { const t = g.byId.get(r.targetId), k = t && g.kind(t); if (k in n) n[k]++; }
  return fromOf(g, kind).reduce((a, b) => n[b] > n[a] ? b : a, fromOf(g, kind).find(k => g.lists[k].length) ?? fromOf(g, kind)[0]);
}

/* ---------- writing new ones in place ---------- */
function composer(app, page, src, st) {
  const { g, S } = app.ctx, kind = kindOn(page), K = wordsOf(page), c = st.compose, docs = K.doc ? g.docsFor(kind, false).filter(d => !K.level || [K.level, ...(kind === 'checks' ? [0] : [])].includes(g.docLevel(d))) : [], from = () => c.from.map(id => g.byId.get(id)).filter(Boolean).sort(byNumber);
  const doc = () => c.doc ?? window.Kit.into(app, kind, docs, c.from.map(to => ({ to })), K.level);
  const room = window.Kit.insideOf(g, page, c.from), within = () => c.within === undefined ? room.usual : c.within; c.type ??= window.Kit.firstType(K, g);
  const number = () => window.Kit.numbersOf(app, kind, [{ from: c.from }], K.doc ? doc() : undefined, within() ?? undefined)[0];
  const name = named(kind) ? el('input', { type: 'text', id: 'cp-name', dir: 'auto', maxLength: 200, value: c.name ?? '', placeholder: K.nameExample, attrs: { 'aria-label': 'Name' } }) : null;
  const text = area(c.text ?? '', { id: 'cp-text', placeholder: K.example ?? '', className: 'main-text', rows: name ? 2 : 2, attrs: { 'aria-label': K.ask ?? `New ${K.one}` } });
  const notes = el('ul', { className: 'issues', attrs: { 'aria-live': 'polite' } }), add = el('button', { type: 'button', className: 'main', textContent: 'Add', disabled: true, onclick: () => commit() });
  const rows = () => window.Kit.linesOf(page, name && !/\n/.test(text.value.trim()) ? '' : text.value);
  const num = el('span', { className: 'num', textContent: number() || `New ${K.one}` });
  let timer;
  function look() {
    c.text = text.value; c.name = name?.value;
    const many = rows(), ready = name ? name.value.trim() || many.length : text.value.trim();
    add.disabled = !ready; add.textContent = many.length > 1 ? `Add ${count(many.length, K.one, K.many)}` : 'Add';
    clearTimeout(timer); timer = setTimeout(async () => {
      const out = [];
      if (!notes.isConnected) return;
      if (ready && many.length < 2) {
        out.push(...(window.Naming?.forNew?.(g, { kind, number: number(), name: name?.value ?? '', text: text.value, docId: K.doc ? doc() : undefined }) ?? []).map(f => [f.level === 'bad', f.say]));
        const binds = kind === 'needs' && !name?.value.trim() && window.Kit.review.needSays(text.value); if (binds) out.push([false, binds]);
        if (K.wording && text.value.trim()) { const { rows: r } = await connector.check({ rows: [{ text: text.value, rationale: '1', need: '1' }] }); out.push(...window.Kit.faults(r[0]).map(f => [true, f.text])); }
      }
      notes.replaceChildren(...out.slice(0, 4).map(([bad, words]) => el('li', { className: 'line ' + (bad ? 'bad' : 'warn') }, icon('alert'), el('span', { textContent: words }))));
    }, 300);
  }
  function commit() {
    const many = rows(), list = many.length > 1 ? many : name ? [{ name: name.value.trim() || many[0]?.name, words: name.value.trim() ? text.value.trim() : many[0]?.words ?? '' }] : many;
    if (!list.length || !(list[0].name || list[0].words)) return;
    clearTimeout(timer);
    const made = window.Kit.addRows(app, { kind, doc: K.doc ? doc() : null, type: c.type, parent: within(), rows: list.map(r => ({ ...r, from: r.from ?? c.from })) });
    if (K.doc && !c.doc) c.doc = made.doc; c.text = ''; c.name = '';
    c.loose = c.from.length ? '' : `Added ${list.length === 1 ? 'one' : fmtNum(list.length)}, but not linked to any ${KINDS[src].one} yet.`;
    app.refresh(); app.announce(c.loose || `Added ${list.length === 1 ? 'one' : fmtNum(list.length)}. Write the next one.`);
    const box = document.getElementById(name ? 'cp-name' : 'cp-text'); box?.focus({ preventScroll: true }); box?.closest('.it').scrollIntoView({ block: 'nearest' });
  }
  const close = () => { st.compose = null; app.refresh(); document.querySelector(`[data-add="${c.src}"]`)?.focus(); };
  const keys = ev => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); if (ev.target === name && !name.value.trim()) return; ev.target === name ? text.focus() : commit(); } else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); if (!(text.value.trim() || name?.value.trim())) close(); } };
  for (const x of [name, text]) if (x) { x.addEventListener('input', look); x.addEventListener('keydown', keys); }
  const lines = () => from().map(x => short(x)).join(', ');
  /* With more than one document, the student sees where this one goes and can change it. */
  const place = docs.length > 1 ? select(docs.map(x => [x.id, title(x)]), doc(), { className: 'cp-doc', onchange: ev => { c.doc = docs.find(x => String(x.id) === ev.target.value).id; num.textContent = number(); look(); }, attrs: { 'aria-label': 'Document' } }) : null;
  const type = window.Kit.typePick(K, g, c.type, v => { c.type = v; }), inside = window.Kit.insidePick(room.all, within(), e => { c.within = e; num.textContent = number(); look(); });
  const pick = () => choose(app, { name: 'Where does it come from?', kinds: fromOf(g, page), low: g.strict && page === 'functions', picked: c.from, onDone: (more, less) => { c.from = [...c.from.filter(id => !less.includes(id)), ...more]; app.refresh(); document.getElementById('cp-text')?.focus(); } });
  queueMicrotask(look);
  return el('div', { className: 'it write', attrs: { 'data-line': '' } }, el('div', { className: 'it-top' }, num, el('span', { className: 'it-acts' }, iconBtn('close', 'Stop writing', close, { tip: 'Close' }))),
    ...[name, text].filter(Boolean), notes, c.loose && !c.from.length ? el('p', { className: 'line small warn' }, icon('alert'), el('span', { textContent: c.loose })) : '',
    el('div', { className: 'it-foot' }, el('span', { className: 'line small' + (c.from.length ? '' : ' warn') }, icon('link'), plainBtn(c.from.length ? `From ${lines()}` : `Pick the ${KINDS[src].one} this comes from`, pick)), type, inside, place, el('span', { className: 'small quiet hint', textContent: 'Press Enter to add it. Paste a list to add several.' }), add));
}
/* Start writing beside a source, or at the top of the page. There the source is known already when the project has only one. */
function write(app, kind, id, st) {
  const { g } = app.ctx, all = fromOf(g, kind).flatMap(k => pool(g, kind, k));
  st.compose = { ...(st.compose?.text ? { text: st.compose.text, name: st.compose.name, type: st.compose.type } : {}), src: id, from: id != null ? [id] : all.length === 1 ? [all[0].id] : [], doc: wordsOf(kind).doc ? app.ctx.g.docsFor(kindOn(kind), false).find(d => String(d.id) === st.doc)?.id : undefined }; app.refresh(); const box = document.getElementById(named(kind) ? 'cp-name' : 'cp-text'); box?.focus({ preventScroll: true }); box?.closest('.it').scrollIntoView({ block: 'nearest' });
}

/* ---------- the page ---------- */
function linked(app, kind, src, hits, st, { foot, narrowed, empty }) {
  const { g } = app.ctx, K = wordsOf(kind), from = srcOn(g, kind, src), F = wordsOf(from), sub = isSub(kind), all = group(app, kind, src, hits, { gaps: st.filter === 'gaps', narrowed }), box = el('div', { className: 'lk' });
  const open = (e, words) => el('button', { type: 'button', className: 'open', dir: 'auto', onclick: () => app.open(e), attrs: { 'aria-label': `Open ${title(e)}` } }, el('span', { className: 'num', textContent: e.number || (words ? '' : 'No number') }), words ? (e.number ? ' ' : '') + words : '');
  const body = (k, e, cls) => { const [a, b] = say(k, e), head = named(k) || ownName(e) ? a : '', rest = head ? b : a; return { head, rest: rest ? el('p', { className: `it-text ${cls}`, dir: 'auto', textContent: rest }) : null }; };
  const source = s => {
    const { head, rest } = body(src, s, 'clamp4');
    return el('div', { className: 'src-card', attrs: { 'data-id': String(s.id) } }, el('div', { className: 'it-top' }, el('div', { className: 'row-id' }, open(s, head), ...[src === 'tests' ? window.Rounds.text(g, s) : null, mark(s)].filter(Boolean)),
      el('span', { className: 'it-acts' }, iconBtn('link', `Link ${K.many} to ${short(s)}`, () => chooseTargets(app, kind, s), { tip: `Link ${K.many} that are already here` }), iconBtn('plus', `Add ${K.one} for ${short(s)}`, () => write(app, kind, s.id, st), { tip: `Add ${K.one}`, className: 'go', attrs: { 'data-add': String(s.id) } }))), rest);
  };
  const item = ({ e, depth = 0, short: brief }) => {
    if (brief) return el('button', { type: 'button', className: 'it brief', dir: 'auto', attrs: { 'data-line': '', 'data-id': String(e.id), 'aria-label': `Go to ${title(e)}` }, onclick: () => { const to = box.querySelector(`.it:not(.brief)[data-id="${CSS.escape(String(e.id))}"]`); to?.scrollIntoView({ block: 'center' }); to?.querySelector('button')?.focus({ preventScroll: true }); } }, el('span', { className: 'clamp' }, el('span', { className: 'num', textContent: e.number }), ' ', say(kind, e)[0] ?? ''));
    const { head, rest } = body(kind, e, 'clamp4'), f = foot(e);
    const n = el('article', { className: 'it' + (depth ? ' child' : ''), attrs: { 'data-id': String(e.id), ...(depth ? {} : { 'data-line': '' }) } }, el('div', { className: 'it-top' }, el('div', { className: 'row-id' }, open(e, head), ...[f.status, mark(e)].filter(Boolean)), el('span', { className: 'it-acts' }, ...f.acts)), rest, ...f.facts, f.notes, f.next);
    if (depth) n.style.setProperty('--depth', Math.min(depth, 4));
    return n;
  };
  const slot = (s, line = { 'data-line': 'gap' }) => el('button', { type: 'button', className: 'slot', onclick: () => write(app, kind, s?.id ?? null, st), attrs: { ...line, 'aria-label': `Add ${K.one}${s ? ` for ${short(s)}` : ''}` } }, icon('plus'), el('span', { textContent: `Add ${K.one}` }));
  /* Where nothing says that one is missing and there are none yet, the first card shows what one looks like and where it goes. */
  const none = !g.on(kind).length && !st.compose && !narrowed, sample = s => [el('p', { className: 'small quiet', textContent: `Example: ${K.nameExample ? K.nameExample + '. ' : ''}${K.example}` }), slot(s, {})];
  const draw = ({ s, items, missing }, first) => {
    const here = st.compose && String(st.compose.src) === String(s.id), svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('class', 'wires'); svg.setAttribute('aria-hidden', 'true');
    return el('section', { className: 'grp', attrs: { 'aria-label': `${short(s)}: ${count(items.length, K.one, K.many)}` } }, el('div', { className: 'src' }, source(s)), svg, el('div', { className: 'its' }, ...items.map(item), ...(here ? [composer(app, kind, src, st)] : missing ? [slot(s)] : first ? sample(s) : [])));
  };

  // titles over the two sides
  const pick = fromOf(g, kind).length > 1 ? select(fromOf(g, kind).map(k => [k, wordsOf(srcOn(g, kind, k)).title]), src, { id: 'lk-from', onchange: ev => { st.src = ev.target.value; st.srcPicked = true; st.compose = null; app.refresh(); }, attrs: { 'aria-label': 'Come from' } }) : null;
  box.append(el('div', { className: 'grp heads' }, el('div', { className: 'lk-head' }, icon(src), pick ?? el('button', { type: 'button', className: 'open', textContent: F.title, onclick: () => app.go(from) }), iconBtn('plus', `Add ${F.one}`, () => app.create(from))), el('span', {}), el('div', { className: 'lk-head' }, icon(kind), el('h2', { textContent: K.title }))));
  if (st.compose && st.compose.src == null) box.append(el('div', { className: 'grp' }, el('div', { className: 'src' }), el('span', {}), el('div', { className: 'its' }, composer(app, kind, src, st))));
  const parts = [], many = all.docs > 1; let doc, start = 0, cards = 0;   // start: how many parts make the first screens. One source can have many items, so those are counted
  for (const x of all.list) { if (many && x.doc !== doc) { doc = x.doc; parts.push(() => el('h3', { className: 'doc-name', textContent: doc_(x.doc) })); } parts.push(() => draw(x)); cards += 1 + x.items.length; if (cards <= BATCH) start = parts.length; }
  const tail = (words, list, warn) => { if (!list.length) return; parts.push(() => el('h3', { className: 'doc-name' + (warn ? ' warn' : ''), textContent: words })); const seen = new Set(list), done = new Set();
    const nest = (e, depth, out) => { if (done.has(e)) return out; done.add(e); out.push({ e, depth }); (sub ? g.down(e) : g.children(e)).filter(c => seen.has(c)).forEach(c => nest(c, depth + 1, out)); return out; };
    const flat = list.filter(e => !(sub ? g.up(e) : g.parents(e)).some(p => seen.has(p))).flatMap(e => nest(e, 0, [])); for (let i = 0; i < flat.length; i += 10) parts.push(() => el('div', { className: 'grp loose' }, el('div', { className: 'src' }), el('span', {}), el('div', { className: 'its' }, ...flat.slice(i, i + 10).map(item)))); };
  tail(`Not linked to any ${F.one} yet`, all.loose, true);
  tail(`From ${fromOf(g, kind).filter(k => k !== src).map(k => KINDS[k].many).join(' or ') || 'something else'}`, all.other);
  const spare = st.idle || all.idle.length <= 15;   // a few are shown at once, many wait behind a button
  if (all.idle.length) parts.push(() => spare ? el('h3', { className: 'doc-name', textContent: `${F.many[0].toUpperCase()}${F.many.slice(1)} with no ${K.one} of their own` }) : el('div', { className: 'more-row' }, el('button', { type: 'button', className: 'plain', textContent: `Show ${count(all.idle.length, F.one, F.many)} with no ${K.one}`, onclick: () => { st.idle = true; app.refresh(); } })), ...(spare ? all.idle.map((x, i) => () => draw(x, none && !i)) : none ? [() => el('div', { className: 'grp loose' }, el('div', { className: 'src' }), el('span', {}), el('div', { className: 'its' }, ...sample(null)))] : []));
  if (!parts.length && (st.filter === 'gaps' || narrowed) && !empty) box.append(el('p', { className: 'quiet', textContent: st.filter === 'gaps' ? `Every ${F.one} has one.` : 'Nothing matches those filters.' }));
  else if (!parts.length) box.append(el('p', { className: 'quiet', textContent: `No ${F.many} yet. Add them first so each ${K.one} has something to link to.` }), el('button', { type: 'button', className: 'plain', textContent: `Go to ${F.title.toLowerCase()}`, onclick: () => app.go(from) }));

  // drawn a screenful at a time
  let at = 0; const end = el('div', { className: 'lk-end' });
  const fill = to => { const f = document.createDocumentFragment(), fresh = []; for (; at < Math.min(to, parts.length); at++) { const n = parts[at](); fresh.push(n); f.append(n); } end.before(f); st.shown = at; if (at >= parts.length) end.remove(); fresh.forEach(n => n.matches('.grp') && sized.observe(n)); };
  const wire = n => {
    const svg = n.querySelector('.wires'), card = n.querySelector('.src-card'); if (!svg || !card || !n.isConnected) return;
    const o = svg.getBoundingClientRect(); if (!o.width) return;
    const y1 = card.getBoundingClientRect().top - o.top + LINE, w = o.width;
    svg.replaceChildren(...[...n.querySelectorAll('[data-line]')].flatMap(t => {
      const y2 = t.getBoundingClientRect().top - o.top + (t.matches('.slot, .brief') ? t.offsetHeight / 2 : LINE), p = document.createElementNS(SVG, 'path'), c = document.createElementNS(SVG, 'circle');
      p.setAttribute('d', `M0 ${y1} C${w * .5} ${y1} ${w * .5} ${y2} ${w} ${y2}`); c.setAttribute('cx', w); c.setAttribute('cy', y2); c.setAttribute('r', 4);
      if (made.of.has(`${card.dataset.id} ${t.dataset.id}`)) { const gone = performance.now() - (made.since ??= performance.now()); if (gone < 300) { p.setAttribute('class', 'drawn'); p.setAttribute('pathLength', 1); p.style.animationDelay = `-${gone}ms`; } }
      if (t.matches('.slot')) { p.setAttribute('class', 'gap'); c.setAttribute('class', 'gap'); }
      return [p, c];
    }));
    if (svg.childElementCount) { const c = document.createElementNS(SVG, 'circle'); c.setAttribute('cx', 0); c.setAttribute('cy', y1); c.setAttribute('r', 4); if (!n.querySelector('[data-line]:not(.slot)')) c.setAttribute('class', 'gap'); svg.append(c); }
  };
  const sized = new ResizeObserver(list => list.forEach(x => wire(x.target)));
  let frame = 0; const scrolled = () => { if (!box.isConnected) return removeEventListener('scroll', scrolled); frame ||= requestAnimationFrame(() => { frame = 0; for (const n of box.querySelectorAll('.grp')) { const r = n.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight && r.height > 220) wire(n); } }); };
  addEventListener('scroll', scrolled, { passive: true });
  box.append(end);
  const composing = st.compose ? all.list.findIndex(x => String(x.s.id) === String(st.compose.src)) + 6 : 0;
  fill(Math.max(cards > BATCH ? start || 1 : BATCH, st.shown ?? 0, composing));
  new IntersectionObserver((seen, watch) => { if (!end.isConnected) return watch.disconnect(); if (!seen.some(x => x.isIntersecting)) return; fill(at + BATCH); watch.unobserve(end); if (end.isConnected) watch.observe(end); }, { root: document, rootMargin: '1200px' }).observe(end);   // root: the page is in a frame of Innoslate, where the margin does nothing without it

  // pointing at an item lights up what it is joined to
  const light = id => { for (const n of box.querySelectorAll('.on')) n.classList.remove('on'); if (id == null) return; for (const n of box.querySelectorAll(`[data-id="${CSS.escape(id)}"]`)) { n.classList.add('on'); const grp = n.closest('.grp'); if (n.matches('.src-card')) grp.classList.add('on'); else grp.querySelector('.src-card')?.classList.add('on'); } };
  box.addEventListener('pointerover', ev => light(ev.target.closest('[data-id]')?.dataset.id ?? null)); box.addEventListener('pointerleave', () => light(null));
  return box;
}
const doc_ = d => d ? title(d) : 'In no document';

window.Linked = { linked, usual, gapCount, chooseSources, choose, join, tie, sourcesOf, write };
})();
