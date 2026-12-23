// What to hand in: every deliverable of the course, gate by gate, with what the project has, what it lacks, and a copy to print or download.
(() => {
const { $, el, plainBtn, count, fmtNum } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, short, nameOf, textOf, pageHead, row: itemRow, rich, csv, download, relId, byNumber } = window.Kit;

/* [gate, week, what it looks at]. The first one asks for nothing from Innoslate. */
const GATES = [[1, 2, 'Choose your project'], [2, 6, 'Requirements and functions'], [3, 10, 'System concept'], [4, 14, 'First system architecture']];
const OUTSIDE = ['External System', 'Personnel', 'Organization', 'Environment'], IO = 'LML_PHYSICAL_INPUT_OUTPUT_DIAGRAM';
const uniq = l => [...new Set(l)].sort(byNumber), nums = l => uniq(l).map(short).join(', '), within = l => { const s = new Set(l); return e => s.has(e); };

/* Stakeholders have a document of their own, so the paste form opens with that one picked. */
function listPeople(app) {
  window.Kit.several(app, 'notes');
  const box = [...document.querySelectorAll('dialog.several[open] label')].find(l => l.textContent === 'Document')?.control;
  if (box) { box.value = 'doc:SD'; box.dispatchEvent(new Event('change')); }
}

/* Every deliverable as [gate, list]: { id, name, what, have, gaps, self, open, copy, pics, state }.
   have: the numbers that say it is there, each with the page it opens. gaps: what is missing. self: what only the student can check. copy: tables to print or download. state: done, part, none, or own when Innoslate cannot show it. */
function work(app) {
  const { g, S } = app.ctx, R = window.Kit.review, L = g.lists, found = new Map(R.find(app).map(f => [f.id, f]));
  const said = (e, name) => R.said(g, e, name), is = kind => e => g.kind(e) === kind, labelled = (...names) => e => g.labels(e).some(l => names.includes(l)), about = e => textOf(e) === nameOf(e) ? '' : textOf(e);
  const say = e => KINDS[g.kind(e)].nameExample && about(e) ? `${nameOf(e)}. ${textOf(e)}` : textOf(e) || nameOf(e);
  const by = (e, rel) => { const id = relId(S, rel); return uniq(e.rels.filter(r => r.relationId === id).map(r => g.byId.get(r.targetId)).filter(Boolean)); };
  const linked = (e, ...kinds) => uniq(e.rels.map(r => g.byId.get(r.targetId)).filter(t => t && kinds.includes(g.kind(t))));

  /* ---------- what is missing: { text, button, go } ---------- */
  const at = (text, button, view, filter) => ({ text, button, go: () => app.go(view, filter ? { filter } : {}) });
  const add = (kind, text, button = `Add ${KINDS[kind].one}`, label) => ({ text, button, go: () => app.create(kind, [], label && { labelIds: [S.label(label, S.classId(KINDS[kind].cls))].filter(Boolean) }) });
  const some = (list, one, many, button, view, filter) => list.length ? at(count(list.length, one, many), button, view, filter) : null;
  /* A finding of the check page, or the part of it that keep lets through. It opens on a stage page where that page has the same filter. */
  function gap(id, keep, view, filter, words) {
    const f = found.get(id), ids = new Set(f.list.map(x => x[0]).filter(keep ?? (() => true)).map(e => e.id)), n = ids.size;
    return n ? { text: (words ?? f.name)(n), button: n === 1 ? 'Show it' : 'Show them', go: () => { if (!view && n < f.list.length) (app.state.check ??= {}).only = { id, ids }; app.go(view ?? 'check', { filter: filter ?? id }); } } : null;
  }
  const loose = (kind, one, many) => gap('loose', is(kind), null, null, n => `${count(n, one + ' is', many + ' are')} not linked to anything`);
  const has = (kind, text) => L[kind].length ? [text ?? count(L[kind].length, KINDS[kind].one, KINDS[kind].many), kind] : null, jobs = g.coverage('functions', ['parts']), SEE = ['Open diagrams', 'diagrams'];

  /* ---------- which items belong to which deliverable, by their links and types ---------- */
  const people = [...L.parts.filter(labelled('Personnel', 'Organization')), ...L.notes.filter(e => /^(SH|SD|STK)(?![a-z])/i.test(e.number) || /stakeholder/i.test(g.docOf(e)?.name ?? ''))];
  const outside = L.parts.filter(labelled(...OUTSIDE)), ours = g.leaves(L.parts).filter(e => !outside.includes(e));
  const steps = new Map(L.functions.map(e => [e, g.children(e).filter(is('functions'))])), split = L.functions.filter(e => steps.get(e).length), main = L.functions.filter(e => !g.parents(e).some(is('functions'))), drawn = e => 'LML_ACTION' in (e.diagrams ?? {});
  /* A subsystem requirement comes from another system requirement. A heading that only holds a list does not count as one. */
  const over = e => g.up(e).filter(p => /\b(shall|must)\b/i.test(textOf(p))), sub = L.system.filter(e => /^(SSR|SUB)(?![a-z])/i.test(e.number) || /sub-?systems?\b/i.test(g.docOf(e)?.name ?? '') || over(e).length);
  const functional = L.system.filter(e => labelled('Functional Requirement')(e) || /^FR(?![a-z])/i.test(e.number)), idle = list => g.leaves(list).filter(e => !g.reaches(e, g.NEXT.system));
  /* What a study was for: what it, or the decision it led to, is linked to. A Pugh matrix compares whole designs. */
  const aim = (s, ...kinds) => uniq([s, ...R.decisionsOf(g, s)].flatMap(e => linked(e, ...kinds)));
  const forParts = L.studies.filter(s => aim(s, 'parts').length), forTargets = L.studies.filter(s => aim(s, 'system').length), concept = L.studies.filter(s => !forParts.includes(s) && !forTargets.includes(s) || window.Study.decode(s.html)?.method === 'pugh');

  /* ---------- the copies: [name, column titles, rows] ---------- */
  const asks = (name, list, from) => [name, ['Number', 'Requirement', 'Type', 'Comes from', 'Why'], list.map(e => [e.number, say(e), g.labels(e).map(l => l.replace(/ Requirement$/, '')).join(', '), nums([...g.comesFrom(e, from), ...over(e)]), said(e, 'Rationale')])];
  const inside = (name, list) => [name, ['Function', 'Step', 'What happens', 'Done by', 'Uses', 'Sends'], list.flatMap(f => steps.get(f).map((s, i) => [title(f), s.number || i + 1, say(s), nums(linked(s, 'parts')), nums(by(s, 'receives')), nums(by(s, 'generates'))]))];
  const compared = (name, list) => [name, ['Number', 'Trade study', 'Decision', 'Why', 'Used for'], list.map(e => { const d = R.decisionsOf(g, e); return [e.number, nameOf(e), d.map(title).join('; '), d.map(x => said(x, 'Justification') || textOf(x)).filter(Boolean).join('; '), nums(aim(e, 'parts', 'system'))]; }), list];
  const risks = () => ['Risks', ['Number', 'Risk', 'Probability (%)', 'Impact (%)', 'Level', 'Reduced by', 'Status'], L.risks.map(e => [e.number, say(e), g.attr(e, 'Probability'), g.attr(e, 'Consequence'), R.riskOf(g, e).level, nums(by(e, 'mitigated by')), g.attr(e, 'Status')])];
  /* One row for each test of each check of each requirement. What stops earlier still gets its row, with the rest left blank. */
  const verify = (name, list) => [name, ['Requirement', 'Text', 'Check', 'Method', 'What counts as a pass', 'Test', 'Status', 'Result'], g.leaves(list).flatMap(r => {
    const family = g.family(r), checks = uniq(family.flatMap(x => g.follows(x, 'checks'))), pairs = checks.flatMap(c => { const t = g.follows(c, 'tests'); return t.length ? t.map(t => [c, t]) : [[c]]; });
    for (const t of family.flatMap(x => g.follows(x, 'tests'))) if (!pairs.some(p => p[1] === t)) pairs.push([null, t]);
    return (pairs.length ? pairs : [[]]).map(([c, t]) => [short(r), say(r), c ? short(c) : '', c ? R.methodOf(g, c) : '', c && R.passOf(c) || (t ? said(t, 'Expected Result') : ''), t ? title(t) : '', t ? g.status(t) : '', t ? said(t, 'Actual Result') : '']);
  })];
  const blank = (name, heads) => [name, heads, Array.from({ length: 5 }, (_, i) => heads.map((_, n) => n ? '' : `${i + 1}.`))];
  const pics = (list, ...types) => list.flatMap(e => types.map(t => [e, e.diagrams?.[t]?.image]).filter(x => x[1]));

  /* The three verification plans differ only in the requirements they cover. */
  function plan(id, name, what, kind, list, words) {
    const all = g.leaves(list), open = all.filter(e => !g.reaches(e, g.CHECKED)), checks = within(all.flatMap(r => g.family(r)).flatMap(e => g.follows(e, 'checks'))), whole = list === L[kind];
    return { id, name, what, any: open.length < all.length, have: [open.length < all.length && [`${fmtNum(all.length - open.length)} of ${count(all.length, words + ' has', words + 's have')} a check`, 'checks']],
      gaps: [all.length ? some(open, `${words} has no check`, `${words}s have no check`, whole ? 'Show them' : `Open ${KINDS[kind].many}`, kind, 'unchecked') : at(`No ${words}s to check yet`, `Open ${KINDS[kind].many}`, kind), gap('how', checks), gap('test', checks), gap('failed', t => g.comesFrom(t, 'checks').some(checks))], copy: () => [verify(name, list)] };
  }
  const NEVER = 'Innoslate has no place for this, so the page cannot tell if it is done.';
  return [
    [2, [
      { id: '1.1', name: 'Stakeholders and user needs', what: 'Everyone the project affects, what they need, and where you learned each need.', any: L.needs.length || people.length, have: [has('needs'), people.length && [count(people.length, 'stakeholder'), g.kind(people.at(-1))]],
        gaps: [L.needs.length ? null : add('needs', 'No user needs yet'), gap('source', null, 'needs', 'loose'), people.length ? null : { text: 'No stakeholders listed yet', button: 'List stakeholders', go: () => listPeople(app) }], self: 'Check yourself: which Sustainable Development Goals does the project serve?',
        copy: () => [['Stakeholders', ['Number', 'Stakeholder', 'About them'], people.map(e => [e.number, nameOf(e), about(e)])], ['User needs', ['Number', 'User need', 'Source'], g.leaves(L.needs).map(e => [e.number, say(e), nums(g.family(e).flatMap(x => linked(x, 'notes', 'files')))])]] },
      { id: '1.2', name: 'Context diagram and scenarios', what: 'The system with the people and other systems around it, and what happens when somebody uses it.', any: L.scenarios.length || outside.length, have: [outside.length && [count(outside.length, 'person or system around yours', 'people and systems around yours'), 'parts'], has('scenarios')],
        gaps: [outside.length ? null : add('parts', 'Nobody and nothing around the system yet', 'Add outside system', 'External System'), some(outside.filter(e => !linked(e, 'connections').length), 'person or outside system is not connected to anything', 'people and outside systems are not connected to anything', 'Open parts', 'parts'), L.scenarios.length ? null : add('scenarios', 'No scenarios yet'), gap('untold')], open: SEE,
        copy: () => [['Around the system', ['Number', 'Person or outside system', 'Type', 'Connected to'], outside.map(e => [e.number, nameOf(e), g.labels(e).filter(l => OUTSIDE.includes(l)).join(', '), linked(e, 'connections').map(c => [nums(linked(c, 'parts').filter(p => p !== e)), nameOf(c)].filter(Boolean).join(', by ')).join('; ')])],
          ['Scenarios', ['Number', 'Scenario', 'What happens'], L.scenarios.filter(e => !g.parents(e).some(is('scenarios'))).map(e => [e.number, nameOf(e), about(e) || g.children(e).map((c, i) => `${i + 1}. ${nameOf(c)}`).join('\n')])]], pics: pics(L.parts.filter(e => /\bcontext\b/i.test(e.name) || labelled('Context')(e)), 'LML_ASSET', 'SYSML_IBD', IO) },
      { id: '1.3', name: 'Stakeholder requirements', what: 'What the system shall do for each user need, one requirement at a time.', any: L.requirements.length, have: [has('requirements')],
        gaps: [L.requirements.length ? null : add('requirements', 'No stakeholder requirements yet'), gap('need', null, 'needs', 'open'), gap('origin', is('requirements')), gap('empty', is('requirements'))], copy: () => [asks('Stakeholder requirements', L.requirements, 'needs')] },
      { id: '1.4', name: 'High-level action diagrams', what: 'The main things the system does, and the steps inside each one.', any: L.functions.length, have: [has('functions', count(main.length, 'main function')), split.length && [`${fmtNum(split.length)} with steps inside`, 'functions']],
        gaps: [L.functions.length ? split.length || L.functions.some(drawn) ? null : at('No function has steps inside yet', 'Open functions', 'functions') : add('functions', 'No functions yet')], open: SEE,
        copy: () => [['Main functions', ['Number', 'Function', 'What it does', 'Done by'], main.map(e => [e.number, nameOf(e), about(e), nums(linked(e, 'parts'))])], inside('Steps inside the main functions', split.filter(within(main)))], pics: pics(main, 'LML_ACTION') },
      plan('1.5', 'Verification plan for stakeholder requirements', 'How you will check each stakeholder requirement, and what counts as a pass.', 'requirements', L.requirements, 'stakeholder requirement'),
    ]],
    [3, [
      { id: '2.1', name: 'System inputs and outputs', what: 'What goes in and out of the system, and which part does each function.', any: L.flows.length || L.parts.length, have: [has('flows'), jobs.total && [`${fmtNum(jobs.covered)} of ${count(jobs.total, 'function has', 'functions have')} a part`, 'functions']],
        gaps: [L.flows.length ? null : add('flows', 'No inputs or outputs yet'), L.parts.length ? gap('part', null, 'functions', 'open') : add('parts', 'No parts yet'), loose('flows', 'input or output', 'inputs and outputs')], open: SEE,
        copy: () => [['Inputs and outputs', ['Number', 'Input or output', 'Sent by', 'Used by'], L.flows.map(e => [e.number, say(e), nums(by(e, 'generated by')), nums(by(e, 'received by'))])], ['Which part does what', ['Number', 'Function', 'Part'], L.functions.map(e => [e.number, nameOf(e), linked(e, 'parts').map(title).join('; ')])]], pics: pics(L.parts.filter(e => !g.parents(e).some(is('parts'))), IO) },
      { id: '2.2', name: 'Trade studies and risks for the concept', what: 'The whole designs you compared, for example in a Pugh matrix, the one you picked, and what could go wrong with it.', any: L.studies.length || L.risks.length, have: [has('studies'), concept.length < L.studies.length && [`${fmtNum(concept.length)} not tied to one part or requirement`, 'studies'], has('risks')],
        gaps: [concept.length ? null : at(L.studies.length ? 'Every trade study so far is about one part or one requirement' : 'No trade studies yet', 'Open trade studies', 'studies'), gap('decision', within(concept)), L.risks.length ? null : add('risks', 'No risks yet'), gap('unrated'), gap('risk')], copy: () => [compared('Trade studies', concept), risks()] },
      { id: '2.3', name: 'System requirements', what: 'Each stakeholder requirement turned into targets an engineer can design to and measure.', any: L.system.length, have: [has('system'), sub.length && [`${fmtNum(sub.length)} of them for a subsystem`, 'system']],
        gaps: [L.system.length ? null : add('system', 'No system requirements yet'), gap('target', null, 'requirements', 'open'), gap('origin', is('system')), gap('empty', is('system'))], copy: () => [asks('System requirements', L.system.filter(e => !sub.includes(e)), 'requirements')] },
      plan('2.4', 'Verification plan for system requirements', 'How you will check each system requirement, and what counts as a pass.', 'system', L.system, 'system requirement'),
      { id: '2.5', name: 'Red Team critique and Attack-Response Table', what: 'Five ways another team\'s design could fail, and your answers to the five they send you.', own: 'Download blank tables', self: 'Each of the five says what the design assumes, what goes wrong and what you would see. Include one limit of physics or size, one problem from the place it is used, and one between two parts that meet.',
        copy: () => [blank('Five ways this design could fail', ['Number', 'What the design assumes', 'What goes wrong', 'What you would see']), blank('Attack-Response Table', ['Number', 'What they said could fail', 'Your answer', 'What you changed'])] },
    ]],
    [4, [
      { id: '3.1', name: 'Detailed action diagrams', what: 'Every function broken into steps, with what passes from one step to the next.', any: split.length || L.functions.some(drawn), have: [split.length && [`${count(split.length, 'function')} with steps inside`, 'functions'], has('flows')],
        gaps: [L.functions.length ? some(main.filter(e => !steps.get(e).length && !drawn(e)), 'main function has no steps inside', 'main functions have no steps inside', 'Open functions', 'functions') : add('functions', 'No functions yet'), L.flows.length ? null : add('flows', 'Nothing passes between steps yet')], open: SEE, copy: () => [inside('Steps inside each function', split)], pics: pics(L.functions, 'LML_ACTION') },
      { id: '3.2', name: 'Physical input/output diagram', what: 'The parts of the system, how they are connected, and what each connection carries.', any: L.connections.length, have: [has('parts'), has('connections')],
        gaps: [L.parts.length ? null : add('parts', 'No parts yet'), L.connections.length ? null : add('connections', 'No connections between parts yet'), some(L.connections.filter(e => !by(e, 'transfers').length && !textOf(e)), 'connection does not say what it carries', 'connections do not say what they carry', 'Open connections', 'connections'), loose('parts', 'part', 'parts')], open: SEE,
        copy: () => [['Connections between parts', ['Number', 'Connection', 'Between', 'Carries'], L.connections.map(e => [e.number, say(e), by(e, 'connects to').map(title).join(' and '), nums(by(e, 'transfers'))])]], pics: pics(L.parts, IO) },
      { id: '3.3', name: 'Functional requirements document', what: 'What the system has to do, with the function and the part that do it.', any: functional.length, have: [functional.length && [count(functional.length, 'functional requirement'), 'system']],
        gaps: [functional.length ? null : at('No system requirement has the type "Functional Requirement" yet', 'Open system requirements', 'system'), some(idle(functional), 'functional requirement has no function or part', 'functional requirements have no function or part', 'Open system requirements', 'system', 'open')],
        copy: () => [['Functional requirements', ['Number', 'Requirement', 'Comes from', 'Function', 'Part', 'Check'], functional.map(e => [e.number, say(e), nums([...g.comesFrom(e, 'requirements'), ...over(e)]), nums(g.follows(e, 'functions')), nums([...g.follows(e, 'parts'), ...g.follows(e, 'functions').flatMap(f => linked(f, 'parts'))]), nums(g.follows(e, 'checks'))])]] },
      { id: '3.4', name: 'Trade studies for each subsystem', what: 'The options you compared for each subsystem, the numbers you took from them as requirements, and the risks.', any: forTargets.length, have: [forTargets.length && [count(forTargets.length, 'trade study', 'trade studies') + ' linked to a system requirement', 'studies'], has('risks')],
        gaps: [forTargets.length ? null : at('No trade study is linked to a system requirement yet', 'Open trade studies', 'studies'), gap('decision', within(forTargets))], copy: () => [compared('Trade studies for each subsystem', forTargets), risks()] },
      { id: '3.5', name: 'Subsystem requirements', what: 'What each subsystem has to do so that the whole system meets its requirements.', any: sub.length, have: [sub.length && [count(sub.length, 'subsystem requirement'), 'system']],
        gaps: [sub.length ? null : at('None yet. Open a system requirement and choose "Add requirement under it"', 'Open system requirements', 'system'), some(idle(sub), 'subsystem requirement has no function or part', 'subsystem requirements have no function or part', 'Open system requirements', 'system', 'open')], copy: () => [asks('Subsystem requirements', sub, 'requirements')] },
      plan('3.6', 'Verification plan for subsystem requirements', 'How you will check each subsystem requirement, and what counts as a pass.', 'system', sub, 'subsystem requirement'),
      { id: '3.7', name: 'Trade study for choosing components', what: 'The components you compared, the ones you picked, and the risks that come with them.', any: forParts.length, have: [forParts.length && [count(forParts.length, 'trade study', 'trade studies') + ' linked to a part', 'studies'], has('risks')],
        gaps: [forParts.length ? null : at('No trade study is linked to a part yet', 'Open trade studies', 'studies'), gap('decision', within(forParts))], copy: () => [compared('Trade studies for components', forParts), risks()] },
      { id: '3.8', name: 'Design analysis report and bill of materials', what: 'Calculations or a simulation that show the design works, and a list of everything you have to buy or make.', own: ours.length ? 'Download parts list' : '', have: [ours.length && [count(ours.length, 'part') + ' to start the bill of materials from', 'parts']], self: `${NEVER} The parts list has empty columns for how many, the supplier and the price.`,
        copy: () => [['Bill of materials', ['Number', 'Part', 'What it does', 'How many', 'Supplier', 'Price'], ours.map(e => [e.number, nameOf(e), about(e), '', '', ''])]] },
      { id: '3.9', name: 'Capstone proposal with project plan', what: 'The problem, the people, your design, its functional requirements, and a plan with dates for the work ahead.', own: '', self: `${NEVER} The project report under Documents and files has most of the tables you need.`, open: ['Open documents', 'documents'] },
    ]],
  ].map(([gate, list]) => [gate, list.map(d => { const gaps = (d.gaps ?? []).filter(Boolean); return { ...d, have: (d.have ?? []).filter(Boolean), gaps, state: d.own != null ? 'own' : !d.any ? 'none' : gaps.length ? 'part' : 'done' }; })]);
}

/* ---------- copies of one deliverable ---------- */
const save = d => { const parts = d.copy(); download(`${d.name}.csv`, csv(parts.flatMap(([name, heads, rows], i) => [...(i ? [[]] : []), ...(parts.length > 1 ? [[name]] : []), heads, ...rows]))); };
/* Prints the tables, the drawings Innoslate keeps a picture of, and trade studies as they were written. */
async function print(app, d) {
  const cell = (tag, t) => el(tag, { textContent: t ?? '', dir: 'auto' }), out = el('article', { id: 'print', className: 'one' + (d.copy().some(p => p[1].length > 5) ? ' wide' : '') }, el('h1', { textContent: d.name }), el('p', { textContent: `${app.ctx.project}, ${new Date().toLocaleDateString(undefined, { dateStyle: 'long' })}` }));
  if (d.pics?.length) app.announce('Getting the diagrams from Innoslate.');
  const drawings = await Promise.all((d.pics ?? []).map(async ([e, key]) => { const src = await connector.picture(key).catch(() => null); return src && el('figure', {}, el('img', { src, alt: '' }), el('figcaption', { textContent: title(e), dir: 'auto' })); }));
  await Promise.all(drawings.filter(Boolean).map(f => f.firstChild.decode().catch(() => {})));
  out.append(...drawings.filter(Boolean), ...d.copy().filter(p => p[2].length).flatMap(([name, heads, rows, studies]) => [el('section', {}, name === d.name ? null : el('h2', { textContent: name }), el('table', {}, el('thead', {}, el('tr', {}, ...heads.map(h => cell('th', h)))), el('tbody', {}, ...rows.map(r => el('tr', {}, ...r.map(c => cell('td', c))))))),
    ...(studies ?? []).filter(e => e.html).map(e => el('section', {}, el('h2', { textContent: title(e), dir: 'auto' }), rich(e.html)))]));
  $('print')?.remove(); document.body.append(out); window.print();
}

/* ---------- the page ---------- */
const STATE = { done: ['good', 'Ready'], part: ['warn', 'Partly there'], none: ['quiet', 'Not started'], own: ['quiet', 'Check it yourself'] };
const kept = app => 'project-gate:' + app.ctx.home;

function line(app, d) {
  const [tone, words] = STATE[d.state], copies = d.copy && d.state !== 'none' && d.own !== '';
  const box = itemRow({ id: d.id,
    main: [el('h3', {}, `${d.id} ${d.name}`), el('p', { className: 'quiet hi-what', textContent: d.what })],
    side: [el('p', { className: 'status ' + tone, textContent: words }), d.have.length ? el('p', { className: 'hi-have' }, ...d.have.map(([text, view]) => el('button', { type: 'button', className: 'ref', textContent: text, onclick: () => app.go(view) }))) : null,
      d.gaps.length ? el('ul', { className: 'hi-gaps' }, ...d.gaps.map(x => el('li', {}, el('span', { textContent: x.text + '.' }), ' ', plainBtn(x.button, x.go, `${x.button}: ${x.text}`)))) : null, d.self ? el('p', { className: 'small quiet hi-what', textContent: d.self }) : null],
    acts: [d.open ? el('button', { type: 'button', textContent: d.open[0], onclick: () => app.go(d.open[1]) }) : null, copies && d.own == null ? el('button', { type: 'button', textContent: 'Print', onclick: () => print(app, d), attrs: { 'aria-label': `Print ${d.name}` } }) : null,
      copies ? el('button', { type: 'button', textContent: d.own || 'Download CSV', onclick: () => save(d), attrs: { 'aria-label': `${d.own || 'Download CSV'}: ${d.name}` } }) : null] });
  box.classList.add('hi', d.state);
  return box;
}

window.Views.handin = (host, app) => {
  const all = new Map(work(app)), st = app.state.handin ??= {}, counted = list => list.filter(d => d.state !== 'own'), ready = list => counted(list).filter(d => d.state === 'done').length;
  if (!st.gate) { try { st.gate = Number(localStorage.getItem(kept(app))); } catch { /* private window */ } }
  if (!all.has(st.gate)) st.gate = ([...all].find(([, l]) => ready(l) < counted(l).length) ?? [4])[0];
  const [, week, about] = GATES.find(x => x[0] === st.gate), list = all.get(st.gate), n = ready(list), own = list.length - counted(list).length;
  const pick = gate => { st.gate = gate; try { localStorage.setItem(kept(app), gate); } catch { /* it lasts as long as the page */ } app.refresh(); app.announce(`Showing gate ${gate}.`); };
  const gates = el('ol', { className: 'hi-gates' }, ...GATES.map(([gate, w, name]) => {
    const l = all.get(gate), r = l && ready(l), c = l && counted(l).length, state = !l ? 'done' : r === c ? 'done' : l.some(d => ['done', 'part'].includes(d.state)) ? 'part' : 'none';
    return el('li', { className: `${state}${gate === st.gate ? ' here' : ''}` }, l ? el('button', { type: 'button', className: 'open', id: 'gate-' + gate, onclick: () => pick(gate), attrs: { 'aria-pressed': String(gate === st.gate) } }, `Gate ${gate}`) : el('span', { className: 'hi-first', textContent: `Gate ${gate}` }),
      el('span', { textContent: name }), el('span', { className: 'small quiet', textContent: l ? `Week ${w}. ${r} of ${c} ready` : `Week ${w}. Nothing to hand in from here` }));
  }));
  const pieces = app.pieces.filter(p => p.id !== 'rest').length;
  host.append(pageHead('What to hand in', 'Every deliverable of the course, and how far your project is with each one.'),
    el('section', { className: 'panel' }, gates, pieces > 1 && !app.focus ? el('p', { className: 'small warn', textContent: `This project holds ${count(pieces, 'separate piece')} of work, counted together here. Pick yours under "Show" in the list of pages.` }) : null),
    el('section', { className: 'panel', attrs: { 'aria-labelledby': 'hi-h' } }, el('div', {}, el('h2', { id: 'hi-h', textContent: `Gate ${st.gate}: ${about[0].toLowerCase()}${about.slice(1)}` }),
      el('p', { className: 'quiet', textContent: `Week ${week}, with a mock review the week before. ${n} of ${counted(list).length} ready${own ? `, and ${fmtNum(own)} that you have to check yourself` : ''}.` }), el('p', { className: 'small quiet' }, 'Ready means this page found nothing missing. For mistakes, open ', el('button', { type: 'button', className: 'ref', textContent: 'Check the project', onclick: () => app.go('check') }), `.${window.Draft.size() ? ' Copies include your draft changes too.' : ''}`)), el('div', { className: 'rows hi-rows' }, ...list.map(d => line(app, d)))));
};
})();
