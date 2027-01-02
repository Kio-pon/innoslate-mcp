// "Your project so far" on Home: the stages of the process map, one ball for each, and the pages of one of them below. The list of pages on the left takes its numbers from here too, so both say the same.
(() => {
const { el, fmtNum } = window.OverviewUI;
const NAME = s => s === 4 ? 'After Gate 4' : `Stage ${s}`;

/* One page of a stage: { id, title, n, tone, words, state, lack }. Tests and validation say how their runs went, the rest what Missing links finds. */
function page(app, id, steps) {
  const { g } = app.ctx, box = window.ProcessMap.of(app, id), step = steps.get(id), lack = box?.lack ?? [], n = id === 'phases' ? 0 : id === 'people' ? box.n : g.on(id)?.length ?? box?.n ?? 0, title = window.Flow.titleOf(id);
  const is = (state, tone, words) => ({ id, title, n, state, tone, words, lack });
  if (id === 'phases') return { ...is('', 'quiet', ''), plain: true };
  if (step) { const [tone, words] = window.Gaps.stateOf(app, step); if (tone !== 'good' || !lack.length) return is(tone === 'bad' ? 'failed' : tone === 'good' ? 'done' : n ? 'part' : '', tone, words); }
  if (box?.owes) return is(n ? 'part' : '', 'warn', `${fmtNum(box.owes.left)} to draw`);
  if (lack.length) return is(n ? 'part' : '', 'warn', `${fmtNum(lack.length)} missing`);
  return n ? is('done', 'good', 'Complete') : is('', 'quiet', 'Not started');
}
/* The stage the team is in: the one before the first gate that still misses something. */
const now = app => { const x = window.Handin.next(app); return x.left.length ? Math.max(1, x.gate - 1) : 4; };
/* Every stage: { stage, name, gate, lanes: [[name, pages]], missing, later, tone, words }. other: what is missing by its gate and belongs to none of its pages. */
function all(app) {
  const { g } = app.ctx, steps = new Map([...g.overall(), g.splits()].map(s => [s.kind, s])), here = now(app), found = window.Gaps.find(app), placed = new Set(window.ProcessMap.boxes(app).flatMap(b => b.lack));
  return window.Flow.STAGES.map(([stage, name, gate, lanes]) => {
    const rows = lanes.map(([lane, ids]) => [lane, ids.map(id => page(app, id, steps))]), list = rows.flatMap(r => r[1]).filter(p => !p.plain), other = found.filter(f => !placed.has(f) && (f.due && (gate ? f.due === gate : f.due > 4) || !f.due && stage === here));
    const missing = new Set([...list.flatMap(p => p.lack), ...other]).size, done = list.filter(p => p.state === 'done').length, begun = list.filter(p => p.n).length, failed = list.find(p => p.tone === 'bad'), later = stage > here, far = `${done} of ${list.length} done`;
    const [tone, words] = failed ? ['bad', failed.words] : later ? ['quiet', begun ? `${begun} of ${list.length} started` : 'Later'] : missing ? ['warn', `${far}, ${fmtNum(missing)} missing`] : done === list.length ? ['good', 'Complete'] : ['quiet', far];
    const state = failed ? 'failed' : done === list.length ? 'done' : begun ? 'part' : '';
    return { stage, name, gate, state, lanes: rows, missing, other, later, here: stage === here, tone, words };
  });
}

/* Somebody can look at another stage. That stays until the team comes to a new one. */
const KEY = 'project-home-stage';
function shown(app, here) {
  let was = app.state.homeStage; if (!was) try { was = JSON.parse(localStorage.getItem(KEY)); } catch { /* private window, or not ours */ }
  return was?.here === here && window.Flow.STAGES.some(s => s[0] === was.open) ? was.open : here;
}
function keep(app, open, here) { app.state.homeStage = { open, here }; try { localStorage.setItem(KEY, JSON.stringify(app.state.homeStage)); } catch { /* it lasts as long as the page */ } }

/* One ball for each stage on one line, as far as the work has come. A press shows the pages of that stage below. */
function view(app) {
  const host = el('div', { id: 'stages', className: 'so-far' });
  const row = p => el('li', { className: p.state, attrs: { 'data-stage': p.id } }, el('button', { type: 'button', className: 'open', textContent: p.title, onclick: () => app.go(p.id) }), el('span', { className: 'tabular quiet', textContent: p.n ? fmtNum(p.n) : '' }), el('span', { className: 'small ' + p.tone, textContent: p.words }));
  function draw() {
    const list = all(app), here = list.find(s => s.here).stage, open = shown(app, here), now = list.find(s => s.stage === open);
    const ball = s => el('li', { className: s.state, attrs: { 'data-part': String(s.stage) } }, el('button', { type: 'button', id: `so-far-${s.stage}`, onclick: () => { keep(app, s.stage, here); draw(); document.getElementById(`so-far-${s.stage}`).focus(); }, attrs: { 'aria-pressed': String(s.stage === open) } },
      el('span', { className: 'so-name' }, el('b', { textContent: NAME(s.stage) }), ` ${s.name}`), el('span', { className: 'small ' + s.tone, textContent: s.words })));
    const more = now.other.length ? el('p', { className: 'small so-other' }, el('span', { className: 'warn', textContent: `${fmtNum(now.other.length)} missing on other pages. ` }), el('button', { type: 'button', className: 'plain', textContent: 'Show everything missing', onclick: () => { const st = app.state.gaps ??= { block: '', doc: 'all', query: '', open: new Set() }; if (now.gate) st.due = now.gate; st.block = ''; app.go('gaps'); } })) : null;
    host.replaceChildren(el('ol', { className: 'so-line' }, ...list.map(ball)), el('div', { className: 'so-pages', attrs: { role: 'group', 'aria-labelledby': `so-far-${open}`, 'data-open': String(open) } },
      el('div', { className: 'so-lanes' }, ...now.lanes.map(([lane, pages]) => el('div', { className: pages.length > 3 ? 'wide' : '' }, el('h3', { className: 'small quiet', textContent: lane || 'Pages' }), el('ul', {}, ...pages.map(row))))), more));
  }
  draw(); return host;
}
window.Progress = { all, now, view };
})();
