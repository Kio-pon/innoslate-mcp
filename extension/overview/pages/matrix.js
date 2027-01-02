// Traceability matrix: two stages against each other. A dot is a link; pressing a square adds or removes it in the draft.
(() => {
const { el, count, fmtNum } = window.OverviewUI;
const { KINDS, linkFor, oldLink, wordsOf } = window.Chain;
const { title, short, nameOf, textOf, select, pageHead, relId } = window.Kit;

/* Rows come from the later stage, so each row reads "this comes from that". */
const PAIRS = [['requirements', 'needs'], ['system', 'requirements'], ['functions', 'system'], ['parts', 'functions'], ['parts', 'system'], ['checks', 'system'], ['checks', 'requirements'], ['tests', 'checks'], ['validation', 'checks'], ['scenarios', 'requirements'], ['risks', 'system'], ['risks', 'parts'], ['measures', 'system']];
/* The five matrices of the standard, by their own numbers: each holds only the level and the kind of part it names, and counts only direct links. */
const words = (title, one, many) => ({ title, one, many }), SUBSYSTEMS = words('Subsystems', 'subsystem', 'subsystems');
const FIVE = [
  ['system', 'parts', { id: 'M7', R: words('System requirements', 'system requirement', 'system requirements'), C: SUBSYSTEMS, rows: x => x.level(2), cols: x => x.ours.filter(x.subsystem) }],
  ['system', 'parts', { id: 'M9', R: words('Subsystem requirements', 'subsystem requirement', 'subsystem requirements'), C: SUBSYSTEMS, rows: x => x.level(3), cols: x => x.ours.filter(x.subsystem) }],
  ['system', 'parts', { id: 'M12', R: words('Technical requirements', 'technical requirement', 'technical requirements'), C: words('Chosen parts', 'chosen part', 'chosen parts'), rows: x => x.level(3).filter(e => x.labelled(e, 'Performance Requirement')), cols: x => x.ours.filter(x.chosen) }],
  ['checks', 'tests', { id: 'M14', R: words('Checks', 'check', 'checks'), C: words('Tests', 'test', 'tests'), rows: x => x.leaf(x.kinds('checks')), cols: x => x.leaf(x.kinds('tests', 'validation')) }],
  ['system', 'functions', { id: 'M15', R: words('Functional subsystem requirements', 'functional requirement', 'functional requirements'), C: words('Subsystem actions', 'subsystem action', 'subsystem actions'), rows: x => x.level(3).filter(e => x.labelled(e, 'Functional Requirement')), cols: x => x.lanes() }],
];
const SAYS = { M14: ['verified by', 'is proved by'] }, nameOfPair = ([r, c, m], g) => m ? `${m.id} ${m.R.title} vs. ${m.C.title.toLowerCase()}` : `${KINDS[r].title} vs. ${across(g, r, c).title.toLowerCase()}`;
/* On the standard a function meets a subsystem requirement, never a system requirement. */
const onlySub = (g, r, c) => g.strict && r === 'functions' && c === 'system', across = (g, r, c) => onlySub(g, r, c) ? wordsOf('subsystem') : KINDS[c];
/* A project that validates its needs directly, as older ones do, keeps that matrix too. */
const pairsOf = g => [...PAIRS, ...FIVE, ...(g.lists.validation.some(v => g.lists.needs.some(n => between(g, v, n).length)) ? [['validation', 'needs']] : [])];
const NARROW = 40, WIDE = 88, H = 40, HEAD = 112;   // width of a column at least and at most, height of a row and of the heading strip

/* Every relation between two items, as seen from the row. */
/* The links of an item a dot stands for: on the standard only those with the right name. */
const right = (g, e) => e.rels.filter(r => { const t = g.byId.get(r.targetId); return !t || g.counts(e, t, r, true); }), idsOf = (g, e) => new Set(right(g, e).map(r => r.targetId));
const between = (g, row, col) => right(g, row).filter(r => r.targetId === col.id).map(r => r.relationId);

function matrix(host, app, params) {
  const { g, S, base } = app.ctx, pairs = pairsOf(g), st = app.state.matrix ??= { pair: 0, show: 'all', rowDoc: 'all', colDoc: 'all', query: '', x: 0, y: 0, at: [0, 0] };
  if (params.filter) { const i = pairs.findIndex(p => (p[2]?.id ?? p.join('-')) === params.filter); if (i >= 0) Object.assign(st, { pair: i, show: 'all', rowDoc: 'all', colDoc: 'all', query: '', x: 0, y: 0, at: [0, 0] }); delete params.filter; }
  const [rk, ck, five] = pairs[st.pair] ??= PAIRS[st.pair = 0], R = five?.R ?? KINDS[rk], C = five?.C ?? across(g, rk, ck), [relName, reads] = five ? SAYS[five.id] ?? ['satisfied by', 'is met by'] : (linkFor(rk, ck) ?? oldLink(rk, ck)).slice(2), rel = relId(S, relName);
  const x = five && window.Gaps.look(g, S), allRows = five ? five.rows(x) : g.lists[rk], allCols = five ? five.cols(x) : onlySub(g, rk, ck) ? g.on('subsystem') : g.lists[ck], saved = new Map(base.map(e => [e.id, idsOf(g, e)]));

  /* The standard has the allocation filled in in Innoslate. Both ways are kept: there, or a square here. Both make the same link. */
  const there = five?.id === 'M7' && g.strict, fill = () => app.under('matrices/traceability', 'Open the matrix of system requirements against subsystems and mark who carries what. Save, then come back.').catch(e => app.announce(connector.saying(e, "Innoslate didn't open its matrices. Try again.")));
  host.append(pageHead('Traceability matrix', "Shows what's linked to what. A dot is a link. Click a square to add or remove one.",
    allRows.length && allCols.length ? window.Office.menu(copy) : null,
    there ? window.Kit.wordBtn('open', 'Fill in Innoslate', fill, { id: 'fill' }) : window.Kit.iconBtn('open', 'Open the matrices in Innoslate', () => app.screen('matrices/traceability'), { className: 'box' })));

  const pick = select([], '', { id: 'pair', attrs: { 'aria-label': 'Matrix pair' } }), group = (label, some) => el('optgroup', { label }, ...pairs.flatMap((p, i) => !!p[2] === some ? [new Option(nameOfPair(p, g), i)] : []));
  pick.append(group('From the standard', true), group('Other pairs', false)); pick.value = String(st.pair);
  pick.onchange = () => { Object.assign(st, { pair: Number(pick.value), show: 'all', rowDoc: 'all', colDoc: 'all', query: '', x: 0, y: 0, at: [0, 0] }); app.refresh(); };
  const top = el('div', { className: 'bar' }, el('div', { className: 'map-pick' }, pick)), panel = host;
  host.append(top);
  if (!allRows.length || !allCols.length) {
    const lack = allCols.length ? rk : ck;
    return void panel.append(el('div', { className: 'first' }, window.Kit.icon('matrix'), el('h2', { textContent: `No ${(allCols.length ? R : C).many} yet` }), el('p', { textContent: `Add ${C.many} and ${R.many} to use this matrix.` }),
      el('button', { type: 'button', className: 'main', textContent: `Go to ${KINDS[lack].title.toLowerCase()}`, onclick: () => app.go(lack) })));
  }

  /* A row or column counts as covered when it, its parent or one of its parts has a link, the same rule as everywhere else. */
  const colIds = new Set(allCols.map(c => c.id)), rowIds = new Set(allRows.map(r => r.id));
  const linkedTo = (e, ids) => (five ? [e] : g.family(e)).some(x => right(g, x).some(r => ids.has(r.targetId)));
  const least = five ? list => list : g.leaves, looseRows = new Set(least(allRows).filter(e => !linkedTo(e, colIds))), looseCols = new Set(least(allCols).filter(e => !linkedTo(e, rowIds)));
  const nRow = least(allRows).length, nCol = least(allCols).length;
  const holes = (n, all, one, many, words) => el('p', { className: 'line' }, window.Kit.icon(n ? 'alert' : 'done', n ? 'warn' : 'good'), el('span', { textContent: n ? `${count(n, one, many)} of ${fmtNum(all)} ${words[0]}` : words[1] }));
  const means = el('div', { className: 'mx-means' }, holes(looseRows.size, nRow, 'empty row', 'empty rows', [`(orange number): ${R.many} not linked to any ${C.one}.`, `No empty rows: every ${R.one} is linked to a ${C.one}.`]),
    holes(looseCols.size, nCol, 'empty column', 'empty columns', [`(orange number): ${C.many} with no ${R.one} yet.`, `No empty columns: every ${C.one} has a ${R.one}.`]));

  const tabs = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Filter' } }, ...[['all', 'All'], ['rows', `Empty rows (${fmtNum(looseRows.size)})`], ['cols', `Empty columns (${fmtNum(looseCols.size)})`]].map(([id, label]) => el('button', { type: 'button', textContent: label, attrs: { 'aria-pressed': String(st.show === id) }, onclick: () => { Object.assign(st, { show: id, x: 0, y: 0, at: [0, 0] }); app.refresh(); } })));
  const docPick = (list, key, label) => { const docs = [...new Set(list.map(g.docOf).filter(Boolean))]; if (docs.length < 2) return null; const s = select([['all', label], ...docs.map(d => [d.id, title(d)])], st[key]); s.setAttribute('aria-label', label); s.onchange = () => { st[key] = s.value; st.x = st.y = 0; st.at = [0, 0]; app.refresh(); }; return s; };
  const find = el('input', { type: 'search', id: 'mq', value: st.query, placeholder: `Search ${R.many}`, attrs: { 'aria-label': `Search ${R.many}` } });
  host.append(el('div', { className: 'bar' }, tabs, means));
  top.append(el('div', { className: 'controls-end wide' }, docPick(allRows, 'rowDoc', 'Rows: all documents'), docPick(allCols, 'colDoc', 'Columns: all documents'), allRows.length > 12 ? find : null));

  const inDoc = (e, id) => id === 'all' || String(g.docOf(e)?.id) === id;
  let rows, cols = allCols.filter(e => (st.show !== 'cols' || looseCols.has(e)) && inDoc(e, st.colDoc));
  const pickRows = () => { const words = st.query.toLowerCase().split(/\s+/).filter(Boolean); rows = allRows.filter(e => (st.show !== 'rows' || looseRows.has(e)) && inDoc(e, st.rowDoc) && words.every(w => (title(e) + ' ' + textOf(e)).toLowerCase().includes(w))); };

  /* Only the squares in view exist, so 400 by 200 scrolls as easily as 4 by 3. */
  const say = el('p', { className: 'say small', id: 'msay', attrs: { 'aria-live': 'polite' } });
  const wide = el('div', { className: 'mx-body' }), box = el('div', { className: 'mx fill', id: 'mx', tabIndex: 0, attrs: { role: 'grid', 'aria-label': `${R.title} vs. ${C.title.toLowerCase()}`, 'aria-describedby': 'msay' } }, wide);
  const none = el('p', { className: 'quiet', textContent: 'Nothing matches those filters.' });
  panel.append(box, say, none);
  const at = (node, x, y) => { node.style.transform = `translate(${x}px, ${y}px)`; return node; };
  let side = 300, W = NARROW;   // the strip with the row names, and the width of a column: both take what the window gives
  function draw() {
    const x = box.scrollLeft, y = box.scrollTop, c0 = Math.max(0, Math.floor(x / W) - 2), c1 = Math.min(cols.length, Math.ceil((x + box.clientWidth) / W) + 2), r0 = Math.max(0, Math.floor(y / H) - 2), r1 = Math.min(rows.length, Math.ceil((y + box.clientHeight) / H) + 2);
    const [ar, ac] = st.at, out = [];
    for (let r = r0; r < r1; r++) {
      const e = rows[r], line = el('div', { className: 'mx-row' + (r === ar ? ' at' : ''), attrs: { role: 'row', 'aria-rowindex': r + 2 } });
      at(line, 0, HEAD + r * H);
      line.append(el('button', { type: 'button', className: 'mx-side' + (looseRows.has(e) ? ' loose' : ''), tabIndex: -1, title: title(e), onclick: () => app.open(e), attrs: { role: 'rowheader' } }, el('span', { className: 'num', textContent: e.number || '' }), el('span', { className: 'mx-name', dir: 'auto', textContent: ' ' + nameOf(e) })));
      const now = idsOf(g, e), was = saved.get(e.id);
      for (let c = c0; c < c1; c++) {
        const t = cols[c], on = now.has(t.id), before = was?.has(t.id) ?? false;
        const cell = el('div', { id: `x${r}-${c}`, className: 'mx-cell' + (on ? ' on' : '') + (on !== before ? ' new' : '') + (c === ac ? ' at' : '') + (r === ar && c === ac ? ' here' : ''), attrs: { role: 'gridcell', 'aria-colindex': c + 2, 'aria-label': `${short(e)}, ${short(t)}, ${on ? 'linked' : 'not linked'}`, 'data-r': r, 'data-c': c } });
        cell.style.insetInlineStart = side + c * W + 'px'; line.append(cell);
      }
      out.push(line);
    }
    const head = el('div', { className: 'mx-head', attrs: { role: 'row', 'aria-rowindex': 1 } }, el('div', { className: 'mx-corner small quiet', textContent: `${R.title} (rows) vs. ${C.title.toLowerCase()} (columns)`, attrs: { role: 'columnheader' } }));
    for (let c = c0; c < c1; c++) { const h = el('button', { type: 'button', tabIndex: -1, className: 'mx-top' + (c === ac ? ' at' : '') + (looseCols.has(cols[c]) ? ' loose' : ''), title: `${title(cols[c])}\n${textOf(cols[c])}`, onclick: () => app.open(cols[c]), attrs: { role: 'columnheader', 'aria-colindex': c + 2 } }, el('span', { textContent: short(cols[c]) })); h.style.insetInlineStart = side + c * W + 'px'; head.append(h); }
    wide.replaceChildren(head, ...out);
    box.setAttribute('aria-activedescendant', `x${ar}-${ac}`);
  }
  const tell = () => { const e = rows[st.at[0]], t = cols[st.at[1]]; if (!e || !t || !st.used) return void say.replaceChildren('Point at a square, tap it, or use the arrow keys to see what it links.'); const on = between(g, e, t).length; say.replaceChildren(el('b', { textContent: title(e) }), ` ${on ? (reads === 'From' ? 'comes from' : reads.toLowerCase()) : 'is not linked to'} `, el('b', { textContent: title(t) }), on ? '. Select to unlink.' : '. Select to link.'); };
  function size() {
    const some = rows.length && cols.length; box.hidden = say.hidden = !some; none.hidden = !!some; if (!some) return;
    const full = box.clientWidth, least = full < 620 ? 128 : Math.min(300 + Math.max(0, full - 1100) * .2, 560);
    W = Math.max(NARROW, Math.min(WIDE, Math.floor((full - least) / cols.length))); side = full < 620 ? least : Math.max(least, Math.min(1100, full - cols.length * W));
    box.style.setProperty('--mx-w', W + 'px');
    wide.style.width = side + cols.length * W + 'px'; wide.style.height = HEAD + rows.length * H + 'px'; box.style.setProperty('--rows', rows.length + .5); box.style.setProperty('--mx-side', side + 'px');
    box.setAttribute('aria-rowcount', rows.length + 1); box.setAttribute('aria-colcount', cols.length + 1);
    st.at = [Math.min(st.at[0], rows.length - 1), Math.min(st.at[1], cols.length - 1)];
    draw(); tell();
  }
  function move(r, c, follow) {
    st.used = true;
    st.at = [Math.max(0, Math.min(rows.length - 1, r)), Math.max(0, Math.min(cols.length - 1, c))];
    if (follow) { const [y, x] = [st.at[0] * H, st.at[1] * W], vh = box.clientHeight - HEAD - H, vw = box.clientWidth - side - W; if (y < box.scrollTop) box.scrollTop = y; else if (y > box.scrollTop + vh) box.scrollTop = y - vh; if (x < box.scrollLeft) box.scrollLeft = x; else if (x > box.scrollLeft + vw) box.scrollLeft = x - vw; }
    draw(); tell();
  }
  function press() {
    const e = rows[st.at[0]], t = cols[st.at[1]]; if (!e || !t) return;
    const have = between(g, e, t), y = scrollY;
    window.Draft.batch(() => have.length ? have.forEach(r => window.Draft.unlink(e.id, r, t.id, S.back(r))) : window.Draft.link(e.id, rel, t.id, S.back(rel)));
    st.focus = st.used = st.focused = true; app.refresh(); scrollTo(0, y);
    app.announce(`${short(e)} and ${short(t)} ${have.length ? 'are no longer linked' : 'are linked'} (in draft).`);
  }
  const cellOf = ev => { const c = ev.target.closest?.('.mx-cell'); return c && [Number(c.dataset.r), Number(c.dataset.c)]; };
  let raf; box.onscroll = () => { st.x = box.scrollLeft; st.y = box.scrollTop; cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
  /* Only a mouse that really moved: squares drawn again under a resting pointer must not take over from the arrow keys. */
  let mx = null, my = null;
  box.onpointermove = ev => { if (ev.pointerType !== 'mouse' || (ev.clientX === mx && ev.clientY === my)) return; const first = mx === null && st.focused; mx = ev.clientX; my = ev.clientY; if (first) return; const p = cellOf(ev); if (p && (p[0] !== st.at[0] || p[1] !== st.at[1])) { st.at = p; st.used = true; mark(); tell(); } };
  /* The cross of the current row and column, without drawing the squares again under the pointer. */
  function mark() { for (const n of wide.querySelectorAll('.at, .here')) n.classList.remove('at', 'here'); const [r, c] = st.at, here = document.getElementById(`x${r}-${c}`); here?.classList.add('here'); here?.parentNode.classList.add('at'); for (const n of wide.querySelectorAll(`[aria-colindex="${c + 2}"]`)) n.classList.add('at'); box.setAttribute('aria-activedescendant', `x${r}-${c}`); }
  box.onclick = ev => { const p = cellOf(ev); if (!p) return; const same = st.used && p[0] === st.at[0] && p[1] === st.at[1]; st.at = p; if (ev.pointerType === 'touch' && !same) { st.used = true; mark(); tell(); } else press(); };
  box.onkeydown = ev => {
    if (ev.target !== box) return;
    const [r, c] = st.at, page = Math.max(1, Math.floor((box.clientHeight - HEAD) / H) - 1);
    const to = { ArrowUp: [r - 1, c], ArrowDown: [r + 1, c], ArrowLeft: [r, c - 1], ArrowRight: [r, c + 1], PageUp: [r - page, c], PageDown: [r + page, c], Home: [ev.ctrlKey ? 0 : r, 0], End: [ev.ctrlKey ? rows.length - 1 : r, cols.length - 1] }[ev.key];
    if (to) { ev.preventDefault(); move(...to, true); } else if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); press(); }
  };
  let timer; find.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { st.query = find.value; st.at = [0, st.at[1]]; box.scrollTop = 0; pickRows(); size(); app.announce(`Showing ${count(rows.length, R.one, R.many)}.`); }, 120); };
  pickRows(); size();
  box.scrollLeft = st.x; box.scrollTop = st.y; draw();
  if (st.focus) { st.focus = false; box.focus({ preventScroll: true }); }
  matrix.watch?.disconnect(); matrix.watch = new ResizeObserver(() => box.isConnected ? size() : matrix.watch.disconnect()); matrix.watch.observe(box);

  /* A wide grid does not fit on paper. Word and PDF then list what each row is linked to, and Excel keeps the grid. */
  function copy(format) {
    const name = `${five ? five.id + ' ' : ''}${R.title} vs ${C.title.toLowerCase()}`, on = e => { const ids = idsOf(g, e); return cols.filter(c => ids.has(c.id)); }, project = app.ctx.project, paper = ['docx', 'pdf'].includes(format);
    if (paper && cols.length > 12) return { name, project, sections: [{ title: `${R.title} and the ${C.many} they are linked to`, head: [R.title, C.title], rows: rows.map(e => [title(e), on(e).map(title).join('\n') || 'None']) }, ...(idle => idle.length ? [{ title: `${C.title} linked to none of these`, head: [C.title], rows: idle.map(c => [title(c)]) }] : [])(cols.filter(c => !rows.some(e => on(e).includes(c))))] };
    return { name, project, sections: [{ title: name, head: [`${R.title} \\ ${C.title}`, ...(paper ? [] : ['Text']), ...cols.map(paper ? short : title)], rows: rows.map(e => { const own = new Set(on(e)); return [title(e), ...(paper ? [] : [textOf(e)]), ...cols.map(c => own.has(c) ? 'X' : '')]; }) }] };
  }
}
matrix.pairs = PAIRS; matrix.five = FIVE;
window.Views = Object.assign(window.Views ?? {}, { matrix });
})();
