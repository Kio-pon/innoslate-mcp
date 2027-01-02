// Process map: the course's own picture, with what this project has in each box and what is missing there.
// The boxes, their names, the lanes and the arrows are the standard's. Nothing is added to them.
(() => {
const { el, count, fmtNum } = window.OverviewUI;
const { title, pageHead, relId, dialog, icon } = window.Kit;
const SVG = 'http://www.w3.org/2000/svg', uniq = l => [...new Set(l)];
const LANES = ['Requirements', 'Synthesis', 'Functional analysis'];
const STAGES = [[1, 'Requirements', 2], [2, 'System concept', 3], [3, 'Initial architecture', 4]];
/* The arrows: [from, to, words, heads at both ends]. */
const ARROWS = [
  ['people', 'sources'], ['sources', 'needs'], ['needs', 'sr'], ['sr', 'vr1'], ['sr', 'sys'], ['sys', 'vr2'], ['sys', 'sub'], ['sub', 'vr3'],
  ['context', 'ts1'], ['ts1', 'concept'], ['concept', 'pio', 'decomposition'], ['pio', 'ts2'], ['ts2', 'tech'], ['tech', 'ts3'], ['ts3', 'chosen'],
  ['scenarios', 'high'], ['high', 'low', 'decomposition', true], ['pio', 'low', 'functional allocation', true],
];

/* The page of a box, where its name is not the same. */
const PAGE = { sources: 'notes', sr: 'requirements', sys: 'system', ts1: 'concept', pio: 'subsystems', ts2: 'sizing', ts3: 'choosing', chosen: 'components', sub: 'subsystem' };
/* What a study was for: what it, or the decision it led to, is linked to. The same reading as on What to hand in. */
function studiesFor(g, S) {
  if (g.strict) return byStandard(g, S);
  const x = window.Gaps.look(g, S), L = g.lists.studies, aim = s => uniq([s, ...window.Kit.review.decisionsOf(g, s)].flatMap(e => e.rels.map(r => g.byId.get(r.targetId)).filter(Boolean)));
  const choosing = L.filter(s => aim(s).some(x.chosen)), sizing = L.filter(s => !choosing.includes(s) && aim(s).some(e => g.pageOf(e) === 'subsystem'));
  return { concept: L.filter(s => !choosing.includes(s) && !sizing.includes(s)), sizing, choosing };
}
/* On a project that follows the standard only the links it knows count. What stands behind a number of a subsystem requirement: a study, a report or a standard. A component was chosen when the decision is about a selected component or names one.
   A system requirement is sourced by the concept study too, so that link says nothing. What is left goes by its name: "Choice of system concept". */
function byStandard(g, S) {
  const x = window.Gaps.look(g, S), { studies, files } = g.lists, parts = x.ours.filter(x.chosen), ends = e => x.ends(e).map(([, t]) => t), names = d => parts.some(p => p.name.trim() && `${d.name} ${window.Kit.textOf(d)}`.toLowerCase().includes(p.name.trim().toLowerCase()));
  const sizing = [...studies, ...files.filter(e => x.labelled(e, 'Report', 'Standard'))].filter(s => ends(s).some(e => g.pageOf(e) === 'subsystem')), choosing = studies.filter(s => { const made = window.Kit.review.decisionsOf(g, s); return [s, ...made].some(e => ends(e).some(x.chosen)) || made.some(names); });
  const rest = studies.filter(s => !sizing.includes(s) && !choosing.includes(s)), named = rest.filter(s => /\bconcepts?\b/i.test(s.name));
  return { concept: named.length ? named : rest, sizing, choosing: [...choosing, ...(named.length ? rest.filter(s => !named.includes(s)) : [])].sort(window.Graph.byNumber) };
}
/* One page can be two boxes, such as the study for a concept and the concept. -> { n, lack, draw } */
function of(app, page) { const l = boxes(app).filter(b => b.page === page); return l.length ? { stage: l[0].stage, n: Math.max(...l.map(b => b.n)), lack: l.flatMap(b => b.lack), draw: l.find(b => b.draw)?.draw, owes: l.find(b => b.owes)?.owes } : null; }

/* The boxes: { id, page, stage, lane, name, sub, n, words, lack, go, draw }. draw: its diagram. lack: what is missing, as the page Missing links finds it. owes: the context diagram to draw next, and how many are left. */
function boxes(app) {
  const { g, S } = app.ctx, x = window.Gaps.look(g, S), L = g.lists, all = window.Gaps.find(app), R = window.Kit.review, has = (e, l) => g.labels(e).includes(l);
  const level = n => g.leaves([...L.requirements, ...L.system].filter(e => g.levelOf(e) === n)), numeric = e => g.levelOf(e) === 3 && has(e, 'Performance Requirement');
  const ids = l => { const s = new Set(l); return e => s.has(e); }, kind = e => g.kind(e), lvl = e => ['requirements', 'system'].includes(kind(e)) ? g.levelOf(e) : 0;
  const asks = new Map(); const of = (rules, keep = () => true) => { for (const r of rules) asks.set(r, [...(asks.get(r) ?? []), keep]); return all.filter(f => rules.includes(f.rule.id) && keep(f.e)); };
  const checks = n => g.on(`vr${n}`), people = [...window.Stakeholders.all(g), ...(g.strict ? [] : L.parts.filter(e => has(e, 'Personnel') || has(e, 'Organization')))];
  const sourced = relId(S, 'sourced by'), notes = L.documents.filter(d => has(d, 'Notes Document') && !/^(SD|STK|SH)\b/i.test(window.Chain.std(d.number))), sources = uniq(notes.flatMap(d => d.rels.filter(r => r.relationId === sourced).map(r => g.byId.get(r.targetId)).filter(Boolean)));
  const { concept, sizing: forNumbers, choosing: forParts } = studiesFor(g, S);
  const made = uniq(concept.flatMap(s => R.decisionsOf(g, s))), subs = x.ours.filter(x.subsystem), chosen = x.ours.filter(x.chosen), around = L.connections.filter(g.crosses), within = L.connections.filter(e => !g.crosses(e));
  const drawn = window.Diagrams.contexts(g), next = g.strict && window.Diagrams.contextToDraw(app);
  const high = g.on('high'), low = g.on('low');
  const frames = g.items.filter(g.isFrame), page = (id, p) => () => app.go(id, p), frame = frames.find(f => g.children(f).some(g.isSystem)) ?? frames.at(-1), whole = g.rootOf('parts');
  const box = (id, stage, lane, name, sub, list, words, lack, go, draw) => ({ id, page: PAGE[id] ?? id, draw, stage, lane, name, sub, n: list.length, words: count(list.length, ...words), lack, go });
  const plan = (n, id, against) => box(id, n, 0, 'Verification Requirements', `against ${against} requirements`, checks(n), ['check', 'checks'], [...of(['B4'], e => lvl(e) === n), ...of(['A2', 'B11', 'A9', 'B12', 'A16', 'A13'], ids(checks(n)))].filter(f => f.due <= n + 1), page(id));
  return [
    box('people', 1, 0, 'List of Stakeholders', '', people, ['stakeholder', 'stakeholders'], [], page('people')),
    box('sources', 1, 0, 'Source Documents', '', sources, ['source', 'sources'], of(['A13'], e => kind(e) === 'files'), page('documents')),
    box('needs', 1, 0, 'User Needs', '', g.leaves(L.needs), ['need', 'needs'], of(['A4', 'A13'], e => kind(e) === 'needs'), page('needs')),
    box('sr', 1, 0, 'Stakeholder Requirements', '', level(1), ['requirement', 'requirements'], [...of(['B1']), ...of(['A1', 'A15', 'A9', 'A16', 'A13'], e => lvl(e) === 1)], page('requirements')),
    plan(1, 'vr1', 'stakeholder'),
    { ...box('context', 1, 1, 'Context Diagram', '', g.strict ? drawn : around, g.strict ? ['diagram', 'diagrams'] : ['connection', 'connections'], of(['B6'], g.crosses).filter(f => f.due <= 2), page('context'), page('diagrams', frame ? { item: frame.id } : {})), owes: next ? { ...next, left: 2 - drawn.length } : null },
    box('scenarios', 1, 2, 'Scenarios', '', L.scenarios.filter(e => !g.parents(e).some(p => kind(p) === 'scenarios')), ['scenario', 'scenarios'], of(['B3', 'A13'], e => kind(e) === 'scenarios'), page('scenarios')),
    box('high', 1, 2, 'High-Level Action Diagram', '', high, ['step', 'steps'], of(['C9', 'A13'], e => high.includes(e)), page('high')),

    box('sys', 2, 0, 'System Requirements', '', level(2), ['requirement', 'requirements'], [...of(['B5']), ...of(['B6'], g.crosses), ...of(['A1', 'A9', 'A16', 'A13'], e => lvl(e) === 2)], page('system')),
    plan(2, 'vr2', 'system'),
    { ...box('ts1', 2, 1, 'Trade Study', 'for system-level concept selection', concept, ['study', 'studies'], of(['A13'], ids(concept)), page('concept')), choice: true },
    box('concept', 2, 1, 'System Concept', '', made, ['decision', 'decisions'], of(['B7'], ids(concept)), page('concept')),

    box('pio', 3, 1, 'Physical I/O Diagram of Subsystem Decomposition', '', subs, ['subsystem', 'subsystems'], [...of(['B8', 'M7']), ...of(['B6'], e => !g.crosses(e)), ...of(['A13'], e => subs.includes(e) || within.includes(e))], page('subsystems'), page('diagrams', whole ? { item: whole.id, type: 'LML_PHYSICAL_INPUT_OUTPUT_DIAGRAM' } : {})),
    { ...box('ts2', 3, 1, 'Trade Study', 'to derive technical requirements', forNumbers, g.strict ? ['document', 'documents'] : ['study', 'studies'], of(['B7', 'A13'], ids(forNumbers)), page('sizing')), choice: true },
    box('tech', 3, 1, 'Technical Requirements on the Physical I/O Diagram', '', level(3).filter(numeric), ['requirement', 'requirements'], of(['B10', 'A9', 'B12'], numeric).filter(f => f.due <= 4), page('tech')),
    { ...box('ts3', 3, 1, 'Trade Study', 'for component selection', forParts, ['study', 'studies'], of(['B7', 'A13'], ids(forParts.filter(s => !forNumbers.includes(s)))), page('choosing')), choice: true },
    box('chosen', 3, 1, 'Physical I/O Diagram with Selected Components', '', chosen, ['part', 'parts'], [...of(['M12', 'A10', 'A14']), ...of(['A13'], ids(chosen))], page('components')),
    box('sub', 3, 0, 'Subsystem Requirements', '', level(3), ['requirement', 'requirements'], [...of(['B9', 'A5', 'M9', 'M15']), ...of(['A1', 'A16', 'A13'], e => lvl(e) === 3), ...of(['B10', 'A9'], e => lvl(e) === 3 && !numeric(e))], page('subsystem')),
    plan(3, 'vr3', 'subsystem'),
    box('low', 3, 2, 'Low-Level Action Diagrams', '', low, ['action', 'actions'], [...of(['C9'], e => !high.includes(e)), ...of(['A13'], e => low.includes(e))], page('low')),
  ];
}

/* What is missing in one box, each with the button that closes it. */
function missing(app, b) {
  const { g } = app.ctx, d = dialog('wide', `Missing: ${b.name}`), list = el('div', { className: 'pm-missing' });
  for (const x of window.Gaps.grouped(b.lack)) list.append(el('section', {}, el('h3', { textContent: window.Gaps.say(x, x.list.length) }), el('p', { className: 'quiet', textContent: x.rule.why }),
    el('ul', { className: 'ck-items' }, ...x.list.slice(0, 50).map(({ e, rule }) => el('li', { className: 'ck-item', attrs: { 'data-id': String(e.id) } }, el('div', {}, el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => { d.close(); app.open(e); } })),
      el('div', { className: 'ck-acts' }, el('button', { type: 'button', textContent: window.Gaps.buttonOf(rule, g, e), onclick: () => { d.close(); rule.fix(app, e); }, attrs: { 'aria-label': `${window.Gaps.buttonOf(rule, g, e)}: ${title(e)}` } }))))), x.list.length > 50 ? el('p', { className: 'small quiet', textContent: `${fmtNum(x.list.length - 50)} more on Missing links.` }) : null));
  d.append(el('h2', { textContent: b.name }), list, el('div', { className: 'acts' }, el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() }))); d.showModal();
}

window.Views.map = (host, app) => {
  const list = boxes(app), nodes = new Map(), svg = document.createElementNS(SVG, 'svg'), grid = el('div', { className: 'pm' });
  svg.setAttribute('aria-hidden', 'true');
  const node = b => {
    const lack = b.lack.length ? el('button', { type: 'button', className: 'pm-lack', textContent: `${fmtNum(b.lack.length)} missing`, onclick: () => missing(app, b), attrs: { 'aria-label': `${fmtNum(b.lack.length)} missing: ${b.name}${b.sub ? ' ' + b.sub : ''}` } }) : null;
    const words = [el('button', { type: 'button', className: 'pm-name', onclick: b.go }, el('span', { textContent: b.name }), b.sub ? el('span', { className: 'pm-sub', textContent: ' ' + b.sub }) : null), el('p', { className: 'pm-state' }, el('span', { className: 'quiet', textContent: b.n ? b.words : 'None yet' }), lack, b.owes ? el('button', { type: 'button', className: 'pm-lack', textContent: `${b.owes.left} to draw`, onclick: b.owes.go, attrs: { 'aria-label': `${b.owes.left} to draw: ${b.name}` } }) : null)];
    const shape = b.choice ? el('span', { className: 'pm-dia', attrs: { 'aria-hidden': 'true' } }) : null, n = el('li', { className: b.choice ? 'pm-choice' : 'pm-box' + (b.n ? '' : ' none'), attrs: { 'data-box': b.id } }, shape, el('div', { className: 'pm-words' }, ...words));
    nodes.set(b.id, shape ?? n); return n;
  };
  const due = gate => window.Gaps.find(app).filter(f => f.due <= gate).length;
  grid.append(...LANES.map((_, i) => el('div', { className: 'pm-lane', attrs: { 'data-lane': String(i), 'aria-hidden': 'true' } })), svg, ...STAGES.map(([n, name, gate]) => {
    const late = due(gate), owes = list.find(b => b.stage === n && b.owes)?.owes;
    return el('section', { className: 'pm-stage', attrs: { 'data-stage': String(n), 'aria-label': `Stage ${n}, ${name}` } },
      el('header', {}, el('h2', { textContent: `Stage ${n}` }), el('p', { className: 'small quiet', textContent: `${name}, Gate ${gate}` }), late ? el('button', { type: 'button', className: 'plain small', textContent: `${fmtNum(late)} missing by then`, onclick: () => { const st = app.state.gaps ??= { block: '', doc: 'all', query: '', open: new Set() }; st.due = gate; st.block = ''; app.go('gaps'); } }) : owes ? null : el('p', { className: 'small good', textContent: 'Nothing missing' }), owes ? el('button', { type: 'button', className: 'plain small', textContent: `${count(owes.left, 'context diagram')} to draw`, onclick: owes.go }) : null),
      ...LANES.map((lane, i) => { const mine = list.filter(b => b.stage === n && b.lane === i); return mine.length ? el('div', { className: 'pm-cell', attrs: { 'data-lane': String(i) } }, el('h3', { textContent: lane }), el('ul', {}, ...mine.map(node))) : null; }).filter(Boolean));
  }));
  host.append(pageHead('Process map', 'What each stage asks for, and how it leads to the next. Press a box to work on it.'), el('div', { className: 'pm-pan', tabIndex: 0, attrs: { role: 'group', 'aria-label': 'Process map' } }, grid));

  /* ---------- the arrows ---------- */
  const part = (tag, at) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(at)) n.setAttribute(k, v); return n; };
  function draw() {
    const o = grid.getBoundingClientRect(); svg.replaceChildren(); if (getComputedStyle(svg).display === 'none') return;
    svg.setAttribute('width', grid.clientWidth); svg.setAttribute('height', grid.clientHeight);
    svg.append(part('defs', {})); svg.firstChild.innerHTML = '<marker id="pm-head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 8 4 0 8z"/></marker>';
    for (const [a, b, words, both] of ARROWS) {
      const A = nodes.get(a).getBoundingClientRect(), B = nodes.get(b).getBoundingClientRect(), x = r => r.left - o.left + r.width / 2, y = r => r.top - o.top + r.height / 2, down = a === 'pio' && b === 'low' || Math.abs(x(A) - x(B)) < 24;
      const line = down ? [x(A), A.bottom - o.top, x(A), B.top - o.top] : [A.right - o.left, y(A), B.left - o.left, Math.abs(y(A) - y(B)) < 40 ? y(A) : y(B)];
      svg.append(part('path', { d: `M${line[0]} ${line[1]} L${line[2]} ${line[3]}`, 'marker-end': 'url(#pm-head)', ...(both ? { 'marker-start': 'url(#pm-head)' } : {}), 'data-arrow': `${a} ${b}` }));
      if (words) { const t = part('text', down ? { x: line[0] + 8, y: (line[1] + line[3]) / 2 + 4 } : { x: (line[0] + line[2]) / 2, y: line[1] - (a === 'concept' ? 78 : 8), 'text-anchor': 'middle' }); t.textContent = words; svg.append(t); }
    }
  }
  new ResizeObserver(draw).observe(grid); draw();
};
window.ProcessMap = { boxes, of, studiesFor };
})();
