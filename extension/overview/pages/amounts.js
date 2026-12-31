// What each part weighs and costs: one table for all parts, the same two boxes on the form of a part, and the total against its limit. The adding up is in totals.js.
(() => {
const { $, el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, short, nameOf, mark, field, select, pageHead, andList, icon, wordBtn } = window.Kit;
const T = window.Totals, WHAT = T.WHAT;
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
const refuse = (what, v) => v.wrong === 'below' ? 'Write 0 or more.' : v.wrong === 'unknown' ? `"${v.said}" is not a unit that can be added. Write it like ${EXAMPLE[what]}.` : `Write a number and its unit, like ${EXAMPLE[what]}.`;
/* Puts a value in the draft. part: the item as it is now, or { id, name } of one that is made in the same step. v: null empties it. */
function put(app, part, what, v) {
  const { S } = app.ctx, t = T.of(app.ctx), item = part.rels ? held(t.own(part, what)) : null, W = WHAT[what], classId = item?.classId ?? S.classId(W.cls), set = {}, prop = (n, x) => { const id = S.property(n, classId); if (id != null) set[id] = x; };
  if (!v) { if (!item) return; if (window.Draft.isNew(item.id)) return window.Draft.drop(item.id); prop(W.value, what === 'cost' ? null : ''); return window.Draft.edit(item, { attrs: set }); }
  prop(W.value, what === 'cost' ? v.n : String(v.n)); prop('Units', v.unit); if (what === 'cost') prop('Rate', v.per ? 'Per Hour' : 'Fixed');
  if (item) { for (const k in set) if (String(item.attrs[k] ?? '') === String(set[k])) delete set[k]; if (Object.keys(set).length) window.Draft.edit(item, { attrs: set }); return; }   // the preview names only what is different
  const id = window.Draft.add({ classId, number: '', name: called(what, nameOf(part)), attrs: set }); window.Draft.link(id, t.rel[what].id, part.id, t.rel[what].back, true);
}
const called = (what, name) => `${WHAT[what].title} of ${name}`.slice(0, 200);

/* What is worth a look at a part: [colour, words]. */
function remarks(app, p, what) {
  const t = T.of(app.ctx), o = t.own(p, what), W = WHAT[what], out = [];
  if (o.wrong === 'number') out.push(['warn', `"${o.values.find(v => v.wrong).raw}" is not a number, so it is not counted.`]);
  if (o.wrong === 'unit') out.push(['warn', `Not counted, because it has no unit. Write it like ${EXAMPLE[what]}.`]);
  if (o.wrong === 'unknown') out.push(['warn', `Not counted, because "${o.values.find(v => v.wrong).said}" can't be added. Write it like ${EXAMPLE[what]}.`]);
  if (o.wrong === 'below') out.push(['warn', 'Not counted, because it is below zero.']);
  if (o.wrong === 'twice') out.push(['warn', `Not counted, because this part has ${o.values.length} weights. Open the wrong one and empty its value.`]);
  if (o.wrong !== 'twice' && t.ignored(p, what)) out.push(['warn', `Not counted, because parts inside have a ${W.word} too.`]);
  return out;
}
const about = (app, p) => { const t = T.of(app.ctx), above = t.twice(p); return [t.loops.has(p) ? ['warn', 'This part is inside itself. Change what it is inside.'] : null, above.length ? ['quiet', `Inside ${andList(above.map(short))}. Counted once in the total.`] : null].filter(Boolean); };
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
  host.append(pageHead('Weight and cost', 'What each part weighs and costs, added up for the whole product.', rows.length && can.length ? window.Office.menu(() => ({ name: 'Weight and cost', project: app.ctx.project, sections: copy(app) })) : null));
  if (!can.length || !rows.length) return void host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, icon('parts'), el('h2', { textContent: can.length ? 'No parts yet' : 'This project has no place for weight and cost' }),
    el('p', { textContent: can.length ? 'Add your parts first. Then give each one its weight and cost here, and see whether the product stays under its limits.' : 'The classes Characteristic and Cost are missing in Innoslate. Ask the person who set up the project.' }), can.length ? el('button', { type: 'button', className: 'main', textContent: 'Go to parts', onclick: () => app.go('parts') }) : null)));

  const checks = p => about(app, p).some(l => l[0] === 'warn') || can.some(w => remarks(app, p, w).length), missing = w => { const s = new Set(t.whole(w).missing); return p => s.has(p); };
  const filters = () => [['all', 'All', () => true], ...can.map(w => ['no-' + w, `No ${WHAT[w].word}`, missing(w)]), ['check', 'To check', checks]];
  const sums = el('div', { className: 'panel am-sums' }), tabs = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Filter' } }), body = el('div', { className: 'am-body' }), drawn = new Map();
  const units = el('p', { className: 'small quiet am-units' }, 'A number alone is read as ', ...can.flatMap((w, i) => { const own = usual(app, w), pick = select([...new Set([...UNITS[w], own])].map(u => [u, u]), own, { id: 'am-unit-' + w, attrs: { 'aria-label': `Unit of a ${WHAT[w].word} typed without one` }, onchange: () => { st.unit[w] = pick.value; } }); return i ? [' and ', pick] : [pick]; }));

  function box(p, what) {
    const o = t.own(p, what), W = WHAT[what], notes = el('div', { id: `am-${what}-${p.id}-notes`, className: 'am-notes' }), cell = el('div', { className: 'am-cell' }, el('span', { className: 'am-name small quiet', textContent: W.title, attrs: { 'aria-hidden': 'true' } })), id = p.id;
    if (held(o) === undefined) { cell.append(el('ul', { className: 'am-many' }, ...o.values.map(v => el('li', {}, el('button', { type: 'button', className: 'open', textContent: v.raw, onclick: () => app.edit(v.item), attrs: { 'aria-label': `Open ${title(v.item)}: ${v.raw}` } })))), notes); return { cell, notes, say: () => notes.replaceChildren(...remarks(app, now(app, id), what).map(line)) }; }
    const input = el('input', { type: 'text', id: `am-${what}-${p.id}`, value: shown(o), autocomplete: 'off', enterKeyHint: 'next', attrs: { 'aria-label': `${W.title} of ${title(p)}`, 'aria-describedby': notes.id, 'data-what': what } }); let was = input.value;
    const say = () => { notes.replaceChildren(...remarks(app, now(app, id), what).map(line)); input.removeAttribute('aria-invalid'); };
    input.oninput = () => { if (input.hasAttribute('aria-invalid')) say(); };
    input.onchange = () => {
      if (window.Draft.fresh()) { const { value } = input; app.refresh(); const next = $(input.id); if (next && next.value !== value) { next.value = value; next.onchange(); } return; }   // another tab changed the draft, so the page is drawn again first
      const part = now(app, id); if (!part) return app.refresh();
      const text = input.value.trim(), own = t.own(part, what), v = text ? typed(app, what, text, own) : null;
      if (text === was) { input.value = was; return say(); }
      if (v?.wrong) { input.setAttribute('aria-invalid', 'true'); notes.replaceChildren(line(['bad', `Not kept. ${refuse(what, v)}`])); return; }
      if (v || own.values.length) window.Draft.batch(() => put(app, part, what, v));
      input.value = was = v ? T.exact(v) : ''; app.wrote(true); live(); say();
      app.announce(v ? `${W.title} of ${short(part)}: ${was}. Total: ${T.say(what, t.whole(what))}.` : `${W.title} of ${short(part)} emptied.`);
    };
    /* Up and down like in a spreadsheet, and Enter goes to the next part. */
    input.onkeydown = ev => {
      const step = { ArrowDown: 1, ArrowUp: -1, Enter: ev.shiftKey ? -1 : 1 }[ev.key];
      if (ev.key === 'Escape' && input.value !== was) { input.value = was; say(); return; }
      if (!step || ev.isComposing) return;
      ev.preventDefault(); const all = [...body.querySelectorAll(`input[data-what=${what}]`)], to = all[all.indexOf(input) + step];
      if (to) { to.focus(); to.select(); } else input.blur();
    };
    cell.append(input, notes); return { cell, notes, say };
  }
  function build({ p, depth }) {
    const boxes = can.map(w => box(p, w)), inside = el('div', { className: 'am-inside small tabular' }), more = el('div', { className: 'am-notes' }), id = p.id;
    const n = el('article', { className: 'am-row', attrs: { 'data-id': String(p.id) } }, el('div', { className: 'am-part' }, el('div', { className: 'row-id' }, el('button', { type: 'button', className: 'open', dir: 'auto', onclick: () => app.edit(now(app, id) ?? p), attrs: { 'aria-label': `Open ${title(p)}` } }, el('span', { className: 'num', textContent: p.number }), (p.number ? ' ' : '') + nameOf(p)), mark(p)), more), ...boxes.map(b => b.cell), inside);
    if (depth) n.style.setProperty('--depth', Math.min(depth, 5));
    const say = () => {
      const x = now(app, id); if (!x) return; more.replaceChildren(...about(app, x).map(line));
      inside.replaceChildren(...(t.kids(x).length ? can.flatMap(w => { const sum = t.total(x, w), limits = x === t.root ? [] : t.limitsOf(w, x), said = T.say(w, sum, asked(limits)); return [said ? el('p', {}, el('span', { className: 'quiet', textContent: `${WHAT[w].title} inside: ` }), said) : null, ...limits.map(l => limitLine(app, w, sum, l))]; }).filter(Boolean) : []));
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
  host.append(sums, el('div', { className: 'bar' }, tabs, units), el('div', { className: 'panel am-panel' }, el('div', { className: 'am-row am-head small quiet', attrs: { 'aria-hidden': 'true' } }, el('span', { textContent: 'Part' }), ...can.map(w => el('span', { textContent: WHAT[w].title })), el('span', { textContent: 'With the parts inside' })), body),
    el('p', { className: 'small quiet', textContent: `Something that weighs or costs nothing, such as software, gets a 0. ${out.length ? `Not counted, because ${out.length === 1 ? 'it is' : 'they are'} outside the system: ${andList([...out.slice(0, 3).map(title), ...(out.length > 3 ? [`${fmtNum(out.length - 3)} more`] : [])])}.` : ''}` }));
  draw();
}
/* The totals and the table, for a file. */
function copy(app) {
  const t = T.of(app.ctx); if (!t.parts.length || !t.can.length) return [];
  const limits = w => t.limitsOf(w).map(l => T.against(w, t.whole(w), l).words).join(' ') || 'No limit yet.', cell = (p, w) => { const o = t.own(p, w); return o.values.length > 1 ? o.values.map(v => v.wrong ? v.raw : T.exact(v)).join(', ') : shown(o); };
  return [{ title: 'Weight and cost', head: ['', 'Total', 'Limit', 'Missing or not counted'], rows: t.can.map(w => { const x = t.whole(w), left = [x.missing.length ? lacks(w, x.missing.length) : '', x.bad.length ? unread(w, x.bad.length) : ''].filter(Boolean); return [WHAT[w].title, T.say(w, x) || `No ${WHAT[w].many} yet`, limits(w), left.join(' ')]; }) },
    { title: 'Weight and cost of each part', head: ['Part', ...t.can.map(w => WHAT[w].title), 'With the parts inside', 'To check'], rows: t.rows.map(({ p }) => [title(p), ...t.can.map(w => cell(p, w)), t.kids(p).length ? t.can.map(w => T.say(w, t.total(p, w))).filter(Boolean).join(', ') : '', [...about(app, p), ...t.can.flatMap(w => remarks(app, p, w).map(([tone, l]) => [tone, `${WHAT[w].title}: ${l}`]))].map(l => l[1]).join(' ')]) }];
}

/* ---------- on the form of a part ---------- */
/* -> { nodes, check(): what is wrong, or '', keep(id, name): puts what was typed in the draft }, or null when there is nothing to ask */
function fields(app, item) {
  const t = T.of(app.ctx); if (!t.can.length || item && t.outside.includes(item)) return null;
  const all = t.can.map(what => {
    const o = item ? t.own(item, what) : { values: [], items: [] }, W = WHAT[what];
    if (held(o) === undefined) return { node: el('div', { className: 'field' }, el('span', { className: 'flabel', textContent: W.title }), el('p', { textContent: o.values.map(v => v.wrong ? v.raw : T.exact(v)).join(', ') }), ...remarks(app, item, what).map(line)) };
    const input = el('input', { type: 'text', autocomplete: 'off', value: shown(o) }), was = input.value, inside = item && t.kids(item).length ? T.say(what, t.total(item, what)) : '';
    const node = field(W.title, input, `Like ${EXAMPLE[what]}.${inside ? ` With the parts inside: ${inside.replace(/^At least/, 'at least')}.` : ''}`); node.append(...(item ? remarks(app, item, what) : []).map(line));
    return { node, what, input, get v() { const text = input.value.trim(); return text === was ? undefined : text ? typed(app, what, text, o) : null; } };
  }), boxes = all.filter(b => b.input);
  return {
    nodes: [el('div', { className: 'duo' }, ...all.map(b => b.node))],
    check() { const b = boxes.find(b => b.v?.wrong); if (!b) return ''; b.input.setAttribute('aria-invalid', 'true'); b.input.focus(); return `${WHAT[b.what].title}: ${refuse(b.what, b.v)}`; },
    keep(id, name) {
      const part = item ?? { id, name };
      for (const b of boxes) { const v = b.v; if (v !== undefined) put(app, part, b.what, v); }
      if (item && nameOf(item) !== name) for (const what of t.can) for (const e of t.own(item, what).items) if (e.name === called(what, nameOf(item))) window.Draft.edit(e, { name: called(what, name) });   // it is named after the part
    },
  };
}
window.Views = Object.assign(window.Views ?? {}, { amounts });
window.Amounts = { fields, summary, copy, limitLine };
})();
