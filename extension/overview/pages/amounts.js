// What each part weighs and costs: one table for all parts, the same boxes on the form of a part, and the total against its limit. The adding up is in totals.js.
(() => {
const { $, el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, short, nameOf, mark, field, select, pageHead, andList, icon, wordBtn } = window.Kit;
const T = window.Totals, WHAT = T.WHAT;
const ONE = { count: 'How many', weight: 'Weight of one', cost: 'Cost of one' };   // the words over the boxes
const UNITS = { weight: ['g', 'kg', 'lb', 'oz'], cost: ['Rs', 'USD', 'EUR', 'GBP'] }, EXAMPLE = { weight: '250 g or 1.2 kg', cost: 'Rs 4,500 or USD 20' };

/* The unit of a number that is typed alone: what the student picked, else the one the project uses most, else that of the limit. */
function usual(app, what) {
  const picked = app.state.amounts?.unit?.[what]; if (picked) return picked;
  const t = T.of(app.ctx), tally = new Map(); for (const p of t.parts) for (const v of t.own(p, what).values) if (v.unit) tally.set(v.unit, (tally.get(v.unit) ?? 0) + 1);
  return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? t.limitsOf(what).find(l => l.value?.unit)?.value.unit ?? UNITS[what][0];
}
const now = (app, id) => app.ctx.g.byId.get(window.Draft.real(id));
/* The one item a box writes to. Two weights of one part have no box: nobody can say which of them is meant. */
const held = o => o.values.length > 1 ? undefined : o.values[0]?.item ?? o.items[0] ?? null;
const shown = o => !o.values.length ? '' : o.wrong ? o.values[0].raw : T.exact(o.values[0]);

/* Typed text as a value. A number alone takes the unit that was in the box, or the usual one. */
function typed(app, what, text, o) {
  const v = T.read(what, text); if (v.wrong !== 'unit') return v;
  const was = o?.values[0]; return T.read(what, text, was && !was.wrong ? was.unit : usual(app, what));
}
const refuse = (what, v) => what === 'count' ? 'Write a whole number, 1 or more.' : v.wrong === 'below' ? 'Write 0 or more.' : v.wrong === 'unknown' ? `"${v.said}" isn't a unit this page can add up. Write it like ${EXAMPLE[what]}.` : `Write a number and its unit, like ${EXAMPLE[what]}.`;
/* Puts a value in the draft. part: the item as it is now, or { id, name } of one that is made in the same step. v: null empties it. */
function put(app, part, what, v) {
  const { S } = app.ctx, t = T.of(app.ctx), item = part.rels ? held(t.own(part, what)) : null, W = WHAT[what], classId = item?.classId ?? S.classId(W.cls), set = {}, prop = (n, x) => { const id = S.property(n, classId); if (id != null) set[id] = x; };
  if (!v) { if (!item) return; if (window.Draft.isNew(item.id)) return window.Draft.drop(item.id); prop(W.value, what === 'cost' ? null : ''); return window.Draft.edit(item, { attrs: set }); }
  prop(W.value, what === 'cost' ? v.n : String(v.n)); prop('Units', v.unit); if (what === 'cost') prop('Rate', v.per ? 'Per Hour' : 'Fixed');
  if (item) { for (const k in set) if (String(item.attrs[k] ?? '') === String(set[k])) delete set[k]; if (Object.keys(set).length) window.Draft.edit(item, { attrs: set }); return; }   // the preview names only what is different
  const id = window.Draft.add({ classId, number: '', name: called(what, nameOf(part)), attrs: set }); window.Draft.link(id, t.rel[what].id, part.id, t.rel[what].back, true);
}
/* added: the assembly's own value comes on top of its parts. totals.js reads that from the name. */
const called = (what, name, added = false) => `${added ? `Added ${WHAT[what].word}` : WHAT[what].title} of ${name}`.slice(0, 200);

/* How many of a part are in one place. One is what nothing says, so it is only written over another number: Innoslate keeps the old one when it is left out. */
const tally = at => at?.n == null ? at?.raw ?? '' : fmtNum(at.n), unclear = at => ['warn', `"${at.raw}" isn't a whole number, so these aren't counted.`];
function putMany(app, part, into, n) {
  const { base, g, S } = app.ctx, { mult } = T.of(app.ctx), { parent, child } = g.REL, kept = base.find(e => e.id === window.Draft.real(part.id))?.rels.find(r => r.relationId === parent && r.targetId === window.Draft.real(into.id)), raw = kept?.attrs?.[mult];
  if (T.many(raw).n === n) window.Draft.unsay(part.id, parent, into.id, child, !!kept); else window.Draft.link(part.id, parent, into.id, child, false, { [mult]: String(n) });
}

/* The columns. A project whose links hold no number has no "How many". */
const heads = t => [...(t.mult == null ? [] : ['count']), ...t.can];
/* What is worth a look at a part: [colour, words]. */
function remarks(app, p, what) {
  const t = T.of(app.ctx), o = t.own(p, what), W = WHAT[what], out = [];
  if (o.wrong === 'number') out.push(['warn', `"${o.values.find(v => v.wrong).raw}" isn't a number, so it's not counted.`]);
  if (o.wrong === 'unit') out.push(['warn', `Not counted, because it has no unit. Write it like ${EXAMPLE[what]}.`]);
  if (o.wrong === 'unknown') out.push(['warn', `Not counted, because this page can't add up "${o.values.find(v => v.wrong).said}". Write it like ${EXAMPLE[what]}.`]);
  if (o.wrong === 'below') out.push(['warn', 'Not counted, because it is below zero.']);
  if (o.wrong === 'twice') out.push(['warn', `Not counted, because this part has ${o.values.length} weights. Open the wrong one and clear its value.`]);
  if (o.wrong !== 'twice' && t.ignored(p, what)) out.push(['warn', `Not counted, because the parts inside it have a ${W.word} too.`]);
  return out;
}
const about = (app, p) => { const t = T.of(app.ctx), places = t.places(p); return [t.loops.has(p) ? ['warn', "This part is inside itself. Change what it's inside."] : null, places.length > 1 ? ['quiet', `Inside ${andList(places.map(x => short(x.in)))}. The total counts all of them.`] : null].filter(Boolean); };
const line = ([tone, words]) => el('p', { className: 'small ' + tone, textContent: words });

/* ---------- the total and its limit, here and on "In numbers" ---------- */
const lacks = (what, n) => `${count(n, 'part has', 'parts have')} no ${WHAT[what].word} yet.`, unread = (what, n) => `${count(n, WHAT[what].word, WHAT[what].many)} can't be added.`;
/* A total beside its limit is in the same unit. */
const asked = limits => limits.length === 1 ? limits[0].value?.unit : undefined;
function limitLine(app, what, total, l) {
  const r = T.against(what, total, l);
  return el('p', {}, el('span', { className: r.tone, textContent: r.words }), ' ', plainBtn(l.value ? 'Open limit' : 'Set limit', () => app.edit(l.item), `Open ${title(l.item)}`));
}
/* The first limit: a measure with the right name and unit, so the student only has to fill in the number. */
function newLimit(app, what) {
  const { S } = app.ctx, id = S.classId(KINDS.measures.cls), units = S.property('Units', id);
  app.create('measures', [], { name: `Total ${WHAT[what].word}`, ...(units == null ? {} : { attrs: { [units]: usual(app, what) } }) });
}
function summary(app, what, show) {
  const t = T.of(app.ctx), total = t.whole(what), W = WHAT[what], limits = t.limitsOf(what), said = T.say(what, total, asked(limits));
  const gap = (n, words, id) => n && said ? el('p', { className: 'small warn' }, words + ' ', plainBtn('Show', () => show(id), `Show ${words.replace(/\.$/, '')}`)) : null;
  return el('div', { className: 'subgroup', attrs: { 'data-total': what } }, el('h3', { textContent: W.title }), el('p', { className: `am-total tabular${said ? '' : ' quiet'}`, textContent: said || `No ${W.many} yet` }),
    ...limits.map(l => limitLine(app, what, total, l)), limits.length ? null : el('p', { className: 'quiet' }, 'No limit yet. ', plainBtn('Set limit', () => newLimit(app, what), `Set a limit for the total ${W.word}`)),
    gap(total.missing.length, lacks(what, total.missing.length), 'no-' + what), gap(total.bad.length, unread(what, total.bad.length), 'check'));
}

/* ---------- the page ---------- */
function amounts(host, app, params) {
  let t = T.of(app.ctx); const st = app.state.amounts ??= { filter: 'all', unit: {} }, can = t.can;
  if (params.filter) { st.filter = params.filter; delete params.filter; }
  const rows = t.rows.filter(r => r.p !== t.root || t.rows.length > 1);
  host.append(pageHead('Weight and cost', 'How many of each part there are, what one weighs and costs, and what it all comes to.', rows.length && can.length ? window.Office.menu(() => ({ name: 'Weight and cost', project: app.ctx.project, sections: copy(app) })) : null));
  if (!can.length || !rows.length) return void host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, icon('parts'), el('h2', { textContent: can.length ? 'No parts yet' : 'This project has no place for weight and cost' }),
    el('p', { textContent: can.length ? 'Add your parts first. Then give each one its weight and cost here, and see if the product stays under its limits.' : 'The classes Characteristic and Cost are missing in Innoslate. Ask whoever set up the project to add them.' }), can.length ? el('button', { type: 'button', className: 'main', textContent: 'Go to parts', onclick: () => app.go('parts') }) : null)));

  const checks = p => about(app, p).some(l => l[0] === 'warn') || t.places(p).some(x => x.n == null) || can.some(w => remarks(app, p, w).length), missing = w => { const s = new Set(t.whole(w).missing); return p => s.has(p); };
  const filters = () => [['all', 'All', () => true], ...can.map(w => ['no-' + w, `No ${WHAT[w].word}`, missing(w)]), ['check', 'To check', checks]];
  const sums = el('div', { className: 'panel am-sums' }), tabs = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Filter' } }), body = el('div', { className: 'am-body' }), drawn = new Map();
  const units = el('p', { className: 'small quiet am-units' }, 'A number alone is read as ', ...can.flatMap((w, i) => { const own = usual(app, w), pick = select([...new Set([...UNITS[w], own])].map(u => [u, u]), own, { id: 'am-unit-' + w, attrs: { 'aria-label': `Unit of a ${WHAT[w].word} typed without one` }, onchange: () => { st.unit[w] = pick.value; } }); return i ? [' and ', pick] : [pick]; }));

  /* One box of the table. text(part): what it shows. read(typed, part): the value, null for emptied, or { wrong }. put(part, value) writes the draft. said(part, text): for a screen reader. */
  function entry(p, { key, what, label, text, read, back, put, said, notes, say }) {
    const id = p.id, input = el('input', { type: 'text', id: `am-${key}`, value: text(p), autocomplete: 'off', enterKeyHint: 'next', attrs: { 'aria-label': label, 'aria-describedby': notes.id, 'data-what': what } }); let was = input.value;
    const calm = () => { say(); input.removeAttribute('aria-invalid'); };
    input.oninput = () => { if (input.hasAttribute('aria-invalid')) calm(); };
    input.onchange = () => {
      if (window.Draft.fresh()) { const { value } = input; app.refresh(); const next = $(input.id); if (next && next.value !== value) { next.value = value; next.onchange(); } return; }   // another tab changed the draft, so the page is drawn again first
      const part = now(app, id); if (!part) return app.refresh();
      const typed = input.value.trim(), v = typed === was ? undefined : read(typed, part);
      if (v?.wrong) { input.setAttribute('aria-invalid', 'true'); notes.replaceChildren(line(['bad', `Not kept. ${refuse(what, v)}`])); return; }
      if (v === undefined || back(v) === was) { input.value = was; return calm(); }   // the same, or the same written in another way
      window.Draft.batch(() => put(part, v)); input.value = was = back(v); app.wrote(true); live(); calm();
      app.announce(said(now(app, id) ?? part, was));
    };
    /* Up and down like in a spreadsheet, and Enter goes to the next part. */
    input.onkeydown = ev => {
      const step = { ArrowDown: 1, ArrowUp: -1, Enter: ev.shiftKey ? -1 : 1 }[ev.key];
      if (ev.key === 'Escape' && input.value !== was) { input.value = was; calm(); return; }
      if (!step || ev.isComposing) return;
      ev.preventDefault(); const all = [...body.querySelectorAll(`input[data-what=${what}]`)], to = all[all.indexOf(input) + step];
      if (to) { to.focus(); to.select(); } else input.blur();
    };
    return { input, calm };
  }
  const cellOf = what => el('div', { className: `am-cell am-${what}` }, el('span', { className: 'am-name small quiet', textContent: ONE[what], attrs: { 'aria-hidden': 'true' } })), notesOf = key => el('div', { id: `am-${key}-notes`, className: 'am-notes' });
  function box(p, what) {
    const W = WHAT[what], key = `${what}-${p.id}`, notes = notesOf(key), cell = cellOf(what), o = t.own(p, what), say = () => { const x = now(app, p.id); if (x) notes.replaceChildren(...remarks(app, x, what).map(line), ...onTop(x, what)); };
    if (held(o) === undefined) { cell.append(el('ul', { className: 'am-many' }, ...o.values.map(v => el('li', {}, el('button', { type: 'button', className: 'open', textContent: v.raw, onclick: () => app.open(v.item), attrs: { 'aria-label': `Open ${title(v.item)}: ${v.raw}` } })))), notes); return { cell, say }; }
    const { input, calm } = entry(p, { key, what, label: `${W.title} of ${title(p)}`, text: x => shown(t.own(x, what)), read: (text, part) => text ? typed(app, what, text, t.own(part, what)) : null, back: v => v ? T.exact(v) : '', put: (part, v) => put(app, part, what, v), notes, say,
      said: (part, was) => was ? `${W.title} of ${short(part)}: ${was}. Total: ${T.say(what, t.whole(what))}.` : `${W.title} of ${short(part)} emptied.` });
    cell.append(input, notes); return { cell, say: calm };
  }
  /* How many, one box for each thing the part is inside. A part that is in nothing yet belongs to the system, and a number typed there says so. Without a system there is nothing that could hold the number. */
  function howMany(p) {
    const cell = cellOf('count'), places = t.places(p), says = [], loose = !places.length && p !== t.root;
    if (loose && !t.root) cell.append(el('p', { className: 'quiet am-none', textContent: '1' }));
    for (const { in: q } of loose && t.root ? [{ in: t.root }] : places) {
      const key = `count-${p.id}-${q.id}`, notes = notesOf(key), place = x => t.places(x).find(y => y.in === now(app, q.id));
      const { input, calm } = entry(p, { key, what: 'count', label: `How many of ${title(p)} in ${title(q)}`, text: x => { const at = place(x); return at ? tally(at) : '1'; }, read: T.many, back: v => fmtNum(v.n), put: (part, v) => putMany(app, part, now(app, q.id), v.n), notes,
        say: () => { const x = now(app, p.id), at = x && place(x); notes.replaceChildren(...(at && at.n == null ? [line(unclear(at))] : [])); }, said: (part, was) => `${was} of ${short(part)} in ${short(q)}.` });
      cell.append(...(places.length > 1 ? [el('span', { className: 'small quiet', dir: 'auto', textContent: `In ${q.number || nameOf(q)}`, attrs: { 'aria-hidden': 'true' } })] : []), input, notes); says.push(calm);
    }
    return { cell, say: () => says.forEach(f => f()) };
  }
  /* The assembly's own cost next to parts that have costs too: not counted, unless the student says that it comes on top. */
  function onTop(p, what) {
    const o = t.own(p, what), top = t.added(p, what); if (o.state !== 'ok' || o.values.length !== 1 || !t.fed(p, what)) return [];
    const { item } = o.values[0], tick = el('input', { type: 'checkbox', id: `am-${what}-${p.id}-top`, checked: top, onchange: () => {
      const on = tick.checked; if (window.Draft.fresh()) return app.refresh();
      const part = now(app, p.id), own = now(app, item.id); if (!part || !own) return app.refresh();
      window.Draft.edit(own, { name: called(what, nameOf(part), on) }); app.wrote(true); live(); $(tick.id)?.focus();
      app.announce(`${WHAT[what].title} of ${short(part)} ${on ? 'added to' : 'left out of'} the total. Total: ${T.say(what, t.whole(what))}.`);
    } });
    return [el('label', { className: 'am-top small' }, tick, el('span', { textContent: `Count this ${WHAT[what].word} on top of the parts inside` }))];
  }
  function build({ p, depth }) {
    const boxes = [...(t.mult == null ? [] : [howMany(p)]), ...can.map(w => box(p, w))], inside = el('div', { className: 'am-inside small tabular' }), more = el('div', { className: 'am-notes' }), id = p.id;
    const n = el('article', { className: 'am-row', attrs: { 'data-id': String(p.id) } }, el('div', { className: 'am-part' }, el('div', { className: 'row-id' }, el('button', { type: 'button', className: 'open', dir: 'auto', onclick: () => app.open(now(app, id) ?? p), attrs: { 'aria-label': `Open ${title(p)}` } }, el('span', { className: 'num', textContent: p.number }), (p.number ? ' ' : '') + nameOf(p)), mark(p)), more), ...boxes.map(b => b.cell), inside);
    if (depth) n.style.setProperty('--depth', Math.min(depth, 5));
    const say = () => {
      const x = now(app, id); if (!x) return; more.replaceChildren(...about(app, x).map(line));
      const n = t.inAll(x), all = n > 1 ? can.map(w => T.say(w, T.times(t.total(x, w), n)).replace(/^At least/, 'at least')).filter(Boolean) : [];
      inside.replaceChildren(...(t.kids(x).length ? can.flatMap(w => { const sum = t.total(x, w), limits = x === t.root ? [] : t.limitsOf(w, x), said = T.say(w, sum, asked(limits)); return [said ? el('p', {}, el('span', { className: 'quiet', textContent: `${WHAT[w].title} ${n > 1 ? 'of one ' : ''}${t.added(x, w) && t.fed(x, w) ? 'with its parts' : 'inside'}: ` }), said) : null, ...limits.map(l => limitLine(app, w, sum, l))]; }).filter(Boolean) : []), ...(n > 1 ? [el('p', {}, el('span', { className: 'quiet', textContent: `${fmtNum(n)} in the whole product${all.length ? ': ' : ''}` }), all.join(', '))] : []));
      boxes.forEach(b => b.say());
    };
    drawn.set(p.id, { boxes, say }); say(); return n;
  }
  function counts() {
    tabs.replaceChildren(...filters().map(([id, words, test]) => [id, words, rows.filter(r => test(now(app, r.p.id) ?? r.p)).length]).filter(([id, , n]) => n || id === 'all' || id === st.filter).map(([id, words, n]) => el('button', { type: 'button', textContent: `${words} (${fmtNum(n)})`, onclick: () => pick(id), attrs: { 'aria-pressed': String(id === st.filter) } })));
    sums.replaceChildren(...can.map(w => summary(app, w, pick)));
  }
  /* After a value was typed: every number on the page follows, and no box is drawn again under the hands of the student. */
  function live() { t = T.of(app.ctx); counts(); for (const [, r] of drawn) { const typing = r.boxes.some(b => b.cell.querySelector('[aria-invalid]')); if (!typing) r.say(); } }
  function pick(id) { st.filter = id; draw(); tabs.querySelector('[aria-pressed=true]')?.focus(); app.announce(`Showing ${count(body.querySelectorAll('article').length, 'part')}.`); }
  function draw() {
    const all = filters(); if (!all.some(f => f[0] === st.filter)) st.filter = 'all';
    const test = all.find(f => f[0] === st.filter)[2]; drawn.clear();
    renderPaged(body, rows.filter(r => test(now(app, r.p.id) ?? r.p)), el('p', { className: 'quiet', textContent: { check: 'Nothing to check.' }[st.filter] ?? 'Every part has one.' }), r => build({ ...r, p: now(app, r.p.id) ?? r.p }), { pageSize: 100, onAnnounce: app.announce }); counts();
  }
  const out = t.outside;
  host.append(sums, el('div', { className: 'bar' }, tabs, units), el('div', { className: 'panel am-panel' }, el('div', { className: 'am-row am-head small quiet', attrs: { 'aria-hidden': 'true' } }, el('span', { textContent: 'Part' }), ...heads(t).map(w => el('span', { textContent: ONE[w] })), el('span', { textContent: 'Added up' })), body),
    el('p', { className: 'small quiet', textContent: `Give a 0 to anything that weighs or costs nothing, such as software. ${t.mult != null && !t.root && t.rows.some(x => !t.places(x.p).length) ? 'To count more than one of a part, put it inside another part first. ' : ''}${out.length ? `Not counted, because ${out.length === 1 ? 'it is' : 'they are'} outside the system: ${andList([...out.slice(0, 3).map(title), ...(out.length > 3 ? [`${fmtNum(out.length - 3)} more`] : [])])}.` : ''}` }));
  draw();
}
/* The totals and the table, for a file. */
function copy(app) {
  const t = T.of(app.ctx); if (!t.parts.length || !t.can.length) return [];
  const limits = w => t.limitsOf(w).map(l => T.against(w, t.whole(w), l).words).join(' ') || 'No limit yet.', sum = (p, n) => t.can.map(w => T.say(w, T.times(t.total(p, w), n))).filter(Boolean).join(', '), cell = (p, w) => { if (w === 'count') { const l = t.places(p); return l.map(x => l.length > 1 ? `${tally(x)} in ${short(x.in)}` : tally(x)).join(', '); } const o = t.own(p, w); return o.values.length > 1 ? o.values.map(v => v.wrong ? v.raw : T.exact(v)).join(', ') : shown(o); };
  return [{ title: 'Weight and cost', head: ['', 'Total', 'Limit', 'Missing or not counted'], rows: t.can.map(w => { const x = t.whole(w), left = [x.missing.length ? lacks(w, x.missing.length) : '', x.bad.length ? unread(w, x.bad.length) : ''].filter(Boolean); return [WHAT[w].title, T.say(w, x) || `No ${WHAT[w].many} yet`, limits(w), left.join(' ')]; }) },
    { title: 'Weight and cost of each part', head: ['Part', ...heads(t).map(w => ONE[w]), 'One with its parts', 'All in the product', 'To check'], rows: t.rows.map(({ p }) => [title(p), ...heads(t).map(w => cell(p, w)), t.kids(p).length ? sum(p, 1) : '', t.inAll(p) > 1 ? `${fmtNum(t.inAll(p))}: ${sum(p, t.inAll(p))}`.replace(/: $/, '') : '', [...about(app, p), ...t.places(p).filter(x => x.n == null).map(unclear), ...t.can.flatMap(w => remarks(app, p, w).map(([tone, l]) => [tone, `${WHAT[w].title}: ${l}`]))].map(l => l[1]).join(' ')]) }];
}

/* ---------- on the form of a part ---------- */
/* -> { nodes, check(): what is wrong, or '', keep(id, name): puts what was typed in the draft }, or null when there is nothing to ask */
function fields(app, item) {
  const t = T.of(app.ctx); if (!t.can.length || item && t.outside.includes(item)) return null;
  /* One box for each thing it is inside. A part that is in nothing yet has one too, for what is picked in the same form. */
  const { places } = item ? { places: t.places(item) } : { places: [] }, counts = t.mult == null || item && item === t.root ? [] : (places.length ? places : [{ in: null, raw: '', n: 1 }]).map(at => {
    const input = el('input', { type: 'text', autocomplete: 'off', value: tally(at) }), was = input.value, node = field(places.length > 1 ? `How many in ${short(at.in)}` : ONE.count, input, places.length > 1 ? '' : 'In the part that holds it.'); if (at.n == null) node.append(line(unclear(at)));
    return { node, what: 'count', input, at, get v() { const text = input.value.trim(); return text === was ? undefined : T.many(text); } };
  });
  const all = t.can.map(what => {
    const o = item ? t.own(item, what) : { values: [], items: [] }, W = WHAT[what];
    if (held(o) === undefined) return { node: el('div', { className: 'field' }, el('span', { className: 'flabel', textContent: ONE[what] }), el('p', { textContent: o.values.map(v => v.wrong ? v.raw : T.exact(v)).join(', ') }), ...remarks(app, item, what).map(line)) };
    const input = el('input', { type: 'text', autocomplete: 'off', value: shown(o) }), was = input.value, inside = item && t.kids(item).length ? T.say(what, t.total(item, what)) : '';
    const node = field(ONE[what], input, `Like ${EXAMPLE[what]}.${inside ? ` With the parts inside: ${inside.replace(/^At least/, 'at least')}.` : ''}`); node.append(...(item ? remarks(app, item, what) : []).map(line));
    return { node, what, input, get v() { const text = input.value.trim(); return text === was ? undefined : text ? typed(app, what, text, o) : null; } };
  }), boxes = [...counts, ...all.filter(b => b.input)];
  return {
    nodes: [counts.length === 1 ? el('div', { className: 'am-form' }, counts[0].node, ...all.map(b => b.node)) : null, ...(counts.length === 1 ? [] : [counts.length ? el('div', { className: 'duo' }, ...counts.map(b => b.node)) : null, el('div', { className: 'duo' }, ...all.map(b => b.node))])].filter(Boolean),
    /* ups: what the part is inside after this. */
    check(ups) {
      const lost = counts.find(b => b.v?.n > 1 && !ups.length), b = boxes.find(b => b.v?.wrong) ?? lost; if (!b) return '';
      b.input.setAttribute('aria-invalid', 'true'); b.input.focus(); return `${ONE[b.what]}: ${b === lost ? 'First pick the part this one is inside.' : refuse(b.what, b.v)}`;
    },
    keep(id, name, ups) {
      const part = item ?? { id, name };
      for (const { at, v } of counts) {
        const stays = at.in && ups.includes(at.in.id), into = stays ? at.in.id : counts.length === 1 ? ups[0] : null, n = v ? v.n : at.n;   // moved to another place, it takes the number in the box along
        if (into != null && n != null && (v || !stays)) putMany(app, part, { id: into }, n);
      }
      for (const b of boxes) if (b.what !== 'count') { const v = b.v; if (v !== undefined) put(app, part, b.what, v); }
      if (item && nameOf(item) !== name) for (const what of t.can) for (const e of t.own(item, what).items) for (const top of [false, true]) if (e.name === called(what, nameOf(item), top)) window.Draft.edit(e, { name: called(what, name, top) });   // it is named after the part
    },
  };
}
window.Views = Object.assign(window.Views ?? {}, { amounts });
/* The same values to read, on the page of a part: [[words, value]]. */
function said(app, p) {
  const t = T.of(app.ctx), many = t.mult == null ? [] : t.places(p).map(at => [ONE.count, tally(at)]).filter(x => x[1]);
  return [...many, ...t.can.map(what => [ONE[what], shown(t.own(p, what))]).filter(x => x[1])];
}
window.Amounts = { fields, said, summary, copy, limitLine };
})();
