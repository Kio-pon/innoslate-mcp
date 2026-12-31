// The page where a diagram is drawn. Every box is an item and every line is a link. Nothing reaches Innoslate before the preview.
(() => {
const { el, plainBtn, count } = window.OverviewUI, $ = id => document.getElementById(id);
const M = window.DrawModel, L = window.DrawLayout, P = window.DrawShapes, V = window.DrawSave, { Draft } = window;
const { icon, iconBtn, wordBtn, picker, select, dialog, pageHead } = window.Kit;
const say = words => { $('ov-status').textContent = ''; requestAnimationFrame(() => { $('ov-status').textContent = words; }); };
const looks = { action: [['lml', 'LML shapes'], ['sysml', 'SysML shapes']], parts: [['lml', 'LML shapes'], ['sysml', 'SysML shapes']], usecase: null };

/* What can be put on each drawing: [id, name, key on the keyboard, what it is for] */
const PALETTE = {
  action: [['SERIAL', 'Step', 's', 'One thing that somebody or something does'], ['OR', 'Choice', 'c', 'Only one of the paths happens'], ['LOOP', 'Repeat', 'r', 'Steps that happen again and again'], ['PARALLEL', 'Same time', 't', 'Paths that all happen at the same time'], ['flow', 'Input or output', 'i', 'What one step gives and another step needs'], ['note', 'Note', 'n', 'Your own words on the drawing, not an item']],
  parts: [['part', 'Part', 's', 'Something inside what you are drawing'], ['outside', 'Outside', 'c', 'A person or thing outside the system'], ['note', 'Note', 'n', 'Your own words on the drawing, not an item']],
  usecase: [['oval', 'Use case', 's', 'Something a person wants to do with the system'], ['who', 'Who', 'c', 'A person or thing that uses the system'], ['note', 'Note', 'n', 'Your own words on the drawing, not an item']],
};
const HINT = { action: 'Drag a step onto the line, or click Step.', parts: 'Drag a part or something outside onto the page, or click it. Then pull the blue dot on one box to another box.', usecase: 'Drag a use case onto the page, or click it. Add a person, then pull the blue dot from the person to the use case.' };
/* The shape of each thing, small, for the list of shapes. */
function mini(id, sysml) {
  const n = P.node, line = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }, art = {
    SERIAL: [n('rect', { x: 2, y: 5, width: 28, height: 14, rx: sysml ? 6 : 2, ...line })], OR: sysml ? [n('path', { d: 'M16 2 28 12 16 22 4 12Z', ...line })] : [n('path', { d: 'M2 12 9 4H30V20H9ZM9 4v16', ...line })],
    LOOP: [n('path', { d: sysml ? 'M16 9 25 15.500 16 22 7 15.500Z' : 'M2 15.500 9 9H30V22H9ZM9 9v13', ...line }), n('path', { d: 'M26 6V2H8v4M5.500 4 8 6.500 10.500 4', ...line })], PARALLEL: [n('path', { d: 'M5 2v20M27 2v20', ...line, 'stroke-width': sysml ? 3 : 1.5 }), n('path', { d: 'M5 6h22M5 18h22', ...line })],
    flow: [n('path', { d: sysml ? 'M3 5h26v14H3Z' : 'M8 5h22l-6 14H2Z', ...line, stroke: 'var(--thread)' })], note: [n('path', { d: 'M4 3h18l6 6v12H4ZM22 3v6h6', ...line, 'stroke-dasharray': '2 2' })],
    there: [n('rect', { x: 2, y: 4, width: 28, height: 16, rx: 2, ...line })], part: [n('rect', { x: 2, y: 4, width: 28, height: 16, rx: 2, ...line, 'stroke-width': 2 })], outside: [n('rect', { x: 2, y: 4, width: 28, height: 16, rx: 2, ...line, 'stroke-dasharray': '4 3' })], oval: [n('ellipse', { cx: 16, cy: 12, rx: 14, ry: 8, ...line })], who: [n('path', { d: 'M16 8v7M10 10.500h12M16 15l-4.500 7M16 15l4.500 7', ...line }), n('circle', { cx: 16, cy: 5, r: 3, ...line })],
  }[id];
  return n('svg', { viewBox: '0 0 32 24', width: 32, height: 24, 'aria-hidden': 'true' }, art);
}
const away = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), q = [a[0] + dx * k, a[1] + dy * k]; return [Math.hypot(p[0] - q[0], p[1] - q[1]), q]; };
const toLine = (p, pts) => { let best = [1e9, pts[0]]; for (let i = 1; i < pts.length; i++) { const d = away(p, pts[i - 1], pts[i]); if (d[0] < best[0]) best = d; } return best; };
const TOP = [['SERIAL', 'Scenario', 's', 'One situation the system has to handle'], ['note', 'Note', 'n', 'Your own words on the drawing, not an item']];   // on the top action there is one block for each scenario and nothing else
const memory = new Map();   // how each drawing was left: zoom and shapes
let dropped = null, held = null, last = null;   // the steps to undo, as long as nothing else has changed the draft

/* A context diagram has the system on it. The one of things as they are today has no system yet: everybody on it stands inside the frame, or Innoslate would not draw the lines between them. */
const NOTE = PALETTE.parts[2], FRAME = [['part', 'System', 's', 'The system you are making'], ['outside', 'Outside', 'c', 'A person or thing around the system'], NOTE], TODAY = [['there', 'Person or thing', 's', 'Somebody or something that is there today'], NOTE];

function draw(host, app, params) {
  const { S } = app.ctx, home = `drawing:${params.item}:${params.type}`, seen = memory.get(home) ?? { look: 'lml' }; memory.set(home, seen);
  const { g, items, base } = app.ctx, item = items.find(i => i.id === params.item), saved = base.find(i => i.id === params.item);
  let was, hist, at, now, d, picked = new Set(held?.home === home ? held.picked : []), zoom = seen.zoom ?? 1, own = !!seen.zoom, svg = null, message = null, editing = null, began = Draft.mark();
  M.count(under => g.count(under));
  const from = V.open(items, S, params.item, params.type), { gid } = from, e = id => now.items[id], called = id => e(id).name || e(id).number || 'something with no name';
  if (last?.home === home && last.base === base && last.wrote === began) ({ was, hist, at, began } = last); else { was = from.state; hist = [was]; at = 0; }
  now = hist[at]; const ground = hist === last?.hist ? last.ground : { item, raws: from.raws, gid };
  const wrote = joined => { V.toDraft({ S, ...ground, began, was, now, measure: P.measureLine(M.tidy(now)), joined }); last = { home, base, was, hist, at, began, ground, wrote: Draft.mark() }; app.wrote(); };
  const old = item.drawing && saved && item.drawing.from !== window.connector.drawnMark(saved);
  if (old) message = ['alert', `${saved.modifiedBy || 'Somebody'} changed this diagram in Innoslate after you started. This is your drawing, and it can't be saved over theirs. Download it if you want to keep it, then drop it to see theirs.`, true];
  else if (from.notes.length) message = ['alert', from.notes.join(' ')];

  /* ---------- the page ---------- */
  const kids = M.right(now, 'inside', params.item).map(i => g.byId.get(i)).filter(x => x && g.kind(x) === 'parts'), top = e(params.item), kind = now.kind, title = top.name || top.number, what = { action: 'Action diagram', parts: !g.isFrame(item) && (kids.length > 1 || kids.some(x => !g.isSystem(x) && !g.isOutside(x))) ? 'Input and output diagram' : 'Context diagram', usecase: 'Use case diagram' }[kind];
  const isTop = kind === 'action' && g.isTop(item), file = el('input', { type: 'file', accept: '.drawio,.xml', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (f) bring(await f.text(), f.name); } });
  const copies = window.Office.pick('Download', 'download', [['png', 'Picture (PNG)'], ['svg', 'Sharp picture (SVG)'], ['drawio', 'draw.io file'], ['docx', 'Word'], ['pdf', 'PDF']], id => copy(id));
  const head = pageHead(title, `${what} of ${top.number || top.name}. Each box is an item in Innoslate, and each line is a link.`, wordBtn('back', 'All diagrams', () => app.go('diagrams')), kind === 'action' ? window.Simulate.button(app, params.item) : null, copies, wordBtn('upload', 'Open draw.io file', () => file.click()), file);
  const news = el('div', { className: 'dw-news', attrs: { role: 'status' } });
  const frame = kind === 'parts' && g.isFrame(item), system = frame && items.find(g.isSystem), today = frame && /\bas[- ]is\b/i.test(item.name) && !M.right(was, 'inside', params.item).some(i => { const x = g.byId.get(i); return x && !g.isOutside(x); });
  const tools_ = isTop ? TOP : today ? TODAY : frame ? FRAME : PALETTE[kind], palette = el('div', { className: 'dw-palette', attrs: { role: 'group', 'aria-label': 'Shapes to add' } }), hold = el('div', { className: 'dw-hold' }), stage = el('div', { className: 'dw-stage', tabIndex: 0, attrs: { role: 'group', 'aria-label': 'Drawing. Press Tab to go to the first box.' } }, hold), side = el('aside', { className: 'dw-side', attrs: { 'aria-label': 'What is picked' } });
  const undoB = iconBtn('undo', 'Undo', () => go(-1), { tip: 'Undo (Ctrl+Z)' }), redoB = iconBtn('undo', 'Redo', () => go(1), { tip: 'Redo (Ctrl+Y)', className: 'dw-redo' }), much = el('output', { textContent: '100%' });
  const tidyB = wordBtn('swap', 'Arrange', () => { const keep = Object.keys(now.pos).length; if (!keep) return say('The boxes are already in order.'); commit({ ...now, pos: {} }, 'Arranged'); fit(); }, { attrs: { 'data-tip': 'Put every box back in its own place' } }), dropB = wordBtn('close', 'Drop my drawing', dropAll, { attrs: { 'data-tip': 'Remove this drawing from your draft' } });
  const lookB = looks[kind] ? el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Shapes' } }, ...looks[kind].map(([id, words]) => el('button', { type: 'button', textContent: words, attrs: { 'aria-pressed': seen.look === id }, onclick: ev => { seen.look = id; [...ev.currentTarget.parentNode.children].forEach((b, i) => b.setAttribute('aria-pressed', looks[kind][i][0] === id)); shapes(); refresh(true); } }))) : null;
  const tools = el('div', { className: 'dw-tools' }, el('div', { className: 'dw-group' }, undoB, redoB), el('div', { className: 'dw-group' }, iconBtn('minus', 'Smaller', () => zoomBy(1 / 1.2)), much, iconBtn('plus-in', 'Bigger', () => zoomBy(1.2)), iconBtn('fit', 'Show the whole drawing', () => { own = true; fit(); seen.zoom = zoom; })), tidyB, dropB, lookB);
  const add = el('section', { className: 'dw-add', attrs: { 'aria-label': 'Add to the drawing' } }, palette), work = el('div', { className: 'dw' }, add, el('div', { className: 'dw-main' }, tools, stage), side);
  host.replaceChildren(head, news, work); head.querySelector('h1').dir = 'auto';
  if (message) tell(...message); else if (dropped === home) { tell('info', 'Your drawing is out of your draft.'); news.firstChild.lastChild.before(wordBtn('undo', 'Bring it back', () => { Draft.undo(); app.refresh(); })); } dropped = null;

  function tell(ic, words, mine) { news.replaceChildren(el('p', { className: 'line ' + (ic === 'alert' ? 'warn' : ic === 'done' ? 'good' : 'quiet') }, icon(ic), el('span', { textContent: words }), mine ? wordBtn('download', 'Download it', () => copy('drawio')) : null, mine ? wordBtn('close', 'Drop it', dropAll) : iconBtn('close', 'Close this message', () => news.replaceChildren()))); }

  /* ---------- changes ---------- */
  let typing = null;
  /* same: a word that is still being typed is one change, however many letters it has. */
  function commit(next, words, { same = null, still = false, pick = null } = {}) {
    next = M.tidy(next); if (next === now) return; const joined = !!same && same === typing && at === hist.length - 1 && at > 0;
    if (joined) hist[at] = next; else { hist = [...hist.slice(0, at + 1), next].slice(-200); at = hist.length - 1; }
    typing = same; now = next; if (pick) picked = new Set([pick].flat()); refresh(!still); wrote(joined); if (words) say(words);
  }
  function go(by) { const to = at + by; if (to < 0 || to >= hist.length) return; at = to; now = hist[at]; typing = null; refresh(true); wrote(); say(by < 0 ? 'Undone.' : 'Done again.'); }
  function refresh(all) { d = L.run(now, P.measureLine(now), { frame: seen.look === 'sysml' }); picked = new Set([...picked].filter(exists)); if (!own && svg) zoom = Math.min(zoom, Math.max(LEAST, whole())); paint(); if (all) panel(); dropB.hidden = !item.drawing && !M.changes(was, now).size; undoB.disabled = at === 0; redoB.disabled = at === hist.length - 1; }
  const exists = k => k[1] !== ':' ? false : 'siaun'.includes(k[0]) ? d.boxes.has(k) : k[0] === 'p' ? d.bands.some(b => b.key === k) : k[0] === 'l' ? d.lines.some(l => 'l:' + l.key === k) || (d.loose ?? []).some(l => 'l:' + l.key === k) : k[0] === 'k' ? d.lines.some(l => 'k:' + l.key === k) : d.lines.some(l => l.key === k);
  /* Takes what was drawn here out of the draft. Undo brings it back. */
  function dropAll() {
    editing?.(); if (!item.drawing) { commit(was, 'Your drawing is out of your draft.'); return tell('info', 'Your changes are removed. Press Undo to get them back.'); }
    app.refresh(); V.drop(app.ctx.items.find(x => x.id === params.item)); last = null; dropped = home;
    if (!saved && !Draft.data().create.some(c => c.key === params.item)) { app.wrote(); return app.go('diagrams'); } app.refresh();
  }

  /* ---------- the drawing ---------- */
  function paint() {
    const focus = stage.contains(document.activeElement) ? document.activeElement.dataset?.key : null, old = svg && { x: Number(svg.dataset.x), y: Number(svg.dataset.y) };
    svg = P.paint(now, d, { look: seen.look, picked, name: `${what}: ${title}` }); svg.dataset.x = d.view.x; svg.dataset.y = d.view.y; size(); hold.replaceChildren(svg);
    if (old) { stage.scrollLeft += (old.x - d.view.x) * zoom; stage.scrollTop += (old.y - d.view.y) * zoom; }
    const boxes = order(), first = boxes.find(k => picked.has(k)) ?? boxes[0]; svg.querySelector(`[data-key="${CSS.escape(first ?? '')}"]`)?.setAttribute('tabindex', 0);
    if (focus) (svg.querySelector(`[data-key="${CSS.escape(picked.size === 1 ? [...picked][0] : focus)}"]`) ?? stage).focus({ preventScroll: true });
    const empty = kind === 'action' ? !now.flow.seq.length : ![...d.boxes.values()].some(b => b.kind !== 'note'); if (empty) hold.append(el('p', { className: 'dw-hint quiet', textContent: HINT[kind] }));
  }
  function size() { svg.setAttribute('width', Math.ceil(d.view.w * zoom)); svg.setAttribute('height', Math.ceil(d.view.h * zoom)); much.textContent = Math.round(zoom * 100) + '%'; }
  const order = () => [...d.boxes.values()].filter(b => b.kind !== 'join' && !(b.kind === 'bar' && b.end)).sort((a, b) => kind === 'action' ? (a.kind === 'flow') - (b.kind === 'flow') || a.cx - b.cx || a.cy - b.cy : a.cy - b.cy || a.cx - b.cx).map(b => b.key);
  const world = ev => { const r = svg.getBoundingClientRect(); return [(ev.clientX - r.left) / zoom + d.view.x, (ev.clientY - r.top) / zoom + d.view.y]; };
  const toStage = (x, y) => [(x - d.view.x) * zoom + svg.getBoundingClientRect().left - hold.getBoundingClientRect().left, (y - d.view.y) * zoom + svg.getBoundingClientRect().top - hold.getBoundingClientRect().top];
  function setZoom(z, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) {
    const r = stage.getBoundingClientRect(), p = world({ clientX: r.left + cx, clientY: r.top + cy }); zoom = Math.max(.2, Math.min(3, z)); size();
    const q = svg.getBoundingClientRect(); stage.scrollLeft += q.left + (p[0] - d.view.x) * zoom - r.left - cx; stage.scrollTop += q.top + (p[1] - d.view.y) * zoom - r.top - cy;
  }
  const LEAST = .75, whole = () => Math.min(1.15, (stage.clientWidth - 26) / d.view.w, (stage.clientHeight - 26) / d.view.h), zoomBy = (k, x, y) => { own = true; setZoom(zoom * k, x, y); seen.zoom = zoom; };   // until somebody picks a size, a drawing that grows gets smaller, but never too small to read
  function fit() { setZoom(whole()); stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2; stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2; }
  /* Scrolls just enough to see a box, and a whole block when there is room for it. */
  function show(k) {
    const b = d.boxes.get(k), z = b?.n?.paths && d.boxes.get('e:' + b.n.sid); if (!b) return; const one = [b, z].filter(Boolean).map(L.sides), [l, t] = toStage(Math.min(...one.map(q => q.l)), Math.min(...one.map(q => q.t))), [r, m] = toStage(Math.max(...one.map(q => q.r)), Math.max(...one.map(q => q.b))), gap = 24;
    if (r + gap > stage.scrollLeft + stage.clientWidth) stage.scrollLeft = r + gap - stage.clientWidth; if (l - gap < stage.scrollLeft) stage.scrollLeft = l - gap; if (m + gap > stage.scrollTop + stage.clientHeight) stage.scrollTop = m + gap - stage.clientHeight; if (t - gap < stage.scrollTop) stage.scrollTop = t - gap;
  }
  function pick(keys, { more = false, focus = true } = {}) {
    const list = [keys].flat().filter(Boolean).map(k => k.startsWith('e:') ? 's:' + k.slice(2) : k); if (more) for (const k of list) picked.has(k) && list.length === 1 ? picked.delete(k) : picked.add(k); else picked = new Set(list);
    paint(); panel(); if (focus && list.length === 1) { show(list[0]); svg.querySelector(`[data-key="${CSS.escape(list[0])}"]`)?.focus({ preventScroll: true }); }
  }

  /* ---------- putting things on it ---------- */
  /* Where something new would land. A step always lands on a line, so every drawing can be saved. */
  function aim(id, p, skip = null) {
    const over = [...d.boxes.values()].filter(b => Math.abs(p[0] - b.cx) <= b.w / 2 && Math.abs(p[1] - b.cy) <= b.h / 2).at(-1);
    if (id === 'note' || kind !== 'action') return { free: p };
    if (id === 'flow' && over && ['step', 'or', 'loop'].includes(over.kind)) { const side = p[0] < over.cx ? 'into' : 'out'; return { sid: over.n.sid, item: over.item, side, box: over.key, words: `${side === 'into' ? 'Goes into' : 'Comes out of'} ${called(over.item)}` }; }
    let best = null; for (const l of d.lines) if (l.kind === 'order' && !skip?.has(l.key)) { const [n, q] = toLine(p, l.pts); if (!best || n < best.n) best = { n, q, line: l.key, place: { path: l.path ?? null, index: l.index } }; }
    if (id === 'flow' && best) { const ends = around(best.place); best.ends = ends; best.words = [ends.from != null && `Comes out of ${called(ends.from)}`, ends.to != null && `goes into ${called(ends.to)}`].filter(Boolean).join(', ') || 'Not linked to a step yet'; }
    return best;
  }
  const seqOf = path => path == null ? now.flow.seq : M.pathOf(now, path).p.seq;
  /* The steps before and after a place on a line. */
  function around({ path, index }) { const seq = seqOf(path), outer = path == null ? null : M.pathOf(now, path).n; return { from: seq[index - 1]?.item ?? (index === 0 ? outer?.item : null) ?? null, to: seq[index]?.item ?? null }; }
  /* On a drawing with no fixed order the other boxes stay where they are when one is dropped. */
  function placed(next, key, p) { const pin = p || Object.keys(now.pos).length; if (!pin) return next; const auto = L.run({ ...next, pos: {} }, P.measureLine(next)), pos = {}; for (const [k, b] of auto.boxes) { const o = d.boxes.get(k), c = k === key && p ? p : o && [o.cx, o.cy]; if (c && b.kind !== 'note') pos[k] = [Math.round(c[0] - b.cx), Math.round(c[1] - b.cy)]; } return { ...next, pos }; }
  function insert(id, where, known = null) {
    let t = now, k;
    if (id === 'note') { const n = { id: M.uuid(), text: '', x: Math.round(where?.free?.[0] ?? d.view.x + d.view.w / 2), y: Math.round(where?.free?.[1] ?? Math.max(...[...d.boxes.values()].map(b => b.cy + b.h / 2)) + 60) }; t = { ...t, notes: [...t.notes, n] }; k = 'n:' + n.id; }
    else if (id === 'flow') {
      let io; [t, io] = known != null ? [t, known] : M.add(t, 'Input/Output'); const from = where?.side === 'out' ? where.item : where?.ends?.from, to = where?.side === 'into' ? where.item : where?.ends?.to;
      if (from != null) t = M.link(t, 'out', io, from); if (to != null) t = M.link(t, 'into', io, to); if (from == null && to == null) return tell('alert', 'Add a step first. An input or output belongs to a step.'); k = 'i:' + io;
    } else if (kind === 'action') { const [next, sid] = M.flow.add(t, where.place, known != null ? { item: known } : { type: id }); t = isTop && known == null && id === 'SERIAL' ? M.withItem(next, M.nodeOf(next, sid).n.item, { labels: window.Chain.KINDS.scenarios.newLabels ?? [] }) : next; k = 's:' + sid; }
    else if (id === 'oval') { let i = known; if (i == null) [t, i] = M.add(t, 'Action', { number: M.nextNumber(t, top.number), labels: ['Use Case'] }); t = M.link(t, 'inside', t.root, i); k = 'u:' + i; t = placed(t, k, where?.free); }
    else { const outside = id === 'outside' || id === 'who', at = known == null && id === 'part' && system && !now.guests.includes(system.id) && !M.right(now, 'inside', now.root).includes(system.id); if (at) known = system.id; let i; [t, i] = M.partsOps.add(t, { outside, id: known, labels: id === 'there' ? [M.EXTERNAL] : undefined, number: known != null ? null : outside || id === 'there' ? nextOf('EXT') : M.nextNumber(t, frame ? 'AST' : top.number) }); if (frame && known == null && id === 'part') t = M.withItem(t, i, { labels: ['System'] }); k = 'a:' + i; t = placed(t, k, where?.free); }
    commit(t, `${tools_.find(x => x[0] === id)?.[1] ?? 'Item'} added.`, { pick: k }); show(k); if (known == null && !(id === 'PARALLEL')) rename(k); else svg.querySelector(`[data-key="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  }
  const nextOf = prefix => { let most = 0; for (const i of Object.values(now.items)) { const m = new RegExp(`^${prefix}\\.(\\d+)$`).exec(i.number); if (m) most = Math.max(most, Number(m[1])); } return `${prefix}.${Math.max(most + 1, g.count(prefix))}`; };
  /* Without a pointer, something new goes after what is picked, or at the end. */
  function here() {
    const k = [...picked].at(-1); if (kind !== 'action') return null; const line = d.lines.find(l => l.key === k && l.kind === 'order'); if (line) return { place: { path: line.path ?? null, index: line.index }, ends: around({ path: line.path ?? null, index: line.index }) };
    if (k?.startsWith('p:')) { const path = k.slice(2); return { place: { path, index: seqOf(path).length } }; }
    const x = k?.startsWith('s:') && M.nodeOf(now, k.slice(2)); if (!x) return { place: { path: null, index: k === 's:' + now.flow.start ? 0 : now.flow.seq.length }, ends: around({ path: null, index: now.flow.seq.length }) };
    return { place: { path: x.path?.id ?? null, index: x.i + 1 }, ...(x.n.item != null ? { side: 'out', item: x.n.item } : {}) };
  }
  const put = id => insert(id, here());
  /* A line shows on a diagram of parts only when one of its ends is a part of the drawing's item. */
  const inner = id => M.net(now).nodes.some(n => n.id === id && n.inner);
  function join(from, to) {
    const a = d.boxes.get(from), b = to && d.boxes.get(to); if (!a || a === b) return;
    if (kind === 'parts') { if (!b || !['part', 'outside'].includes(b.kind)) return tell('alert', 'Pull the line onto another box.'); if (!inner(a.item) && !inner(b.item)) return tell('alert', 'Both boxes are outside the system. This diagram only shows what goes into the system or comes out of it.'); const [t, line] = M.partsOps.connect(now, a.item, b.item); commit(Object.keys(now.pos).length ? placed(t) : t, 'Line added.', { pick: 'l:' + line }); return rename('l:' + line); }
    if (kind === 'usecase') { if (!b || (a.kind === 'oval') === (b.kind === 'oval')) return tell('alert', 'Pull the line from a person to a use case.'); const [o, w] = a.kind === 'oval' ? [a, b] : [b, a]; return commit(M.link(now, 'doneBy', o.item, w.item), 'Line added.'); }
    if (b && a.item == null || b && b.item == null) return tell('alert', 'Pull the line onto a step, an input or an output.');
    if (a.kind === 'flow') { if (!b || b.kind === 'flow') return tell('alert', 'Pull the line from an input or output onto the step that needs it.'); return commit(M.link(now, 'into', a.item, b.item), `${called(a.item)} goes into ${called(b.item)}.`, { pick: 'i:' + a.item }); }
    if (b?.kind === 'flow') return commit(M.link(now, 'out', b.item, a.item), `${called(b.item)} comes out of ${called(a.item)}.`, { pick: 'i:' + b.item });
    let [t, io] = M.add(now, 'Input/Output'); t = M.link(t, 'out', io, a.item); if (b) t = M.link(t, 'into', io, b.item); commit(t, 'Input or output added.', { pick: 'i:' + io }); rename('i:' + io);
  }

  /* ---------- names, written on the box itself ---------- */
  function rename(k) {
    editing?.(); const line = k.startsWith('l:') && d.lines.find(l => 'l:' + l.key === k), ans = k.startsWith('q:') && d.answers.find(a => 'q:' + a.path === k), b = d.boxes.get(k); if (!line && !ans && (!b || (b.item == null && b.kind !== 'note'))) return;
    if (line && line.line.io == null) return; const id = line ? line.line.io : b?.item, value = ans ? ans.name : b?.note ? b.note.text : e(id).name, [cx, cy, w, h] = line ? [line.at.x, line.at.y, 190, 48] : ans ? [ans.x + 44, ans.y - 22, 120, 36] : [b.cx, b.kind === 'actor' ? b.cy + 28 : b.cy, Math.max(b.kind === 'oval' ? b.w - 40 : b.w, 150), b.kind === 'actor' ? 44 : Math.min(b.h, 84)], [x, y] = toStage(cx, cy), k2 = Math.max(.85, Math.min(1.4, zoom));
    const box = el('textarea', { className: 'dw-name', value, dir: 'auto', maxLength: 250, attrs: { 'aria-label': ans ? 'Answer on this path' : 'Name' } }); box.style.cssText = `left:${x - w * Math.max(1, zoom) / 2}px;top:${y - h * Math.max(1, zoom) / 2}px;width:${w * Math.max(1, zoom)}px;height:${h * Math.max(1, zoom)}px;font-size:${14 * k2}px`;
    let over = false; const end = (keep, back = true) => { if (over) return; over = true; editing = null; const text = b?.note ? box.value.trim() : box.value.replace(/\s+/g, ' ').trim(); box.remove(); if (keep && text !== value) commit(ans ? M.flow.namePath(now, ans.path, text) : b?.note ? { ...now, notes: now.notes.map(n => n.id === b.note.id ? { ...n, text } : n) } : M.withItem(now, id, { name: text }), 'Name changed.'); if (back) (svg.querySelector(`[data-key="${CSS.escape(k)}"]`) ?? stage).focus({ preventScroll: true }); };
    editing = () => end(true, false);
    box.onblur = ev => {   // the name draws the panel anew, so what somebody clicked there is a new one
      const all = () => [...side.querySelectorAll('input, textarea, select, button')], was = ev.relatedTarget, to = all().indexOf(was); end(true, false); if (to < 0 || was.isConnected) return;
      if (!was.matches('button')) return void setTimeout(() => all()[to]?.focus());
      addEventListener('pointerup', up => { const now_ = all()[to]; if (now_?.textContent === was.textContent && now_.contains(document.elementFromPoint(up.clientX, up.clientY))) now_.click(); }, { once: true });
    };
    box.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter' && !(b?.note && ev.shiftKey)) { ev.preventDefault(); end(true); } else if (ev.key === 'Escape') { ev.preventDefault(); end(false); } else if (ev.key === 'Tab') { ev.preventDefault(); end(true); } };
    hold.append(box); box.focus({ preventScroll: true }); box.select();
  }

  /* ---------- taking things off ---------- */
  function remove() {
    let t = now; const off = [], gone = [...picked]; if (!gone.length) return;
    for (const k of gone) {
      const id = k.slice(2);
      if (k.startsWith('s:')) { const x = M.nodeOf(t, id); if (!x) { if (gone.length === 1) return tell('info', 'Start and End stay on every action diagram.'); continue; } off.push(x.n.item); t = M.flow.remove(t, id); }
      else if (k.startsWith('i:')) { const io = M.idOf(id), on = new Set(M.actionsIn(t)); for (const rel of ['out', 'into']) for (const a of M.right(t, rel, io)) if (on.has(a)) t = M.unlink(t, M.key(rel, io, a)); off.push(io); }
      else if (k.startsWith('a:')) { off.push(M.idOf(id)); if (kind === 'usecase') { for (const l of M.cases(t).lines) if (String(l.a) === id) t = M.unlink(t, l.key); t = { ...t, guests: t.guests.filter(g => String(g) !== id) }; } else t = M.partsOps.remove(t, M.idOf(id)); }
      else if (k.startsWith('u:')) { t = M.unlink(t, M.key('inside', t.root, M.idOf(id))); off.push(M.idOf(id)); }
      else if (k.startsWith('n:')) t = { ...t, notes: t.notes.filter(n => n.id !== id) };
      else if (k.startsWith('l:')) { const l = M.net(t).lines.find(l => l.key === id); if (l) { t = M.partsOps.removeLine(t, l); if (l.io != null) off.push(l.io); } }
      else if (k.startsWith('k:')) { const l = d.lines.find(l => 'k:' + l.key === k); if (l) t = M.unlink(t, l.link); }
      else if (k.startsWith('p:')) t = M.flow.removePath(t, id);
      else if (k.startsWith('o:') && gone.length === 1) return tell('info', 'This line is the order of the steps. To change it, drag a step to another line.');
    }
    const kept = off.filter(i => i != null && !M.isNew(i) && was.items[i]).map(i => was.items[i].name || was.items[i].number); commit(t, 'Taken off the drawing.'); stage.focus({ preventScroll: true });
    if (kept.length) tell('info', `${kept.length === 1 ? `"${kept[0]}" is` : `${kept.length} items are`} off this diagram. ${kept.length === 1 ? 'It stays' : 'They stay'} in the project. Undo brings ${kept.length === 1 ? 'it' : 'them'} back.`); else news.replaceChildren();
  }
  const together = () => { const r = M.flow.together(now, [...picked].filter(k => k.startsWith('s:')).map(k => k.slice(2))); if (!r) return tell('alert', 'Pick two or more steps that stand next to each other on the same line.'); commit(r[0], 'The steps now happen at the same time.', { pick: 's:' + r[1] }); };
  function shift(by) {   // the picked step, one place earlier or later
    const k = [...picked][0], x = k?.startsWith('s:') && M.nodeOf(now, k.slice(2)); if (!x) return;
    const path = x.path?.id ?? null, to = by < 0 ? x.i - 1 : x.i + 2; if (to < 0 || to > x.seq.length) return say(by < 0 ? 'It is already first on this line.' : 'It is already last on this line.');
    commit(M.flow.move(now, [x.n.sid], { path, index: to }), by < 0 ? 'Moved earlier.' : 'Moved later.', { pick: k }); show(k);
  }

  /* ---------- the pointer ---------- */
  let hand = false; const ghost = el('div', { className: 'dw-ghost', hidden: true });
  function light(m) {   // shows where it would land
    svg.querySelectorAll('.aim').forEach(n => n.classList.remove('aim')); svg.querySelector('.dw-spot')?.remove(); mark = m; if (!m) return;
    if (m.line) { svg.querySelector(`[data-line="${CSS.escape(m.line)}"]`)?.classList.add('aim'); svg.append(P.node('g', { class: 'dw-spot' }, P.node('circle', { cx: m.q[0], cy: m.q[1], r: 11, fill: 'var(--fill)' }), P.node('path', { d: `M${m.q[0] - 5},${m.q[1]}h10M${m.q[0]},${m.q[1] - 5}v10`, stroke: 'var(--on-thread)', 'stroke-width': 2 }))); }
    if (m.box) svg.querySelector(`[data-key="${CSS.escape(m.box)}"]`)?.classList.add('aim');
  }
  const inStage = ev => { const r = stage.getBoundingClientRect(); return ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom; };
  /* Follows one press from start to end. Near the edge of the page the drawing moves along. */
  function follow(ev, { move, up, slack = 4 }) {
    const x0 = ev.clientX, y0 = ev.clientY; let on = false, last = ev, frame = 0; const stop = new AbortController(), opt = { signal: stop.signal };
    const edge = () => { frame = requestAnimationFrame(edge); if (!on || !inStage(last)) return; const r = stage.getBoundingClientRect(), v = (a, lo, hi) => a < lo + 28 ? -9 : a > hi - 28 ? 9 : 0, dx = v(last.clientX, r.left, r.right), dy = v(last.clientY, r.top, r.bottom), l = stage.scrollLeft, t = stage.scrollTop; if (dx || dy) { stage.scrollBy(dx, dy); if (l !== stage.scrollLeft || t !== stage.scrollTop) move?.(last); } };
    const done = (e, ok) => { stop.abort(); cancelAnimationFrame(frame); ghost.hidden = true; light(null); document.body.classList.remove('dw-busy'); up?.(e, on && ok, on); };
    addEventListener('pointermove', e => { if (e.pointerId !== ev.pointerId) return; last = e; if (!on && Math.hypot(e.clientX - x0, e.clientY - y0) < slack) return; if (!on) { on = true; document.body.classList.add('dw-busy'); } move?.(e); }, opt);
    addEventListener('pointerup', e => e.pointerId === ev.pointerId && done(e, true), opt); addEventListener('pointercancel', e => e.pointerId === ev.pointerId && done(e, false), opt);
    addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(last, false); } }, { ...opt, capture: true }); frame = requestAnimationFrame(edge);
  }
  function float(ev, art, words) { if (!ghost.isConnected) document.body.append(ghost); ghost.hidden = false; ghost.replaceChildren(...[art, el('span', { textContent: words })].filter(Boolean)); ghost.style.transform = `translate(${ev.clientX + 12}px, ${ev.clientY + 14}px)`; }
  const dragNew = (ev, id, words) => { if (ev.button) return; editing?.(); follow(ev, { move: e => { const m = inStage(e) ? aim(id, world(e)) : null; light(m); float(e, mini(id, seen.look === 'sysml'), m?.words ?? words); }, up: (e, ok, moved) => { if (ok && inStage(e)) insert(id, aim(id, world(e))); else if (!moved && e.type === 'pointerup') put(id); } }); };

  function dragBoxes(ev, k) {
    const b = d.boxes.get(k), start = world(ev), was1 = picked.has(k) && !ev.shiftKey; if (!was1 || ev.shiftKey) pick(k, { more: ev.shiftKey, focus: !ev.shiftKey }); if (!picked.has(k)) return;
    /* a block takes everything in it along */
    const keys = new Set(); for (const p of picked) if (d.boxes.has(p)) { keys.add(p); const x = p.startsWith('s:') && M.nodeOf(now, p.slice(2)); if (x) for (const y of M.walk([x.n])) { keys.add('s:' + y.n.sid); if (y.n.paths) keys.add('e:' + y.n.sid); } }
    const sids = [...picked].filter(p => p.startsWith('s:') && M.nodeOf(now, p.slice(2))).map(p => p.slice(2)), own = new Set(d.lines.filter(l => l.kind === 'order' && sids.some(sid => { const x = M.nodeOf(now, sid), inside = [...M.walk([x.n])].some(y => y.n.paths?.some(p => p.id === l.path)); return inside || ((l.path ?? null) === (x.path?.id ?? null) && (l.index === x.i || l.index === x.i + 1)); })).map(l => l.key));
    const moving = [...keys].map(p => svg.querySelector(`[data-key="${CSS.escape(p)}"]`)).filter(Boolean), still = svg;
    follow(ev, { move: e => { const p = world(e); moving.forEach(n => n.setAttribute('transform', `translate(${p[0] - start[0]} ${p[1] - start[1]})`)); const m = sids.length ? aim('SERIAL', p, own) : null; light(m && m.n < 20 ? m : null); if (mark) float(e, null, 'Move it here'); else ghost.hidden = true; },
      up: (e, ok, moved) => {
        const to = ok && sids.length ? aim('SERIAL', world(e), own) : null; if (still !== svg) return; moving.forEach(n => n.removeAttribute('transform')); if (!moved) { if (was1 && picked.size > 1) pick(k); return; } if (!ok) return;
        if (to && to.n < 20) return commit(M.flow.move(now, sids, to.place), 'Moved.');
        const p = world(e), dx = Math.round(p[0] - start[0]), dy = Math.round(p[1] - start[1]), pos = { ...now.pos }; for (const x of keys) if (!x.startsWith('n:')) pos[x] = [(pos[x]?.[0] ?? 0) + dx, (pos[x]?.[1] ?? 0) + dy]; for (const x in pos) if (Math.abs(pos[x][0]) < 6 && Math.abs(pos[x][1]) < 6) delete pos[x];
        commit({ ...now, pos, notes: now.notes.map(n => keys.has('n:' + n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n) }, 'Moved.');
      } });
  }
  function dragLine(ev, from) {
    const b = d.boxes.get(from), wire = P.node('path', { fill: 'none', stroke: 'var(--thread)', 'stroke-width': 2, 'stroke-dasharray': '5 4', 'pointer-events': 'none' }); svg.append(wire); const under = e => document.elementsFromPoint(e.clientX, e.clientY).map(n => n.closest?.('.dw-box')?.dataset.key).find(k => k && k !== from && !k.startsWith('n:'));
    follow(ev, { move: e => { const p = world(e), k = under(e); wire.setAttribute('d', `M${b.cx},${b.cy} L${p}`); light(k ? { box: k } : null); float(e, null, kind === 'action' ? k ? b.kind === 'flow' ? `Goes into ${called(d.boxes.get(k).item ?? b.item)}` : 'New input or output between them' : b.kind === 'flow' ? 'Pull onto the step that needs it' : 'New output' : k ? `To ${called(d.boxes.get(k).item)}` : 'Pull onto a box'); }, up: (e, ok, moved) => { wire.remove(); if (ok && inStage(e)) join(from, under(e)); else if (!moved) pick(from); } });
  }
  function dragSelect(ev) {
    const a = world(ev), box = P.node('rect', { class: 'dw-rubber', fill: 'var(--thread)', 'fill-opacity': .1, stroke: 'var(--thread)', 'pointer-events': 'none' }); svg.append(box); const before = ev.shiftKey ? [...picked] : [];
    const r = e => { const p = world(e); return { l: Math.min(a[0], p[0]), r: Math.max(a[0], p[0]), t: Math.min(a[1], p[1]), b: Math.max(a[1], p[1]) }; };
    follow(ev, { move: e => { const q = r(e); for (const [k, v] of [['x', q.l], ['y', q.t], ['width', q.r - q.l], ['height', q.b - q.t]]) box.setAttribute(k, v); }, up: (e, ok, moved) => { box.remove(); const lane = ev.target.closest?.('.dw-lane')?.dataset.key; if (!moved) return lane ? pick(lane, { focus: false }) : picked.size && !ev.shiftKey ? pick([]) : stage.focus({ preventScroll: true }); if (!ok) return; const q = r(e), hit = [...d.boxes.values()].filter(b => b.kind !== 'join' && !b.end && !['start', 'end'].includes(b.kind)).filter(b => { const s = L.sides(b); return s.l < q.r && s.r > q.l && s.t < q.b && s.b > q.t; }).map(b => b.key); picked = new Set([...before, ...hit]); paint(); panel(); say(`${picked.size} picked.`); } });
  }
  stage.addEventListener('pointerdown', ev => {
    if (ev.target.closest('.dw-name')) return; editing?.(); const from = ev.target.closest('.dw-handle'), b = ev.target.closest('.dw-box'), l = ev.target.closest('.dw-line'), a = ev.target.closest('.dw-answer');
    if (ev.button === 1 || (hand && !ev.button)) { ev.preventDefault(); const x = stage.scrollLeft + ev.clientX, y = stage.scrollTop + ev.clientY; return follow(ev, { slack: 0, move: e => { stage.scrollLeft = x - e.clientX; stage.scrollTop = y - e.clientY; } }); }
    if (ev.button) return; if (from) { ev.preventDefault(); return dragLine(ev, from.dataset.from); } if (b) { ev.preventDefault(); return dragBoxes(ev, b.dataset.key.startsWith('e:') ? 's:' + b.dataset.key.slice(2) : b.dataset.key); } if (a) return;
    if (l) { ev.preventDefault(); const x = d.lines.find(x => x.key === l.dataset.line); return pick(x.kind === 'carry' ? 'l:' + x.key : x.kind === 'order' ? x.key : 'k:' + x.key, { more: ev.shiftKey, focus: false }); }
    if (ev.pointerType === 'touch') return void (picked.size && pick([])); ev.preventDefault(); stage.focus({ preventScroll: true }); dragSelect(ev);
  });
  stage.addEventListener('dblclick', ev => { const b = ev.target.closest('.dw-box'), l = ev.target.closest('.dw-line'), a = ev.target.closest('.dw-answer'); if (b) return rename(b.dataset.key); if (a) return rename('q:' + a.dataset.path); const x = l && d.lines.find(x => x.key === l.dataset.line); if (x?.kind === 'carry') rename('l:' + x.key); else if (x?.kind === 'order') insert('SERIAL', { place: { path: x.path ?? null, index: x.index } }); });
  stage.addEventListener('click', ev => { const a = ev.target.closest('.dw-answer'); if (a) rename('q:' + a.dataset.path); });
  stage.addEventListener('wheel', ev => { if (!ev.ctrlKey && !ev.metaKey) return; ev.preventDefault(); const r = stage.getBoundingClientRect(); zoomBy(Math.exp(-ev.deltaY / 400), ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });

  /* ---------- the keyboard ---------- */
  function step(ev) {   // the nearest box in that direction
    const from = d.boxes.get([...picked].at(-1)) ?? d.boxes.get(order()[0]); if (!from) return; const [x, y] = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[ev.key]; let best = null;
    for (const k of order()) { const b = d.boxes.get(k); if (b === from) continue; const dx = b.cx - from.cx, dy = b.cy - from.cy, on = dx * x + dy * y, off = Math.abs(dx * y) + Math.abs(dy * x); if (on > 8 && (!best || on + off * 2.2 < best[0])) best = [on + off * 2.2, k]; } if (best) pick(best[1]); else if (!picked.size) pick(from.key);
  }
  const keys = ev => {
    if (!host.isConnected) return removeEventListener('keydown', keys); const typed = ev.target.closest?.('input, textarea, select, dialog'), cmd = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase(); if (typed) return;
    if (cmd && key === 'z') { ev.preventDefault(); return go(ev.shiftKey ? 1 : -1); } if (cmd && key === 'y') { ev.preventDefault(); return go(1); } if (cmd && key === 's') { ev.preventDefault(); return void (Draft.size() && app.save()); }
    if (!stage.contains(ev.target)) return; const one = picked.size === 1 ? [...picked][0] : null;
    if (cmd && key === 'a') { ev.preventDefault(); picked = new Set(order().filter(k => !['start', 'end'].includes(d.boxes.get(k).kind))); paint(); panel(); return say(`${picked.size} picked.`); }
    if (key === ' ' && ev.target === stage) { ev.preventDefault(); if (!hand) { hand = true; stage.classList.add('hand'); } return; } if (cmd) return;
    if (key.startsWith('arrow')) { ev.preventDefault(); if (ev.altKey) return kind === 'action' && one ? shift(['ArrowLeft', 'ArrowUp'].includes(ev.key) ? -1 : 1) : null; if (ev.shiftKey && picked.size) return nudge({ arrowright: [10, 0], arrowleft: [-10, 0], arrowdown: [0, 10], arrowup: [0, -10] }[key]); return step(ev); }
    if (ev.altKey) return; const tool = tools_.find(p => p[2] === key);
    if (tool) { ev.preventDefault(); return put(tool[0]); } if (key === 'delete' || key === 'backspace') { ev.preventDefault(); return remove(); } if ((key === 'enter' || key === 'f2') && one) { ev.preventDefault(); return rename(one); }
    if (key === 'enter' && ev.target.dataset?.key) { ev.preventDefault(); return pick(ev.target.dataset.key); } if (key === 'escape' && picked.size) { ev.preventDefault(); stage.focus({ preventScroll: true }); return pick([]); } if (key === '+' || key === '=') return zoomBy(1.2); if (key === '-') return zoomBy(1 / 1.2); if (key === '0') return fit();
  };
  addEventListener('keydown', keys); stage.addEventListener('keyup', ev => { if (ev.key === ' ') { hand = false; stage.classList.remove('hand'); } }); stage.addEventListener('blur', () => { hand = false; stage.classList.remove('hand'); });
  stage.addEventListener('focusin', ev => { const k = ev.target.dataset?.key; if (k && !picked.has(k) && ev.target.matches(':focus-visible') && !document.body.classList.contains('dw-busy')) pick(k); });
  function nudge([x, y]) { const pos = { ...now.pos }; for (const k of picked) if (d.boxes.has(k) && !k.startsWith('n:')) pos[k] = [(pos[k]?.[0] ?? 0) + x, (pos[k]?.[1] ?? 0) + y]; commit({ ...now, pos, notes: now.notes.map(n => picked.has('n:' + n.id) ? { ...n, x: n.x + x, y: n.y + y } : n) }, null, { same: 'nudge' + [...picked].join(), still: true }); }

  /* ---------- the list of shapes ---------- */
  const inProject = cls => () => { const on = new Set([...d.boxes.values()].map(b => b.item).filter(i => i != null).concat(now.root)); return Object.values(now.items).filter(i => i.cls === cls && !on.has(i.id) && i.name.trim()).sort(window.Kit.byNumber); };
  function shapes() {
    const known = { action: ['Action', 'SERIAL', 'A step that is already in the project'], parts: ['Asset', 'outside', 'A part that is already in the project'], usecase: ['Asset', 'who', 'Somebody who is already in the project'] }[kind];
    palette.replaceChildren(...tools_.map(([id, words, key, help]) => { const b = el('button', { type: 'button', attrs: { 'data-add': id, 'data-tip': `${help} (${key.toUpperCase()})` } }, mini(id, seen.look === 'sysml'), el('span', { textContent: words })); b.addEventListener('pointerdown', ev => dragNew(ev, id, words)); b.addEventListener('click', ev => { if (ev.detail === 0) put(id); }); return b; }));
    add.querySelector('.dw-known')?.remove(); add.append(el('div', { className: 'dw-known' }, picker({ label: known[2], hint: 'Or pick one from the project', items: inProject(known[0]), onPick: i => insert(kind === 'action' ? 'SERIAL' : today ? 'there' : frame && !g.isOutside(i) && !M.net(now).nodes.some(n => n.inner) ? 'part' : known[1], here(), i.id) })));
  }

  /* ---------- the panel beside the drawing ---------- */
  const part = (name, ...kids) => el('section', {}, el('h2', { textContent: name }), ...kids.flat().filter(Boolean)), label = (name, input, help) => { input.id ||= 'dw' + Math.random().toString(36).slice(2, 8); return el('div', { className: 'field' }, el('label', { htmlFor: input.id, textContent: name }), input, help ? el('p', { className: 'small quiet', textContent: help }) : null); };
  const typed = (id, k, { tall = false, empty = '' } = {}) => { const i = el(tall ? 'textarea' : 'input', { value: e(id)[k], dir: 'auto', placeholder: empty, ...(tall ? { rows: 2 } : { type: 'text' }) }); i.oninput = () => { commit(M.withItem(now, id, { [k]: i.value.replace(/\s*\n\s*/g, ' ') }), null, { same: `${k}:${id}`, still: true }); twin(id); }; return i; };
  /* A list of linked items, each with a way to take the link off, and a field to add one. */
  function links(name, ids, { off, items, onPick, onNew, newWords, extra, none, hint = 'Type a name to add one' }) {
    return el('div', { className: 'dw-links' }, el('p', { className: 'flabel', textContent: name }), ids.length ? el('ul', {}, ...ids.map(i => el('li', {}, el('span', { dir: 'auto', textContent: V.nameOf(e(i)) }), off ? iconBtn('unlink', `Take away ${called(i)}`, () => off(i), { tip: 'Take this link away' }) : null, extra?.(i)))) : none ? el('p', { className: 'small quiet', textContent: none }) : null, items ? picker({ label: `Add to: ${name}`, hint, items, onPick: i => onPick(i.id) }) : null, onNew ? wordBtn('plus', newWords, onNew, { className: 'dw-new' }) : null);
  }
  const all = (cls, but = []) => () => Object.values(now.items).filter(i => i.cls === cls && i.name.trim() && !but.includes(i.id)).sort(window.Kit.byNumber);
  /* A new item with the name of one the project has already is most likely the same thing. */
  function same(id) { const me = e(id); if (!me || !M.isNew(id) || !me.name.trim()) return null; return Object.values(now.items).find(i => i.id !== id && i.cls === me.cls && !M.isNew(i.id) && i.name.trim().toLowerCase() === me.name.trim().toLowerCase()) ?? null; }
  function twin(id) { const old = same(id), spot = side.querySelector('.dw-twin'); if (spot) spot.replaceChildren(...(old ? [el('p', { className: 'small warn', textContent: `The project already has "${V.nameOf(old)}".` }), plainBtn('Use that one', () => { const k = [...picked][0]; commit(M.swap(now, id, old.id), 'Now the same item.', { pick: k?.slice(2) === String(id) ? k.slice(0, 2) + old.id : k }); })] : [])); }
  const doneBy = id => links('Done by', M.right(now, 'doneBy', id), { none: 'Nobody yet', off: p => commit(M.unlink(now, M.key('doneBy', id, p))), items: all('Asset', [...M.right(now, 'doneBy', id), now.root]), onPick: p => commit(M.link(now, 'doneBy', id, p)) });
  const meets = id => links('Meets the requirement', M.right(now, 'meets', id), { off: r => commit(M.unlink(now, M.key('meets', id, r))), items: all('Requirement', M.right(now, 'meets', id)), onPick: r => commit(M.link(now, 'meets', id, r)) });
  const gives = id => links('Gives', M.left(now, 'out', id), { off: i => commit(M.unlink(now, M.key('out', i, id))), items: all('Input/Output', M.left(now, 'out', id)), onPick: i => commit(M.link(now, 'out', i, id)), newWords: 'New output', onNew: () => insert('flow', { side: 'out', item: id }) });
  const needs = id => links('Needs', M.left(now, 'into', id), { off: i => commit(M.unlink(now, M.key('into', i, id))), items: all('Input/Output', M.left(now, 'into', id)), onPick: i => commit(M.link(now, 'into', i, id)), newWords: 'New input', onNew: () => insert('flow', { side: 'into', item: id }), extra: i => waits(i, id) });
  const waits = (io, id) => { const k = M.key('into', io, id), t = el('input', { type: 'checkbox', checked: now.links[k]?.waits !== false, onchange: () => commit(M.setLink(now, k, t.checked ? {} : { waits: false }), null, { still: true }) }); return el('label', { className: 'dw-tick small' }, t, 'The step waits for it'); };
  const offB = (words = 'Take off this diagram') => wordBtn('close', words, remove, { className: 'dw-off' });
  /* Everything that can be dragged can also be done with single presses. */
  const place = () => part('Place', el('div', { className: 'dw-place' }, ...[['Left', -20, 0], ['Up', 0, -20], ['Down', 0, 20], ['Right', 20, 0]].map(([w, x, y]) => iconBtn('next', `Move ${w.toLowerCase()}`, () => nudge([x, y]), { className: 'to-' + w.toLowerCase() }))));
  const stays = el('p', { className: 'small quiet', textContent: 'The item stays in the project.' });
  function panel() {
    const keys = [...picked], k = keys[0], id = k && M.idOf(k.slice(2)); let kids;
    if (!keys.length) kids = nothing(); else if (keys.length > 1) kids = several(keys);
    else if (k.startsWith('s:')) kids = onStep(k.slice(2)); else if (k.startsWith('i:')) kids = onFlow(id); else if (k.startsWith('p:')) kids = onLane(k.slice(2)); else if (k.startsWith('o:')) kids = onOrder(); else if (k.startsWith('l:')) kids = onLine(k.slice(2)); else if (k.startsWith('k:')) kids = onLink(k.slice(2)); else if (k.startsWith('n:')) kids = onNote(k.slice(2)); else kids = onPart(id, k[0] === 'u');
    side.replaceChildren(...kids.flat().filter(Boolean)); if (id != null && now.items[id]) twin(id); else if (k?.startsWith('s:')) { const x = M.nodeOf(now, k.slice(2)); if (x?.n.item != null) twin(x.n.item); }
  }
  function nothing() {
    const list = M.todo(now), press = [...tools_.map(([, w, key]) => [key.toUpperCase(), w]), ['Enter', 'Change the name'], ['Arrows', 'Go to the next box'], ...(kind === 'action' ? [['Alt + arrows', 'Move a step earlier or later']] : []), ['Shift + arrows', 'Move the box a little'], ['Delete', 'Take off this diagram'], ['Ctrl + A', 'Pick everything'], ['Space', 'Hold it and drag to move the page']];
    return [part('Still to do', list.length ? el('ul', { className: 'dw-todo' }, ...list.slice(0, 12).map(t => el('li', { className: 'line' }, icon('alert', t.stop ? 'bad' : 'warn'), t.at ? el('button', { type: 'button', className: 'ref', textContent: t.words, onclick: () => pick(t.at) }) : el('span', { textContent: t.words })))) : (kind === 'action' ? !now.flow.seq.length : ![...d.boxes.values()].some(b => b.kind !== 'note')) ? el('p', { className: 'quiet', textContent: 'Nothing is drawn yet.' }) : el('p', { className: 'line good' }, icon('done'), el('span', { textContent: 'Every box has a name and its links.' })), list.length > 12 ? el('p', { className: 'small quiet', textContent: `And ${list.length - 12} more.` }) : null),
      part('How to draw', el('p', { className: 'small', textContent: { action: "Drag a shape onto a line. Pull a step's blue dot to another step to make an input or output. Drag a step to another line to change the order.", parts: 'Drag a shape onto the page. Pull the blue dot of one box to another box to say what passes between them.', usecase: 'Drag a shape onto the page. Pull the blue dot of a person to what they do.' }[kind] })), el('details', {}, el('summary', { textContent: 'Keys' }), el('dl', { className: 'dw-keys' }, ...press.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])))];
  }
  function several(keys) {
    const s = keys.filter(k => k.startsWith('s:')), acts = s.map(k => M.nodeOf(now, k.slice(2))?.n.item).filter(i => i != null);
    return [part(`${keys.length} picked`, s.length > 1 ? wordBtn('list', 'Do at the same time', together) : null, acts.length ? links('Done by', [], { items: all('Asset', [now.root]), hint: 'Pick who does them all', onPick: p => commit(acts.reduce((t, a) => M.link(t, 'doneBy', a, p), now), 'They now do all the picked steps.') }) : null, offB(), stays)];
  }
  function onStep(sid) {
    const x = M.nodeOf(now, sid); if (!x) return [part(sid === now.flow.start ? 'Start' : 'End', el('p', { className: 'small', textContent: 'Every action diagram has one start and one end.' }))]; const { n } = x, id = n.item; if (n.raw) return [part('From Innoslate', el('p', { className: 'small', textContent: "This page doesn't know this shape. It stays just as it is." }))];
    const kindName = { SERIAL: 'Step', OR: 'Choice', LOOP: 'Repeat', PARALLEL: 'Same time', SYNC: 'Sync' }[n.type], order2 = el('div', { className: 'dw-row' }, wordBtn('back', 'Earlier', () => shift(-1), { disabled: x.i === 0 }), wordBtn('next', 'Later', () => shift(1), { disabled: x.i === x.seq.length - 1 }));
    const paths = n.paths ? part(n.type === 'PARALLEL' || n.type === 'SYNC' ? 'Paths' : n.type === 'LOOP' ? 'Paths' : 'Answers', el('ul', { className: 'dw-paths' }, ...n.paths.map((p, i) => { const names = id != null && e(id).names, own = names && names.find(q => q.id === p.id), what = names && n.type !== 'SYNC' ? el('input', { type: 'text', value: own?.name ?? '', placeholder: 'Answer', attrs: { 'aria-label': `Answer ${i + 1}` }, oninput: ev => commit(M.flow.namePath(now, p.id, ev.target.value), null, { same: 'path' + p.id, still: true }) }) : laneOf(p);
      return el('li', {}, what, n.paths.length > (n.type === 'LOOP' ? 2 : 1) ? iconBtn('close', `Take path ${i + 1} away`, () => commit(M.flow.removePath(now, p.id), 'Path taken away. Its steps stay.', { pick: 's:' + sid }), { tip: 'Take this path away. Its steps stay' }) : null); })), n.type === 'LOOP' ? el('p', { className: 'small quiet', textContent: 'The first path goes back to the question. The second one goes on.' }) : wordBtn('plus', 'Add a path', () => commit(M.flow.addPath(now, sid)[0], 'Path added.'))) : null;
    /* Every line it can stand on, for people who do not drag. */
    const within = new Set([n, ...(n.paths ?? []).flatMap(p => [...M.walk(p.seq)].map(y => y.n))].flatMap(m => (m.paths ?? []).map(p => p.id))), all = [['', 'Main line'], ...M.steps(now).flatMap(({ n: m }) => (m.paths ?? []).filter(p => !within.has(p.id)).map((p, i) => [p.id, m.item != null && m.type !== 'SYNC' ? `${e(m.item).names.find(q => q.id === p.id)?.name || `Answer ${i + 1}`}: ${e(m.item).name || e(m.item).number}` : `At the same time: ${p.lane != null ? e(p.lane).name : `path ${i + 1}`}`]))];
    const other = all.length > 1 ? label('Line', window.Kit.select(all, x.path?.id ?? '', { onchange: ev => { const path = ev.target.value || null; commit(M.flow.move(now, [n.sid], { path, index: seqOf(path).length }), 'Moved to the end of that line.', { pick: 's:' + n.sid }); show('s:' + n.sid); } })) : null;
    if (id == null) return [part(kindName, el('p', { className: 'small', textContent: "These paths all happen at the same time. The shape itself isn't an item, it only sets the order of the steps." })), paths, part('Order', order2, other), el('section', {}, offB('Take the block away'), el('p', { className: 'small quiet', textContent: 'Its steps stay, one after the other.' }))];
    return [part(kindName, label(n.type === 'SERIAL' ? 'What happens?' : n.type === 'OR' ? 'What is the question?' : 'What repeats?', typed(id, 'name', { tall: true, empty: n.type === 'SERIAL' ? 'Start with a verb: Send the alert' : n.type === 'OR' ? 'Did the machine stop?' : 'Try again until it works' })), el('div', { className: 'dw-twin' }), label('Number', typed(id, 'number'))), paths, el('section', { className: 'dw-all' }, doneBy(id), needs(id), gives(id), meets(id)), part('Order', order2, other), place(), el('section', {}, offB(), stays)];
  }
  const laneOf = p => { const list = Object.values(now.items).filter(i => i.cls === 'Asset' && i.id !== now.root && i.name.trim()).sort(window.Kit.byNumber), s = select([['', 'Nobody picked'], ...list.map(i => [String(i.id), V.nameOf(i)])], String(p.lane ?? '')); s.setAttribute('aria-label', 'Who does this path'); s.onchange = () => commit(M.flow.setLane(now, p.id, s.value ? M.idOf(s.value) : null), 'They now do every step on this path.'); return s; };
  function onLane(path) { const { p, n } = M.pathOf(now, path); return [part('Path', label('Who does it?', laneOf(p), 'Every step on this path gets a link to them.'), wordBtn('next', 'Pick the whole block', () => pick('s:' + n.sid)))]; }
  function onFlow(id) {
    const ends = (rel, name, none) => links(name, M.right(now, rel, id), { none, off: a => commit(M.unlink(now, M.key(rel, id, a))), items: () => M.actionsIn(now).map(e).filter(a => a.name.trim() && !M.right(now, rel, id).includes(a.id)), onPick: a => commit(M.link(now, rel, id, a)), extra: rel === 'into' ? a => waits(id, a) : null });
    return [part('Input or output', label('What passes?', typed(id, 'name', { tall: true, empty: 'A thing, not an action: Alert message' })), el('div', { className: 'dw-twin' })), el('section', { className: 'dw-all' }, ends('out', 'Comes out of', 'No step yet'), ends('into', 'Goes into', 'No step yet')), place(), el('section', {}, offB(), stays)];
  }
  function onOrder() { const l = d.lines.find(l => l.key === [...picked][0]), { from, to } = around({ path: l.path ?? null, index: l.index }); return [part('Order of the steps', el('p', { className: 'small', textContent: `Between ${from != null ? called(from) : 'the start of this line'} and ${to != null ? called(to) : 'its end'}. What you add now lands here.` }), el('div', { className: 'dw-row' }, ...PALETTE.action.slice(0, 5).map(([id, w]) => wordBtn('plus', w, () => put(id)))))]; }
  function onLink(key) { const l = d.lines.find(l => l.key === key), q = M.parts(l.link); return [part('Link', el('p', { textContent: `${called(q.a)} ${M.RELS[q.rel][1]} ${called(q.b)}.`, dir: 'auto' }), q.rel === 'into' ? waits(q.a, q.b) : null, wordBtn('unlink', 'Take this link away', remove, { className: 'dw-off' }), el('p', { className: 'small quiet', textContent: 'Both items stay in the project.' }))]; }
  function onNote(id) { const n = now.notes.find(n => n.id === id), t = el('textarea', { value: n.text, rows: 4, dir: 'auto', oninput: () => commit({ ...now, notes: now.notes.map(x => x.id === id ? { ...x, text: t.value } : x) }, null, { same: 'note' + id, still: true }) }); return [part('Note', label('Your words', t, "A note is only on this drawing. It isn't an item, and you won't see it in Innoslate.")), place(), el('section', {}, offB('Take the note away'))]; }
  function onLine(key) {
    const l = [...M.net(now).lines].find(l => l.key === key), wire = l.wire; if (l.b == null) return [part('Connection', label('Name', typed(wire, 'name')), el('p', { className: 'small warn', textContent: "It has only one end, so it can't be drawn." }), offB(), stays)];
    const act = (end, who, cur) => { const other = Object.values(now.items).filter(i => i.cls === 'Action' && i.name.trim() && M.right(now, 'doneBy', i.id).includes(who)).sort(window.Kit.byNumber), i = el('input', { type: 'text', value: cur != null ? e(cur).name : '', placeholder: end === 'out' ? 'Send the alert' : 'Read the alert', dir: 'auto', attrs: { list: `dw-${end}` } }), list = el('datalist', { id: `dw-${end}` }, ...other.map(o => el('option', { value: o.name })));
      i.onchange = () => { const name = i.value.trim(), known = other.find(o => o.name.toLowerCase() === name.toLowerCase()), line = M.net(now).lines.find(x => x.key === key); if ((cur != null ? e(cur).name : '') !== name) commit(M.partsOps.act(now, line, end, known?.id ?? null, name)); }; return [label(`What does ${called(who)} do?`, i, end === 'out' ? 'The function that sends this' : 'The function that receives this'), list]; };
    return [part('Line', l.io != null ? [label('What passes?', typed(l.io, 'name', { tall: true, empty: 'A thing, not an action: Alert message' })), el('div', { className: 'dw-twin' })] : el('p', { className: 'small warn', textContent: 'This connection carries nothing yet.' }), el('p', { className: 'line' }, el('span', { textContent: `From ${called(l.a)} to ${called(l.b)}` }), l.io != null ? iconBtn('swap', 'Turn the line around', () => commit(M.partsOps.turn(now, l), 'Turned around.')) : null)),
      l.io != null ? el('section', {}, ...act('out', l.a, l.sends), ...act('into', l.b, l.gets)) : null, el('section', {}, label('Carried by', typed(wire, 'name'), 'The connection: a cable, a network, a person who carries it'), l.io == null ? wordBtn('plus', 'Say what passes', () => { const [t, line] = M.partsOps.connect(now, l.a, l.b); commit(t, null, { pick: 'l:' + line }); rename('l:' + line); }) : wordBtn('plus', 'Add another line', () => { const [t, line] = M.partsOps.connect(now, l.b, l.a); commit(t, null, { pick: 'l:' + line }); rename('l:' + line); })), el('section', {}, offB(), stays)];
  }
  function onPart(id, oval) {
    const b = d.boxes.get((oval ? 'u:' : 'a:') + id), to = kind === 'parts' ? links('Connect to', [], { items: () => [...d.boxes.values()].filter(x => x.item != null && x.item !== id && (inner(id) || inner(x.item))).map(x => e(x.item)), hint: 'Pick a box on this diagram', onPick: o => join('a:' + id, 'a:' + o) }) : links(oval ? 'Who does it' : 'What they do', oval ? M.right(now, 'doneBy', id) : M.cases(now).lines.filter(l => l.a === id).map(l => l.b), { off: o => commit(M.unlink(now, oval ? M.key('doneBy', id, o) : M.key('doneBy', o, id))), items: () => [...d.boxes.values()].filter(x => (x.kind === 'oval') !== oval && x.item != null).map(x => e(x.item)), hint: 'Pick from this diagram', onPick: o => commit(oval ? M.link(now, 'doneBy', id, o) : M.link(now, 'doneBy', o, id)) });
    return [part({ part: today ? 'Person or thing' : frame ? 'The system' : 'Part', outside: 'Outside the system', oval: 'Use case', actor: 'Who' }[b.kind], label('Name', typed(id, 'name', { tall: true, empty: { part: 'Vibration sensor', outside: 'Night supervisor', oval: 'See which machine stopped', actor: 'Night supervisor' }[b.kind] })), el('div', { className: 'dw-twin' }), label('Number', typed(id, 'number'))), el('section', { className: 'dw-all' }, to, oval ? meets(id) : null), place(), el('section', {}, offB(), stays)];
  }

  /* ---------- files ---------- */
  const name = () => (top.number + ' ' + title).replace(/[^\p{L}\p{N}. -]+/gu, ' ').trim().slice(0, 80) || 'Diagram';
  async function copy(id) {
    if (id === 'drawio') return void window.Kit.download(`${name()}.drawio`, new Blob([window.DrawFiles.toDrawio(now, title)]), 'application/xml');
    const plain = P.paint(now, d, { look: seen.look, live: false, name: title }), text = P.lightCopy(plain, d.view.w, d.view.h); if (id === 'svg') return void window.Kit.download(`${name()}.svg`, new Blob([text]), 'image/svg+xml');
    const pic = await P.png(text, d.view.w, d.view.h); if (id === 'png') return void window.Kit.download(`${name()}.png`, pic, 'image/png');
    return window.Office.save(id, window.DrawFiles.report(now, { title, what, src: await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(pic); }) }));
  }
  async function bring(text, from) {
    let r; try { r = await window.DrawFiles.fromDrawio(text, now); } catch (x) { return tell('alert', `Couldn't open ${from}. ${x.told ? x.message : "It doesn't look like a draw.io file."}`); }
    commit(r.state, 'File opened.'); fit(); tell('info', `${from} is on the drawing now. ${r.words} Check it, then press "Preview and save".`);
  }

  shapes(); refresh(true); if (seen.zoom) setZoom(seen.zoom); else { fit(); if (zoom < LEAST) { setZoom(LEAST); stage.scrollLeft = 0; } }
  /* For the next page: a name that is still being typed is kept, and the keys are free again. */
  return () => { editing?.(); held = { home, picked }; removeEventListener('keydown', keys); ghost.remove(); };
}
const WHAT = { action: 'action', parts: 'parts', usecase: 'usecase' };

/* ---------- starting a drawing, from the Diagrams page ---------- */
const typeOf = (app, item, type) => app.ctx.S.family(item.classId).includes(app.ctx.S.classId('Asset')) ? 'parts' : type === 'SYSML_USE_CASE' ? 'usecase' : 'action';
const CONTEXT = ['Context Diagram for As-is Architecture', 'Context Diagram for To-be Architecture'];   // the two the course asks for, with its own names
const drawnYet = (g, e) => !!(e.drawing || Object.keys(e.diagrams ?? {}).length || g.children(e).length);
/* What can be drawn, by the same rule as the pages: each kind opens when the project has what it starts from. list: what it can be a drawing of. says, from: what is missing, and where to get it. */
function kinds(app) {
  const { g, S, items } = app.ctx, F = window.Flow, all = F.all() || window.View.get() === 'instructor', ready = (...ids) => all || ids.some(id => app.has[id]) || F.ready(app.has, ids[0]), told = ready('scenarios', 'functions'), is = (e, cls) => S.className(e.classId) === cls;
  const acts = items.filter(e => is(e, 'Action')).sort(window.Kit.byNumber), assets = items.filter(e => is(e, 'Asset')).sort(window.Kit.byNumber), frames = assets.filter(g.isFrame), scenes = g.lists.scenarios.filter(e => !g.isTop(e)), own = assets.filter(a => !g.isFrame(a) && !g.isOutside(a));
  return [
    { id: 'steps', name: 'Action diagram', what: 'What happens in a scenario, step by step, and what passes from one step to the next.', type: 'action', of: 'Scenario or function', fresh: 'New scenario', list: [...scenes, ...acts.filter(a => !scenes.includes(a))], open: told, says: 'a user need', from: 'needs' },
    { id: 'context', name: 'Context diagram', what: 'The system, the people and things around it, and what passes between them.', type: 'parts', of: 'Diagram', fresh: 'New context diagram', list: frames, open: ready('diagrams'), says: 'a user need', from: 'needs' },
    { id: 'inside', name: 'Inside a part', what: 'The parts inside the system or a subsystem, and what passes between them.', type: 'parts', of: 'Part', list: own, open: ready('parts') && own.length > 0, says: ready('parts') ? 'a part' : 'a function', from: ready('parts') ? 'parts' : 'functions' },
    { id: 'usecase', name: 'Use case diagram', what: 'What each person wants to do with the system.', type: 'usecase', of: 'Function that holds the use cases', list: [...acts.filter(g.isTop), ...acts.filter(a => !g.isTop(a))], open: told && acts.length > 0, says: told ? 'a scenario' : 'a user need', from: told ? 'scenarios' : 'needs' },
  ];
}
const waits = k => `Opens when you have ${k.says}.`, goTo = (app, k) => plainBtn(`Go to ${window.Chain.KINDS[k.from].title.toLowerCase()}`, () => app.go(k.from));
function start(app, first) {
  const { g, S } = app.ctx, all = kinds(app), named = e => [e.id, window.Kit.title(e)];
  const d = dialog('dg-ask', 'New diagram'), err = el('p', { className: 'bad', attrs: { role: 'alert' } }), rest = el('div', { className: 'dw-start' }), help = el('p', { className: 'quiet' }); let of, name;
  const pickKind = select(all.map(k => [k.id, k.name]), first ?? (all.find(k => k.open) ?? all[0]).id, { onchange: () => fill() }), now = () => all.find(k => k.id === pickKind.value);
  function fill() {
    const k = now(); help.textContent = k.what; err.textContent = ''; go.disabled = !k.open;
    if (!k.open) { const to = goTo(app, k); to.addEventListener('click', () => d.close()); return rest.replaceChildren(el('p', { textContent: waits(k) }), to); }
    const spare = k.list.find(e => !drawnYet(g, e)), list = [...(k.fresh ? [['new', k.fresh]] : []), ...k.list.map(named)];   // a frame from the template project comes before a new one
    of = select(list, k.id === 'context' && spare ? spare.id : list[0][0], { onchange: () => again() }); name = el('input', { type: 'text', dir: 'auto', value: k.id === 'context' ? CONTEXT[Math.min(k.list.length, 1)] : '', placeholder: k.id === 'steps' ? 'A machine stops at night' : '' });
    const nameBox = window.Kit.field('Name', name), again = () => { nameBox.hidden = of.value !== 'new'; };
    rest.replaceChildren(window.Kit.field(k.of, of), nameBox); again();
  }
  const go = el('button', { type: 'button', className: 'main', textContent: 'Start drawing', onclick: () => {
    const { id, type: kind } = now(); let item = M.idOf(of.value);
    if (of.value === 'new') {
      const words = name.value.trim(); if (!words) { err.textContent = 'Give it a name first.'; return name.focus(); }
      if (id === 'steps') { const root = g.ownStyle('scenarios') ? null : g.rootOf('scenarios'), cls = S.classId('Action'), up = S.relation('decomposes'); Draft.batch(() => { item = Draft.add({ classId: cls, number: root ? g.inside(root) : app.numberIn('scenarios'), name: words, labelIds: (window.Chain.KINDS.scenarios.newLabels ?? []).map(l => S.label(l, cls)).filter(l => l != null) }); if (root) Draft.link(item, up.id, root.id, up.back, true); }); }
      else item = Draft.add({ classId: S.classId('Asset'), number: `OCD.${g.count('OCD')}`, name: words });
      app.wrote();
    }
    d.close(); app.go('draw', { item, type: kind });
  } });
  d.append(el('h2', { textContent: 'New diagram' }), window.Kit.field('What to draw', pickKind), help, rest, err, el('div', { className: 'acts' }, go, el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() }))); fill(); d.showModal();
}
/* The drawing the course asks for next, for Home: the context diagrams first, then the steps of each scenario. */
function wanted(app) {
  const { g } = app.ctx, all = kinds(app), out = {}, [steps, context] = all, near = [...context.list, ...g.lists.parts.filter(e => /\bcontext\b/i.test(e.name))], begun = near.filter(e => drawnYet(g, e)), empty = context.list.find(e => !drawnYet(g, e));
  if (context.open && (!begun.length || (begun.length === 1 && g.isFrame(begun[0])))) { const later = begun.length === 1;
    out.context = { title: later ? 'Draw the context diagram with your system in it' : 'Draw the context diagram as things are today', note: later ? 'The same people and things, with your system added, and what passes between them.' : 'The people and things around the problem, and what passes between them, before your system exists.', button: 'Draw diagram', go: () => empty ? app.go('draw', { item: empty.id, type: 'parts' }) : start(app, 'context') }; }
  const scene = steps.open && g.lists.scenarios.find(e => !g.isTop(e) && !e.drawing && !g.children(e).length && !Object.keys(e.diagrams ?? {}).length && !g.parents(e).some(p => g.lists.scenarios.includes(p) && !g.isTop(p)));
  if (scene) out.steps = { title: `Draw the steps of ${window.Kit.title(scene)}`, note: 'Who does what, in which order, and what can go another way.', button: 'Draw steps', go: () => app.go('draw', { item: scene.id, type: 'action' }) };
  return out;
}
window.Drawing = { start, kinds, waits, goTo, wanted, edit: (app, item, type) => app.go('draw', { item: item.id, type: typeOf(app, item, type) }) };
window.Views = Object.assign(window.Views ?? {}, {
  draw(host, app, { item, type } = {}) {
    const there = i => app.ctx.items.find(e => e.id === i), id = there(item) ? item : Number(Draft.real(item)), e = there(id), kind = WHAT[type] ?? 'action'; window.Kit.on('diagrams');
    if (e && id !== item && String(id) !== String(item)) { const q = new URLSearchParams(location.search); q.set('item', id); history.replaceState({ view: 'draw', params: { item: id, type } }, '', `?${q}${location.hash}`); }   // saved just now: a reload finds it by its real id
    if (e) return draw(host, app, { item: id, type: kind });
    host.append(pageHead('Diagrams', "This diagram isn't in the project any more.", wordBtn('back', 'All diagrams', () => app.go('diagrams'))));
  },
});
})();
