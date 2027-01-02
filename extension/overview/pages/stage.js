// One page per stage, from user needs to validation, and one for each kind that sits beside a stage. All are drawn by the same code.
// Two views of the same items: beside what they come from (linked.js), or as a plain list, one document after the other.
(() => {
const { el, plainBtn, count, renderPaged, fmtNum } = window.OverviewUI;
const { CHAIN, KINDS, PAGES, fromOf, linkFor, rank, kindOn, wordsOf, srcOn } = window.Chain;
const { title, short, textOf, nameOf, ownName, mark, pageHead, refs, andList, linkGroups, relId, byNumber, icon, iconBtn, wordBtn, headBtn, itemActs, select } = window.Kit;

/* The stage a new item here answers, and the one that answers it, by the links in the registry. */
const before = kind => CHAIN.filter(k => k !== kind && (rank(kind) < 0 || rank(k) < rank(kind)) && linkFor(kind, k));
const NEXT = { needs: 'requirements', requirements: 'system', system: 'functions', functions: 'parts', checks: 'tests' };
const linkedBy = (app, e, { rel, kinds }) => { const { g, S } = app.ctx, id = relId(S, rel); return [...new Set(e.rels.filter(r => r.relationId === id).map(r => g.byId.get(r.targetId)).filter(x => x && kinds.includes(g.kind(x))))].sort(byNumber); };
/* Kinds that sit beside a stage. Notes and scenarios have a line of their own in the list, the others are a tab of that stage (flow.js). */
const BESIDE = { needs: 'notes', requirements: 'scenarios', functions: 'flows', parts: 'connections' };
const isSub = page => kindOn(page) === 'system' && wordsOf(page).level === 3, nextOf = page => 'next' in wordsOf(page) ? wordsOf(page).next : NEXT[kindOn(page)];
/* On the standard a system requirement is met by a subsystem. Functions meet the requirements below it. */
const byPart = (g, page) => g.strict && page === 'system', toPart = (app, e) => window.Kit.review.editAt(app, e, 'Met by');
const isTest = kind => kind === 'tests' || kind === 'validation';
const VIEW = 'stage-view', viewed = () => { try { return localStorage.getItem(VIEW); } catch { return null; } };

/* What the items here come from: what the student picked, or the usual one. A choice made while the project was empty does not stick once there is something to come from. */
const sourceOf = (app, page, st) => st.src && (st.srcPicked || app.ctx.g.lists[st.src].length) ? st.src : app.ctx.g.strict && page === 'functions' ? 'scenarios' : window.Linked.usual(app, page);   // on the standard a function is a step of a scenario
/* What is wrong with an item: its number and name first, then its wording. One line, and the rest on request. */
function problems(app, e, wording) {
  if (app.ctx.g.unfilled(e)) return el('ul', { className: 'issues' }, el('li', { className: 'line bad' }, icon('alert'), el('span', { textContent: 'Nobody has filled this in yet. Innoslate wrote the sentence, but the real value is still missing.' })));
  const found = [...(window.Naming?.of?.(app.ctx.g, e) ?? []).map(f => ({ bad: f.level === 'bad', say: f.say })), ...(wording.get(e.id) ?? []).map(f => ({ bad: true, say: f.text }))];
  if (!found.length) return null;
  const line = f => el('li', { className: 'line ' + (f.bad ? 'bad' : 'warn') }, icon('alert'), el('span', { textContent: f.say })), list = el('ul', { className: 'issues' }, line(found[0]));
  if (found.length > 1) list.firstChild.append(el('button', { type: 'button', className: 'plain', textContent: `and ${found.length - 1} more`, onclick: () => list.replaceChildren(...found.map(line)), attrs: { 'aria-label': `Show ${found.length - 1} more for ${short(e)}` } }));
  return list;
}
/* What a card of a subsystem requirement says besides its text: the type, which subsystem meets it, and where its number comes from. What is missing here is what Missing links looks for. */
const typed = (g, e) => g.labels(e).some(l => PAGES.subsystem.labels.includes(l));
const lacks = (app, id, e) => window.Gaps.find(app).find(x => x.rule.id === id && x.e === e);
function shared(app, e) {
  const { g } = app.ctx, met = [...new Set([...g.carriers(e), ...linkedBy(app, e, { rel: 'satisfied by', kinds: ['functions', 'connections'] })])], from = window.Linked.sourcesOf(g, e, ['studies', 'files']), names = l => l.map(x => el('button', { type: 'button', className: 'ref', dir: 'auto', textContent: title(x), onclick: () => app.open(x) })).flatMap((b, i) => i ? [', ', b] : [b]);
  const line = (word, list) => list.length ? el('p', { className: 'small refs' }, el('span', { className: 'quiet', textContent: word + ' ' }), ...names(list)) : null;
  const gap = (id, words, label) => { const x = lacks(app, id, e); return x ? el('p', { className: 'line small warn' }, el('span', { textContent: words }), iconBtn('link', `Link ${short(e)} to ${label}`, () => x.rule.fix(app, e), { tip: 'Link it', className: 'go small-btn' })) : null; };
  return { type: g.labels(e).filter(l => KINDS.system.labels.includes(l)).map(window.Chain.ownLabel).join(', '), lines: [typed(g, e) ? null : el('p', { className: 'line small warn' }, el('span', { textContent: 'No type' }), iconBtn('edit', `Set the type of ${short(e)}`, () => window.Kit.review.editAt(app, e, 'Type'), { tip: 'Set the type', className: 'go small-btn' })), line('Met by', met), gap('A5', 'No subsystem', 'the subsystem that meets it'), line('Number from', from), gap('B10', 'No source for the number', 'where its number comes from')].filter(Boolean) };
}
/* What a run leaves to do: its evidence, and a question about a failure. */
function afterRun(app, e) {
  const { g } = app.ctx, run = ['Passed', 'Failed'].includes(g.result(e).status), by = relId(app.ctx.S, 'sourced by'), gap = (words, tip, go) => el('p', { className: 'line small warn' }, el('span', { textContent: words }), iconBtn('plus', `${tip} for ${short(e)}`, go, { tip, className: 'go small-btn' }));
  return [run && !e.rels.some(r => r.relationId === by && g.kind(g.byId.get(r.targetId) ?? {}) === 'files') ? gap('No evidence', 'Add evidence', () => app.create('files', [e])) : null, window.Kit.unasked(g, e) ? gap('No question about the failure', 'Add question', () => app.create('issues', [e])) : null].filter(Boolean);
}
/* What comes after an item, what is missing, and what can be done with it. Both views use this. */
function about(app, page, e, wording) {
  const kind = kindOn(page), sub = isSub(page), more = sub ? shared(app, e) : null;
  const { g } = app.ctx, next = nextOf(page), saved = !window.Draft.isNew(e.id), leaf = g.leaves([e]).length > 0, side = rank(kind) < 0;
  const missing = !sub && next && leaf && (byPart(g, page) ? !g.carriers(e).length : !g.reaches(e, g.NEXT[kind] ?? [next])), unchecked = leaf && ['requirements', 'system'].includes(kind) && !g.reaches(e, g.CHECKED), unproven = leaf && kind === 'needs' && !g.reaches(e, ['validation']);
  const none = kind === 'system' ? 'function or part' : next && KINDS[next].one, after = [...(kind === 'system' ? g.down(e).filter(x => g.pageOf(x) === 'subsystem') : []), ...g.follows(e).filter(x => !sub || !['functions', 'parts'].includes(g.kind(x)))], make = k => { const draw = window.Chain.isDrawn(g, k, kind), say = draw ? window.Diagrams.drawnWord(k, kind) : `Add ${KINDS[k].one}`; return iconBtn(draw ? 'diagrams' : 'plus', `${say} for ${short(e)}`, () => app.create(k, [e]), { tip: say, className: 'go small-btn' }); };
  /* Orange once the project has any of that kind. Before that it is work for later, not a mistake. */
  const gap = (words, k) => el('span', { className: `line small ${g.lists[k].length ? 'warn' : 'quiet'}` }, el('span', { textContent: words }), make(k));
  const to = [refs(app, '', after), missing ? byPart(g, page) ? el('span', { className: `line small ${g.on('subsystems').length ? 'warn' : 'quiet'}` }, el('span', { textContent: 'No subsystem' }), iconBtn('link', `Link ${short(e)} to the subsystem that meets it`, () => toPart(app, e), { tip: 'Link it', className: 'go small-btn' })) : gap(`No ${none}`, next) : null, unchecked ? gap('No check', 'checks') : null, !missing && !unchecked && unproven ? gap('No validation', 'validation') : null].filter(Boolean);
  return {
    status: isTest(kind) && leaf ? window.Rounds.text(g, e) : more?.type ? el('span', { className: 'small quiet', textContent: more.type }) : null, facts: more?.lines ?? (isTest(kind) && leaf && g.strict ? afterRun(app, e) : []), notes: problems(app, e, wording), to,
    next: to.length ? el('div', { className: 'it-foot' }, el('span', { className: 'line lead-to' }, icon('next'), el('span', { className: 'sr-only', textContent: 'Leads to ' })), ...to) : null,
    acts: [
      isTest(kind) ? wordBtn('record', 'Record result', () => app.record(e), { attrs: { 'aria-label': `Record result for ${title(e)}` } }) : null,
      isTest(kind) && g.strict && leaf ? iconBtn('open', `Record in Innoslate: ${title(e)}`, () => window.Kit.recordThere(app, e), { tip: 'Record in Innoslate' }) : null,
      ['functions', 'scenarios', 'parts'].includes(kind) && saved && (g.children(e).length || Object.keys(e.diagrams ?? {}).length) ? iconBtn('diagrams', `Open diagram for ${title(e)}`, () => app.go('diagrams', { item: e.id }), { tip: 'Diagram' }) : null,
      side ? null : iconBtn('story', `View story of ${title(e)}`, () => app.go('story', { item: e.id }), { tip: 'Story' }),
      fromOf(g, page) ? iconBtn('link', `Change what ${title(e)} comes from`, () => window.Linked.chooseSources(app, e), { tip: 'Change what it comes from' }) : null,
      iconBtn('edit', `Edit ${title(e)}`, () => app.edit(e), { tip: 'Edit' })].filter(Boolean),
  };
}

/* The name of a document above what it holds, with the way to add to it. */
const docHead = (app, page, d, n, own) => el('div', { className: 'doc-head', attrs: own && d ? { 'data-doc': String(d.id) } : {} }, el('h3', { className: 'doc-name', dir: 'auto' }, d ? title(d) : 'In no document', el('span', { className: 'quiet', textContent: ` ${fmtNum(n)}` })),
  own && d ? iconBtn('plus', `Add ${wordsOf(page).one} to ${title(d)}`, () => app.create(page, [], undefined, d.id), { tip: `Add ${wordsOf(page).one} here` }) : null, n ? null : el('p', { className: 'small quiet', textContent: 'Nothing in it yet.' }));

/* The plain list: one table, one document after the other, sections named where a file came in with them. idle: documents that hold nothing yet. */
function listed(app, page, hits, wording, idle = []) {
  const { g } = app.ctx, kind = kindOn(page), K = wordsOf(page), inHits = new Set(hits), placed = new Set(), docs = new Map(), side = rank(kind) < 0, from = fromOf(g, page) ?? [];
  for (const e of hits) { const d = g.docOf(e); docs.has(d) ? docs.get(d).push(e) : docs.set(d, [e]); }
  for (const d of idle) if (!docs.has(d)) docs.set(d, []);
  const order = [...docs].sort(([a], [b]) => (!a - !b) || (a ? byNumber(a, b) || a.id - b.id : 0)), lines = [], own = K.doc && !app.grouped(kind), many = own || order.length > 1;
  const place = (e, depth) => { if (placed.has(e) || !inHits.has(e)) return; placed.add(e); lines.push({ e, depth }); g.children(e).forEach(c => place(c, depth + 1)); };
  for (const [d, list] of order) {
    if (many) lines.push({ head: true, doc: d, n: list.length }); let section = null;
    for (const e of list) if (!placed.has(e) && !g.parents(e).some(p => inHits.has(p))) { const p = g.parents(e).find(p => g.kind(p) === 'headings'); if (p && p !== section) lines.push({ section: title(p) }); section = p ?? null; place(e, 0); }
    list.forEach(e => place(e, 0));
  }
  const box = el('div', { className: 'tbl' + (from.length ? '' : ' no-from') });
  const build = x => {
    if (x.head) return docHead(app, page, x.doc, x.n, own);
    if (x.section) return el('p', { className: 'small quiet section-name', textContent: x.section });
    const { e, depth } = x, f = about(app, page, e, wording), named = K.nameExample || ownName(e) ? nameOf(e) : '', text = textOf(e), src = from.length ? window.Linked.sourcesOf(g, e, from) : [];
    const n = el('article', { className: 'tr' + (depth ? ' child' : ''), attrs: { 'data-id': String(e.id) } },
      el('div', { className: 'td-main' }, el('div', { className: 'row-id' }, el('button', { type: 'button', className: 'open', dir: 'auto', onclick: () => app.open(e), attrs: { 'aria-label': `Open ${title(e)}` } }, el('span', { className: 'num', textContent: e.number || (named ? '' : 'No number') }), named ? (e.number ? ' ' : '') + named : ''), ...[f.status, mark(e)].filter(Boolean)),
        text && text !== named ? el('p', { className: 'it-text clamp', dir: 'auto', textContent: text }) : null, ...f.facts, f.notes, ...(side ? linkGroups(kind).filter(x => !x.kinds.some(k => from.includes(k))).map(x => refs(app, x.word, linkedBy(app, e, x))) : [])),
      from.length ? el('div', { className: 'td-from' }, el('span', { className: 'td-name small quiet', textContent: 'From' }), src.length ? refs(app, '', src) : g.alone(e) ? el('span', { className: 'line small warn' }, el('span', { textContent: 'None' }), iconBtn('link', `Link ${short(e)} to what it comes from`, () => window.Linked.chooseSources(app, e), { tip: 'Link it to what it comes from', className: 'go small-btn' })) : null) : null,
      el('div', { className: 'td-to' }, f.to.length ? el('span', { className: 'td-name small quiet', textContent: 'To' }) : null, ...f.to),
      el('div', { className: 'td-acts' }, ...f.acts.filter((b, i) => !(from.length && b.dataset.tip === 'Change what it comes from' && !src.length))));
    if (depth) n.style.setProperty('--depth', Math.min(depth, 5));
    return n;
  };
  const rows = el('div', { className: 'tbody' });
  renderPaged(rows, lines, el('p', { className: 'quiet', textContent: 'Nothing matches those filters.' }), build, { onAnnounce: app.announce, counts: x => !!x.e });
  if (lines.length) box.append(el('div', { className: 'tr th small quiet', attrs: { 'aria-hidden': 'true' } }, el('span', { textContent: K.title }), from.length ? el('span', { textContent: 'Comes from' }) : null, el('span', { textContent: NEXT[kind] || kind === 'needs' ? 'Leads to' : '' }), el('span')));
  box.append(rows); return box;
}

/* The one line that says what is missing on this page, with the way to do it. Home asks the same nextSteps, so the two never disagree. other: what the page itself found, which comes first. */
function nextHere(app, kind, other) {
  const { g } = app.ctx, blank = g.on(kind).find(g.unfilled), s = [...g.overall(), g.splits()].find(x => x.kind === kind), lacks = s?.missing[0], path = window.Flow.PATH.map(p => p[0]);
  const K = wordsOf(kind), add = (t, ...on) => ({ title: t, button: `Add ${K.one}`, go: () => app.create(kind, on) });
  /* A page of one box of the process map asks the map what is missing in it. */
  const box = g.strict || PAGES[kind] && !s ? window.ProcessMap.of(app, kind) : null, owed = box?.lack[0], mend = owed && { title: `${short(owed.e)} ${owed.rule.name(1)}`, button: window.Gaps.buttonOf(owed.rule, g, owed.e), go: () => owed.rule.fix(app, owed.e) };
  /* With nothing to link to yet, that comes first. */
  const from = PAGES[kind] && !g.on(kind).length ? window.Chain.fromOf(g, kind)?.map(k => window.Chain.srcOn(kind, k)) : null, before = from?.length && !from.some(k => g.on(k).length) ? { title: `Add a ${wordsOf(from[0]).one} first`, button: `Go to ${wordsOf(from[0]).many}`, go: () => app.go(from[0]) } : null;
  const step = before ?? (s?.failed.length ? null : other) ?? mend ?? box?.owes ?? window.NextSteps(app, kind)[0] ?? (!(kind === 'people' ? window.Stakeholders.all(g) : g.on(kind)).length ? add(`Add first ${K.one}`) : blank ? { title: `Fill in ${title(blank)}`, button: 'Fill it in', go: () => app.edit(blank) } : !lacks ? null : !window.Chain.isOff(g, kindOn(kind), g.kind(lacks), undefined, lacks) ? add(`Add a ${K.one} for ${title(lacks)}`, lacks)
    : g.levelOf(lacks) === 1 ? { title: `Add a system requirement for ${title(lacks)}`, button: 'Add system requirement', go: () => app.create('system', [lacks]) } : { title: `Link ${title(lacks)} to the subsystem that meets it`, button: 'Link it', go: () => toPart(app, lacks) });
  if (!step && s?.open.length) return el('p', { className: 'next-here quiet', id: 'next-here', textContent: 'Reading results' });   // the rounds are not read yet
  const order = window.Flow.ORDER.includes(kind) ? window.Flow.ORDER : path, after = order[order.indexOf(window.Flow.homeOf(kind)) + 1], way = step ?? (after ? { button: wordsOf(after)?.title ?? window.Flow.titleOf(after), go: () => app.go(after) } : { button: 'What to hand in', go: () => app.go('handin') });
  return el('p', { className: 'next-here', id: 'next-here' }, el('span', { dir: 'auto' }, el('b', { textContent: step ? 'Next here: ' : g.strict ? 'Nothing due now. ' : 'Nothing missing here. ' }), step ? `${step.title.replace(/\.$/, '')}.` : 'Next:'), ' ', step ? plainBtn(way.button, way.go, undefined, true) : el('button', { type: 'button', className: 'plain', textContent: way.button, onclick: way.go }));
}

/* What belongs on a page but is another kind: the connections of a context diagram, and the stakeholders that are drawn as parts. */
function besides(app, page) {
  const { g } = app.ctx, through = page === 'context'; if (!through && page !== 'people') return null;
  const list = through ? g.lists.connections.filter(g.crosses) : g.lists.parts.filter(e => ['Personnel', 'Organization'].some(l => g.labels(e).includes(l)));
  if (!list.length && (!through || !g.on(page).length)) return null;
  return el('section', { className: 'panel', id: 'beside' }, el('div', { className: 'sechead' }, el('h2', { textContent: through ? 'What passes between them and the system' : 'Drawn as parts' }), through ? el('div', { className: 'row-acts' }, wordBtn('plus', 'Add connection', () => app.create('connections'))) : null),
    list.length ? el('div', { className: 'rows' }, ...[...list].sort(byNumber).map(e => window.Kit.row({ id: e.id, name: [el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.open(e) }), mark(e)], text: textOf(e) === nameOf(e) ? '' : textOf(e), acts: itemActs(app, e) }))) : el('p', { className: 'small quiet', textContent: 'Nothing yet.' }));
}

/* page: a kind, or a page that lists part of one. */
function stage(page) {
  const kind = kindOn(page), sub = isSub(page), own1 = PAGES[page] && page !== 'subsystem';
  return (host, app, params) => {
    const { g } = app.ctx, K = wordsOf(page), all = g.on(page), st = app.state[page] ??= { filter: 'all', query: '', doc: 'all' }, from = fromOf(g, page) ?? [];
    if (page === 'people' && g.strict) return window.Stakeholders.view(host, app, { next: nextHere(app, page), beside: besides(app, page) });
    if (params.filter) { st.filter = params.filter; delete params.filter; }
    const up = own1 ? from.map(k => srcOn(page, k)) : sub ? from : g.strict && page === 'functions' ? ['scenarios'] : before(kind), next = nextOf(page), src = from.length ? st.src = sourceOf(app, page, st) : null, both = src && from.some(k => g.lists[k].length);
    /* Work that was never linked would only show as a page of empty places, so it opens as a list and says so. */
    const joined = both && all.some(e => window.Linked.sourcesOf(g, e, from).length), apart = both && all.length > 20 && !joined;
    const view = both ? st.view ?? (apart ? 'list' : viewed() ?? 'linked') : 'list', turn = v => { st.view = v; st.shown = 0; try { localStorage.setItem(VIEW, v); } catch { /* it lasts as long as the page */ } app.refresh(); document.getElementById(`view-${v}`)?.focus(); };
    const open = e => sub ? !!lacks(app, 'A5', e) : byPart(g, page) ? g.leaves([e]).length && !g.carriers(e).length : g.leaves([e]).length && !g.reaches(e, g.NEXT[kind] ?? []);
    const leaf = e => g.leaves([e]).length > 0, shows = e => leaf(e) ? g.result(e).status : '';   // a test that only holds others has no result of its own
    const by = window.Kit.relId(app.ctx.S, 'sourced by'), sourced = e => e.rels.some(r => r.relationId === by && g.kind(g.byId.get(r.targetId) ?? {}) === 'files');
    /* The groups of the test plan are its phases. */
    const phases = isTest(kind) ? [...new Set(all.map(e => g.groupOf(e)).filter(Boolean))].sort(window.Kit.byNumber) : [], within = (e, id) => String(g.groupOf(e)?.id) === id;
    const filters = [['all', 'All', () => true],
      ...(from.length ? [['alone', 'Not linked', e => rank(kind) < 0 ? !window.Linked.sourcesOf(g, e, from).length : g.alone(e)]] : []),
      ...(all.some(g.unfilled) ? [['blank', 'Never filled in', g.unfilled]] : []),
      ...(kind === 'needs' ? [['loose', 'No evidence', e => g.leaves([e]).length && !g.grounded(e)]] : []),
      ...(next ? [['open', sub || byPart(g, page) ? 'No subsystem' : kind === 'system' ? 'No function or part' : `No ${KINDS[next].one}`, open]] : []),
      ...(kind === 'requirements' || kind === 'system' ? [['unchecked', 'No check', e => g.leaves([e]).length && !g.reaches(e, g.CHECKED)]] : []),
      ...(sub ? [['type', 'No type', e => !typed(g, e)], ['number', 'Number with no source', e => !!lacks(app, 'B10', e)]] : []),
      ...(isTest(kind) ? [['waiting', 'Not run', e => shows(e) === 'Not Run'], ['held', 'Blocked or in progress', e => !['Passed', 'Failed', 'Not Run', ''].includes(shows(e))], ['failed', 'Failed', e => shows(e) === 'Failed'], ['passed', 'Passed', e => shows(e) === 'Passed'], ['again', 'Not run since the last round', e => leaf(e) && !!g.result(e).round],
        ['proof', 'Passed, no evidence', e => shows(e) === 'Passed' && !sourced(e)], ['unready', 'No setup or expected result', e => leaf(e) && ['Set Up', 'Expected Result'].some(n => !g.attr(e, n))]] : []),
      ...(kind === 'parts' && ['tests', 'validation'].some(k => g.lists[k].some(e => ['Passed', 'Failed'].includes(shows(e)))) ? [['undrawn', 'No design file', e => !g.isOutside(e) && !g.isSystem(e) && !sourced(e)]] : []),   // once something has been built and tried
      ...(all.some(e => e.draft) ? [['draft', 'In draft', e => e.draft]] : [])].filter(f => !(kind === 'needs' && f[0] === 'alone'));
    const box = own1 ? window.ProcessMap.of(app, page) : null, drawn = ['functions', 'scenarios', 'parts', 'connections'].includes(kind);
    const bare = !all.length && !(both && view === 'linked');   // then the button in the middle of the page is the one to press
    const later = st.filter === 'wording';   // that filter is known once the wording has been checked
    if (!later && st.filter !== 'gaps' && !filters.some(f => f[0] === st.filter)) st.filter = 'all';


    const chosen = () => K.doc && !app.grouped(kind) && st.doc !== 'all' ? st.doc : null;   // the document that is shown is the one to add to
    host.append(pageHead(K.title, K.what,
      drawn ? headBtn('diagrams', box?.draw ? 'Open diagram' : 'Diagrams', () => (box?.draw ?? (() => app.go('diagrams')))(), undefined, true) : null,
      isTest(kind) ? headBtn('open', 'Test Center', () => app.screen('test-center'), 'Open Test Center in Innoslate', true) : null,
      ...window.Kit.fileIcons(app, page, () => shown(), { top: true }),
      wordBtn('several', 'Add several', () => window.Kit.several(app, page, null, { doc: chosen() })),
      wordBtn('plus', `Add ${K.one}`, () => both && view === 'linked' ? window.Linked.write(app, page, null, st) : app.create(page, [], undefined, chosen() ?? undefined), { className: bare ? '' : 'main', id: 'add' })));

    if (bare) {
      const prev = up.at(-1) ?? null, ready = kind === 'connections' ? g.lists.parts.length > 1 : !up.length || up.some(k => g.on(k).length);
      host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, icon(window.Kit.pageIconOf(page)), el('h2', { textContent: `No ${K.many} yet` }),
        el('p', { textContent: ready ? `Example: ${K.nameExample ? K.nameExample + '. ' : ''}${K.example}` : kind === 'connections' ? 'Add two parts first so you can connect them.' : `Add ${andList(up.map(k => wordsOf(k).many)).replace(' and ', ' or ')} first, so each ${K.one} has something to link back to.` }),
        ready ? wordBtn('plus', `Add first ${K.one}`, () => app.create(page), { className: 'main' }) : el('button', { type: 'button', className: 'main', textContent: `Go to ${wordsOf(prev).title.toLowerCase()}`, onclick: () => app.go(prev) }))));
      const also = besides(app, page); if (also) host.append(also);
      return;
    }

    const tabs = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Filter' } }), list = el('div', { className: view === 'list' ? 'panel' : 'lk-box' });
    const search = el('input', { type: 'search', id: 'q', value: st.query, placeholder: 'Number or word', attrs: { 'aria-label': `Search ${K.many}` } });
    /* Pages that share a kind share its documents too. Each names only its own. */
    const mine = d => kind === 'notes' ? g.namesPeople(d) === (page === 'people') : kind === 'checks' && K.level ? (g.docLevel(d) || 2) === K.level : kind !== 'system' || (g.docLevel(d) === 3) === sub;
    const own = K.doc && !app.grouped(kind), docs = [...new Set([...all.map(g.docOf).filter(Boolean), ...(own ? g.docsFor(kind, false).filter(mine) : [])])].sort(g.byLevel);
    if (st.doc !== 'all' && !docs.some(d => String(d.id) === st.doc)) st.doc = 'all';
    const doc = docs.length > 1 ? select([['all', 'All documents'], ...docs.map(d => [d.id, title(d)])], st.doc, { attrs: { 'aria-label': 'Document' } }) : null;
    if (!phases.some(p => String(p.id) === st.phase)) st.phase = 'all';
    const phase = phases.length > 1 ? select([['all', 'All phases'], ...phases.map(p => [p.id, title(p)])], st.phase, { attrs: { 'aria-label': 'Phase' } }) : null;
    let wording = new Map(), hits = all; const shown = () => hits, gaps = both && view === 'linked' ? window.Linked.gapCount(app, page, src) : 0;
    const draw = told => {
      const button = (id, label, n) => el('button', { type: 'button', textContent: `${label} (${fmtNum(n)})`, onclick: () => { st.filter = id; st.shown = 0; draw(true); tabs.querySelector('[aria-pressed=true]').focus(); }, attrs: { 'aria-pressed': String(st.filter === id) } });
      tabs.replaceChildren(...filters.map(([id, label, test]) => [id, label, all.filter(e => test(e) && (st.phase === 'all' || within(e, st.phase))).length]).filter(([id, , n]) => n || id === 'all' || id === st.filter).map(f => button(...f)));
      if (gaps || st.filter === 'gaps') tabs.children[0].after(button('gaps', `${wordsOf(srcOn(page, src)).title} with none`, gaps));
      const test = (filters.find(f => f[0] === st.filter) ?? filters[0])[2], words = st.query.toLowerCase().split(/\s+/).filter(Boolean);
      hits = all.filter(e => test(e) && (st.phase === 'all' || within(e, st.phase)) && (st.doc === 'all' || String(g.docOf(e)?.id) === st.doc) && words.every(w => (title(e) + ' ' + textOf(e)).toLowerCase().includes(w)));
      const idle = own && st.filter === 'all' && !words.length ? docs.filter(d => (st.doc === 'all' || String(d.id) === st.doc) && !g.lists[kind].some(e => g.docOf(e) === d)) : [];
      /* Beside what they come from, the items of one document stand in several places. So the documents are named above them, and picking one shows it alone. */
      const inside = d => all.filter(e => g.docOf(e) === d).length, lone = docs.find(d => String(d.id) === st.doc);
      const named = view === 'linked' && own ? lone ? docHead(app, page, lone, inside(lone), own) : docs.length > 1 ? el('p', { className: 'docs-line' }, el('span', { className: 'quiet', textContent: 'Documents: ' }), ...docs.map(d => el('span', {}, el('button', { type: 'button', className: 'plain', dir: 'auto', textContent: title(d), onclick: () => { doc.value = String(d.id); doc.onchange(); doc.focus(); } }), el('span', { className: 'quiet', textContent: ` ${fmtNum(inside(d))}` })))) : null : null;
      list.replaceChildren(...[named].filter(Boolean), view === 'list' ? listed(app, page, hits, wording, idle) : window.Linked.linked(app, page, src, hits, st, { foot: e => about(app, page, e, wording), narrowed: st.filter !== 'all' || st.doc !== 'all' || !!words.length, empty: !!lone && !inside(lone) }));
      if (told) app.announce(`Showing ${count(hits.length, K.one, K.many)}.`);
    };
    let timer;
    search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { st.query = search.value; st.shown = 0; draw(true); }, 150); };
    if (phase) phase.onchange = () => { st.phase = phase.value; st.shown = 0; draw(true); };
    if (doc) doc.onchange = () => { st.doc = doc.value; st.shown = 0; draw(true); };
    const views = both ? el('div', { className: 'views', attrs: { role: 'group', 'aria-label': 'View' } }, ...[['linked', 'Beside what they come from'], ['list', 'As a list']].map(([v, words]) => iconBtn(v, words, () => turn(v), { id: `view-${v}`, attrs: { 'aria-pressed': String(v === view) } }))) : null;
    const lone = from.length && !both && kind !== 'needs' ? { title: `Add ${andList(from.map(k => KINDS[k].many)).replace(' and ', ' or ')}, so ${all.length === 1 ? `this ${K.one} has` : `these ${K.many} have`} something to come from`, button: `Add ${KINDS[src].one}`, go: () => app.create(src) } : null;
    const loose = apart && view === 'list' ? { title: `None of the ${fmtNum(all.length)} ${K.many} is linked to ${andList(from.map(k => `a ${KINDS[k].one}`)).replace(' and ', ' or ').replace(/\ba (?=[aeio])/g, 'an ')} yet`, button: 'Link them', go: () => turn('linked') } : null;
    let beside = null; const { S } = app.ctx;
    if (kind === 'requirements' && all.length && S.label('Assumption', S.classId('Statement')) != null) {
      const given = g.lists.notes.filter(g.given).sort(window.Graph.byNumber), more = label => wordBtn('plus', `Add ${label.toLowerCase()}`, () => window.Kit.assume(app, label));
      beside = el('section', { className: 'panel', id: 'given' }, el('div', { className: 'sechead' }, el('h2', { textContent: 'Assumptions and constraints' }), el('div', { className: 'row-acts' }, more('Assumption'), more('Constraint'))), ...(given.length ? [el('div', { className: 'rows' }, ...given.map(e => window.Kit.row({ id: e.id, name: [el('button', { type: 'button', className: 'open', dir: 'auto', textContent: `${e.number} ${textOf(e)}`.trim(), onclick: () => app.open(e) }), mark(e)], main: [el('p', { className: 'small quiet', textContent: g.labels(e).filter(l => ['Assumption', 'Constraint'].includes(l)).join(', ') })], acts: itemActs(app, e) })))] : [el('p', { className: 'quiet', textContent: 'None yet. Write down what you take as given.' })]));
    }
    beside ??= besides(app, page);
    if (kind === 'scenarios' && g.strict) {
      const kinds = all.map(e => window.Kit.opening(kind, textOf(e)).said.Kind ?? textOf(e).split(/[.\n]/)[0]), n = k => kinds.filter(x => x.toLowerCase().includes(k.split(' ')[0].toLowerCase())).length, none = window.Chain.SCENARIO_KINDS.filter(k => !n(k));
      host.append(el('p', { className: 'small', id: 'sc-kinds' }, window.Chain.SCENARIO_KINDS.filter(n).map(k => `${k}: ${n(k)}`).join(', '), none.length ? el('span', { className: 'warn', textContent: `${none.length < 5 ? '. ' : ''}No scenario yet for: ${none.join(', ').toLowerCase()}.` }) : '.'));
    }
    host.append(nextHere(app, page, lone ?? loose), ...(isTest(kind) ? window.Rounds.section(app, kind) : []), el('div', { className: 'bar' }, tabs, el('div', { className: 'controls-end' }, phase, doc, own ? wordBtn('documents', 'New document', () => window.Homes.create(app, { kind, of: sub ? 'doc:SUBSYS' : 'new', then: id => { if (view === 'linked') { st.doc = String(id); app.refresh(); } app.create(page, [], undefined, id); } })) : null, all.length > 8 ? search : null, views)), list, ...(beside ? [beside] : []));
    draw();
    if (K.wording) connector.check({ rows: all.map(e => ({ text: textOf(e), rationale: '1', need: '1' })) }).then(({ rows }) => {
      wording = new Map(all.map((e, i) => [e.id, g.unfilled(e) ? [] : window.Kit.faults(rows[i])]));
      const bad = e => wording.get(e.id)?.length;
      if (!host.contains(list)) return;
      if (all.some(bad)) { filters.push(['wording', 'Wording', bad]); if (later) st.filter = 'wording'; const typing = document.activeElement?.closest?.('.write'), c = st.compose; if (!typing) { const id = list.querySelector('.arrived')?.dataset.id; draw(); if (id) window.Kit.arrive(app, id); } else { st.compose = c; draw(); document.getElementById('cp-text')?.focus(); } } else if (later) { st.filter = 'all'; draw(); }
    });
  };
}

window.Views = Object.assign(window.Views ?? {}, Object.fromEntries([...CHAIN, ...Object.keys(PAGES), ...Object.values(BESIDE)].map(k => [k, stage(k)])));
window.Kit.beside = BESIDE;
})();
