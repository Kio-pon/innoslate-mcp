// What to hand in: every deliverable of the course, gate by gate, with what the project has, what it lacks, and a copy to print or download.
(() => {
const { $, el, plainBtn, count, fmtNum } = window.OverviewUI;
const { KINDS, wordsOf } = window.Chain;
const { title, short, nameOf, textOf, pageHead, row: itemRow, rich, csv, download, relId, byNumber } = window.Kit;

/* [gate, week, what it looks at]. The first one asks for nothing from Innoslate. */
const GATES = [[1, 2, 'Choose your project'], [2, 6, 'Requirements and functions'], [3, 10, 'System concept'], [4, 14, 'First system architecture']];
const OUTSIDE = ['External System', 'Personnel', 'Organization', 'Environment'], IO = 'LML_PHYSICAL_INPUT_OUTPUT_DIAGRAM';
const uniq = l => [...new Set(l)].sort(byNumber), nums = l => uniq(l).map(short).join(', '), within = l => { const s = new Set(l); return e => s.has(e); };

/* Stakeholders have a document of their own, so the paste form opens with that one picked. */
const listPeople = app => app.ctx.g.strict ? window.Stakeholders.several(app) : window.Kit.several(app, 'notes', null, { doc: 'doc:SD', head: 'List stakeholders', what: 'One per line: a person, a group or an organisation the project affects.' });

/* Every deliverable as [gate, list]: { id, name, what, have, gaps, self, open, copy, pics, state }.
   have: the numbers that say it is there, each with the page it opens. gaps: what is missing. self: what only the student can check. copy: tables to print or download. state: done, part, none, or own when Innoslate cannot show it. own: the name of a table to download and fill in. filed: what is handed in is a file, and the project shows whether it is there. */
function work(app) {
  const { g, S } = app.ctx, onward = window.Office.onward(app), R = window.Kit.review, L = g.lists, found = new Map(R.find(app).map(f => [f.id, f]));
  const said = (e, name) => R.said(g, e, name), is = kind => e => g.kind(e) === kind, labelled = (...names) => e => g.labels(e).some(l => names.includes(l)), about = e => textOf(e) === nameOf(e) ? '' : textOf(e);
  const sdgTo = window.Sdg.lacking(app), sdgs = window.Sdg.homes(app).flatMap(d => window.Sdg.read(d.html)?.rows ?? []).map(r => [window.Sdg.nameOf(r.goal), r.how, r.needs.join(', ')]);
  const say = e => KINDS[g.kind(e)].nameExample && about(e) ? `${nameOf(e)}. ${textOf(e)}` : textOf(e) || nameOf(e);
  const by = (e, rel) => { const id = relId(S, rel); return uniq(e.rels.filter(r => r.relationId === id).map(r => g.byId.get(r.targetId)).filter(Boolean)); };
  const linked = (e, ...kinds) => uniq(e.rels.map(r => g.byId.get(r.targetId)).filter(t => t && kinds.includes(g.kind(t))));

  /* ---------- what is missing: { text, button, go } ---------- */
  const at = (text, button, view, filter) => ({ text, button, go: () => app.go(view, filter ? { filter } : {}) });
  const add = (kind, text, button = `Add ${wordsOf(kind).one}`, label) => ({ text, button, go: () => app.create(kind, [], label && { labelIds: [S.label(label, S.classId(wordsOf(kind).cls))].filter(Boolean) }) });
  const some = (list, one, many, button, view, filter) => list.length ? at(count(list.length, one, many), button, view, filter) : null;
  /* A finding of the check page, or the part of it that keep lets through. It opens on a stage page where that page has the same filter. */
  function gap(id, keep, view, filter, words) {
    const f = found.get(id) ?? { list: [] }, ids = new Set(f.list.map(x => x[0]).filter(keep ?? (() => true)).map(e => e.id)), n = ids.size;
    return n ? { text: (words ?? f.name)(n), button: n === 1 ? 'Show it' : 'Show them', go: () => { if (!view && n < f.list.length) (app.state.check ??= {}).only = { id, ids }; app.go(view ?? 'check', { filter: filter ?? id }); } } : null;
  }
  /* What Innoslate marks on a context diagram with a yellow or a dashed line. */
  const onContext = id => gap(id, within((found.get(id)?.list ?? []).filter(x => x[2]?.[0] === 'Open context diagram').map(x => x[0])));
  const loose = (kind, one, many) => gap('loose', is(kind), null, null, n => `${count(n, one + ' is', many + ' are')} not linked to anything`);
  const has = (kind, text) => L[kind].length ? [text ?? count(L[kind].length, KINDS[kind].one, KINDS[kind].many), kind] : null, jobs = g.coverage('functions', ['parts']), SEE = ['Open diagrams', 'diagrams'];

  /* ---------- which items belong to which deliverable, by their links and types ---------- */
  const drawnPeople = L.parts.filter(labelled('Personnel', 'Organization')), notedPeople = L.notes.filter(e => /^(SH|SD|STK)(?![a-z])/i.test(window.Chain.std(e.number)) || /stakeholder/i.test(g.docOf(e)?.name ?? ''));
  const people = [...(g.strict ? [] : drawnPeople).map(e => ({ number: e.number, who: nameOf(e), what: about(e) })), ...(g.strict ? window.Stakeholders.all(g) : notedPeople.map(e => ({ number: e.number, who: nameOf(e), what: about(e) })))], peopleOn = g.strict ? 'people' : notedPeople.length ? 'notes' : 'parts';
  const outside = L.parts.filter(labelled(...OUTSIDE)), ours = g.leaves(L.parts).filter(e => !outside.includes(e));
  const steps = new Map(L.functions.map(e => [e, g.children(e).filter(is('functions'))])), split = L.functions.filter(e => steps.get(e).length), main = L.functions.filter(e => !g.parents(e).some(is('functions'))), own = g.strict ? main.filter(e => g.on('functions').includes(e)) : main, drawn = e => 'LML_ACTION' in (e.diagrams ?? {});
  /* A subsystem requirement comes from another system requirement. A heading that only holds a list does not count as one. */
  const over = e => g.up(e).filter(p => /\b(shall|must)\b/i.test(textOf(p))), sub = g.on('subsystem'), sys = g.on('system');
  const functional = L.system.filter(e => labelled('Functional Requirement')(e) || /^FR(?![a-z])/i.test(e.number)), idle = list => g.leaves(list).filter(e => !g.reaches(e, g.NEXT.system)), bare = sub.filter(e => !g.carriers(e).length);
  /* What a study was for: what it, or the decision it led to, is linked to. A Pugh matrix compares whole designs. */
  const aim = (s, ...kinds) => uniq([s, ...R.decisionsOf(g, s)].flatMap(e => linked(e, ...kinds)));
  const forParts = L.studies.filter(s => aim(s, 'parts').length), forTargets = L.studies.filter(s => aim(s, 'system').length), concept = L.studies.filter(s => !forParts.includes(s) && !forTargets.includes(s) || window.Study.decode(s.html)?.method === 'pugh');
  /* On a project that follows the standard the map sorts them, and this page follows it. */
  const sorted = g.strict ? window.ProcessMap.studiesFor(g, S) : { concept, sizing: forTargets, choosing: forParts };
  const drawnContext = g.strict ? window.Diagrams.contexts(g) : [], toDraw = g.strict && window.Diagrams.contextToDraw(app);
  /* A deliverable that is a file: each of its parts by the name the standard gives it. label: the one it has to carry. -> what the list needs to know about it */
  const filed = (label, ...parts) => {
    const all = parts.map(([re, words, name]) => ({ words, name, files: L.files.filter(e => re.test(e.name)) })), there = [...new Set(all.flatMap(x => x.files))];
    return { filed: true, any: there.length, have: there.map(e => [title(e), () => app.open(e)]), gaps: [...all.filter(x => !x.files.length).map(x => ({ text: `No ${x.words} yet`, button: 'Add file', go: () => window.Files.open(app, { as: { sort: label ? 'report' : 'other', name: x.name } }) })),
      ...there.filter(e => label && !labelled(label)(e)).map(e => ({ text: `${title(e)} does not have the label ${window.Chain.ownLabel(label)}`, button: 'Edit it', go: () => app.edit(e) }))] };
  };

  /* ---------- the copies: [name, column titles, rows] ---------- */
  const asks = (name, list, from) => [name, ['Number', 'Requirement', 'Type', 'Comes from', 'Goes to', 'Why'], list.map(e => [e.number, say(e), g.labels(e).map(l => l.replace(/ Requirement$/, '')).join(', '), nums([...g.comesFrom(e, from), ...over(e)]), nums(onward(e)), said(e, 'Rationale')])];
  const inside = (name, list) => [name, ['Function', 'Step', 'What happens', 'Done by', 'Uses', 'Sends'], list.flatMap(f => steps.get(f).map((s, i) => [title(f), s.number || i + 1, say(s), nums(linked(s, 'parts')), nums(by(s, 'receives')), nums(by(s, 'generates'))]))];
  const compared = (name, list) => [name, ['Number', 'Trade study', 'Decision', 'Why', 'Used for'], list.map(e => { const d = R.decisionsOf(g, e); return [e.number, nameOf(e), d.map(title).join('; '), d.map(x => said(x, 'Justification') || textOf(x)).filter(Boolean).join('; '), nums(aim(e, 'parts', 'system'))]; }), list];
  const risks = () => ['Risks', ['Number', 'Risk', 'Probability (%)', 'Impact (%)', 'Level', 'Reduced by', 'Status'], L.risks.map(e => [e.number, say(e), g.attr(e, 'Probability'), g.attr(e, 'Consequence'), R.riskOf(g, e).level, nums(by(e, 'mitigated by')), g.standing(e)])];
  /* One row for each test of each check of each requirement. What stops earlier still gets its row, with the rest left blank. */
  const verify = (name, list) => [name, ['Requirement', 'Text', 'Check', 'Method', 'What counts as a pass', 'Test', 'Status', 'Result'], g.leaves(list).flatMap(r => {
    const family = g.family(r), checks = uniq(family.flatMap(x => g.follows(x, 'checks'))), pairs = checks.flatMap(c => { const t = [...g.follows(c, 'tests'), ...g.follows(c, 'validation')]; return t.length ? t.map(t => [c, t]) : [[c]]; });
    for (const t of family.flatMap(x => [...g.follows(x, 'tests'), ...g.follows(x, 'validation')])) if (!pairs.some(p => p[1] === t)) pairs.push([null, t]);
    return (pairs.length ? pairs : [[]]).map(([c, t]) => [short(r), say(r), c ? short(c) : '', c ? R.methodOf(g, c) : '', c && R.passOf(c) || (t ? said(t, 'Expected Result') : ''), t ? title(t) : '', t ? g.sayResult(t) : '', t ? g.result(t).actual : '']);
  })];
  const rounds = list => { const all = uniq(g.leaves(list).flatMap(r => g.family(r)).flatMap(x => [x, ...g.follows(x, 'checks')]).flatMap(x => [...g.follows(x, 'tests'), ...g.follows(x, 'validation')])); return window.Rounds.tables(app, g.leaves(all)); };
  const blank = (name, heads) => [name, heads, Array.from({ length: 5 }, (_, i) => heads.map((_, n) => n ? '' : `${i + 1}.`))];
  const pics = (list, ...types) => list.flatMap(e => types.map(t => [e, e.diagrams?.[t]?.image]).filter(x => x[1]));

  /* The three verification plans differ only in the requirements they cover. */
  function plan(id, name, what, kind, list, words) {
    const all = g.leaves(list), open = all.filter(e => !g.reaches(e, g.CHECKED)), checks = within(all.flatMap(r => g.family(r)).flatMap(e => g.follows(e, 'checks'))), K = wordsOf(kind);
    return { id, name, what, any: open.length < all.length, have: [open.length < all.length && [`${fmtNum(all.length - open.length)} of ${count(all.length, words + ' has', words + 's have')} a check`, 'checks']],
      gaps: [all.length ? some(open, `${words} has no check`, `${words}s have no check`, 'Show them', kind, 'unchecked') : at(`No ${words}s to check yet`, `Open ${K.many}`, kind), gap('how', checks), g.strict ? null : gap('test', checks), gap('failed', t => g.comesFrom(t, 'checks').some(checks))], copy: () => [verify(name, list), ...rounds(list)] };
  }
  const NEVER = "Innoslate has no place for this, so this page can't tell if you've done it.";
  return [
    [2, [
      { id: '1.1', name: 'Stakeholders and user needs', what: 'Everybody the project affects, what they need, and where you learned it.', any: L.needs.length || people.length, have: [has('needs'), people.length && [count(people.length, 'stakeholder'), peopleOn]],
        gaps: [L.needs.length ? null : add('needs', 'No user needs yet'), gap('source', null, 'needs', 'loose'), people.length ? null : { text: 'No stakeholders listed yet', button: 'List stakeholders', go: () => listPeople(app) }, sdgTo ? { text: `${title(sdgTo)} does not say which Sustainable Development Goals the project serves`, button: 'Add SDG mapping', go: () => window.Sdg.open(app, sdgTo) } : null], self: g.strict ? '' : 'Check yourself: which Sustainable Development Goals does the project serve?',
        copy: () => [['Stakeholders', ['Number', 'Stakeholder', 'About them'], people.map(p => [p.number, p.who, p.what])], ['User needs', ['Number', 'User need', 'Comes from', 'Goes to'], g.leaves(L.needs).map(e => [e.number, say(e), nums(g.family(e).flatMap(x => linked(x, 'notes', 'files'))), nums(g.family(e).flatMap(onward).filter(x => g.kind(x) !== 'needs'))])], ...(sdgs.length ? [['SDG mapping', window.Sdg.HEAD, sdgs]] : [])] },
      { id: '1.2', name: 'Context diagram and scenarios', what: 'The system, the people and other systems around it, and what happens when somebody uses it.', any: L.scenarios.length || outside.length || drawnContext.length, have: [drawnContext.length && [count(drawnContext.length, 'context diagram'), 'diagrams'], outside.length && [count(outside.length, 'person or system around yours', 'people and systems around yours'), 'parts'], has('scenarios')],
        gaps: [toDraw ? { text: drawnContext.length ? 'One of the two context diagrams is not drawn yet' : 'The two context diagrams are not drawn yet', button: toDraw.button, go: toDraw.go } : null, outside.length ? null : add('parts', 'Nobody and nothing around the system yet', 'Add outside system', 'External System'), some(outside.filter(e => !linked(e, 'connections').length), "person or outside system isn't connected to anything", "people and outside systems aren't connected to anything", 'Open parts', 'parts'), L.scenarios.length ? null : add('scenarios', 'No scenarios yet'), gap('untold'), ...(g.strict ? ['uncarried', 'hollow', 'against'].map(onContext) : [])], open: SEE,
        copy: () => [['Around the system', ['Number', 'Person or outside system', 'Type', 'Connected to'], outside.map(e => [e.number, nameOf(e), g.labels(e).filter(l => OUTSIDE.includes(l)).join(', '), linked(e, 'connections').map(c => [nums(linked(c, 'parts').filter(p => p !== e)), nameOf(c)].filter(Boolean).join(', by ')).join('; ')])],
          ['Scenarios', ['Number', 'Scenario', 'What happens'], L.scenarios.filter(e => !g.parents(e).some(is('scenarios'))).map(e => [e.number, nameOf(e), about(e) || g.children(e).map((c, i) => `${i + 1}. ${nameOf(c)}`).join('\n')])]], pics: pics([...drawnContext, ...L.parts.filter(e => /\bcontext\b/i.test(e.name) || labelled('Context')(e))], 'LML_ASSET', 'SYSML_IBD', IO) },
      { id: '1.3', name: 'Stakeholder requirements', what: 'What the system shall do for each user need, one requirement at a time.', any: L.requirements.length, have: [has('requirements')],
        gaps: [L.requirements.length ? null : add('requirements', 'No stakeholder requirements yet'), gap('need', null, 'needs', 'open'), gap('origin', is('requirements')), gap('empty', is('requirements'))], copy: () => [asks('Stakeholder requirements', L.requirements, 'needs')] },
      { id: '1.4', name: 'High-level action diagrams', what: 'The main things the system does, and the steps inside each one.', any: L.functions.length, have: [own.length && [count(own.length, 'main function'), 'functions'], split.length && [`${fmtNum(split.length)} with steps inside`, 'functions']],
        gaps: [L.functions.length ? split.length || L.functions.some(drawn) ? null : at('No function has steps inside yet', 'Open functions', 'functions') : add('functions', 'No functions yet'), g.strict ? some(window.Gaps.find(app).filter(x => x.rule.id === 'C9' && x.due === 2).map(x => x.e), 'step is done by nobody', 'steps are done by nobody', 'Show them', 'gaps', 'functions') : null], open: SEE,
        copy: () => [['Main functions', ['Number', 'Function', 'What it does', 'Done by'], main.map(e => [e.number, nameOf(e), about(e), nums(linked(e, 'parts'))])], inside('Steps inside the main functions', split.filter(within(main)))], pics: pics(main, 'LML_ACTION') },
      plan('1.5', 'Verification plan for stakeholder requirements', "How you'll check each stakeholder requirement, and what counts as a pass.", 'requirements', L.requirements, 'stakeholder requirement'),
    ]],
    [3, [
      { id: '2.1', name: 'System inputs and outputs', what: 'What goes in and out of the system, and which part does each function.', any: L.flows.length || L.parts.length, have: [has('flows'), jobs.total && [`${fmtNum(jobs.covered)} of ${count(jobs.total, 'function has', 'functions have')} a part`, 'functions']],
        gaps: [L.flows.length ? null : add('flows', 'No inputs or outputs yet'), L.parts.length ? gap('part', null, 'functions', 'open') : add('parts', 'No parts yet'), loose('flows', 'input or output', 'inputs and outputs')], open: SEE,
        copy: () => [['Inputs and outputs', ['Number', 'Input or output', 'Sent by', 'Used by'], L.flows.map(e => [e.number, say(e), nums(by(e, 'generated by')), nums(by(e, 'received by'))])], ['Which part does what', ['Number', 'Function', 'Part'], L.functions.map(e => [e.number, nameOf(e), linked(e, 'parts').map(title).join('; ')])]], pics: pics(L.parts.filter(e => !g.parents(e).some(is('parts'))), IO) },
      { id: '2.2', name: 'Trade studies and risks for the concept', what: 'The whole designs you compared (for example in a Pugh matrix), the one you picked, and what could go wrong with it.', any: (g.strict ? sorted.concept : L.studies).length || L.risks.length, have: [...(g.strict ? [sorted.concept.length && [count(sorted.concept.length, 'trade study', 'trade studies'), 'concept']] : [has('studies'), concept.length < L.studies.length && [`${fmtNum(concept.length)} not linked to a part or requirement`, 'studies']]), has('risks')],
        gaps: [sorted.concept.length ? null : g.strict ? at('No trade study for the concept yet', 'Open trade studies', 'concept') : at(L.studies.length ? 'Every trade study so far is about a part or a requirement, not a whole design' : 'No trade studies yet', 'Open trade studies', 'studies'), gap('decision', within(sorted.concept)), L.risks.length ? null : add('risks', 'No risks yet'), gap('unrated'), gap('risk')], copy: () => [compared('Trade studies', sorted.concept), risks()] },
      { id: '2.3', name: 'System requirements', what: 'Each stakeholder requirement turned into targets you can design for and measure.', any: sys.length, have: [sys.length && [count(sys.length, 'system requirement'), 'system']],
        gaps: [sys.length ? null : add('system', 'No system requirements yet'), gap('target', null, 'requirements', 'open'), gap('origin', within(sys)), gap('empty', within(sys))], copy: () => [asks('System requirements', sys, 'requirements')] },
      plan('2.4', 'Verification plan for system requirements', "How you'll check each system requirement, and what counts as a pass.", 'system', sys, 'system requirement'),
      { id: '2.5', name: 'Red Team critique and Attack-Response Table', what: 'Five ways another team\'s design could fail, and your answers to the five they send you.', own: 'Download blank tables', self: "For each one, write what the design assumes, what goes wrong and what you'd see. Include one limit of physics or size, one problem from the place it's used, and one between two parts that meet.",
        copy: () => [blank('Five ways this design could fail', ['Number', 'What the design assumes', 'What goes wrong', 'What you would see']), blank('Attack-Response Table', ['Number', 'What they said could fail', 'Your answer', 'What you changed'])],
        ...(g.strict && filed('Report', [/\bred.?team\b/i, 'red-team critique', 'Red-team critique'])) },
    ]],
    [4, [
      { id: '3.1', name: 'Detailed action diagrams', what: 'Every function broken into steps, with what passes from one step to the next.', any: split.length || L.functions.some(drawn), have: [split.length && [`${count(split.length, 'function')} with steps inside`, 'functions'], has('flows')],
        gaps: [L.functions.length ? some(own.filter(e => !steps.get(e).length && !drawn(e)), 'main function has no steps inside', 'main functions have no steps inside', 'Open functions', 'functions') : add('functions', 'No functions yet'), L.flows.length ? null : add('flows', 'Nothing passes between steps yet'), gap('shared-lane')], open: SEE, copy: () => [inside('Steps inside each function', split)], pics: pics(L.functions, 'LML_ACTION') },
      { id: '3.2', name: 'Physical input/output diagram', what: 'The parts of the system, how they connect, and what each connection carries.', any: L.connections.length, have: [has('parts'), has('connections')],
        gaps: [L.parts.length ? null : add('parts', 'No parts yet'), L.connections.length ? null : add('connections', 'No connections between parts yet'), some(L.connections.filter(e => !by(e, 'transfers').length && !textOf(e)), "connection doesn't say what it carries", "connections don't say what they carry", 'Open connections', 'connections'), loose('parts', 'part', 'parts'), gap('uncarried'), gap('against'), gap('boundary')], open: SEE,
        copy: () => [['Connections between parts', ['Number', 'Connection', 'Between', 'Carries'], L.connections.map(e => [e.number, say(e), by(e, 'connects to').map(title).join(' and '), nums(by(e, 'transfers'))])]], pics: pics(L.parts, IO) },
      { id: '3.3', name: 'Functional requirements document', what: 'What the system has to do, with the function and the part that do it.', any: functional.length, have: [functional.length && [count(functional.length, 'functional requirement'), g.pageOf(functional[0])]],
        gaps: [functional.length ? null : at('No system requirement has the type "Functional Requirement" yet', 'Open system requirements', 'system'), some(idle(functional), 'functional requirement has no function or part', 'functional requirements have no function or part', 'Show them', g.pageOf(idle(functional)[0] ?? {}), 'open')],
        copy: () => [['Functional requirements', ['Number', 'Requirement', 'Comes from', 'Function', 'Part', 'Check'], functional.map(e => [e.number, say(e), nums([...g.comesFrom(e, 'requirements'), ...over(e)]), nums(g.follows(e, 'functions')), nums([...g.follows(e, 'parts'), ...g.follows(e, 'functions').flatMap(f => linked(f, 'parts'))]), nums(g.follows(e, 'checks'))])]] },
      { id: '3.4', name: 'Trade studies for each subsystem', what: 'The options you compared for each subsystem, the numbers that became requirements, and the risks.', any: sorted.sizing.length, have: [sorted.sizing.length && (g.strict ? [count(sorted.sizing.length, 'document') + ' behind a number', 'sizing'] : [count(forTargets.length, 'trade study', 'trade studies') + ' linked to a system requirement', 'studies']), has('risks')],
        gaps: [sorted.sizing.length ? null : g.strict ? at('No number of a subsystem requirement has a document behind it yet', 'Open studies', 'sizing') : at('No trade study is linked to a system requirement yet', 'Open trade studies', 'studies'), gap('decision', within(sorted.sizing))], copy: () => [compared('Trade studies for each subsystem', sorted.sizing), risks()] },
      { id: '3.5', name: 'Subsystem requirements', what: 'What each subsystem has to do to meet the system requirements.', any: sub.length, have: [sub.length && [count(sub.length, 'subsystem requirement'), 'subsystem']],
        gaps: [sub.length ? null : add('subsystem', 'No subsystem requirements yet'), some(bare, 'subsystem requirement belongs to no subsystem', 'subsystem requirements belong to no subsystem', 'Show them', 'subsystem', 'open'), gap('origin', within(sub)), gap('empty', within(sub))], copy: () => [asks('Subsystem requirements', sub, 'requirements')] },
      plan('3.6', 'Verification plan for subsystem requirements', "How you'll check each subsystem requirement, and what counts as a pass.", 'subsystem', sub, 'subsystem requirement'),
      { id: '3.7', name: 'Trade study for choosing components', what: 'The components you compared, the ones you picked, and the risks that come with them.', any: sorted.choosing.length, have: [sorted.choosing.length && (g.strict ? [count(sorted.choosing.length, 'trade study', 'trade studies'), 'choosing'] : [count(forParts.length, 'trade study', 'trade studies') + ' linked to a part', 'studies']), has('risks')],
        gaps: [sorted.choosing.length ? null : g.strict ? at('No trade study for a component yet', 'Open trade studies', 'choosing') : at('No trade study is linked to a part yet', 'Open trade studies', 'studies'), gap('decision', within(sorted.choosing))], copy: () => [compared('Trade studies for components', sorted.choosing), risks()] },
      { id: '3.8', name: 'Design analysis report and bill of materials', what: 'Calculations or a simulation that show the design works, and a list of everything to buy or make.', own: ours.length ? 'Download parts list' : '', have: [ours.length && [count(ours.length, 'part') + ' to start the bill of materials from', 'parts']], self: `${NEVER} The parts list leaves how many, the supplier and the price for you to fill in.`,
        copy: () => [['Bill of materials', ['Number', 'Part', 'What it does', 'How many', 'Supplier', 'Price'], ours.map(e => [e.number, nameOf(e), about(e), '', '', ''])]],
        ...(g.strict && { self: ours.length ? 'The parts list leaves how many, the supplier and the price for you to fill in.' : '', ...filed('Report', [/\bdesign analysis\b/i, 'design analysis report', 'Design analysis report'], [/\bbill of materials\b|\bBOM\b/i, 'bill of materials', 'Bill of materials']) }) },
      { id: '3.9', name: 'Capstone proposal with project plan', what: 'The problem, the people, your design, its functional requirements, and a plan with dates for the work ahead.', own: '', self: `${NEVER} The project report under Documents and files has most of the tables you need.`, open: ['Open documents', 'documents'],
        ...(g.strict && { self: 'The project report under Documents and files has most of the tables you need.', ...filed('', [/\bproposal\b/i, 'capstone proposal', 'Capstone proposal'], [/\bproject plan\b/i, 'project plan', 'Project plan']) }) },
    ]],
  ].map(([gate, list]) => [gate, list.map(d => { const gaps = (d.gaps ?? []).filter(Boolean); return { ...d, have: (d.have ?? []).filter(Boolean), gaps, state: d.own != null && !d.filed ? 'own' : !d.any ? 'none' : gaps.length ? 'part' : 'done' }; })]);
}

/* ---------- copies of one deliverable ---------- */
/* The tables, the drawings Innoslate keeps a picture of, and trade studies as they were written. */
async function asCopy(app, d, format) {
  await window.Rounds.ready();
  if (d.pics?.length) app.announce('Getting the diagrams from Innoslate.');
  const pictures = (await Promise.all((d.pics ?? []).map(async ([e, key]) => { const src = await connector.picture(key).catch(() => null); return src && { src, words: title(e) }; }))).filter(Boolean);
  const doc = { name: d.name, project: app.ctx.project, sections: [...(pictures.length ? [{ title: 'Diagrams', pictures }] : []), ...d.copy().filter(p => p[2].length).flatMap(([name, head, rows, studies, text]) => [{ title: name, text, head, rows }, ...(studies ?? []).filter(e => e.html).map(e => ({ title: title(e), html: e.html }))])] };
  return window.Office.forReader(format) && d.own == null ? window.Office.explain(app, doc, d.what) : doc;
}

/* ---------- one file for a whole gate ---------- */
/* The parts somebody ticked, one after the other, with a list of contents in front and the numbers explained at the end. What the reviewers get is not settled, so the student picks. */
async function gateFile(app, name, chosen, documents, front = [], report = null) {
  /* With the story of the project in front, everything after it is an appendix. */
  const at = n => (n > 25 ? String.fromCharCode(64 + Math.floor(n / 26)) : '') + String.fromCharCode(65 + n % 26), mark = report ? n => `Appendix ${at(n)}: ` : () => '';
  const sections = [...front, ...(report ? await report.sections(new Map(chosen.map((d, i) => [d.id, `Appendix ${at(i)}`]))) : [])];
  for (const [i, d] of chosen.entries()) { const c = await asCopy(app, d); sections.push({ part: `${mark(i)}${d.id} ${d.name}`, text: d.what }, ...(c.sections.length ? c.sections : [{ text: 'Nothing here yet.' }])); }
  for (const [i, d] of documents.entries()) { const c = window.Kit.wholeDocument(app, d, 'pdf', true); sections.push({ part: mark(chosen.length + i) + title(d), text: c.intro }, ...c.sections); }
  const n = sections.filter(s => s.part).length, doc = window.Office.explain(app, { name, project: app.ctx.project, sections }, ``), last = doc.sections.at(-1);
  if (doc.sections.length > sections.length) { doc.sections[doc.sections.length - 1] = { ...last, title: undefined, part: last.title }; doc.intro = doc.intro.replace('The last table says', 'The last part says'); }
  return doc;
}
function askGate(app, gate, about, list) {
  const { g } = app.ctx, d = window.Kit.dialog('choose hi-file', `One file for Gate ${gate}`), store = `project-gate-file:${app.ctx.home}:${gate}`, name = `Gate ${gate}: ${about[0].toLowerCase()}${about.slice(1)}`;
  let kept = null; try { kept = JSON.parse(localStorage.getItem(store)); } catch { /* nothing kept, or a private window */ }
  const full = new Set(g.items.map(e => g.docOf(e)).filter(Boolean)), docs = g.lists.documents.filter(x => full.has(x)).sort(byNumber);
  const earlier = work(app).filter(([n]) => n < gate).flatMap(([, l]) => l);
  const lines = [...[...earlier, ...list].map(x => { const able = !!x.copy && (x.state !== 'none' || !!x.own) && x.own !== ''; return { id: x.id, x, able, early: earlier.includes(x), on: able && x.own == null && !earlier.includes(x), name: `${x.id} ${x.name}`, tone: STATE[x.state][0], say: !able ? x.own === '' ? x.have.length ? 'It is a file in Innoslate. Hand it in as a separate file.' : 'Not in Innoslate. Hand it in as a separate file.' : "Not started yet, so there's nothing to include." : x.own ? `${x.own.replace(/^Download /, '').replace(/^./, c => c.toUpperCase())}, to fill in by hand.` : x.gaps.length ? `${STATE[x.state][1]}. ${x.gaps[0].text}${x.gaps.length > 1 ? `, and ${x.gaps.length - 1} more` : ''}.` : `${STATE[x.state][1]}.` }; }),
    ...docs.map(e => ({ id: `doc ${e.id}`, doc: e, able: true, on: false, name: title(e), tone: 'quiet', say: window.Kit.sayDocument(g, e) }))];
  for (const l of lines) { if (l.able && Array.isArray(kept)) l.on = kept.includes(l.id); l.box = el('input', { type: 'checkbox', checked: l.on, disabled: !l.able, onchange: () => { l.on = l.box.checked; paint(); } }); }
  const diff = window.Changes.line(app, gate, on => { if (on != null && !Array.isArray(kept)) diff.on = diff.box.checked = on; paint(); }); if (Array.isArray(kept)) diff.on = diff.box.checked = kept.includes(diff.id);
  const report = window.Report.line(app, gate, () => paint()), first = [diff, report]; if (Array.isArray(kept) && kept.includes('no report')) report.on = report.box.checked = false;
  const row = l => el('li', { className: l.able ? '' : 'off' }, el('label', {}, l.box, el('span', { dir: 'auto' }, l.name, el('span', { className: `small ${l.tone}`, textContent: l.say })))), say = el('p', { className: 'small', attrs: { role: 'status' } });
  const make = (format, words, main) => el('button', { type: 'button', className: main ? 'main' : '', textContent: words, onclick: async () => {
    const on = [...first, ...lines].filter(l => l.on && l.able); try { localStorage.setItem(store, JSON.stringify([...on.map(l => l.id), ...(report.able && !report.on ? ['no report'] : [])])); } catch { /* it lasts as long as the window */ }
    for (const b of buttons) b.disabled = true; say.className = 'small quiet'; say.textContent = 'Making the file...';
    try { const note = await window.Office.save(format, await gateFile(app, name, on.filter(l => l.x).map(l => l.x), on.filter(l => l.doc).map(l => l.doc), diff.on && diff.able ? diff.sections() : [], report.on && report.able ? report : null)); window.Past.handedIn(app, gate); say.className = note ? 'small warn' : 'small good'; say.textContent = note || 'File saved to your downloads.'; }
    catch (e) { say.className = 'small bad'; say.textContent = connector.saying(e, "Couldn't make this file. Take one part out and try again, or reload the page."); }
    paint(true);
  } }), buttons = [make('pdf', 'Download PDF', true), make('docx', 'Download Word')];
  function paint(done) { const n = [...first, ...lines].filter(l => l.on && l.able).length; for (const b of buttons) b.disabled = !n; if (!done) { say.className = 'small quiet'; say.textContent = n ? `${count(n, 'part')} picked.` : 'Tick at least one part.'; } }
  d.append(el('h2', { textContent: `One file for Gate ${gate}` }), el('p', { className: 'quiet', textContent: 'Tick what the reviewers should get. Each part starts on a new page, after a table of contents.' }), ...(window.Draft.size() ? [el('p', { className: 'small warn', textContent: 'Your draft changes go in too. Save them first if the reviewers will also look in Innoslate.' })] : []),
    el('div', { className: 'hi-parts' }, el('ul', { className: 'choose-list' }, diff.node, report.node, ...lines.filter(l => l.x && !l.early).map(row)), ...(earlier.length ? [el('details', { open: lines.some(l => l.early && l.on) }, el('summary', { textContent: 'Add lists from earlier gates' }), el('ul', { className: 'choose-list' }, ...lines.filter(l => l.early).map(row)))] : []), ...(docs.length ? [el('details', { open: lines.some(l => l.doc && l.on) }, el('summary', { textContent: 'Add a whole document' }), el('ul', { className: 'choose-list' }, ...lines.filter(l => l.doc).map(row)))] : [])), say,
    el('div', { className: 'acts' }, ...buttons, el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() })));
  paint(); d.showModal(); (lines.find(l => l.able)?.box ?? buttons[0]).focus();
}

/* ---------- the page ---------- */
const STATE = { done: ['good', 'Ready'], part: ['warn', 'Partly there'], none: ['quiet', 'Not started'], own: ['quiet', 'Check it yourself'] };
const kept = app => 'project-gate:' + app.ctx.home;

function line(app, d) {
  const [tone, words] = STATE[d.state], copies = d.copy && (d.state !== 'none' || d.own) && d.own !== '';
  const box = itemRow({ id: d.id,
    main: [el('h3', {}, `${d.id} ${d.name}`), el('p', { className: 'quiet hi-what', textContent: d.what })],
    side: [el('p', { className: 'status ' + tone, textContent: words }), d.have.length ? el('p', { className: 'hi-have' }, ...d.have.map(([text, view]) => el('button', { type: 'button', className: 'plain', textContent: text, onclick: () => typeof view === 'function' ? view() : app.go(view) }))) : null,
      d.gaps.length ? el('ul', { className: 'hi-gaps' }, ...d.gaps.map(x => el('li', {}, el('span', { textContent: x.text + '.' }), ' ', plainBtn(x.button, x.go, `${x.button}: ${x.text}`)))) : null, d.self ? el('p', { className: 'small quiet hi-what', textContent: d.self }) : null],
    acts: [d.open ? window.Kit.iconBtn(d.open[1], `${d.open[0]} for ${d.name}`, () => app.go(d.open[1]), { tip: d.open[0] }) : null, copies && d.own == null ? window.Kit.iconBtn('print', `Print ${d.name}`, async () => window.Kit.printCopy(await asCopy(app, d, 'pdf')), { tip: 'Print' }) : null,
      copies ? window.Kit.copyIcon(d.own ? d.own.replace(/^Download /, '') : d.name, format => asCopy(app, d, format)) : null] });
  box.classList.add('hi', d.state);
  return box;
}

const counted = list => list.filter(d => d.state !== 'own'), ready = list => counted(list).filter(d => d.state === 'done').length;
/* The gate the team is working towards: the first one with something missing. */
const nextGate = all => ([...all].find(([, l]) => ready(l) < counted(l).length) ?? [4])[0];
window.Views.handin = (host, app) => {
  const all = new Map(work(app)), st = app.state.handin ??= {};
  if (!st.gate) { try { st.gate = Number(localStorage.getItem(kept(app))); } catch { /* private window */ } }
  if (!all.has(st.gate)) st.gate = nextGate(all);
  const [, week, about] = GATES.find(x => x[0] === st.gate), list = all.get(st.gate), n = ready(list), own = list.length - counted(list).length;
  const pick = gate => { st.gate = gate; try { localStorage.setItem(kept(app), gate); } catch { /* it lasts as long as the page */ } app.refresh(); app.announce(`Showing gate ${gate}.`); };
  const gates = el('ol', { className: 'hi-gates' }, ...GATES.map(([gate, w, name]) => {
    const l = all.get(gate), r = l && ready(l), c = l && counted(l).length, state = !l ? 'done' : r === c ? 'done' : l.some(d => ['done', 'part'].includes(d.state)) ? 'part' : 'none';
    return el('li', { className: `${state}${gate === st.gate ? ' here' : ''}` }, l ? el('button', { type: 'button', className: 'open', id: 'gate-' + gate, onclick: () => pick(gate), attrs: { 'aria-pressed': String(gate === st.gate) } }, `Gate ${gate}`) : el('span', { className: 'hi-first', textContent: `Gate ${gate}` }),
      el('span', { textContent: name }), el('span', { className: 'small quiet', textContent: l ? `Week ${w}. ${r} of ${c} ready` : `Week ${w}. Nothing to hand in from here` }));
  }));
  const pieces = app.pieces.filter(p => p.id !== 'rest').length;
  host.append(pageHead('What to hand in', 'How far you are with every deliverable of the course.'),
    el('section', { className: 'panel' }, gates, pieces > 1 && !app.focus ? el('p', { className: 'small warn', textContent: `This project has ${count(pieces, 'user needs document')}, counted together here. To see just one, pick it under "Show" in the list of pages.` }) : null),
    el('section', { className: 'panel', attrs: { 'aria-labelledby': 'hi-h' } }, el('div', { className: 'hi-top' }, el('div', {}, el('h2', { id: 'hi-h', textContent: `Gate ${st.gate}: ${about[0].toLowerCase()}${about.slice(1)}` }),
      el('p', { className: 'quiet', textContent: `Week ${week}, with a mock review the week before. ${n} of ${counted(list).length} ready${own ? `, and ${fmtNum(own)} to check yourself` : ''}.` }), el('p', { className: 'small quiet' }, 'Ready means this page found nothing missing. For mistakes, open ', el('button', { type: 'button', className: 'plain', textContent: 'Check the project', onclick: () => app.go('check') }), `.${window.Draft.size() ? ' The files you download include your draft changes.' : ''}`)), window.Kit.wordBtn('download', 'One file for this gate', () => askGate(app, st.gate, about, list), { id: 'gate-file' })), app.ctx.g.strict && st.gate > 2 ? el('p', { className: 'small', textContent: 'Worked in a branch? Before the merge, read the Differences table in Innoslate. Every change to approved work needs the Decision that allowed it.' }) : '', el('div', { className: 'rows hi-rows' }, ...list.map(d => line(app, d)))));
};
/* For Home: { gate, week, about, ready, of, left: the deliverables that are not ready }. */
function next(app) { const all = new Map(work(app)), [gate, week, about] = GATES.find(x => x[0] === nextGate(all)), list = counted(all.get(gate)); return { gate, week, about, ready: ready(list), of: list.length, left: list.filter(d => d.state !== 'done') }; }
window.Handin = { work, next };
})();
