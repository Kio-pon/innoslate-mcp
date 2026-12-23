// One page for each stage of the path: what is there, what it comes from, what is still missing, and how to add it.
(() => {
const { el, plainBtn, count, renderPaged, fmtNum } = window.OverviewUI;
const { CHAIN, KINDS, linkFor, rank } = window.Chain;
const { title, short, textOf, ownName, mark, statusText, pageHead, refs, andList, linkGroups, relId, byNumber } = window.Kit;

/* The stage a new item here answers, and the one that answers it, by the links in the registry. */
const before = kind => CHAIN.filter(k => linkFor(kind, k)), after = kind => CHAIN.filter(k => linkFor(k, kind) && k !== kind);
const NEXT = { needs: 'requirements', requirements: 'system', system: 'functions', functions: 'parts', checks: 'tests' };
const alone = (g, e) => !g.comesFrom(e).length && !g.parents(e).some(p => g.comesFrom(p).length);
const linked = (app, e, { rel, kinds }) => { const { g, S } = app.ctx, id = relId(S, rel); return [...new Set(e.rels.filter(r => r.relationId === id).map(r => g.byId.get(r.targetId)).filter(x => x && kinds.includes(g.kind(x))))].sort(byNumber); };
/* Kinds that sit beside a stage: a page of their own, opened from that stage. */
const BESIDE = { needs: 'notes', functions: 'flows', parts: 'connections' };
const DIAGRAM = { functions: 'action', parts: 'asset' };

function row(app, kind, e, depth, errors) {
  const { g } = app.ctx, name = ownName(e), text = textOf(e), next = NEXT[kind], isTest = kind === 'tests' || kind === 'validation';
  const missing = next && g.leaves([e]).length && !g.reaches(e, g.NEXT[kind] ?? [next]);
  const box = el('article', { className: 'row' + (depth ? ' child' : ''), attrs: { 'data-id': String(e.id) } },
    el('div', { className: 'row-top' },
      el('div', { className: 'row-id' }, el('button', { type: 'button', className: 'open', onclick: () => app.edit(e), attrs: { 'aria-label': `Open ${title(e)}` } }, el('span', { className: 'num', textContent: e.number || 'No number' }), KINDS[kind].nameExample || name ? ' ' + e.name : ''), isTest ? statusText(g.status(e)) : null, mark(e)),
      el('div', { className: 'row-actions' },
        isTest ? plainBtn('Record result', () => app.record(e), `Record the result of ${title(e)}`) : null,
        next ? plainBtn(`Add ${KINDS[next].one}`, () => app.create(next, [e]), `Add a ${KINDS[next].one} for ${short(e)}`) : null,
        kind === 'needs' ? plainBtn('Ask the user', () => app.create('validation', [e]), `Add a validation for ${short(e)}`) : null,
        kind === 'requirements' || kind === 'system' ? plainBtn('Add check', () => app.create('checks', [e]), `Add a check for ${short(e)}`) : null,
        kind === 'functions' ? plainBtn('Add step', () => step(app, e), `Add a step inside ${title(e)}`) : null,
        DIAGRAM[kind] && !window.Draft.isNew(e.id) && g.children(e).length ? plainBtn('Diagram', () => app.screen(`diagrams/${DIAGRAM[kind]}/${e.id}`), `Open the diagram of ${title(e)} in Innoslate`) : null,
        rank(kind) < 0 ? null : plainBtn('Story', () => app.go('story', { item: e.id }), `Show the story of ${title(e)}`))),
    text && text !== e.name ? el('p', { className: 'row-text', dir: 'auto', textContent: text }) : null,
    ...(rank(kind) < 0 ? linkGroups(kind).map(x => refs(app, x.word, linked(app, e, x))) : []),
    refs(app, 'From', g.comesFrom(e), before(kind).length && alone(g, e) ? `Not linked to ${andList(before(kind).map(k => KINDS[k].many)).replace(' and ', ' or ')} yet` : ''),
    refs(app, 'Then', g.follows(e), missing ? `No ${kind === 'system' ? 'function or part' : KINDS[next].one} yet` : ''));
  if (errors?.length) box.append(el('ul', { className: 'issues' }, ...errors.map(f => el('li', { className: 'bad', textContent: 'Fix: ' + f.text }))));
  return box;
}

/* A step inside a function. Innoslate draws the action diagram from these, in order of when they were added. */
function step(app, parent) {
  const { S } = app.ctx, n = app.ctx.g.children(parent).length + 1;
  window.Kit.form(app, { kind: 'functions', links: [{ rel: S.relation('decomposes').id, to: parent.id }], preset: { number: parent.number ? `${parent.number}.${n}` : '' } });
}

function stage(kind) {
  return (host, app, params) => {
    const { g } = app.ctx, K = KINDS[kind], all = g.lists[kind], st = app.state[kind] ??= { filter: 'all', query: '', doc: 'all' };
    if (params.filter) { st.filter = params.filter; delete params.filter; }
    const up = before(kind), isTest = kind === 'tests' || kind === 'validation', next = NEXT[kind];
    const open = e => g.leaves([e]).length && !g.reaches(e, g.NEXT[kind] ?? []);
    const filters = [['all', 'All', () => true],
      ...(up.length ? [['alone', 'Not linked back', e => alone(g, e)]] : []),
      ...(next ? [['open', kind === 'system' ? 'Nothing carries it out' : `No ${KINDS[next].one}`, open]] : []),
      ...(kind === 'requirements' || kind === 'system' ? [['unchecked', 'No check', e => g.leaves([e]).length && !g.reaches(e, g.CHECKED)]] : []),
      ...(isTest ? [['waiting', 'Not run', e => !['Passed', 'Failed'].includes(g.status(e))], ['failed', 'Failed', e => g.status(e) === 'Failed'], ['passed', 'Passed', e => g.status(e) === 'Passed']] : []),
      ...(all.some(e => e.draft) ? [['draft', 'Not saved yet', e => e.draft]] : [])];
    const side = BESIDE[kind], home = Object.keys(BESIDE).find(k => BESIDE[k] === kind);
    const later = st.filter === 'wording';   // that filter is known once the wording has been checked
    if (!filters.some(f => f[0] === st.filter)) st.filter = 'all';

    const screens = { functions: ['diagrams', 'Diagrams in Innoslate'], parts: ['diagrams', 'Diagrams in Innoslate'], tests: ['test-center', 'Test Center in Innoslate'], validation: ['test-center', 'Test Center in Innoslate'] }[kind];
    host.append(pageHead(K.title, K.what,
      kind === 'needs' || kind === 'requirements' ? el('button', { type: 'button', textContent: 'Write several at once', onclick: () => app.openWrite({ action: kind === 'needs' ? 'addneed' : 'addreq' }) }) : null,
      side ? el('button', { type: 'button', textContent: `${KINDS[side].title} (${fmtNum(g.lists[side].length)})`, onclick: () => app.go(side) }) : null,
      home ? el('button', { type: 'button', textContent: `Back to ${KINDS[home].title.toLowerCase()}`, onclick: () => app.go(home) }) : null,
      screens ? el('button', { type: 'button', textContent: screens[1], onclick: () => app.screen(screens[0]) }) : null,
      el('button', { type: 'button', className: 'main', id: 'add', textContent: `Add ${K.one}`, onclick: () => app.create(kind) })));

    const body = el('div', { className: 'panel' });
    host.append(body);
    if (!all.length) {
      const prev = up.at(-1) ?? null, ready = !up.length || up.some(k => g.lists[k].length);
      body.append(el('div', { className: 'first' }, el('h2', { textContent: `No ${K.many} yet` }),
        el('p', { textContent: ready ? `Example: ${K.nameExample ? K.nameExample + '. ' : ''}${K.example}` : `Write ${andList(up.map(k => KINDS[k].many)).replace(' and ', ' or ')} first, so each ${K.one} has something to come from.` }),
        ready ? el('button', { type: 'button', className: 'main', textContent: `Add your first ${K.one}`, onclick: () => app.create(kind) }) : el('button', { type: 'button', className: 'main', textContent: `Go to ${KINDS[prev].title.toLowerCase()}`, onclick: () => app.go(prev) })));
      return;
    }

    const tabs = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Show' } }), list = el('div', { className: 'rows' });
    const search = el('input', { type: 'search', id: 'q', value: st.query, placeholder: 'Number or word', attrs: { 'aria-label': `Search ${K.many}` } });
    const docs = [...new Set(all.map(g.docOf).filter(Boolean))];
    const doc = docs.length > 1 ? window.Kit.select([['all', 'All documents'], ...docs.map(d => [d.id, title(d)])], st.doc, { attrs: { 'aria-label': 'Document' } }) : null;
    let wording = new Map();
    const draw = say => {
      tabs.replaceChildren(...filters.map(([id, label, test]) => { const n = all.filter(test).length; return el('button', { type: 'button', textContent: `${label} (${fmtNum(n)})`, onclick: () => { st.filter = id; draw(true); }, attrs: { 'aria-pressed': String(st.filter === id) } }); }));
      const test = filters.find(f => f[0] === st.filter)[2], words = st.query.toLowerCase().split(/\s+/).filter(Boolean);
      const hit = all.filter(e => test(e) && (st.doc === 'all' || String(g.docOf(e)?.id) === st.doc) && words.every(w => (title(e) + ' ' + textOf(e)).toLowerCase().includes(w)));
      // children follow their parent, so a breakdown reads top to bottom
      const inHit = new Set(hit), placed = new Set(), order = [];
      const place = (e, depth) => { if (placed.has(e) || !inHit.has(e)) return; placed.add(e); order.push([e, depth]); g.children(e).forEach(c => place(c, depth + 1)); };
      hit.filter(e => !g.parents(e).some(p => inHit.has(p))).forEach(e => place(e, 0)); hit.forEach(e => place(e, 0));
      renderPaged(list, order, el('p', { className: 'quiet', textContent: 'Nothing here with these filters.' }), ([e, depth]) => row(app, kind, e, depth, wording.get(e.id)), { onAnnounce: app.announce });
      if (say) app.announce(`Showing ${count(order.length, K.one, K.many)}.`);
    };
    let timer;
    search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { st.query = search.value; draw(true); }, 120); };
    if (doc) doc.onchange = () => { st.doc = doc.value; draw(true); };
    body.append(el('div', { className: 'cov-controls' }, tabs, el('div', { className: 'controls-end' }, doc, all.length > 8 ? search : null)), list);
    draw();
    if (K.wording) connector.check({ rows: all.map(e => ({ text: textOf(e), rationale: '1', need: '1' })) }).then(({ rows }) => {
      wording = new Map(all.map((e, i) => [e.id, rows[i].filter(f => f.level === 'error')]));
      const bad = e => wording.get(e.id)?.length;
      if (all.some(bad)) { filters.push(['wording', 'Wording to fix', bad]); if (later) st.filter = 'wording'; draw(); }
    });
  };
}

window.Views = Object.assign(window.Views ?? {}, Object.fromEntries([...CHAIN, ...Object.values(BESIDE)].map(k => [k, stage(k)])));
window.Kit.beside = BESIDE;
})();
