// Missing links: which items nobody has linked yet, in one block for each kind, for a team meeting and just before a gate.
// RULES holds the searches of the standard v1.1 by their own names (A1 to A18, B1 to B12, matrices M7 to M15, list C9), worked out from the project that is already open.
// They go by what an item is and not by its number, so a second user needs document is counted like the first.
(() => {
const { $, el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, short, nameOf, textOf, pageHead, mark, select, icon, relId, byNumber } = window.Kit;

/* The gates, as the tabs name them. 0: a link that should be there from the day the item was written. */
const DUE = [[0, 'Due now', 'due now'], [2, 'By gate 2', 'by gate 2'], [3, 'By gate 3', 'by gate 3'], [4, 'By gate 4', 'by gate 4'], [5, 'By the final architecture', 'by the final architecture']];
/* The blocks: [id, title, one, many, icon] */
const BLOCKS = [
  ['needs', 'User needs', 'user need', 'user needs', 'needs'], ['level1', 'Stakeholder requirements', 'stakeholder requirement', 'stakeholder requirements', 'requirements'],
  ['level2', 'System requirements', 'system requirement', 'system requirements', 'system'], ['level3', 'Subsystem requirements', 'subsystem requirement', 'subsystem requirements', 'subsystem'],
  ['checks', 'Verification plan', 'check', 'checks', 'checks'], ['tests', 'Tests and validation', 'test', 'tests', 'tests'],
  ['scenarios', 'Scenarios', 'scenario', 'scenarios', 'scenarios'], ['functions', 'Functions', 'function', 'functions', 'functions'],
  ['parts', 'Parts', 'part', 'parts', 'parts'], ['connections', 'Connections', 'connection', 'connections', 'connections'],
  ['choices', 'Trade studies and decisions', 'study or decision', 'studies and decisions', 'studies'], ['risks', 'Risks and open questions', 'risk or question', 'risks and questions', 'risks'],
  ['rest', 'Files, notes and the rest', 'item', 'items', 'files'],
];
const BLOCK_OF = { needs: 'needs', checks: 'checks', tests: 'tests', validation: 'tests', scenarios: 'scenarios', functions: 'functions', parts: 'parts', connections: 'connections', studies: 'choices', decisions: 'choices', risks: 'risks', issues: 'risks', files: 'rest', notes: 'rest', flows: 'rest', measures: 'rest' };
const LEVELS = ['requirements', 'system'], WRITTEN = [...LEVELS, 'checks'];
const blockOf = (g, e) => LEVELS.includes(g.kind(e)) ? 'level' + g.levelOf(e) : BLOCK_OF[g.kind(e)];

/* What the rules ask of an item. */
function look(g, S) {
  const rel = Object.fromEntries(['caused by', 'result of', 'mitigated by', 'traced from', 'verifies'].map(n => [n, relId(S, n)])), ends = e => e.rels.map(r => [r.relationId, g.byId.get(r.targetId)]).filter(x => x[1]);
  const kinds = (...k) => k.flatMap(x => g.lists[x]), direct = (e, ...k) => ends(e).some(([, t]) => k.includes(g.kind(t)));
  /* An item with what it is a part of and the parts it has, on the same level: what one of them is linked to counts for all. */
  const kin = e => { if (g.strict) return [e]; const out = new Set([e]), k = g.kind(e), walk = (x, next) => next(x).forEach(y => { if (g.kind(y) === k && !out.has(y)) { out.add(y); walk(y, next); } }); walk(e, g.parents); walk(e, g.children); return [...out]; };
  const has = (e, ...k) => kin(e).some(x => direct(x, ...k)), labelled = (e, ...l) => g.labels(e).some(x => l.includes(x));
  const chosen = e => labelled(e, 'Selected Component'), whole = e => g.isSystem(e) || labelled(e, 'System'), ours = g.lists.parts.filter(e => !g.isOutside(e) && !whole(e));
  const subsystem = e => ours.includes(e) && !chosen(e) && (labelled(e, 'Subsystem') || g.parents(e).some(whole));
  const level = n => kinds(...LEVELS).filter(e => g.levelOf(e) === n), leaf = list => g.leaves(list);
  const linkedTo = (e, n) => ends(e).some(([, t]) => LEVELS.includes(g.kind(t)) && g.levelOf(t) === n);
  const carried = e => g.carriers(e).length > 0;
  const open = e => g.isOpen(e) && !window.Draft.isNew(e.id) && !/atlassian\.net/i.test(e.html);
  /* An OR, SYNC or LOOP block is an action in Innoslate too. It is named after the question it asks, and nobody performs it. */
  const block = e => /\?\s*$/.test(e.name) || /^(or|and|sync|loop)\b/i.test(e.name.trim());
  /* On the standard the link has to have the right name. In an older project any link to an earlier stage will do. */
  const named = (e, name, older) => g.strict ? e.rels.some(r => r.relationId === rel[name]) : older();
  /* What a subsystem does: the actions in its lane. */
  const lanes = () => (g.strict ? kinds('functions') : leaf(kinds('functions'))).filter(e => !block(e) && ends(e).some(([, t]) => subsystem(t)));
  return { g, S, rel, lanes, named, ends, kinds, direct, has, labelled, chosen, whole, ours, subsystem, level, leaf, linkedTo, carried, open, block, tbd: e => /\btbd\b/i.test(`${e.name} ${textOf(e)}`) };
}

const edit = where => (app, e) => window.Kit.review.editAt(app, e, where), add = (kind, adds = kind) => Object.assign((app, e) => app.create(kind, [e]), { adds }), tell = (n, one, many) => n === 1 ? one : many;
/* Which subsystem carries a system requirement is filled in in Innoslate's matrix M7 on a project that follows the standard. */
const allocate = where => (app, e) => app.ctx.g.strict ? app.go('matrix', { filter: 'M7' }) : window.Kit.review.editAt(app, e, where);
/* What closes a check: a validation when it is for stakeholder requirements only, and a test otherwise. */
const runOf = (g, e) => { const from = g.comesFrom(e); return from.length && from.every(r => g.kind(r) === 'requirements') ? 'validation' : 'tests'; };
/* id, when it is due (a number, or one for each item), what is wrong with n of them, why it matters, the button (words, or what gives them for one item), what it does, and find: the items. */
const RULES = [
  ['A4', 0, n => tell(n, 'has', 'have') + ' no source', "Link each one to the sentence it came from. Without a source, it's still a question to ask somebody.", 'Link a source', (app, e) => window.Kit.review.source(app, e),
    x => x.leaf(x.kinds('needs')).filter(e => !x.named(e, 'traced from', () => x.g.grounded(e)))],
  ['A1', 0, n => tell(n, 'does not say where it comes from', 'do not say where they come from'), "Link each one to the user need or requirement it answers. If there's none, ask yourselves why you need it.", 'Link it', edit('links'),
    x => x.kinds(...LEVELS).filter(e => !x.named(e, 'traced from', () => x.g.comesFrom(e).length || x.g.up(e).length))],
  ['A5', 0, n => tell(n, 'belongs', 'belong') + ' to no subsystem', 'Say which subsystem has to meet it.', 'Link it', edit('Met by'), x => x.level(3).filter(e => !x.carried(e))],
  ['A15', 0, n => tell(n, 'is', 'are') + ' not used in any scenario', 'Link it to a scenario where the system has to do this.', 'Link it', edit('Used in'),
    x => x.level(1).filter(e => x.labelled(e, 'Functional Requirement') && !x.has(e, 'scenarios'))],
  ['A9', 0, n => tell(n, 'says', 'say') + ' TBD, and no open question asks for the answer', 'Add an open question, so somebody goes and finds the answer.', 'Add question', add('issues'), x => x.kinds(...WRITTEN).filter(e => x.tbd(e) && !x.direct(e, 'issues'))],
  ['A16', 0, n => tell(n, 'has a number', 'have numbers') + ' the course does not use', 'Requirements start with SR, SYS or SUBSYS, and checks with VR. Searches in Innoslate miss anything else.', 'Change number', edit('Number'), x => x.kinds(...WRITTEN).filter(e => !/^(SR|SYS|SUBSYS|VR)\.\d/i.test(e.number.trim()))],
  ['A2', 0, n => tell(n, 'is', 'are') + ' for no requirement', "Link it to the requirement it's for.", 'Link it', edit('links'), x => x.kinds('checks').filter(e => !x.named(e, 'verifies', () => x.g.comesFrom(e).length || x.g.up(e).length))],
  ['A3', 0, n => tell(n, 'proves', 'prove') + ' nothing yet', 'Link it to the checks it closes.', 'Link it', edit('links'), x => x.leaf(x.kinds('tests', 'validation')).filter(e => !x.named(e, 'verifies', () => x.has(e, 'needs', ...WRITTEN)))],
  ['A10', 0, n => tell(n, 'meets', 'meet') + ' no requirement', 'Link it to what it was chosen to meet, or take it out of the design.', 'Link it', edit('links'), x => x.ours.filter(e => x.chosen(e) ? !x.direct(e, ...LEVELS) : !x.subsystem(e) && x.leaf([e]).length && x.g.alone(e))],
  ['A14', 0, n => tell(n, 'sits', 'sit') + ' in no subsystem', 'Put it inside the subsystem it belongs to.', 'Place it', edit('links'), x => x.ours.filter(e => x.chosen(e) && !x.g.parents(e).some(p => x.g.kind(p) === 'parts'))],
  ['A8', 0, n => tell(n, 'is', 'are') + ' about nothing', "Link it to what it settled: a study, a risk, a question, or the item it's about.", 'Link it', edit('links'),
    x => x.kinds('decisions').filter(e => !x.named(e, 'result of', () => x.ends(e).some(([r, t]) => r === x.rel['result of'] || !['documents', 'files', 'decisions'].includes(x.g.kind(t)))))],
  ['A6', 0, n => tell(n, 'is', 'are') + ' about nothing', 'Link it to what it threatens.', 'Link it', edit('links'), x => x.kinds('risks').filter(e => !about(x, e))],
  ['A7', 0, n => tell(n, 'is', 'are') + ' about nothing', "Link it to the item it's about.", 'Link it', edit('links'), x => x.kinds('issues').filter(e => !about(x, e))],
  ['A18', 0, n => tell(n, 'has', 'have') + ' no Jira ticket', 'The ticket says who looks after it and by when. A decision to accept the risk closes it too.', 'Go to risks', app => app.go('risks'), x => x.kinds('risks').filter(x.open)],
  ['A17', 0, n => tell(n, 'has', 'have') + ' no Jira ticket', 'The ticket says who finds the answer and by when.', 'Go to questions', app => app.go('risks'), x => x.kinds('issues').filter(x.open)],

  ['B1', 2, n => tell(n, 'has', 'have') + ' no requirement', 'Write a requirement, or drop the need.', 'Add requirement', add('requirements'), x => x.leaf(x.kinds('needs')).filter(e => !x.has(e, 'requirements'))],
  ['B3', 2, n => tell(n, 'calls', 'call') + ' on no requirement', 'Write what the system has to do in this situation.', 'Add requirement', add('requirements'), x => x.kinds('scenarios').filter(e => !x.g.parents(e).some(p => x.g.kind(p) === 'scenarios') && !x.has(e, ...LEVELS))],
  ['B4', (g, e) => g.levelOf(e) + 1, n => tell(n, 'has', 'have') + ' no check', "Without one, you can't show that it was met.", 'Add check', add('checks'), x => x.leaf(x.kinds(...LEVELS)).filter(e => !x.has(e, 'checks', 'tests', 'validation'))],
  ['B5', 3, n => tell(n, 'has', 'have') + ' no system requirement', "The concept doesn't cover it yet.", 'Add system requirement', add('system'), x => x.leaf(x.level(1)).filter(e => !x.has(e, 'system'))],
  ['B6', (g, e) => g.crosses(e) ? 3 : 4, n => tell(n, 'has', 'have') + ' no requirement', 'Say what has to pass through it, how fast and how much.', 'Add requirement', add('system', (g, e) => g.crosses(e) ? 'system' : 'subsystem'), x => x.kinds('connections').filter(e => !x.direct(e, ...LEVELS))],
  ['B7', 3, n => tell(n, 'has', 'have') + ' no decision', 'Write down what you picked and why.', 'Add decision', add('decisions'), x => x.kinds('studies').filter(e => !x.direct(e, 'decisions'))],
  ['B8', 4, n => tell(n, 'is', 'are') + ' not given to a subsystem', 'Say which parts carry it.', g => g.strict ? 'Open matrix M7' : 'Link it', allocate('Met by'), x => x.leaf(x.level(2)).filter(e => !x.carried(e))],
  ['B9', 4, n => tell(n, 'has', 'have') + ' no subsystem requirement', 'Split it into what each subsystem has to do.', 'Add requirement', add('subsystem'), x => x.level(2).filter(e => !x.linkedTo(e, 3))],
  ['B10', 4, n => tell(n, 'has a number', 'have numbers') + ' with no source', 'Link the study, report or standard the number came from.', 'Link it', edit('Number from'),
    x => [...x.level(2), ...x.level(3)].filter(e => (x.g.strict || !x.tbd(e)) && (x.labelled(e, 'Interface Requirement') || x.labelled(e, 'Performance Requirement') && (x.g.strict || /\d/.test(textOf(e)))) && !x.direct(e, 'studies', 'files'))],
  ['C9', 4, n => tell(n, 'is', 'are') + ' done by nobody', 'Say which part, person or outside system does it.', g => g.strict ? 'Open action diagram' : 'Add part', add('parts'), x => (x.g.strict ? x.kinds('functions').filter(e => !x.g.isTop(e)) : x.leaf(x.kinds('functions'))).filter(e => !x.block(e) && !x.has(e, 'parts'))],
  ['M15', 4, n => tell(n, 'has', 'have') + ' no requirement for the subsystem that does it', 'Write what that subsystem shall do.', 'Add requirement', add('subsystem'), x => x.lanes().filter(e => !x.has(e, ...LEVELS))],
  ['M7', 4, n => tell(n, 'carries', 'carry') + ' no system requirement', "Link it to the system requirements it carries, or ask why it's there.", g => g.strict ? 'Open matrix M7' : 'Link it', allocate('links'), x => x.ours.filter(e => x.subsystem(e) && !x.linkedTo(e, 2))],
  ['M9', 4, n => tell(n, 'has no requirements of its own', 'have no requirements of their own'), 'Write what it has to do.', 'Add requirement', add('subsystem'), x => x.ours.filter(e => x.subsystem(e) && !x.linkedTo(e, 3))],
  ['lead', 4, n => tell(n, 'has', 'have') + ' no owner in Jira', 'Its owner is the lead of the Jira component named after it, such as "AST.1.2 Power".', 'Open components in Jira', app => window.Jira.openComponents(app), (x, app) => window.Jira.subsystems(app).filter(e => { const c = window.Jira.componentOf(app, e); return c !== undefined && !c?.lead; })],
  ['M12', 4, n => tell(n, 'is', 'are') + ' not met by any chosen part', 'Link the part you picked for it.', 'Link it', edit('Met by'),
    x => x.level(3).filter(e => x.labelled(e, 'Performance Requirement') && !x.ends(e).some(([, t]) => x.chosen(t)))],
  ['B11', 5, n => tell(n, 'has', 'have') + ' no test', 'Link it to the run that closes it. One run can close many checks.', (g, e) => `Add ${KINDS[runOf(g, e)].one}`, Object.assign((app, e) => app.create(runOf(app.ctx.g, e), [e]), { adds: 'tests' }), x => x.leaf(x.kinds('checks')).filter(e => !x.has(e, 'tests', 'validation'))],
  ['B12', 5, n => tell(n, 'still says', 'still say') + ' TBD', 'Every number has to be there before you build.', 'Write it', (app, e) => app.edit(e), x => x.kinds(...WRITTEN).filter(e => x.tbd(e) && (x.g.strict || x.direct(e, 'issues')))],   // in an older project one without a question is only on A9; the standard counts it on both
].map(([id, due, name, why, button, fix, find]) => ({ id, due, name, why, button, fix, find }));
/* Where a block holds more than one kind of thing, a rule says which one it means. */
const NOUN = { A14: ['chosen part', 'chosen parts'], A8: ['decision', 'decisions'], A6: ['risk', 'risks'], A7: ['question', 'questions'], A18: ['open risk', 'open risks'], A17: ['open question', 'open questions'], B7: ['trade study', 'trade studies'], M7: ['subsystem', 'subsystems'], M9: ['subsystem', 'subsystems'], lead: ['subsystem', 'subsystems'] };
/* What a risk or a question is caused by. Older projects joined a risk to its study in another way. */
const about = (x, e) => x.named(e, 'caused by', () => x.ends(e).some(([r, t]) => r === x.rel['caused by'] || r !== x.rel['mitigated by'] && !['documents', 'files', 'decisions'].includes(x.g.kind(t))));
/* Linked to nothing at all. An item another rule already names is not told twice. */
const ALONE = { id: 'A13', due: 0, name: n => tell(n, 'is', 'are') + ' linked to nothing', why: 'Link it to what it belongs with, or delete it in Innoslate.', button: 'Link it', fix: (app, e) => app.edit(e) };
const FILED = ['Matrix', 'Slide Set', 'Presentation', 'Compilation'];

/* Everything that is missing: [{ rule, e, block, due }]. Worked out once for each state of the project. */
const cache = new WeakMap();
function find(app) {
  const { g, S } = app.ctx, { parts } = window.Jira.stateOf(app), was = cache.get(g); if (was && was.parts === parts) return was.all;   // parts: the components of Jira, which come later
  const x = look(g, S), told = new Set(), all = [];
  const put = (rule, e) => { told.add(e.id); all.push({ rule, e, block: blockOf(g, e), due: typeof rule.due === 'function' ? rule.due(g, e) : rule.due }); };
  for (const rule of RULES) for (const e of rule.find(x, app)) if (!g.unfilled(e)) put(rule, e);   // a sentence nobody filled in is told on Check the project
  for (const e of g.shown) if (BLOCK_OF[g.kind(e)] && !told.has(e.id) && !x.ends(e).length && !g.isTop(e) && !x.whole(e) && !x.labelled(e, ...FILED)) put(ALONE, e);
  cache.set(g, { all, parts }); return all;
}

const buttonOf = (rule, g, e) => typeof rule.button === 'function' ? rule.button(g, e) : rule.button;
const say = (x, n, short) => { const [, , ...usual] = BLOCKS.find(b => b[0] === x.block), noun = NOUN[x.rule.id] ?? (short ? null : usual); return `${noun ? count(n, noun[0], noun[1]) : fmtNum(n)} ${x.rule.name(n)}`; };
/* One group for each rule in a block, in the order of the blocks. */
function grouped(list) { const m = new Map(); for (const x of list) { const k = `${x.block} ${x.rule.id} ${x.due}`; m.has(k) ? m.get(k).push(x) : m.set(k, [x]); } const at = b => BLOCKS.findIndex(x => x[0] === b); return [...m].map(([key, l]) => ({ key, ...l[0], list: l })).sort((a, b) => at(a.block) - at(b.block) || a.due - b.due); }
/* How the page of a step stands, as [colour, words]. It counts what Missing links counts, so the two pages never disagree. */
function stateOf(app, s) {
  const { g } = app.ctx, n = g.on(s.kind).length, fix = new Set(find(app).filter(x => !x.due && g.pageOf(x.e) === s.kind).map(x => x.e.id)).size;
  if (s.failed.length) return ['bad', `${fmtNum(s.failed.length)} failed${window.Rounds.where(g, s.failed)}`];
  if (n && s.missing.length) return ['warn', `${fmtNum(s.missing.length)} missing`];
  if (fix) return ['warn', `${fmtNum(fix)} to fix`];
  if (!n) return ['quiet', 'Not started'];
  if (s.open.length) return window.Rounds.unsure(g, s.open) ? ['quiet', 'Reading results'] : ['warn', `${fmtNum(s.open.length)} ${window.Rounds.waits(g, s.open)}`];
  return s.state === 'waiting' ? ['warn', 'Not linked yet'] : s.state === 'done' ? ['good', `Complete${['tests', 'validation'].includes(s.kind) ? window.Rounds.where(g, g.leaves(g.lists[s.kind])) : ''}`] : ['quiet', 'Not started'];
}

/* ---------- at the standup ---------- */
/* The questions of every standup that the list below does not answer: how many TBDs and is that falling, which risks nobody acts on, which tickets closed without an answer here, and one chain to explain. */
const WEEK = 7 * 86400000;
function standup(app, toTbd) {
  const { g, S } = app.ctx, x = look(g, S), tbd = (x, g) => x.kinds(...WRITTEN).filter(e => x.tbd(e) && !g.unfilled(e)).length, n = tbd(x, g), list = el('ul', { className: 'gp-asks' });
  const ask = (tone, words, button, go, label) => el('li', {}, el('p', { className: tone, dir: 'auto', textContent: words }), button ? plainBtn(button, go, label) : null), were = n === 1 ? 'requirement or check says TBD.' : 'requirements and checks say TBD.';
  const first = ask(n ? '' : 'good', n ? `${fmtNum(n)} ${were}` : 'No requirement or check says TBD.', n ? 'Show' : '', toTbd, 'Show what says TBD'), say = first.firstChild;
  const ago = window.Past.then(app, window.Past.onDay(window.Past.isoDay(Date.now() - WEEK))), tell = was => {
    if (!was.items.length) return;   // the project is younger than that
    const old = window.Graph.build(was.items, S), m = tbd(look(old, S), old);
    say.textContent += m === n ? n ? ' As many as a week ago.' : '' : ` A week ago it was ${fmtNum(m)}.`; if (m < n) say.className = 'warn'; else if (m > n) say.className = 'good';
  };
  ago.now ? tell(ago.now) : ago.soon.then(tell, () => { /* without the history there is only today's number */ });
  const idle = g.lists.risks.filter(e => g.isOpen(e) && !e.rels.some(r => r.relationId === x.rel['mitigated by'])).length, J = window.Jira, odd = J.stateOf(app).read ? J.judged(app).filter(r => r.now?.closed && r.open) : [];
  const last = g.shown.filter(e => e.modified && !e.draft && ON_PATH.has(g.kind(e))).sort((a, b) => b.modified - a.modified)[0];
  list.append(first, ...(idle ? [ask('warn', `${count(idle, 'open risk')} ${idle === 1 ? 'has' : 'have'} nothing that reduces ${idle === 1 ? 'it' : 'them'}.`, 'Show', () => { app.state.risks = { cell: '', at: '4-4', bare: true }; app.go('risks'); }, 'Show the risks that nothing reduces')] : []),
    ...odd.slice(0, 3).map(r => ask('warn', `${r.now.key} is closed, but ${short(r.e)} is still open. What was the answer?`, 'Open it', () => app.edit(r.e), `Open ${title(r.e)}`)),
    ...(last ? [ask('', `Changed last: ${title(last)}. Explain its chain.`, 'Show its story', () => app.go('story', { item: last.id }), `Show the story of ${title(last)}`)] : []));
  return el('section', { className: 'panel', id: 'gp-standup', attrs: { 'aria-labelledby': 'gp-st-h' } }, el('h2', { id: 'gp-st-h', textContent: 'At the standup' }), list);
}
const ON_PATH = new Set(window.Flow.PATH.map(p => p[0]));

const kept = app => 'project-gaps:' + app.ctx.home, FEW = 4;
window.Views = Object.assign(window.Views ?? {}, { gaps(host, app, params) {
  const { g, project } = app.ctx, st = app.state.gaps ??= { block: '', doc: 'all', query: '', open: new Set() };
  if (st.due == null) { let was = null; try { was = localStorage.getItem(kept(app)); } catch { /* private window */ } st.due = DUE.some(d => String(d[0]) === was) ? Number(was) : 0; }
  if (params.filter) { st.block = BLOCKS.some(b => b[0] === params.filter) ? params.filter : ''; delete params.filter; }
  const WHAT = 'What nobody has linked yet. Check this in team meetings and before each gate.';
  const items = new Map(BLOCKS.map(b => [b[0], 0])); for (const e of g.shown) { const b = blockOf(g, e); if (b && !g.isTop(e)) items.set(b, items.get(b) + 1); }
  if (![...items.values()].some(Boolean)) return void host.append(pageHead('Missing links', WHAT), el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h2', { textContent: 'Nothing to link yet' }), el('p', { textContent: "Once you have a user need, this page says what's still missing." }), el('button', { type: 'button', className: 'main', textContent: 'Add first user need', onclick: () => app.create('needs') }))));

  const all = find(app), words = () => st.query.toLowerCase().split(/\s+/).filter(Boolean), homes = [...new Set(all.map(x => g.docOf(x.e)).filter(Boolean))].sort(byNumber);
  if (st.doc !== 'all' && !homes.some(d => String(d.id) === st.doc)) st.doc = 'all';
  const fits = x => (st.doc === 'all' || String(g.docOf(x.e)?.id) === st.doc) && words().every(w => `${title(x.e)} ${textOf(x.e)}`.toLowerCase().includes(w));
  const dueWords = n => DUE.find(d => d[0] === n)[2];
  let now = [];

  const save = window.Office.menu(() => ({ name: 'Missing links', project, sections: grouped(now).map(x => ({ title: say(x, x.list.length), text: `${x.rule.why} ${x.due ? `Due ${dueWords(x.due)}.` : 'Due now.'}`, head: ['Number', 'Name or text', 'Document'], rows: x.list.map(({ e }) => [e.number, nameOf(e) || textOf(e), g.docOf(e) ? title(g.docOf(e)) : '']) })) }));
  const tabs = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'When it is due' } }), blocks = el('div', { className: 'gp-blocks', attrs: { role: 'group', 'aria-label': 'Kinds of items' } }), list = el('section', { className: 'gp-list', attrs: { 'aria-labelledby': 'gp-h' } });
  const search = el('input', { type: 'search', id: 'gp-q', value: st.query, placeholder: 'Number or word', attrs: { 'aria-label': 'Search what is missing' } });
  const doc = homes.length > 1 ? select([['all', 'All documents'], ...homes.map(d => [d.id, title(d)])], st.doc, { id: 'gp-doc', attrs: { 'aria-label': 'Document' }, onchange: () => { st.doc = doc.value; draw(true); } }) : null;
  let timer; search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { st.query = search.value; draw(true); }, 150); };

  function draw(told) {
    const hits = all.filter(fits), until = n => hits.filter(x => x.due <= n), due = until(st.due), at = document.activeElement?.id;
    now = due.filter(x => !st.block || x.block === st.block); save.hidden = !now.length;
    tabs.replaceChildren(...DUE.map(([n, label]) => el('button', { type: 'button', id: 'gp-due-' + n, textContent: `${label} (${fmtNum(until(n).length)})`, onclick: () => { st.due = n; try { localStorage.setItem(kept(app), n); } catch { /* it lasts as long as the page */ } draw(true); }, attrs: { 'aria-pressed': String(st.due === n) } })));
    blocks.replaceChildren(...BLOCKS.filter(b => items.get(b[0])).map(([id, name, , , pic]) => {
      const mine = due.filter(x => x.block === id), lines = grouped(mine), n = new Set(mine.map(x => x.e.id)).size;
      return el('button', { type: 'button', id: 'gp-' + id, className: 'gp-block' + (n ? '' : ' clean'), onclick: () => { st.block = st.block === id ? '' : id; draw(true); if (st.block && $('gp-h').getBoundingClientRect().top > innerHeight * .7) app.jumpTo('gp-h'); }, attrs: { 'aria-pressed': String(st.block === id) } },
        el('span', { className: 'gp-name' }, icon(pic), el('span', { textContent: name })),
        el('span', { className: 'gp-sum ' + (n ? 'warn' : 'good') }, ...(n ? [] : [icon('done')]), el('span', { textContent: n ? `${fmtNum(n)} of ${fmtNum(items.get(id))}` : 'Nothing missing' })),
        ...lines.slice(0, 3).map(x => el('span', { className: 'gp-line small', textContent: say(x, x.list.length, true) })), lines.length > 3 ? el('span', { className: 'gp-line small quiet', textContent: `and ${lines.length - 3} more` }) : null);
    }));
    const standing = $('gp-standup'); if (g.strict && !st.due && !st.block) { if (!standing) blocks.before(standup(app, () => { st.due = 5; draw(true); list.querySelector('[data-rule=B12]')?.closest('section').scrollIntoView(); })); } else standing?.remove();
    const none = BLOCKS.filter(b => !items.get(b[0])).map(b => b[1].toLowerCase()), later = hits.filter(x => x.due > st.due && (!st.block || x.block === st.block)).length, name = st.block ? BLOCKS.find(b => b[0] === st.block)[1] : 'Everything', filtered = words().length || st.doc !== 'all';
    const parts = grouped(now);
    list.replaceChildren(el('div', { className: 'sechead' }, el('h2', { id: 'gp-h', tabIndex: -1, textContent: now.length ? `${name}: ${count(now.length, 'missing link')} ${dueWords(st.due)}` : name }), st.block ? plainBtn('Show every kind', () => { st.block = ''; draw(true); $('gp-h').focus({ preventScroll: true }); }) : null),
      ...(parts.length ? [el('div', { className: 'ck-grid' }, ...parts.map(group))] : [el('div', { className: 'panel' }, el('p', { className: filtered ? 'quiet' : 'line good' }, ...(filtered ? ['Nothing missing matches that search.'] : [icon('done'), el('span', { textContent: `Nothing is missing ${dueWords(st.due)}.` })])))]),
      ...(later && !filtered ? [el('p', { className: 'quiet' }, `${count(later, 'more link is', 'more links are')} due at a later gate.`)] : []),
      ...(none.length && !st.block ? [el('p', { className: 'small quiet', textContent: `Not started yet: ${window.Kit.andList(none)}.` })] : []));
    if (at) $(at)?.focus({ preventScroll: true });
    if (told) app.announce(`Showing ${count(now.length, 'missing link')}.`);
  }
  function group(x) {
    const open = st.open.has(x.key), box = el('ul', { className: 'ck-items' }), name = say(x, x.list.length);
    const line = ({ e }) => el('li', { className: 'ck-item', attrs: { 'data-id': String(e.id), 'data-rule': x.rule.id } }, el('div', {}, el('button', { type: 'button', className: 'open clamp', dir: 'auto', textContent: title(e), onclick: () => app.edit(e), attrs: { 'aria-label': `Open ${title(e)}` } }), mark(e)),
      el('div', { className: 'ck-acts' }, el('button', { type: 'button', id: `gp-fix-${x.rule.id}-${e.id}`, textContent: buttonOf(x.rule, g, e), onclick: () => x.rule.fix(app, e), attrs: { 'aria-label': `${buttonOf(x.rule, g, e)}: ${title(e)}` } })));
    if (open) renderPaged(box, x.list, null, line, { pageSize: 60, onAnnounce: app.announce }); else box.append(...x.list.slice(0, FEW).map(line));
    const more = x.list.length > FEW ? plainBtn(open ? 'Show fewer' : `Show all ${fmtNum(x.list.length)}`, () => { open ? st.open.delete(x.key) : st.open.add(x.key); draw(); }, `${open ? 'Show fewer' : 'Show all'}: ${name}`) : null; if (more) more.id = `gp-more-${x.key.replaceAll(' ', '-')}`;
    return el('section', { className: 'panel ck' + (open ? ' all' : ''), attrs: { 'aria-label': name } }, el('div', {}, el('h3', { className: x.due ? '' : 'warn', textContent: name }), el('p', { className: 'quiet ck-why', textContent: x.due ? `${x.rule.why} Due ${dueWords(x.due)}.` : x.rule.why })), box, more);
  }

  const pieces = app.pieces.filter(p => p.id !== 'rest').length;
  host.append(pageHead('Missing links', WHAT, save), ...(pieces > 1 && !app.focus ? [el('p', { className: 'small quiet', textContent: `This project has ${pieces} user needs documents, counted together here. To see just one, pick it under "Show" in the list of pages.` })] : []),
    el('div', { className: 'bar' }, tabs, el('div', { className: 'controls-end' }, doc, all.length > 5 ? search : null)), blocks, list);
  draw(); if (g.strict) window.Jira.load(app);   // who owns each subsystem
} });
window.Gaps = { look, find, say, buttonOf, grouped, stateOf, RULES: [...RULES, ALONE] };
})();
