// Where every box and line goes. Boxes are placed by the order of the steps, and a box that was dragged keeps its distance from that place, so new steps never land on top of old ones.
// All places are middles of boxes. No page access here.
window.DrawLayout = (() => {
const M = window.DrawModel;
const W = 164, H = 80, GAP = 40, PITCH = W + GAP, FW = 142, FH = 44, ROW = 26, BAR = 12, DOT = 44, LANE = 26, ROOM = 8, SIDE = 18, ANSWER = 96, EDGE = 28;

const box = (key, kind, cx, cy, w, h, more) => ({ key, kind, cx, cy, w, h, ...more });
const sides = b => ({ l: b.cx - b.w / 2, r: b.cx + b.w / 2, t: b.cy - b.h / 2, b: b.cy + b.h / 2 });

/* ---------- a line that goes around the boxes ---------- */
/* Tries the simple shapes a person would draw and takes the one that crosses the fewest things. used: lines that are there already. label: { w, h } of the words on it. */
function route(a, b, { boxes, used, labels, label = null, aim = null }) {
  const A = sides(a), B = sides(b), out = [];
  const spread = (mid, half) => [0, 1, -1, 2, -2, 3, -3].map(k => k * 14).filter(d => Math.abs(d) <= half - 10).map(d => mid + d);
  const ax = aim?.ax ? [aim.ax] : spread(a.cx, a.w / 2), bx = spread(b.cx, b.w / 2), ay = aim?.ay ? [aim.ay] : spread(a.cy, a.h / 2), by = aim?.by ? [aim.by] : spread(b.cy, b.h / 2);
  const toRight = B.l > A.r, toLeft = B.r < A.l, under = B.t > A.b, over = B.b < A.t;
  if (toRight || toLeft) {
    const x0 = toRight ? A.r : A.l, x1 = toRight ? B.l : B.r, dir = toRight ? 1 : -1, room = Math.abs(x1 - x0);
    for (const y of ay) if (y > B.t + 8 && y < B.b - 8) out.push([[x0, y], [x1, y]]);
    for (const y0 of ay) for (const y1 of by) if (Math.abs(y0 - y1) > 3) for (const k of [18, 30, 42, room / 2, room - 30, room - 18]) if (k > 8 && k < room - 8) out.push([[x0, y0], [x0 + dir * k, y0], [x0 + dir * k, y1], [x1, y1]]);
  }
  if (under || over) {
    const y0 = under ? A.b : A.t, y1 = under ? B.t : B.b, dir = under ? 1 : -1, room = Math.abs(y1 - y0);
    for (const x of ax) if (x > B.l + 8 && x < B.r - 8) out.push([[x, y0], [x, y1]]);
    for (const x0 of ax) for (const x1 of bx) if (Math.abs(x0 - x1) > 3) for (const k of [12, 24, room / 2, room - 24, room - 12]) if (k > 6 && k < room - 6) out.push([[x0, y0], [x0, y0 + dir * k], [x1, y0 + dir * k], [x1, y1]]);
  }
  for (const y0 of ay.slice(0, 3)) for (const x1 of bx) { const x0 = x1 > A.r ? A.r : x1 < A.l ? A.l : null, y1 = y0 > B.b ? B.b : y0 < B.t ? B.t : null; if (x0 != null && y1 != null) out.push([[x0, y0], [x1, y0], [x1, y1]]); }
  for (const x0 of ax) for (const y1 of by.slice(0, 3)) { const y0 = y1 > A.b ? A.b : y1 < A.t ? A.t : null, x1 = x0 > B.r ? B.r : x0 < B.l ? B.l : null; if (x1 != null && y0 != null) out.push([[x0, y0], [x0, y1], [x1, y1]]); }
  for (const k of [16, 30, 44, 60, 84, 120, 170]) for (const x0 of ax.slice(0, 3)) for (const x1 of bx.slice(0, 3)) for (const down of [true, false]) { const y = down ? Math.max(A.b, B.b) + k : Math.min(A.t, B.t) - k; out.push([[x0, down ? A.b : A.t], [x0, y], [x1, y], [x1, down ? B.b : B.t]]); }
  const near = boxes.filter(o => o !== a && o !== b).map(sides); let best = null;
  for (const pts of out) {
    let cost = (pts.length - 2) * 26, long = 0, at = null;
    for (let i = 1; i < pts.length; i++) {
      const [p, q] = [pts[i - 1], pts[i]], flat = Math.abs(p[1] - q[1]) < .5, x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), y0 = Math.min(p[1], q[1]), y1 = Math.max(p[1], q[1]), n = x1 - x0 + y1 - y0;
      cost += n; if (best && cost >= best.cost) break;
      for (const o of near) if (x1 > o.l - 7 && x0 < o.r + 7 && y1 > o.t - 7 && y0 < o.b + 7) cost += 900;
      if (i > 1 && x1 > A.l + 1 && x0 < A.r - 1 && y1 > A.t + 1 && y0 < A.b - 1) cost += 900; if (i < pts.length - 1 && x1 > B.l + 1 && x0 < B.r - 1 && y1 > B.t + 1 && y0 < B.b - 1) cost += 900;
      for (const u of used) if (u.flat === flat) { if (flat ? Math.abs(u.y0 - y0) < 9 && x1 > u.x0 + 3 && x0 < u.x1 - 3 : Math.abs(u.x0 - x0) < 9 && y1 > u.y0 + 3 && y0 < u.y1 - 3) cost += 320; } else if (x1 > u.x0 && x0 < u.x1 && y1 > u.y0 && y0 < u.y1) cost += 18;
      if (label && (flat ? n * 1.5 : n) > long) { long = flat ? n * 1.5 : n; at = flat ? { x: (p[0] + q[0]) / 2, y: p[1] - label.h / 2 - 5, room: n } : { x: p[0] + label.w / 2 + 7, y: (p[1] + q[1]) / 2, room: 1e4 }; }
    }
    if (best && cost >= best.cost) continue;
    if (label) {
      const L = { l: at.x - label.w / 2, r: at.x + label.w / 2, t: at.y - label.h / 2, b: at.y + label.h / 2 }; if (at.room < label.w + 12) cost += 260;
      for (const o of [...near, A, B]) if (L.r > o.l - 2 && L.l < o.r + 2 && L.b > o.t - 2 && L.t < o.b + 2) cost += 700;
      for (const o of labels) if (L.r > o.l - 2 && L.l < o.r + 2 && L.b > o.t - 1 && L.t < o.b + 1) cost += 700;
      for (const u of used) if (u.x1 > L.l && u.x0 < L.r && u.y1 > L.t && u.y0 < L.b) cost += 120;
      if (best && cost >= best.cost) continue;
    }
    best = { pts, cost, at };
  }
  best ??= { pts: [[a.cx, a.cy], [b.cx, b.cy]], at: label && { x: (a.cx + b.cx) / 2, y: (a.cy + b.cy) / 2 } };
  take(best.pts, used); if (label) labels.push({ l: best.at.x - label.w / 2, r: best.at.x + label.w / 2, t: best.at.y - label.h / 2, b: best.at.y + label.h / 2 });
  return best;
}
const take = (pts, used) => { for (let i = 1; i < pts.length; i++) { const [p, q] = [pts[i - 1], pts[i]]; used.push({ flat: Math.abs(p[1] - q[1]) < .5, x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), y0: Math.min(p[1], q[1]), y1: Math.max(p[1], q[1]) }); } };

/* ---------- steps ---------- */
function layoutSteps(s) {
  const boxes = new Map(), bands = [], flows = M.flowsOf(s), first = new Map(), put = b => boxes.set(b.key, b);
  for (const x of M.steps(s)) if (x.n.item != null && !first.has(x.n.item)) first.set(x.n.item, x.n.sid);
  /* An input or output sits just after the step that gives it, or just before the one that needs it. */
  const after = new Map(), before = new Map(), hang = (map, sid, id) => map.set(sid, [...(map.get(sid) ?? []), id]);
  for (const f of flows) { const from = f.from.find(id => first.has(id)), to = f.to.find(id => first.has(id)); if (from != null) { const sid = first.get(from); M.nodeOf(s, sid).n.paths ? hang(before, sid, f.id) : hang(after, sid, f.id); } else if (to != null) hang(before, first.get(to), f.id); }
  const size = (seq, lane) => {
    const items = seq.map(n => n.paths ? group(n) : { n, w: W, up: H / 2, down: H / 2, mid: W / 2 }), cols = Array.from({ length: seq.length + 1 }, () => []);
    items.forEach((m, i) => { cols[i].push(...(before.get(m.n.sid) ?? [])); cols[i + 1].push(...(after.get(m.n.sid) ?? [])); });
    const wide = FW / 2 - GAP / 2 + 6;   // how far an input or output reaches past the first or last box
    const l = cols[0].length ? GAP / 2 + wide + FW / 2 : 0, r = seq.length && cols.at(-1).length ? GAP / 2 + wide + FW / 2 : 0;
    const up = Math.max(28, ...items.map(m => m.up)) + (lane ? LANE + ROOM : 0), lows = cols.map((_, i) => items[i - 1]?.paths ? items[i - 1].down : H / 2), down = Math.max(28, ...items.map(m => m.down), ...cols.map((c, i) => c.length ? lows[i] + 22 + c.length * (FH + 12) : 0)) + (lane ? SIDE : 0);
    return { items, cols, l, r, lows, up, down, w: seq.length ? l + items.reduce((n, m) => n + m.w, 0) + GAP * (items.length - 1) + r : 150 };
  };
  const group = n => {
    const par = n.type === 'PARALLEL' || n.type === 'SYNC', paths = n.paths.map(p => ({ p, ...size(p.seq, p.lane != null || p.laneGid) })), loop = n.type === 'LOOP';
    if (loop && paths[0]) paths[0].up += 22;
    if (par) { const l = Math.max(...paths.map(q => q.l)); for (const q of paths) if (q.p.seq.length) { q.w += l - q.l; q.l = l; } }   // the first steps of all paths stand under each other
    let y = 0; for (const q of paths) { q.y = y + q.up; y += q.up + q.down + ROW; } const mid = paths.length ? (paths[0].y + paths.at(-1).y) / 2 : 0, inner = Math.max(150, ...paths.map(q => q.w));
    const head = par ? BAR : W, lead = par ? 34 : ANSWER, tail = 40, foot = par ? BAR : 26;
    return { n, paths, par, loop, head, lead, inner, tail, foot, w: head + lead + inner + tail + foot, up: Math.max(H / 2, mid), down: Math.max(H / 2, y - ROW - mid), mid, midX: head / 2 };
  };
  const place = (z, x, y, lane) => {
    let at = x + z.l; const edges = [x + z.l];
    for (const m of z.items) {
      const { n } = m;
      if (n.paths) {
        const top = y - m.mid, lines = m.paths.map(q => top + q.y), tall = m.par ? Math.max(70, (lines.at(-1) ?? y) - (lines[0] ?? y) + 64) : H, mid = m.par && lines.length ? (lines[0] + lines.at(-1)) / 2 : y;
        put(box('s:' + n.sid, m.par ? 'bar' : n.type === 'LOOP' ? 'loop' : 'or', at + m.head / 2, mid, m.head, tall, { n, item: n.item }));
        put(box('e:' + n.sid, m.par ? 'bar' : 'join', at + m.w - m.foot / 2, mid, m.foot, m.par ? tall : 26, { n, end: true }));
        m.paths.forEach((q, i) => { const px = at + m.head + m.lead, part = q.p.lane; if (part != null || q.p.laneGid) bands.push({ key: 'p:' + q.p.id, path: q.p.id, part, sid: n.sid, x: px - SIDE, y: lines[i] - q.up, w: m.inner + 2 * SIDE, h: q.up + q.down }); place(q, px, lines[i], true); });
      } else put(box('s:' + n.sid, n.raw ? 'raw' : 'step', at + W / 2, y, W, H, { n, item: n.item }));
      at += m.w; edges.push(at); at += GAP;
    }
    z.cols.forEach((c, i) => { const mid = i === 0 ? edges[0] - GAP / 2 - (FW / 2 - GAP / 2 + 6) + 0 : i === z.items.length ? edges[i] + GAP / 2 + (z.r ? FW / 2 - GAP / 2 + 6 : 0) : edges[i] + GAP / 2; c.forEach((id, k) => put(box('i:' + id, 'flow', mid, y + z.lows[i] + 16 + k * (FH + 12) + FH / 2, FW, FH, { item: id }))); });
  };
  const all = size(s.flow.seq), x0 = EDGE + DOT + GAP, y0 = EDGE + Math.max(DOT / 2, all.up);
  put(box('s:' + s.flow.start, 'start', EDGE + DOT / 2, y0, DOT, DOT)); place(all, x0, y0, false);
  put(box('s:' + s.flow.end, 'end', x0 + all.w + GAP + DOT / 2, y0, DOT, DOT));
  const pathY = new Map(), inside = new Map();
  (function note(m, y) { for (const g of m.items) if (g.n.paths) g.paths.forEach(q => { const line = y - g.mid + q.y; pathY.set(q.p.id, line); inside.set(q.p.id, new Set([...M.walk(q.p.seq)].flatMap(x => ['s:' + x.n.sid, 'e:' + x.n.sid]))); note(q, line); }); })(all, y0);
  for (const b of boxes.values()) { b.auto = [b.cx, b.cy]; const d = s.pos[b.key]; if (d) { b.cx += d[0]; b.cy += d[1]; } }

  /* what is not a box itself moves along with the boxes it belongs to */
  const shift = sid => s.pos['s:' + sid] ?? [0, 0]; for (const { n } of M.steps(s)) for (const p of n.paths ?? []) pathY.set(p.id, pathY.get(p.id) + shift(n.sid)[1]);
  for (const b of bands) { const mine = [...inside.get(b.path)].filter(k => boxes.has(k)); if (![...mine, 's:' + b.sid].some(k => s.pos[k])) continue; if (!mine.length) { b.x += shift(b.sid)[0]; b.y += shift(b.sid)[1]; continue; } const q = mine.map(k => sides(boxes.get(k))), l = Math.min(...q.map(o => o.l)), t = Math.min(...q.map(o => o.t)); Object.assign(b, { x: l - SIDE, y: t - LANE - ROOM, w: Math.max(...q.map(o => o.r)) - l + 2 * SIDE, h: Math.max(...q.map(o => o.b)) - t + LANE + ROOM + SIDE }); }
  /* the lines where paths split and meet reach as far as the paths do, also when somebody dragged a path away */
  for (const { n } of M.steps(s)) if (n.type === 'PARALLEL' || n.type === 'SYNC') for (const last of [false, true]) { const ys = n.paths.map(p => { const m = p.seq.at(last ? -1 : 0); return m ? boxes.get((last && m.paths ? 'e:' : 's:') + m.sid).cy : pathY.get(p.id); }), b = boxes.get((last ? 'e:' : 's:') + n.sid); if (ys.length) { b.cy = (Math.min(...ys) + Math.max(...ys)) / 2; b.h = Math.max(70, Math.max(...ys) - Math.min(...ys) + 64); } }

  /* the order of the steps */
  const lines = [], used = [], join = (a, b, more) => {
    const A = sides(a), B = sides(b), clampY = (o, y) => o.kind === 'bar' ? Math.max(sides(o).t + 8, Math.min(sides(o).b - 8, y)) : o.cy, ya = clampY(a, b.cy), yb = clampY(b, a.kind === 'bar' ? ya : a.cy), x0 = A.r, x1 = B.l; let pts;
    if (x1 - x0 >= 14) { const bend = a.kind === 'or' || a.kind === 'loop' ? x0 + Math.min(18, (x1 - x0) / 2) : b.kind === 'join' ? x1 - Math.min(18, (x1 - x0) / 2) : (x0 + x1) / 2; pts = Math.abs(ya - yb) < .5 ? [[x0, ya], [x1, yb]] : [[x0, ya], [bend, ya], [bend, yb], [x1, yb]]; }
    else { const low = Math.max(A.b, B.b) + 18; pts = [[x0, ya], [x0 + 16, ya], [x0 + 16, low], [x1 - 16, low], [x1 - 16, yb], [x1, yb]]; }
    take(pts, used); lines.push({ kind: 'order', key: `o:${more.path ?? ''}:${more.index}`, pts, a: a.key, b: b.key, ...more });
  };
  const thread = (seq, path, a, z, n) => {
    const back = n?.type === 'LOOP' && n.paths[0].id === path; let at = a;
    seq.forEach((m, i) => { join(at, boxes.get('s:' + m.sid), { path, index: i, first: i === 0 && path != null }); m.paths?.forEach(p => thread(p.seq, p.id, boxes.get('s:' + m.sid), boxes.get('e:' + m.sid), m)); at = boxes.get((m.paths ? 'e:' : 's:') + m.sid); });
    if (back || !seq.length) {   // back to the question, or a path with nothing in it yet
      const A = sides(at), y = path == null ? at.cy : all_y(path) ?? at.cy, S = sides(a), Z = sides(z); let pts;
      if (back) { const right = Z.l - 30, top = Math.min(S.t, ...[...boxes.values()].filter(b => inPath(path, b)).map(b => sides(b).t), y) - 20; pts = [...(seq.length ? [[A.r, at.cy]] : [[S.r, S.t + 22], [S.r + 18, S.t + 22], [S.r + 18, y]]), [right, seq.length ? at.cy : y], [right, top], [a.cx, top], [a.cx, S.t]]; }
      else if (path == null) pts = [[A.r, at.cy], [Z.l, z.cy]]; else if (a.kind === 'bar') pts = [[S.r, y], [Z.l, y]]; else pts = Math.abs(y - a.cy) < 1 ? [[S.r, a.cy], [Z.l, z.cy]] : [[S.r, a.cy], [S.r + 18, a.cy], [S.r + 18, y], [Z.l - 18, y], [Z.l - 18, z.cy], [Z.l, z.cy]];
      take(pts, used); lines.push({ kind: 'order', key: `o:${path ?? ''}:${seq.length}`, pts, a: at.key, b: back ? a.key : z.key, path, index: seq.length, empty: !seq.length, back, first: !seq.length && path != null });
    } else join(at, z, { path, index: seq.length });
  };
  const all_y = id => pathY.get(id), inPath = (id, b) => inside.get(id)?.has(b.key);
  thread(s.flow.seq, null, boxes.get('s:' + s.flow.start), boxes.get('s:' + s.flow.end));
  /* the answers on the paths of a choice */
  const answers = [];
  for (const x of M.steps(s)) if (x.n.paths && x.n.item != null) for (const p of x.n.paths) { const l = lines.find(l => l.path === p.id && l.first), S = sides(boxes.get('s:' + x.n.sid)); if (l) { const y = l.pts.find(q => q[0] > S.r + 10)?.[1] ?? l.pts[0][1], at = l.pts.length > 2 ? l.pts[2][1] : y; answers.push({ path: p.id, sid: x.n.sid, x: S.r + 24, y: at, w: ANSWER - 40, name: s.items[x.n.item].names.find(n => n.id === p.id)?.name ?? '' }); } }

  /* what goes in and out */
  const list = [...boxes.values(), ...bands.map(b => box('', 'title', b.x + 80, b.y + LANE / 2, 160, LANE - 14))], labels = answers.map(a => ({ l: a.x, r: a.x + a.w, t: a.y - 34, b: a.y }));
  for (const f of flows) {
    const F = boxes.get('i:' + f.id); if (!F) continue;
    for (const id of f.from) if (first.has(id)) lines.push({ kind: 'out', key: `out|${f.id}|${id}`, link: M.key('out', f.id, id), flow: f.id, a: 's:' + first.get(id), b: F.key, pts: route(boxes.get('s:' + first.get(id)), F, { boxes: list, used, labels }).pts });
    for (const id of f.to) if (first.has(id)) lines.push({ kind: 'into', key: `into|${f.id}|${id}`, link: M.key('into', f.id, id), flow: f.id, a: F.key, b: 's:' + first.get(id), waits: s.links[M.key('into', f.id, id)]?.waits !== false, ...route(F, boxes.get('s:' + first.get(id)), { boxes: list, used, labels, label: s.links[M.key('into', f.id, id)]?.waits === false ? { w: 60, h: 16 } : null }) });
  }
  return finish(s, { boxes, lines, bands, answers });
}

/* ---------- parts and what passes between them ---------- */
const PW = 184, LABEL = 190, STEP = 46;
function layoutParts(s, measure) {
  const d = M.net(s), boxes = new Map(), inner = d.nodes.filter(n => n.inner), outer = d.nodes.filter(n => !n.inner), lines = d.lines.filter(l => l.b != null), put = b => boxes.set(b.key, b), ends = id => lines.filter(l => l.a === id || l.b === id);
  const high = n => Math.max(H, n * STEP + 14);
  if (inner.length <= 1) {   // one thing in the middle, everybody else around it
    const hub = inner[0]?.id ?? null, left = [], right = [], weight = list => list.reduce((n, o) => n + high(ends(o.id).length) + 34, 0);
    for (const o of outer) { const mine = ends(o.id), gives = mine.filter(l => l.a === o.id).length; (gives * 2 === mine.length ? (weight(left) <= weight(right) ? left : right) : gives * 2 > mine.length ? (weight(left) > weight(right) + 260 ? right : left) : (weight(right) > weight(left) + 260 ? left : right)).push(o); }
    const tall = Math.max(weight(left), weight(right), 0) - 34, middle = EDGE + Math.max(tall, H) / 2;
    const col = (list, cx) => { let y = middle - (weight(list) - 34) / 2; for (const o of list) { const h = high(ends(o.id).length); put(box('a:' + o.id, 'outside', cx, y + h / 2, PW, h, { item: o.id })); y += h + 34; } };
    const x = left.length ? EDGE + PW + LABEL + 60 : EDGE; col(left, EDGE + PW / 2);
    if (hub != null) put(box('a:' + hub, 'part', x + 100, middle, 200, Math.max(H + 20, tall), { item: hub })); col(right, x + 200 + LABEL + 60 + PW / 2);
  } else {   // from left to right, in the order things are passed on
    const rank = new Map(d.nodes.map(n => [n.id, 0])), near = new Map(d.nodes.map(n => [n.id, []])), seen = new Set(), stack = new Set(), order = [];
    const next = id => lines.filter(l => l.a === id).map(l => l.b), back = new Set();
    const visit = id => { seen.add(id); stack.add(id); for (const to of next(id)) { if (stack.has(to)) back.add(id + '>' + to); else if (!seen.has(to)) visit(to); } stack.delete(id); order.unshift(id); };
    [...d.nodes].sort((a, b) => lines.filter(l => l.b === a.id).length - lines.filter(l => l.b === b.id).length).forEach(n => seen.has(n.id) || visit(n.id));
    for (const id of order) for (const to of next(id)) if (!back.has(id + '>' + to)) rank.set(to, Math.max(rank.get(to), rank.get(id) + 1));
    lines.forEach(l => { near.get(l.a)?.push(l.b); near.get(l.b)?.push(l.a); });
    const cols = []; order.forEach(id => (cols[rank.get(id)] ??= []).push(id)); const row = new Map();
    for (let pass = 0; pass < 4; pass++) for (const c of cols) { c.forEach((id, i) => row.set(id, i - c.length / 2)); c.sort((a, b) => mean(near.get(a), row) - mean(near.get(b), row)); c.forEach((id, i) => row.set(id, i - c.length / 2)); }
    const h = id => high(Math.max(ends(id).filter(l => l.a === id).length, ends(id).filter(l => l.b === id).length)), total = c => c.reduce((n, id) => n + h(id) + 64, -64), most = Math.max(...cols.map(total)), innerIds = new Set(inner.map(n => n.id));
    cols.forEach((c, i) => { let y = EDGE + 20 + (most - total(c)) / 2; for (const id of c) { put(box('a:' + id, innerIds.has(id) ? 'part' : 'outside', EDGE + PW / 2 + i * (PW + LABEL + 50), y + h(id) / 2, PW, h(id), { item: id })); y += h(id) + 64; } });
  }
  for (const b of boxes.values()) { b.auto = [b.cx, b.cy]; const p = s.pos[b.key]; if (p) { b.cx += p[0]; b.cy += p[1]; } }
  /* Lines share a side evenly, in the order of the boxes they go to, so they run straight wherever they can. */
  const list = [...boxes.values()], port = new Map(), used = [], labels = [], out = [];
  for (const b of list) for (const dir of [-1, 1]) {
    const mine = ends(b.item).map(l => ({ l, o: boxes.get('a:' + (l.a === b.item ? l.b : l.a)) })).filter(x => x.o && Math.sign(x.o.cx - b.cx || 1) === dir).sort((p, q) => p.o.cy - q.o.cy || (p.l.key < q.l.key ? -1 : 1)); if (b.kind === 'part' && inner.length <= 1) { let y = 0; mine.forEach(({ l, o }, i) => { const same = mine.filter(m => m.o === o), k = same.findIndex(m => m.l === l); port.set(l.key + b.key, Math.max(sides(b).t + 12, Math.min(sides(b).b - 12, o.cy + (k - (same.length - 1) / 2) * STEP))); y = i; }); continue; }
    mine.forEach(({ l }, i) => port.set(l.key + b.key, b.cy + (i - (mine.length - 1) / 2) * STEP));
  }
  for (const l of [...lines].sort((p, q) => dist(boxes, p) - dist(boxes, q))) {
    const a = boxes.get('a:' + l.a), b = boxes.get('a:' + l.b), text = measure(l), r = route(a, b, { boxes: list, used, labels, label: { w: Math.min(LABEL, text.w), h: text.h }, aim: Math.abs(a.cx - b.cx) > (a.w + b.w) / 2 ? { ay: port.get(l.key + a.key), by: port.get(l.key + b.key) } : null });
    out.push({ kind: 'carry', key: l.key, line: l, pts: r.pts, at: r.at });
  }
  return finish(s, { boxes, lines: out, bands: [], answers: [], loose: d.lines.filter(l => l.b == null) });
}
const mean = (list, row) => list?.length ? list.reduce((n, id) => n + (row.get(id) ?? 0), 0) / list.length : 0;
const dist = (boxes, l) => { const a = boxes.get('a:' + l.a), b = boxes.get('a:' + l.b); return a && b ? Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy) : 0; };

/* ---------- who does what ---------- */
function layoutCases(s) {
  const d = M.cases(s), boxes = new Map(), ovals = d.nodes.filter(n => n.oval), who = d.nodes.filter(n => !n.oval), OW = 210, OH = 76, step = OH + 30, put = b => boxes.set(b.key, b), row = new Map(ovals.map((o, i) => [o.id, i]));
  const at = p => { const mine = d.lines.filter(l => l.a === p.id).map(l => row.get(l.b)); return mine.length ? mine.reduce((a, b) => a + b, 0) / mine.length : ovals.length; };
  const sorted = [...who].sort((a, b) => at(a) - at(b)), left = sorted.filter((_, i) => i % 2 === 0), right = sorted.filter((_, i) => i % 2), tall = Math.max(1, ovals.length, left.length * 1.25, right.length * 1.25) * step, top = EDGE + 44, x = EDGE + 120 + 120;
  ovals.forEach((o, i) => put(box('u:' + o.id, 'oval', x + 40 + OW / 2, top + (tall - ovals.length * step) / 2 + (i + .5) * step, OW, OH, { item: o.id })));
  const col = (list, cx) => list.forEach((p, i) => put(box('a:' + p.id, 'actor', cx, top + (i + .5) * tall / list.length, 120, 96, { item: p.id }))); col(left, EDGE + 60); col(right, x + OW + 80 + 120 + 60);
  for (const b of boxes.values()) { b.auto = [b.cx, b.cy]; const p = s.pos[b.key]; if (p) { b.cx += p[0]; b.cy += p[1]; } }
  const mine = [...boxes.values()].filter(b => b.kind === 'oval').map(sides), frame = { l: Math.min(x, ...mine.map(o => o.l - 40)), r: Math.max(x + OW + 80, ...mine.map(o => o.r + 40)), t: Math.min(EDGE, ...mine.map(o => o.t - 52)), b: Math.max(top + tall, ...mine.map(o => o.b + 24)) };
  const lines = d.lines.map(l => { const a = boxes.get('a:' + l.a), b = boxes.get('u:' + l.b); return { kind: 'does', key: l.key, link: l.key, pts: [[a.cx + Math.sign(b.cx - a.cx) * 34, a.cy - 14], [b.cx - Math.sign(b.cx - a.cx) * OW / 2, b.cy]] }; });
  return finish(s, { boxes, lines, bands: [], answers: [], frame: { x: frame.l, y: frame.t, w: frame.r - frame.l, h: frame.b - frame.t } });
}

/* Moves everything so that nothing is cut off, and says how big the drawing is. */
function finish(s, d) {
  const notes = s.notes.map(n => box('n:' + n.id, 'note', n.x, n.y, n.w ?? 180, n.h ?? 72, { note: n, auto: [n.x, n.y] })); notes.forEach(b => d.boxes.set(b.key, b));
  let l = 0, t = 0, r = 200, b = 120; const grow = (x0, y0, x1, y1) => { l = Math.min(l, x0 - 24); t = Math.min(t, y0 - 24); r = Math.max(r, x1 + 24); b = Math.max(b, y1 + 24); };
  for (const o of d.boxes.values()) { const q = sides(o); grow(q.l, q.t, q.r, q.b); } for (const x of d.lines) for (const [px, py] of x.pts) grow(px, py, px, py); for (const q of d.bands) grow(q.x, q.y, q.x + q.w, q.y + q.h); if (d.frame) grow(d.frame.x, d.frame.y, d.frame.x + d.frame.w, d.frame.y + d.frame.h);
  return { ...d, view: { x: l, y: t, w: r - l, h: b - t } };
}
const place = (s, measure) => s.kind === 'action' ? layoutSteps(s) : s.kind === 'parts' ? layoutParts(s, measure ?? (() => ({ w: 150, h: 36 }))) : layoutCases(s);

/* frame: room for the frame with the name that every SysML diagram has. */
function run(s, measure, { frame = false } = {}) { const d = place(s, measure); if (frame && s.kind !== 'usecase') { const { x, y, w, h } = d.view; d.view = { x: x - 14, y: y - 34, w: w + 28, h: h + 48 }; d.heading = true; } return d; }

/* ---------- places as Innoslate keeps them ---------- */
/* Innoslate draws smaller boxes that stand closer together. Only the distance from left to right is changed, so a drawing looks the same in both. */
const THEIRS = { step: [100, 70], raw: [100, 70], or: [130, 70], loop: [130, 70], join: [15, 70], bar: [15, 70], start: [50, 50], end: [50, 50], flow: [110, 45], part: [140, 80], outside: [140, 80], oval: [140, 70], actor: [100, 100] };
const factor = kind => kind === 'action' ? 130 / PITCH : 1;
const vertexOf = (b, gid) => b.key.startsWith('s:') ? b.key.slice(2) + (b.n?.paths ? '_start' : '') : b.key.startsWith('e:') ? b.key.slice(2) + '_end' : gid(b.item);
function toInnoslate(s, d, gid) {
  const f = factor(s.kind), list = [...d.boxes.values()].filter(b => b.kind !== 'note'), size = b => s.kind === 'action' || b.kind === 'oval' || b.kind === 'actor' ? THEIRS[b.kind] : [Math.round(b.w), Math.round(b.h)];
  const at = list.map(b => { const [w, h] = size(b); return { b, w, h, x: b.cx * f - w / 2, y: b.cy - h / 2 }; }), x0 = Math.min(0, ...at.map(v => v.x)), y0 = Math.min(0, ...at.map(v => v.y));
  const vertexes = at.map(({ b, w, h, x, y }) => ({ id: vertexOf(b, gid), ...(b.key[0] === 's' || b.key[0] === 'e' ? { controlStepId: b.key.slice(2) } : {}), x: Math.round(x - x0), y: Math.round(y - y0), width: w, height: h, ...(b.kind === 'flow' ? { hasDragged: true } : {}) }));
  return { vertexes, edges: [], shapes: [], checksum: s.kind === 'action' ? M.checksum(s.flow) : 'same', serialVersion: 2 };
}
/* Reads the places back. What differs from our own order becomes a box that was dragged. */
function fromInnoslate(s, layout, gid) {
  if (!layout?.vertexes?.length) return s;
  const f = factor(s.kind), d = run({ ...s, pos: {} }), at = new Map(layout.vertexes.map(v => [v.id, v])), pairs = [];
  for (const b of d.boxes.values()) { if (b.kind === 'note') continue; const v = at.get(vertexOf(b, gid)); if (v) pairs.push([b, (v.x + v.width / 2) / f, v.y + v.height / 2]); }
  if (!pairs.length) return s;
  const anchor = pairs.find(([b]) => b.kind === 'start') ?? pairs[0], middle = list => list.sort((a, b) => a - b)[list.length >> 1], still = s.kind === 'action' ? [anchor[1] - anchor[0].cx, anchor[2] - anchor[0].cy] : [middle(pairs.map(p => p[1] - p[0].cx)), middle(pairs.map(p => p[2] - p[0].cy))], pos = {};
  for (const [b, x, y] of pairs) { const dx = Math.round(x - b.cx - still[0]), dy = Math.round(y - b.cy - still[1]); if (Math.abs(dx) > 3 || Math.abs(dy) > 3) pos[b.key] = [dx, dy]; }
  return { ...s, pos };
}
return { run, sides, toInnoslate, fromInnoslate, W, H, FW, FH, PW, LABEL, PITCH, GAP };
})();
