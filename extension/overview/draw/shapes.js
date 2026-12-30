// Draws a laid-out drawing as SVG, in LML shapes or in SysML shapes. The items are the same, only the shapes differ.
// LML: specification 2.0, section 4. A choice or a repeat is a box with half a diamond on its side, an input or output is a parallelogram on a dashed line, and one that nobody waits for has another colour.
// SysML: specification 1.7, activity diagram, internal block diagram and annex A. A frame with the kind and the name, dashed lines for the order, whole lines for what passes, and a black arrow on a connector.
window.DrawShapes = (() => {
const M = window.DrawModel, { sides } = window.DrawLayout;
const SVG = 'http://www.w3.org/2000/svg';
const node = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(SVG, tag); for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); n.append(...kids.flat().filter(Boolean)); return n; };

/* ---------- words ---------- */
const STYLES = { num: [13, 600, '--quiet'], name: [14, 400, '--ink'], strong: [14, 600, '--ink'], flow: [13, 400, '--ink'], small: [12.5, 400, '--quiet'], ask: [14, 400, '--warn'], lane: [13, 600, '--ink'], cap: [11.5, 600, '--sheet'], side: [11.5, 600, '--ink'] };
const pen = document.createElement('canvas').getContext('2d'), sizes = new Map(); let family = '';
document.fonts?.addEventListener?.('loadingdone', () => sizes.clear());
function measure(text, kind) {
  const k = kind + text; let m = sizes.get(k); if (m) return m;
  family ||= getComputedStyle(document.body).fontFamily; const [size, weight] = STYLES[kind]; pen.font = `${weight} ${size}px ${family}`;
  const t = pen.measureText(text), up = Math.max(size, Math.ceil(t.actualBoundingBoxAscent)), down = Math.max(4, Math.ceil(t.actualBoundingBoxDescent) + 1); if (sizes.size > 5000) sizes.clear();
  sizes.set(k, m = { width: t.width, up, high: up + down }); return m;
}
const widthOf = (text, kind) => measure(text, kind).width;
/* The text on at most so many lines. What does not fit ends in three dots, and the whole text is in the label of the box and in the panel. */
function wrap(text, kind, width, most = 99) {
  const out = []; let line = '';
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    if (line && widthOf(`${line} ${word}`, kind) <= width) { line += ' ' + word; continue; }
    if (line) out.push(line); line = '';
    while (widthOf(word, kind) > width) { const all = [...word]; let n = all.length - 1; while (n > 1 && widthOf(all.slice(0, n).join(''), kind) > width) n--; if (n < 1) break; out.push(all.slice(0, n).join('')); word = all.slice(n).join(''); }
    line = word;
  }
  if (line) out.push(line);
  if (out.length > most) { let last = out.slice(most - 1).join(' '); while (last && widthOf(last + '…', kind) > width) last = [...last].slice(0, -1).join('').trimEnd(); out.length = most - 1; out.push(last + '…'); }
  return out.map(text => ({ text, kind }));
}
const tall = lines => lines.reduce((n, l) => n + measure(l.text, l.kind).high, 0), wide = lines => Math.max(0, ...lines.map(l => widthOf(l.text, l.kind)));
/* x is the middle of the lines, or their left side. */
function words(lines, x, y, anchor = 'middle') {
  let top = y; return lines.map(l => { const [size, weight, colour] = STYLES[l.kind], { up, high } = measure(l.text, l.kind), t = node('text', { x: anchor === 'middle' && isRtl(l.text) ? x : x, y: top + up, 'text-anchor': anchor, 'font-size': size, 'font-weight': weight, fill: `var(${colour})`, direction: isRtl(l.text) ? 'rtl' : null }); t.textContent = l.text; top += high; return t; });
}
const isRtl = t => /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(t);

/* ---------- lines ---------- */
function path(pts, round = 7) {
  let s = `M${pts[0]}`;
  for (let i = 1; i < pts.length - 1; i++) { const [p, q, r] = [pts[i - 1], pts[i], pts[i + 1]], cut = (a, b) => { const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = Math.min(round, n / 2) / n; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }; s += ` L${cut(q, p)} Q${q} ${cut(q, r)}`; }
  return `${s} L${pts.at(-1)}`;
}
const head = (pts, colour, open) => { const b = pts.at(-1), a = [...pts].reverse().find(p => Math.hypot(p[0] - b[0], p[1] - b[1]) > 1) ?? pts[0], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[0] - a[0]) / n, y = (b[1] - a[1]) / n, p = k => [b[0] - x * 9 - k * y * 4.8, b[1] - y * 9 + k * x * 4.8].map(v => Math.round(v * 10) / 10);
  return node('path', open ? { d: `M${p(1)} L${b} L${p(-1)}`, fill: 'none', stroke: colour, 'stroke-width': 1.5 } : { d: `M${b} L${p(1)} L${p(-1)}Z`, fill: colour }); };

/* The black arrow in the middle of a connector. */
function onLine(pts, at, colour) { let best = null; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = Math.hypot(m[0] - at.x, m[1] - at.y); if (!best || n < best.n) best = { n, a, m, l: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, b }; } const x = (best.b[0] - best.a[0]) / best.l, y = (best.b[1] - best.a[1]) / best.l; return head([[best.m[0] - x * 9, best.m[1] - y * 9], [best.m[0] + x * 5, best.m[1] + y * 5]], colour); }

/* ---------- what a box says ---------- */
const DO = { step: 'Name this step', or: 'Write the question', loop: 'Say what repeats', flow: 'Name what passes', part: 'Name this part', outside: 'Name who or what', oval: 'Name this use', actor: 'Who is it?' };
const lineWords = (s, l) => { const e = l.io != null ? s.items[l.io] : null; return e ? (e.name.trim() ? wrap(e.name, 'flow', 168, 2) : [{ text: 'Name what passes', kind: 'ask' }]) : [{ text: 'Carries nothing yet', kind: 'ask' }]; };
const measureLine = s => l => { const w = lineWords(s, l); return { w: wide(w) + 8, h: tall(w) + 2 }; };
/* Said by a screen reader, and shown when the pointer rests on a box. */
function sayBox(s, b) {
  const e = b.item != null ? s.items[b.item] : null, name = e ? [e.number, e.name || 'no name yet'].filter(Boolean).join(' ') : '', who = e && M.right(s, 'doneBy', e.id).map(i => s.items[i]?.name || s.items[i]?.number).filter(Boolean);
  const kind = { start: 'Start', end: 'End', step: 'Step', or: 'Choice', loop: 'Repeat', bar: b.end ? 'End of the parallel paths' : 'Paths at the same time', join: 'End of ' + (b.n?.type === 'LOOP' ? 'the repeat' : 'the choice'), flow: 'Input or output', part: 'Part', outside: 'Outside the system', oval: 'Use case', actor: 'Who', note: 'Note', raw: 'Shape from Innoslate' }[b.kind];
  return `${kind}${name ? ': ' + name : b.note ? ': ' + (b.note.text || 'empty') : ''}${who?.length && b.kind !== 'actor' ? `. Done by ${who.join(' and ')}` : ''}`;
}

/* ---------- one box ---------- */
function shape(s, b, sysml) {
  const q = sides(b), e = b.item != null ? s.items[b.item] : null, ink = 'var(--field)', blue = 'var(--thread)', rect = (more = {}) => node('rect', { class: 'body', x: q.l, y: q.t, width: b.w, height: b.h, rx: 5, fill: 'var(--control)', stroke: ink, 'stroke-width': 1.25, ...more });
  const inside = (w, h, most, kind = 'name') => { const num = e.number ? wrap(e.number, 'num', w, 1) : [], fits = Math.max(1, Math.min(most, Math.floor((h - tall(num)) / 18))); return [...num, ...(e.name.trim() ? wrap(e.name, kind, w, fits) : [{ text: DO[b.kind], kind: 'ask' }])]; };
  const middle = (lines, dx = 0, dy = 0) => words(lines, b.cx + dx, b.cy + dy - tall(lines) / 2);
  /* LML puts the number in the corner */
  const corner = (x, w, most) => { const l = e.name.trim() ? wrap(e.name, 'name', w, most) : [{ text: DO[b.kind], kind: 'ask' }]; return [...(e.number ? words(wrap(e.number, 'num', w, 1), x + 8, q.t + 5, 'start') : []), ...words(l, x + (q.r - x) / 2, b.cy + (e.number ? 9 : 0) - tall(l) / 2)]; };
  switch (b.kind) {
    case 'start': return sysml ? [node('circle', { class: 'body', cx: b.cx, cy: b.cy, r: 12, fill: 'var(--ink)', stroke: 'var(--ink)' })] : [node('circle', { class: 'body', cx: b.cx, cy: b.cy, r: b.w / 2, fill: 'var(--ink)', stroke: 'var(--ink)' }), ...middle([{ text: 'Start', kind: 'cap' }])];
    case 'end': return sysml ? [node('circle', { class: 'body', cx: b.cx, cy: b.cy, r: 13, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.5 }), node('circle', { cx: b.cx, cy: b.cy, r: 8, fill: 'var(--ink)' })] : [node('circle', { class: 'body', cx: b.cx, cy: b.cy, r: b.w / 2, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.5 }), node('circle', { cx: b.cx, cy: b.cy, r: b.w / 2 - 4, fill: 'var(--ink)' }), ...middle([{ text: 'End', kind: 'cap' }])];
    case 'step': return sysml ? [rect({ rx: 18 }), ...middle(inside(b.w - 20, b.h - 12, 3))] : [rect(), ...corner(q.l, b.w - 20, 3)];
    case 'raw': return [rect({ 'stroke-dasharray': '4 4' }), ...middle(e ? inside(b.w - 20, b.h - 12, 3) : [{ text: 'Kept from Innoslate', kind: 'small' }])];
    case 'or': case 'loop': {
      const x = q.l + 24; if (!sysml) return [node('path', { class: 'body', d: `M${q.l},${b.cy} L${x},${q.t} H${q.r} V${q.b} H${x}Z`, fill: 'var(--control)', stroke: 'var(--ink)', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }), node('path', { d: `M${x},${q.t} V${q.b}`, stroke: 'var(--ink)', 'stroke-width': 1 }), node('g', { transform: `rotate(-90 ${x - 9} ${b.cy})` }, words([{ text: b.kind === 'loop' ? 'LOOP' : 'OR', kind: 'side' }], x - 9, b.cy - 9)), ...corner(x, b.w - 42, 3)];
      const l = inside(b.w + 24, 60, 3); return [node('rect', { x: q.l, y: q.t, width: b.w, height: b.h / 2, fill: 'transparent' }), node('path', { class: 'body', d: `M${b.cx - 26},${b.cy} L${b.cx},${b.cy - 20} L${b.cx + 26},${b.cy} L${b.cx},${b.cy + 20}Z`, fill: 'var(--control)', stroke: 'var(--ink)', 'stroke-width': 1.5 }), ...words(l, b.cx, b.cy - 25 - tall(l))];
    }
    case 'join': return sysml ? [node('path', { class: 'body', d: `M${q.l},${b.cy} L${b.cx},${q.t} L${q.r},${b.cy} L${b.cx},${q.b}Z`, fill: 'var(--control)', stroke: 'var(--ink)', 'stroke-width': 1.5 })] : [node('path', { class: 'body', d: `M${q.l},${b.cy} H${q.r}`, stroke: ink, 'stroke-width': 2 }), node('rect', { x: q.l, y: q.t, width: b.w, height: b.h, fill: 'transparent' })];   // LML has no shape for it: the paths meet
    case 'bar': if (!sysml) return [node('path', { class: 'body', d: `M${b.cx},${Math.min(b.cy, q.t + 32)} V${Math.max(b.cy, q.b - 32)}`, stroke: ink, 'stroke-width': 2, 'stroke-linecap': 'square' }), node('rect', { x: q.l - 6, y: q.t, width: b.w + 12, height: b.h, fill: 'transparent' })];   // LML has no bar: the line splits
      return [node('rect', { class: 'body', x: b.cx - 4, y: q.t, width: 8, height: b.h, rx: 2, fill: 'var(--ink)', stroke: 'var(--ink)' }), node('rect', { x: q.l - 6, y: q.t, width: b.w + 12, height: b.h, fill: 'transparent' })];
    case 'flow': { const k = sysml ? 0 : 12, here = new Set(M.actionsIn(s)), wait = M.right(s, 'into', e.id).filter(a => here.has(a)), free = wait.length && wait.every(a => s.links[M.key('into', e.id, a)]?.waits === false), l = e.name.trim() ? wrap(e.name, 'flow', b.w - 34, 2) : [{ text: DO.flow, kind: 'ask' }]; return [node('path', { class: 'body', d: `M${q.l + k},${q.t} H${q.r} L${q.r - k},${q.b} H${q.l}Z`, fill: 'var(--sheet)', stroke: free ? 'var(--quiet)' : blue, 'stroke-width': 1.5 }), ...middle(l)]; }
    case 'part': case 'outside': return [rect({ stroke: b.kind === 'part' ? 'var(--ink)' : ink, 'stroke-width': b.kind === 'part' ? 1.75 : 1.25, 'stroke-dasharray': b.kind === 'outside' ? '6 4' : null, rx: sysml ? 0 : 5 }), ...middle([...(sysml ? [{ text: b.kind === 'part' ? e.labels.includes('System') ? '«system»' : '«block»' : '«external»', kind: 'small' }] : []), ...inside(b.w - 22, b.h - 14, 4, b.kind === 'part' ? 'strong' : 'name')])];
    case 'oval': return [node('ellipse', { class: 'body', cx: b.cx, cy: b.cy, rx: b.w / 2, ry: b.h / 2, fill: 'var(--control)', stroke: 'var(--ink)', 'stroke-width': 1.5 }), ...middle(inside(b.w - 54, b.h - 14, 3))];
    case 'actor': { const y = q.t + 9, l = e.name.trim() ? wrap(e.name, 'name', b.w, 2) : [{ text: DO.actor, kind: 'ask' }]; return [node('rect', { class: 'body', x: q.l, y: q.t, width: b.w, height: b.h, rx: 5, fill: 'transparent', stroke: 'transparent' }), node('path', { d: `M${b.cx},${y + 7} V${y + 27} M${b.cx - 14},${y + 15} H${b.cx + 14} M${b.cx},${y + 27} L${b.cx - 11},${y + 43} M${b.cx},${y + 27} L${b.cx + 11},${y + 43}`, stroke: 'var(--ink)', 'stroke-width': 1.75, fill: 'none' }), node('circle', { cx: b.cx, cy: y, r: 7, fill: 'var(--control)', stroke: 'var(--ink)', 'stroke-width': 1.75 }), ...words(l, b.cx, y + 47)]; }
    case 'note': { const l = b.note.text.trim() ? wrap(b.note.text, 'flow', b.w - 24, Math.max(1, Math.floor((b.h - 34) / 17))) : [{ text: 'Write a note', kind: 'ask' }]; return [node('path', { class: 'body', d: `M${q.l},${q.t} H${q.r - 14} L${q.r},${q.t + 14} V${q.b} H${q.l}Z`, fill: 'var(--well)', stroke: 'var(--edge)', 'stroke-dasharray': '2 3', 'stroke-width': 1.25 }), ...words([{ text: 'Note, not an item', kind: 'small' }], q.l + 10, q.t + 7, 'start'), ...words(l, q.l + 10, q.t + 26, 'start')]; }
  }
  return [];
}

/* SysML has small shapes for a start, an end and a choice, and LML only a line where paths split. The line goes on to the edge of the shape. */
function reach(d, l, sysml) {
  const pts = l.pts.map(p => [...p]), fix = (b, p) => { if (!b) return; if (!sysml) { if (b.kind === 'bar') p[0] = b.cx; return; } if (b.kind === 'start') p[0] = b.cx + 12; else if (b.kind === 'end') p[0] = b.cx - 14; else if (b.kind === 'or' || b.kind === 'loop') { if (Math.abs(Math.abs(p[0] - b.cx) - b.w / 2) < 1) { p[0] = b.cx + Math.sign(p[0] - b.cx) * 26; } else p[1] = b.cy + Math.sign(p[1] - b.cy) * 20 * Math.max(0, 1 - Math.abs(p[0] - b.cx) / 26); } };
  fix(d.boxes.get(l.a), pts[0]); fix(d.boxes.get(l.b), pts.at(-1)); return pts;
}

/* ---------- the whole drawing ---------- */
const HANDLE = new Set(['step', 'or', 'loop', 'flow', 'part', 'outside', 'actor', 'oval']);
function paint(s, d, { look = 'lml', picked = new Set(), live = true, name = 'Diagram' } = {}) {
  const sysml = look === 'sysml', { view } = d, svg = node('svg', { xmlns: SVG, viewBox: `${view.x} ${view.y} ${Math.ceil(view.w)} ${Math.ceil(view.h)}`, 'font-family': family || getComputedStyle(document.body).fontFamily, role: live ? 'group' : 'img', 'aria-label': name });
  const under = node('g'), mid = node('g', { fill: 'none' }), top = node('g'), over = node('g', { class: 'over' });
  if (d.heading) { const r = s.items[s.root], text = wrap(`${s.kind === 'action' ? 'act [activity]' : 'ibd [block]'} ${r.name || r.number}`, 'lane', view.w - 60, 1), w = wide(text) + 26, x = view.x + 6, y = view.y + 6; under.append(node('rect', { x, y, width: view.w - 12, height: view.h - 12, fill: 'none', stroke: 'var(--field)', 'stroke-width': 1.25 }), node('path', { d: `M${x},${y + 24} H${x + w - 10} L${x + w},${y + 14} V${y}`, fill: 'none', stroke: 'var(--field)', 'stroke-width': 1.25 }), ...words(text, x + 8, y + 4, 'start')); }
  if (d.frame) under.append(node('rect', { x: d.frame.x, y: d.frame.y, width: d.frame.w, height: d.frame.h, rx: sysml ? 0 : 8, fill: 'none', stroke: 'var(--field)', 'stroke-width': 1.25 }), ...words(wrap([s.items[s.root].number, s.items[s.root].name].filter(Boolean).join(' '), 'strong', d.frame.w - 30, 2), d.frame.x + d.frame.w / 2, d.frame.y + 10));
  for (const b of d.bands) { const part = b.part != null ? s.items[b.part] : null, on = picked.has(b.key); under.append(node('g', { class: 'dw-lane' + (on ? ' on' : ''), 'data-key': b.key }, node('rect', { class: 'body', x: b.x, y: b.y, width: b.w, height: b.h, rx: sysml ? 0 : 6, fill: 'var(--ground)', stroke: on ? 'var(--thread)' : 'var(--rule)', 'stroke-width': on ? 2 : 1 }), ...words(wrap(part ? part.name || part.number || 'No name yet' : 'Somebody', 'lane', b.w - 20, 1), b.x + 10, b.y + 6, 'start'))); }
  for (const l of d.lines) {
    const on = picked.has(l.kind === 'carry' ? 'l:' + l.key : l.kind === 'order' ? l.key : 'k:' + l.key), order = l.kind === 'order', carry = l.kind === 'carry', steps = s.kind === 'action', free = l.waits === false, bare = carry && (l.line.io == null || !l.line.known);
    const colour = on ? 'var(--thread)' : order ? 'var(--field)' : l.kind === 'does' ? 'var(--ink)' : free ? 'var(--quiet)' : 'var(--thread)', dash = bare ? '6 4' : !steps ? null : (sysml ? order : !order) ? '5 4' : null;
    const g = node('g', { class: `dw-line ${l.kind}${on ? ' on' : ''}`, 'data-line': l.key }), pts = steps ? reach(d, l, sysml) : l.pts, way = path(pts), meets = !sysml && order && ['join', 'bar'].includes(d.boxes.get(l.b)?.kind);
    if (live) g.append(node('path', { d: way, stroke: 'transparent', 'stroke-width': 16, class: 'dw-near' }));
    g.append(node('path', { class: 'body', d: way, stroke: colour, 'stroke-width': on ? 3 : order ? 2 : 1.5, 'stroke-dasharray': dash }));
    if (l.kind !== 'does' && !meets && !(carry && (l.line.io == null || sysml))) g.append(head(pts, colour, sysml));
    if (carry && sysml && l.line.io != null) g.append(onLine(pts, l.at, colour));
    if (free) g.append(...words([{ text: sysml ? '«optional»' : 'optional', kind: 'small' }], l.at.x, l.at.y - 9));
    if (l.kind === 'carry') { const w = lineWords(s, l.line), h = tall(w), x = l.at.x, y = l.at.y; g.append(node('rect', { x: x - wide(w) / 2 - 4, y: y - h / 2 - 1, width: wide(w) + 8, height: h + 2, fill: 'transparent' }), ...words(w, x, y - h / 2)); }
    mid.append(g);
  }
  for (const a of d.answers) { const t = sysml && a.name.trim() ? `[${a.name}]` : a.name, l = t.trim() ? wrap(t, 'small', a.w + 24, 2) : [{ text: 'Answer?', kind: 'ask' }]; top.append(node('g', { class: 'dw-answer', 'data-path': a.path }, node('rect', { x: a.x - 2, y: a.y - tall(l) - 5, width: wide(l) + 4, height: tall(l) + 4, fill: 'transparent' }), ...words(l, a.x, a.y - tall(l) - 4, 'start'))); }
  for (const b of d.boxes.values()) {
    const on = picked.has(b.key), g = node('g', { class: `dw-box ${b.kind}${on ? ' on' : ''}`, 'data-key': b.key, ...(live ? { tabindex: -1, role: 'button', 'aria-pressed': on, 'aria-label': sayBox(s, b) } : {}) }, shape(s, b, sysml));
    top.append(g);
    if (live && HANDLE.has(b.kind)) { const y = b.kind === 'actor' ? b.cy - 20 : b.kind === 'flow' || s.kind !== 'action' ? b.cy : b.cy + b.h / 2, x = b.kind === 'flow' || s.kind !== 'action' ? b.cx + (b.kind === 'actor' ? 30 : b.w / 2) : b.cx + b.w / 2 - 22; over.append(node('g', { class: 'dw-handle', 'data-from': b.key }, node('circle', { cx: x, cy: y, r: 13, fill: 'transparent' }), node('circle', { class: 'dot', cx: x, cy: y, r: 6, fill: 'var(--fill)', stroke: 'var(--sheet)', 'stroke-width': 2 }))); }
  }
  svg.append(under, mid, top, over); return svg;
}

/* A file for a report is always in the light colours, with the colours written out, because other programs do not know ours. */
function lightCopy(svg, w, h) {
  const rule = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch { return []; } }).find(r => r.selectorText === ':root'), light = v => rule.style.getPropertyValue(v).trim(), copy = svg.cloneNode(true), box = svg.getAttribute('viewBox').split(' ');
  copy.querySelectorAll('.dw-handle').forEach(n => n.remove());
  for (const n of [copy, ...copy.querySelectorAll('*')]) for (const { name, value } of [...n.attributes]) { if (/^var\(/.test(value)) n.setAttribute(name, light(value.slice(4, -1))); if (['class', 'style', 'data-key', 'data-line', 'data-path', 'data-from', 'tabindex'].includes(name)) n.removeAttribute(name); }
  copy.prepend(node('rect', { x: box[0], y: box[1], width: '100%', height: '100%', fill: light('--sheet') })); copy.setAttribute('width', Math.ceil(w)); copy.setAttribute('height', Math.ceil(h));
  return new XMLSerializer().serializeToString(copy);
}
async function png(text, w, h) {
  const img = new Image(), k = Math.min(2, 16000 / w, 16000 / h, Math.sqrt(9e7 / (w * h))); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text); await img.decode();
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((done, no) => c.toBlob(b => b ? done(b) : no(new Error('empty')), 'image/png'));
}
return { paint, measureLine, lightCopy, png, sayBox, node, path };
})();
