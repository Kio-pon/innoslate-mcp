// draw.io files, and the page that goes into Word and PDF.
// Out: a plain draw.io file. Each shape carries what it stands for, so a file that comes back finds its items again.
// In: our own files, and simple flowcharts drawn in draw.io. A drawing that can not become steps and links is refused, with the reason.
window.DrawFiles = (() => {
const M = window.DrawModel, L = window.DrawLayout, V = window.DrawSave;
const told = message => Object.assign(new Error(message), { told: true });
const esc = t => String(t ?? '').replace(/[&<>"\n]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\n': '&#10;' })[c]);

/* ---------- out ---------- */
const STYLE = {
  start: 'ellipse;html=1;', end: 'ellipse;html=1;', step: 'rounded=1;arcSize=8;whiteSpace=wrap;html=1;', raw: 'rounded=1;dashed=1;whiteSpace=wrap;html=1;', or: 'rhombus;whiteSpace=wrap;html=1;', loop: 'rhombus;whiteSpace=wrap;html=1;fillColor=#f5f5f5;', join: 'ellipse;html=1;', bar: 'html=1;fillColor=#000000;strokeColor=#000000;',
  flow: 'shape=parallelogram;perimeter=parallelogramPerimeter;whiteSpace=wrap;html=1;fixedSize=1;size=12;fillColor=#dae8fc;strokeColor=#6c8ebf;', part: 'whiteSpace=wrap;html=1;strokeWidth=2;', outside: 'whiteSpace=wrap;html=1;dashed=1;', oval: 'ellipse;whiteSpace=wrap;html=1;', actor: 'shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;', note: 'shape=note;whiteSpace=wrap;html=1;size=14;align=left;verticalAlign=top;spacingLeft=6;dashed=1;',
};
function toDrawio(s, title) {
  const d = L.run(s, () => ({ w: 150, h: 34 })), out = [], ref = k => 'x' + k.replace(/[^\w-]/g, '_'), name = b => b.kind === 'start' ? 'Start' : b.kind === 'end' ? 'End' : b.note ? b.note.text : b.item != null && b.kind !== 'join' ? s.items[b.item].name : '';
  const cell = (id, label, attrs, style, geo, edge) => out.push(`<object id="${esc(id)}" label="${esc(label)}"${Object.entries(attrs).filter(([, v]) => v != null && v !== '').map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}><mxCell style="${esc(style)}" parent="1" ${edge ? `edge="1"${edge}` : 'vertex="1"'}>${geo}</mxCell></object>`);
  const at = (x, y, w, h) => `<mxGeometry x="${Math.round(x)}" y="${Math.round(y)}" width="${Math.round(w)}" height="${Math.round(h)}" as="geometry"/>`, known = id => id != null && !M.isNew(id) ? id : null;
  if (d.frame) cell('frame', s.items[s.root].name, { kind: 'frame' }, 'whiteSpace=wrap;html=1;fillColor=none;verticalAlign=top;fontStyle=1;', at(d.frame.x, d.frame.y, d.frame.w, d.frame.h));
  for (const b of d.bands) cell(ref(b.key), b.part != null ? s.items[b.part].name : '', { kind: 'lane' }, 'rounded=1;arcSize=2;whiteSpace=wrap;html=1;fillColor=#f5f5f5;strokeColor=#cccccc;verticalAlign=top;align=left;spacingLeft=8;fontStyle=1;', at(b.x, b.y, b.w, b.h));
  for (const b of d.boxes.values()) { const q = L.sides(b), e = b.item != null ? s.items[b.item] : null, w = b.kind === 'actor' ? 30 : b.w, h = b.kind === 'actor' ? 56 : b.h; cell(ref(b.key), name(b), { kind: b.kind, item: known(b.item), number: e?.number, type: b.n?.type, end: b.end ? 1 : null }, STYLE[b.kind], at(b.cx - w / 2, b.kind === 'actor' ? q.t : q.t, w, h)); }
  /* The lines keep the way they have here. An answer stands above the last piece of its line, so two answers never cover each other. */
  const spot = (key, [x, y]) => { const q = L.sides(d.boxes.get(key)), f = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a || 1))).toFixed(3); return [f(x, q.l, q.r), f(y, q.t, q.b)]; };
  const edge = (id, label, attrs, style, a, b, pts, late) => {
    let geo = '<mxGeometry relative="1" as="geometry"/>', way = 'edgeStyle=orthogonalEdgeStyle;';
    if (pts) { const long = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), all = long.reduce((x, y) => x + y, 0) || 1, [ex, ey] = spot(a, pts[0]), [nx, ny] = spot(b, pts.at(-1)), mid = pts.slice(1, -1);
      square = (key, end) => ['flow', 'bar', 'step', 'part', 'outside'].includes(d.boxes.get(key).kind) ? `${end}Perimeter=0;` : ''; way = `edgeStyle=none;exitX=${ex};exitY=${ey};${square(a, 'exit')}entryX=${nx};entryY=${ny};${square(b, 'entry')}${late ? 'verticalAlign=bottom;labelBackgroundColor=none;' : 'labelBackgroundColor=#ffffff;'}`; geo = `<mxGeometry${late ? ` x="${(1 - long.at(-1) / all).toFixed(3)}"` : ''} relative="1" as="geometry">${mid.length ? `<Array as="points">${mid.map(([x, y]) => `<mxPoint x="${Math.round(x)}" y="${Math.round(y)}"/>`).join('')}</Array>` : ''}</mxGeometry>`; }
    cell(id, label, attrs, `${way}rounded=1;html=1;${style}`, geo, ` source="${ref(a)}" target="${ref(b)}"`);
  };
  if (s.kind === 'action') {
    let n = 0; const ways = new Map(d.lines.map(l => [l.key, l.pts])), line = (seq, a, z, p, own) => { let from = a, first = true, i = 0; const go = to => { const e = own?.item != null ? s.items[own.item].names.find(x => x.id === p?.id)?.name : ''; edge(`order${++n}`, first && p ? e ?? '' : '', { kind: 'order', ...(first && p ? { path: 1, lane: known(p.lane), laneName: p.lane != null ? s.items[p.lane].name : null } : {}) }, 'strokeWidth=2;strokeColor=#666666;', from, to, ways.get(`o:${p?.id ?? ''}:${i++}`), true); first = false; };
      for (const x of seq) { go('s:' + x.sid); x.paths?.forEach(q => line(q.seq, 's:' + x.sid, 'e:' + x.sid, q, x)); from = (x.paths ? 'e:' : 's:') + x.sid; } go(own?.type === 'LOOP' && own.paths[0] === p ? a : z); };
    line(s.flow.seq, 's:' + s.flow.start, 's:' + s.flow.end, null, null);
    for (const l of d.lines) if (l.kind === 'out' || l.kind === 'into') { const q = M.parts(l.link), sid = M.steps(s).find(x => x.n.item === q.b).n.sid; edge('flow' + ++n, '', { kind: l.kind, waits: l.waits === false ? 0 : null }, `strokeColor=#6c8ebf;${l.waits === false ? 'dashed=1;' : ''}`, ...(l.kind === 'out' ? ['s:' + sid, 'i:' + q.a] : ['i:' + q.a, 's:' + sid]), l.pts); }
  } else for (const [i, l] of d.lines.entries()) if (s.kind === 'parts') { const x = l.line; edge('line' + i, x.io != null ? s.items[x.io].name : '', { kind: 'carry', item: known(x.io), wire: known(x.wire), wireName: s.items[x.wire].name }, x.io == null ? 'endArrow=none;dashed=1;' : '', 'a:' + x.a, 'a:' + x.b, l.pts); } else { const q = M.parts(l.link); edge('line' + i, '', { kind: 'does' }, 'endArrow=none;', 'a:' + q.b, 'u:' + q.a, l.pts); }
  return `<mxfile host="project-overview" type="device"><diagram id="overview" name="${esc(title)}"><mxGraphModel grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" page="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${out.join('')}</root></mxGraphModel></diagram></mxfile>`;
}

/* ---------- in ---------- */
async function unpack(text) {   // draw.io can keep a drawing packed: base64, deflate, then percent signs
  const bytes = Uint8Array.from(atob(text.trim()), c => c.charCodeAt(0)), raw = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); return decodeURIComponent(raw);
}
async function read(text) {
  const parse = t => { const x = new DOMParser().parseFromString(t, 'text/xml'); if (x.querySelector('parsererror')) throw told('The file is damaged.'); return x; }, plain = h => new DOMParser().parseFromString(h.replace(/<(br|\/div|\/p)[^>]*>/gi, ' '), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
  let doc = parse(text), page = doc.querySelector('diagram'); if (page && !page.querySelector('mxGraphModel')) { if (!page.textContent.trim()) throw told('The file is empty.'); doc = parse(await unpack(page.textContent)); page = doc; } const model = (page ?? doc).querySelector('mxGraphModel'); if (!model) throw told("It isn't a draw.io file.");
  const nodes = [], edges = [], labels = new Map();
  for (const c of model.querySelectorAll('mxCell')) {
    const own = c.parentElement.tagName === 'object' || c.parentElement.tagName === 'UserObject' ? c.parentElement : null, a = k => own?.getAttribute(k) ?? null, id = own?.getAttribute('id') ?? c.getAttribute('id'), label = plain(own?.getAttribute('label') ?? c.getAttribute('value') ?? ''), style = c.getAttribute('style') ?? '', g = c.querySelector('mxGeometry'), n = k => Number(g?.getAttribute(k)) || 0;
    if (c.getAttribute('edge') === '1') edges.push({ id, label, a: c.getAttribute('source'), b: c.getAttribute('target'), kind: a('kind'), get: a });
    else if (c.getAttribute('vertex') === '1') { if (/edgeLabel/.test(style)) { labels.set(c.getAttribute('parent'), label); continue; } nodes.push({ id, label, kind: a('kind') ?? guess(style, label, n('width'), n('height')), get: a, x: n('x'), y: n('y'), w: n('width'), h: n('height') }); }
  }
  for (const e of edges) e.label ||= labels.get(e.id) ?? ''; return { nodes, edges };
}
const guess = (style, label, w, h) => /umlActor|shape=actor/.test(style) ? 'actor' : /rhombus|decision/.test(style) ? 'or' : /parallelogram|mxgraph\.flowchart\.data/.test(style) ? 'flow' : /shape=note/.test(style) ? 'note' : /swimlane|group/.test(style) ? 'lane' : (/fillColor=#000000|shape=line/.test(style) && !label && Math.min(w, h) <= 20) ? 'bar' : /^(start|begin)$/i.test(label) ? 'start' : /^(end|stop|finish)$/i.test(label) ? 'end' : /startState/.test(style) ? 'start' : /endState/.test(style) ? 'end' : /^ellipse|;ellipse/.test(style) && !label ? 'join' : /ellipse/.test(style) ? 'oval' : /^text/.test(style) ? 'words' : 'step';

/* An item of the file is an item of the project when the file says so and the kind is right. A new name in the file is a new name here. */
function itemOf(t, cls, n, more = {}) {
  const id = Number(n.get('item')), old = id && t.items[id]?.cls === cls ? t.items[id] : null; if (old) return [n.label && n.label !== old.name ? M.withItem(t, id, { name: n.label }) : t, id];
  return M.add(t, cls, { name: n.label, ...more });
}
function stepsFrom(s, nodes, edges) {
  const by = new Map(nodes.map(n => [n.id, n])), flows = nodes.filter(n => n.kind === 'flow'), shape = n => n && !['flow', 'note', 'lane', 'words', 'frame', 'actor'].includes(n.kind), on = edges.filter(e => shape(by.get(e.a)) && shape(by.get(e.b))).map(e => ({ ...e }));
  for (const f of flows) for (const i of edges.filter(e => e.b === f.id)) for (const o of edges.filter(e => e.a === f.id)) if (shape(by.get(i.a)) && shape(by.get(o.b)) && !i.kind && !on.some(e => e.b === o.b)) on.push({ a: i.a, b: o.b, label: '', get: () => null });   // a flowchart that runs through its data
  const all = nodes.filter(shape), outs = id => on.filter(e => e.a === id), ins = id => on.filter(e => e.b === id); if (!all.length) throw told('There are no steps in it.');
  const starts = all.filter(n => n.kind === 'start'), roots = starts.length ? starts : all.filter(n => !ins(n.id).length); if (!roots.length) throw told('It has no first step.'); if (roots.length > 1) throw told(`It starts in ${roots.length} places. A diagram has one start.`);
  const back = new Set(), seen = new Map(); (function visit(id) { seen.set(id, 1); for (const e of outs(id)) seen.get(e.b) === 1 ? back.add(e) : seen.has(e.b) || visit(e.b); seen.set(id, 2); })(roots[0].id);
  const lost = all.filter(n => !seen.has(n.id)); if (lost.length) throw told(`"${lost[0].label || 'A shape'}" isn't connected to the rest.`);
  const ahead = id => outs(id).filter(e => !back.has(e)), memo = new Map(), later = id => { if (!memo.has(id)) { const next = ahead(id).map(e => later(e.b)); memo.set(id, new Set([id, ...(next.length ? [...next[0]].filter(x => next.every(n => n.has(x))) : [])])); } return memo.get(id); };   // everything that surely comes after it
  const loops = e => { const x = by.get(e.b); if (x.kind !== 'or' && x.kind !== 'loop') throw told(`It goes back to "${x.label || 'a step'}", but you can only go back to a question. Put a diamond there.`); }; back.forEach(loops);
  const reach = (from, to) => { const q = [from], had = new Set(q); for (const x of q) { if (x === to) return true; for (const e of outs(x)) if (!had.has(e.b)) { had.add(e.b); q.push(e.b); } } return false; };
  let t = s, max = 0; const used = new Set(), number = () => M.nextNumber(t, t.items[t.root].number);
  const make = (n, type, names = []) => { let id; [t, id] = itemOf(t, 'Action', n, { type, number: n.get('item') ? '' : number(), names }); if (used.has(id)) [t, id] = M.add(t, 'Action', { name: n.label, type, names, number: number() }); used.add(id); if (M.isNew(id) && !t.items[id].number) t = M.withItem(t, id, { number: number() }); t = M.link(t, 'inside', t.root, id); return id; };
  const go = (id, stop) => {
    const seq = [];
    while (id && id !== stop) {
      if (++max > 5000) throw told("Its lines can't be followed."); const n = by.get(id), next = ahead(id), looped = on.filter(e => back.has(e) && e.b === id); if (n.kind === 'end') break;
      if (next.length < 2 && !looped.length) { if (!['start', 'join', 'bar'].includes(n.kind)) { const type = n.kind === 'or' ? 'SERIAL' : 'SERIAL'; seq.push({ sid: M.uuid(), type, item: make(n, type) }); } id = next[0]?.b; continue; }
      const common = next.map(e => later(e.b)), meet = looped.length ? null : [...common[0]].find(x => common.every(c => c.has(x))) ?? null, choice = n.kind === 'or' || n.kind === 'loop';
      if (looped.length) {
        const again = next.filter(e => looped.some(l => l.a !== id ? reach(e.b, l.a) && !later(id).has(e.b) || e.b === l.a : false)), body = again[0] ?? null, rest = next.filter(e => e !== body); if (rest.length > 1) throw told(`"${n.label || 'A question'}" repeats and has more than two answers. Split it into two questions.`);
        const names = [{ id: M.pathId(), name: body?.label || looped[0].label || 'Again' }, { id: M.pathId(), name: rest[0]?.label || 'Done' }], item = make(n, 'LOOP', names), own = t.items[item].names.length === 2 && !M.isNew(item) ? t.items[item].names : names; if (own === names) t = M.withItem(t, item, { names, type: 'LOOP' });
        const join = rest[0] && [...nodes].find(x => x.get('end') && x.kind === 'join' && later(rest[0].b).has(x.id) && x.get('item') && x.get('item') === n.get('item'));
        seq.push({ sid: M.uuid(), type: 'LOOP', item, paths: [{ id: own[0].id, lane: null, seq: body ? go(body.b, id) : [] }, { id: own[1].id, lane: null, seq: join ? go(rest[0].b, join.id) : [] }] }); id = join ? join.id : rest[0]?.b; continue;
      }
      const sorted = next.map((e, i) => ({ e, i, y: by.get(e.b).id === meet ? 1e6 : by.get(e.b).y })).sort((a, b) => a.e.get('path') ? a.i - b.i : a.y - b.y || a.i - b.i).map(x => x.e);
      if (!choice && n.kind !== 'bar' && n.kind !== 'start' && n.kind !== 'join') seq.push({ sid: M.uuid(), type: 'SERIAL', item: make(n, 'SERIAL') });
      if (choice) { const names = sorted.map(e => ({ id: M.pathId(), name: e.label })), item = make(n, 'OR', names), old = t.items[item].names, own = !M.isNew(item) && old.length === names.length ? old.map((o, i) => ({ ...o, name: names[i].name })) : names; t = M.withItem(t, item, { names: own, type: 'OR' }); seq.push({ sid: M.uuid(), type: 'OR', item, paths: sorted.map((e, i) => ({ id: own[i].id, lane: null, seq: go(e.b, meet) })) }); }
      else seq.push({ sid: M.uuid(), type: 'PARALLEL', item: null, paths: sorted.map(e => { const lane = Number(e.get('lane')); let who = lane && t.items[lane]?.cls === 'Asset' ? lane : null; if (who == null && e.get('laneName')) [t, who] = M.add(t, 'Asset', { name: e.get('laneName') }); const path = { id: M.pathId(), lane: who, seq: go(e.b, meet) }; if (who != null) for (const x of M.walk(path.seq)) if (x.n.item != null) t = M.link(t, 'doneBy', x.n.item, who); return path; }) });
      id = meet;
    }
    return seq;
  };
  t = { ...t, pos: {} }; for (const id of M.actionsIn(t)) t = M.unlink(t, M.key('inside', t.root, id)); const seq = go(roots[0].id, null); t = { ...t, flow: { ...t.flow, seq } };
  /* which step came from which shape, in the same order */
  const made = new Map(); { const names = new Map(); for (const id of used) { const n = all.find(n => !names.has(n.id) && (Number(n.get('item')) === id || (M.isNew(id) && !Number(n.get('item')) && n.label === t.items[id].name)) && !n.get('end')); if (n) { names.set(n.id, id); made.set(n.id, id); } } }
  for (const f of flows) { let io; [t, io] = itemOf(t, 'Input/Output', f); for (const k of Object.keys(t.links)) { const l = M.parts(k); if ((l.rel === 'out' || l.rel === 'into') && l.a === io && used.has(l.b)) t = M.unlink(t, k); } for (const e of edges) { if (e.b === f.id && made.has(e.a)) t = M.link(t, 'out', io, made.get(e.a)); if (e.a === f.id && made.has(e.b)) { const k = M.key('into', io, made.get(e.b)); t = M.setLink(M.link(t, 'into', io, made.get(e.b)), k, e.get('waits') === '0' ? { waits: false } : {}); } } }
  return t;
}
function partsFrom(s, nodes, edges) {
  let t = s; const d = M.net(s), made = new Map(), had = new Set(d.nodes.map(n => n.id)), boxes = nodes.filter(n => ['part', 'outside', 'step', 'oval', 'actor'].includes(n.kind)); if (!boxes.length) throw told('There are no boxes in it.');
  for (const l of d.lines) t = M.partsOps.removeLine(t, l); for (const n of d.nodes) t = { ...M.unlink(t, M.key('inside', t.root, n.id)), guests: [] };
  for (const n of boxes) { let id; [t, id] = itemOf(t, 'Asset', n, { labels: n.kind === 'part' ? [] : [M.EXTERNAL] }); made.set(n.id, id); const inner = M.isNew(id) ? n.kind === 'part' : n.get('kind') === 'part' || (!n.get('kind') && had.has(id) && d.nodes.find(x => x.id === id).inner); [t] = M.partsOps.add(t, { outside: !inner, id }); }
  for (const e of edges) {
    if (!made.has(e.a) || !made.has(e.b) || e.a === e.b) continue; const a = made.get(e.a), b = made.get(e.b), io = Number(e.get('item')), wire = Number(e.get('wire')), old = d.lines.find(l => l.io === io && l.wire === wire && l.a === a && l.b === b);
    if (old || (wire && t.items[wire]?.cls === 'Conduit')) { t = M.link(M.link(t, 'joins', wire, a), 'joins', wire, b); if (io && t.items[io]?.cls === 'Input/Output') { t = M.link(t, 'over', io, wire); if (e.label && e.label !== t.items[io].name) t = M.withItem(t, io, { name: e.label }); if (!old) t = { ...t, aims: { ...t.aims, [io]: [a, b] } }; else if (s.aims[io]) t = { ...t, aims: { ...t.aims, [io]: s.aims[io] } }; } }
    else { let line; [t, line] = M.partsOps.connect(t, a, b, { name: e.label }); }
  }
  return { ...t, pos: {} };
}
function casesFrom(s, nodes, edges) {
  let t = s; const made = new Map(), kind = new Map(); for (const l of M.cases(s).lines) t = M.unlink(t, l.key); for (const n of M.cases(s).nodes) if (n.oval) t = M.unlink(t, M.key('inside', t.root, n.id)); t = { ...t, guests: [], pos: {} };
  for (const n of nodes) { if (!['oval', 'actor'].includes(n.kind)) continue; let id; [t, id] = n.kind === 'oval' ? itemOf(t, 'Action', n, { number: M.nextNumber(t, t.items[t.root].number), labels: ['Use Case'] }) : itemOf(t, 'Asset', n, { labels: [M.EXTERNAL] }); made.set(n.id, id); kind.set(n.id, n.kind); t = n.kind === 'oval' ? M.link(t, 'inside', t.root, id) : { ...t, guests: [...t.guests, id] }; }
  if (!made.size) throw told('There are no use cases in it.'); for (const e of edges) if (made.has(e.a) && made.has(e.b) && kind.get(e.a) !== kind.get(e.b)) { const [o, w] = kind.get(e.a) === 'oval' ? [e.a, e.b] : [e.b, e.a]; t = M.link(t, 'doneBy', made.get(o), made.get(w)); } return t;
}
/* { state, words }. Notes in the file replace the notes on the drawing, everything else becomes items and links. */
async function fromDrawio(text, s) {
  const { nodes, edges } = await read(text); let t = s.kind === 'action' ? stepsFrom(s, nodes, edges) : s.kind === 'parts' ? partsFrom(s, nodes, edges) : casesFrom(s, nodes, edges);
  t = { ...t, notes: nodes.filter(n => n.kind === 'note').map(n => ({ id: M.uuid(), text: n.label.replace(/^Note, not an item\s*/, ''), x: Math.round(n.x + n.w / 2), y: Math.round(n.y + n.h / 2) })) };
  const old = Object.keys(s.items).length, fresh = Object.keys(M.tidy(t).items).filter(id => !(id in s.items)).length; return { state: M.tidy(t), words: fresh ? `It has ${fresh} new ${fresh === 1 ? 'item' : 'items'}.` : 'It has no new items.', old };
}

/* ---------- the page for Word and PDF ---------- */
function report(s, { title, what, src }) {
  const n = id => V.nameOf(s.items[id]), list = ids => ids.map(n).join(', '), base = { name: title, project: what, landscape: true };
  const pictures = [{ src, words: `${what}: ${title}` }];
  if (s.kind === 'action') return { ...base, sections: [{ title, pictures }, { title: 'Steps', head: ['Number', 'Step', 'Done by', 'Needs', 'Gives'], rows: [...new Set(M.actionsIn(s))].map(id => [s.items[id].number, s.items[id].name + ({ OR: ' (choice)', LOOP: ' (repeat)' }[s.items[id].type] ?? ''), list(M.right(s, 'doneBy', id)), list(M.left(s, 'into', id)), list(M.left(s, 'out', id))]) }] };
  if (s.kind === 'parts') return { ...base, sections: [{ title, pictures }, { title: 'What passes', head: ['From', 'What passes', 'To', 'Carried by', 'Sender does', 'Receiver does'], rows: M.net(s).lines.filter(l => l.b != null).map(l => [n(l.a), l.io != null ? n(l.io) : 'Nothing yet', n(l.b), n(l.wire), l.sends != null ? n(l.sends) : '', l.gets != null ? n(l.gets) : '']) }] };
  return { ...base, sections: [{ title, pictures }, { title: 'Use cases', head: ['Number', 'Use case', 'Who'], rows: M.cases(s).nodes.filter(x => x.oval).map(x => [s.items[x.id].number, s.items[x.id].name, list(M.right(s, 'doneBy', x.id))]) }] };
}
return { toDrawio, fromDrawio, report };
})();
