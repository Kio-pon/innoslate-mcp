// Works out what each item is, how the items hang together and where a user need's story stops. No DOM access.
(() => {
const BINDS = /\b(shall|must|should)\b/i;   // the verbs of a requirement
const { CHAIN, KINDS, OUTSIDE, rank, std, own, stdLabel } = window.Chain;
const numCmp = new Intl.Collator('en', { numeric: true }).compare;
const byNumber = (a, b) => (!a.number - !b.number) || numCmp(std(a.number), std(b.number)) || numCmp(a.name, b.name);   // items without a number come last
const PASSED = 'Passed', FAILED = 'Failed';

/* What a number, or the name of a document, says about the items. Students and imported files number things in many ways. */
const NUMBERED = [['needs', 'UN'], ['requirements', 'SR'], ['checks', 'VR'], ['scenarios', 'SC', 'UC'], ['notes', 'EX', 'SD'], ['report', 'REP'], ['system', 'SYS', 'SUBSYS', 'SSR', 'SUB', 'FR', 'TR']];
const NAMED = [['checks', /verification/i], ['needs', /user needs?\b/i], ['requirements', /stakeholders?.? req/i], ['scenarios', /scenario|use case/i], ['notes', /extract|notes|minutes|interview/i], ['system', /requirement/i]];

/* only: the ids to list when the student looks at one part of the project. Links are still followed through all of it.
   spent: the highest number given so far under each stem, also when that item was deleted since.
   earlier: the newest result of each test in the test rounds, see pages/rounds.js. */
function build(items, schema, only = null, spent = new Map(), earlier = new Map()) {
  items = window.Settings.without(items);
  const byId = new Map(items.map(e => [e.id, e])), S = schema;
  const id = name => { try { return S.relation(name).id; } catch { return null; } };
  const REL = { parent: id('decomposes'), child: id('decomposed by'), source: id('sourced by'), inside: id('source of'), references: id('references'), met: id('satisfied by'), traced: id('traced from'), led: id('traced to'), proves: id('verifies'), settled: [id('results in'), id('resolved by')] };
  const is = (e, cls) => S.family(e.classId).some(c => S.className(c) === cls);
  const to = (e, rel) => e.rels.filter(r => r.relationId === rel).map(r => byId.get(r.targetId)).filter(Boolean);
  const labels = e => [...e.labelIds.map(l => S.labelNames.get(l)).filter(Boolean), ...(e.asks ?? [])].map(stdLabel), no = e => std(e?.number);   // both by the names of the standard
  const attr = (e, name) => { const p = S.property(name, e.classId); return p == null ? undefined : e.attrs[p]; };
  const isSuite = e => labels(e).includes('Test Suite');
  const starts = (e, ...prefixes) => prefixes.some(p => new RegExp(`^${p}(?![a-z])`, 'i').test(no(e)));

  const parents = e => to(e, REL.parent).filter(p => p.id !== e.id && is(e, 'Statement') === is(p, 'Statement'));
  /* Steps follow the diagram in Innoslate. Everything else follows its number. */
  const places = new Map(), placeOf = (e, c) => { if (!places.has(e.id)) places.set(e.id, new Map(e.steps.map((id, i) => [id, i]))); return places.get(e.id).get(c.gid) ?? 1e9; };
  const children = e => to(e, REL.child).filter(c => c.id !== e.id).sort((a, b) => (e.steps?.length ? placeOf(e, a) - placeOf(e, b) : 0) || byNumber(a, b));
  /* A subsystem requirement is traced from a system requirement: the same stage, one level down. */
  const same = (e, rel) => to(e, rel).filter(x => x.id !== e.id && kindOf.get(x.id) === kindOf.get(e.id));
  const up = e => [...same(e, REL.parent), ...same(e, REL.traced)], down = e => [...same(e, REL.child), ...same(e, REL.led)];
  /* "Sourced by" joins an item to its document, and also to the study, report or file its content came from. Only the first is where it lives. */
  const PREFIXES = NUMBERED.flatMap(([, ...p]) => p), isCited = a => labels(a).some(l => ['Trade Study', 'Report', 'Standard'].includes(l));
  const isDoc = a => is(a, 'Artifact') && (isSuite(a) || labels(a).some(l => / Document$/.test(l)) || starts(a, ...PREFIXES) && !isCited(a) && !attr(a, 'File'));
  /* The document an item is in, its own or the one its parent is in. An artifact without a label or a number that says so counts as a document only when nothing better is there. */
  const docs = new Map();
  function docOf(e, seen = new Set()) {
    if (docs.has(e.id)) return docs.get(e.id);
    if (seen.has(e.id)) return null;
    seen.add(e.id);
    const from = to(e, REL.source);
    let d = from.find(isDoc) ?? (is(e, 'Test Case') ? to(e, REL.references).find(isSuite) : null) ?? null;
    for (const p of d ? [] : parents(e)) if (d = docOf(p, seen)) break;
    if (!d && is(e, 'Statement')) d = from.find(a => !isCited(a)) ?? null;
    docs.set(e.id, d);
    return d;
  }

  /* ---------- the levels of the standard ---------- */
  /* A test plan has one group for each phase, and the group is a Test Case too: TS.1.2 System Validation holds TS.1.2.1. It tests nothing itself. */
  const isPlan = d => /^test plan$/i.test(d.name.trim()), filled = (e, ...names) => names.some(n => attr(e, n));
  const GROUP = /^TS\.\d+\.\d+$/i, isGroup = e => is(e, 'Test Case') && GROUP.test(no(e)) && !e.rels.some(r => JOINED.includes(r.relationId)) && !filled(e, 'Set Up', 'Expected Result', 'Actual Result')
    && to(e, REL.references).some(s => isSuite(s) && (isPlan(s) || to(e, REL.child).some(c => is(c, 'Test Case'))));
  const groupOf = (e, seen = new Set()) => { for (const p of to(e, REL.parent)) if (!seen.has(p)) { seen.add(p); const x = isGroup(p) ? p : groupOf(p, seen); if (x) return x; } return null; };
  /* Where an item is kept: its group of the test plan, or else its document. */
  const homeOf = e => (is(e, 'Test Case') && groupOf(e)) || docOf(e);
  const groups = suite => items.filter(e => isGroup(e) && docOf(e) === suite).sort(byNumber);
  /* ACT.1 is everything the system and its surroundings do, with one block for each scenario. Where ACT.2 stands beside it, ACT.1 is a function like any other. */
  const only1 = pre => !items.some(e => new RegExp(`^${pre}\\.([2-9]|[1-9]\\d+)$`, 'i').test(no(e))), tree = { ACT: only1('ACT'), AST: only1('AST') };
  const isTop = e => tree.ACT && /^ACT\.1$/i.test(no(e)) && is(e, 'Action'), isSystem = e => tree.AST && /^AST\.1$/i.test(no(e)) && is(e, 'Asset');
  /* A project that starts from the template follows the standard. There, a link counts under its own name only, and what a requirement is inside of says nothing. Older projects are read as they were made. One with no action and no part yet is new, unless it was begun with the numbers of an older one. */
  const fresh = !items.some(e => is(e, 'Action') || is(e, 'Test Case') || is(e, 'Asset') && !starts(e, 'OCD')) && items.every(e => !(is(e, 'Requirement') || is(e, 'Statement')) || !no(e) || /^(EX|SD|UN|SR|SYS|SUBSYS|VR)\.\d/i.test(no(e)));
  const strict = fresh || items.some(e => isTop(e) || isSystem(e)), FLAT = ['needs', 'requirements', 'system', 'checks'];
  /* A context diagram is an asset in Innoslate, but it is a drawing with parts on it and not a part of the system. */
  const isFrame = e => is(e, 'Asset') && starts(e, 'OCD');
  /* What new scenarios and parts go under, when the project has it: the top-level action and the system itself. */
  const rootOf = kind => items.find({ scenarios: isTop, parts: isSystem }[kind] ?? (() => false));
  /* A scenario numbered or labelled by the standard. What is inside it are steps, not smaller scenarios. */
  const byStandard = e => labels(e).includes('Scenario') || starts(e, 'ACT');
  /* SC.5.3 inside the scenario SC.5: its number begins like a scenario, but it is a step of one. */
  const stepOf = e => parents(e).some(p => is(p, 'Action') && labels(p).includes('Scenario') && !isTop(p));

  const said = x => NUMBERED.find(([, ...p]) => starts(x, ...p))?.[0];
  const holds = d => d ? said(d) ?? NAMED.find(([, re]) => re.test(d.name))?.[0] : undefined;
  /* A section title, a table or template guidance: not written as a requirement, joined to nothing, and shaped like a section. */
  const JOINED = ['traced from', 'traced to', 'satisfies', 'satisfied by', 'verifies', 'verified by', 'refines', 'refined by'].map(id).filter(x => x != null);
  function isHeading(e) {
    if (e.draft || BINDS.test(e.html) || e.rels.some(r => JOINED.includes(r.relationId))) return false;
    const words = e.html.replace(/<[^>]*>/g, ' ').trim(), kids = e.rels.some(r => r.relationId === REL.child);
    if (!words) return kids || /^\d+(\.\d+)*\.?$/.test(e.number);
    return /^(?:[A-Z]\.)?\d+(?:\.\d+)*\.?$/.test(e.number) && (kids || words.length > 300 || /^guidance:/i.test(words) || /^\d+\.$/.test(e.number) || /<(table|ul|ol|h\d|img)\b/i.test(e.html));
  }
  /* A sentence Innoslate wrote when the document was made, with the blank still in it: "shall Type .", "a size of no more than 0." */
  const unfilled = e => /\bshall\b/i.test(e.html) && /(\bshall(\s+(type|value))?\s*\.?|\b(no more than|no less than|at most|at least)\s+0\s*\.?)$/i.test(e.html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\s+/g, ' ').trim());
  const kindOf = new Map();
  function sort(e) {
    if (kindOf.has(e.id)) return kindOf.get(e.id);
    kindOf.set(e.id, 'other');   // so that two items inside each other cannot go round forever
    const k = place(e); kindOf.set(e.id, k); return k;
  }
  function place(e) {
    const doc = docOf(e), own = labels(e);
    if (is(e, 'Test Case')) {
      if (isGroup(e)) return 'headings';
      const phase = groupOf(e); if (phase) return /validation/i.test(phase.name) ? 'validation' : 'tests';
      /* In a test plan but in none of its groups: System Validation is the stakeholder level of the chain, so there every check it closes is one of a stakeholder requirement. */
      const closes = to(e, REL.proves).map(c => docOf(c)), user = d => !!d && /^VR\.1$/i.test(no(d)) && /stakeholder/i.test(d.name);
      return starts(e, 'VAL') || /validation/i.test(doc?.name ?? '') || to(e, REL.traced).some(n => is(n, 'Statement') && !is(n, 'Requirement')) || doc && isPlan(doc) && closes.length && closes.every(user) ? 'validation' : 'tests';
    }
    if (is(e, 'Task')) return 'other';
    if (is(e, 'Action')) return own.includes('Scenario') || own.includes('Use Case') || !stepOf(e) && (said(e) === 'scenarios' || holds(doc) === 'scenarios') || (!starts(e, 'F', 'ACT') && parents(e).some(p => sort(p) === 'scenarios' && !byStandard(p))) ? 'scenarios' : 'functions';
    if (is(e, 'Port')) return 'other';
    if (is(e, 'Asset')) return isFrame(e) ? 'other' : 'parts';
    if (is(e, 'Connection') || is(e, 'Conduit')) return 'connections';
    if (is(e, 'Input/Output')) return 'flows';
    if (is(e, 'Requirement')) {
      if (isHeading(e)) return 'headings';
      const k = said(e) ?? holds(doc);
      if (k && k !== 'report') return k;
      if (own.includes('Verification Requirement')) return 'checks';
      // text that came in with an imported file: a requirement only when it reads like one or is linked like one
      return doc && !BINDS.test(e.html) && !e.rels.some(r => r.relationId === REL.traced || r.relationId === REL.met) ? 'notes' : 'system';
    }
    if (is(e, 'Statement')) { const k = said(e) ?? holds(doc); return own.includes('User Need') || k === 'needs' ? 'needs' : ['scenarios', 'report'].includes(k) ? k : 'notes'; }
    if (is(e, 'Decision')) return 'decisions';
    if (is(e, 'Risk')) return 'risks';
    if (is(e, 'Issue')) return 'issues';
    /* What a part weighs and costs is a value of that part, not a number the team tracks. */
    if (is(e, 'Cost') || is(e, 'Characteristic') && !is(e, 'Measure') && window.Totals.isWeight(e.name) && to(e, id('specifies')).some(p => is(p, 'Asset'))) return 'amounts';
    if (is(e, 'Characteristic')) return 'measures';
    if (is(e, 'Artifact')) {
      if (own.includes('Trade Study')) return 'studies';
      if (isDoc(e) || to(e, REL.inside).some(x => docOf(x) === e)) return 'documents';
      return starts(e, 'TS') || /trade ?study|^choice of\b/i.test(e.name) && !own.includes('Report') ? 'studies' : 'files';
    }
    return 'other';
  }

  for (const e of items) sort(e);
  const lists = Object.fromEntries(Object.keys(KINDS).map(k => [k, []]));
  for (const e of items) if (!only || only.has(e.id)) lists[kindOf.get(e.id)].push(e);
  for (const k in lists) lists[k].sort(byNumber);
  /* Every document of the project, also while only one part of it is on screen. Where something new goes never depends on what is shown, or the same document is made twice. */
  const documents = items.filter(e => kindOf.get(e.id) === 'documents').sort(byNumber);

  /* A link between two stages. The item in the later stage is the one that follows. On the standard only the link it names for the two counts, read from either end. An older project counts any. */
  const ALLOWED = new Map(); for (const [from, to, rel] of strict ? [...window.Chain.LINKS, ...window.Chain.ASKED] : []) { const r = id(rel); if (r != null) for (const [k, x] of [[`${from} ${to}`, r], [`${to} ${from}`, S.back(r)]]) ALLOWED.set(k, (ALLOWED.get(k) ?? new Set()).add(x)); }
  const counts = (e, t, r, free = false) => { const l = strict && ALLOWED.get(`${kindOf.get(e.id)} ${kindOf.get(t.id)}`); return l ? l.has(r.relationId) : free || !strict; };   // free: two kinds the standard names no link for
  /* On the standard: the links of an item whose name is not the one for the two kinds, when the right one is not there too: [{ t, is, want }]. One that only points the wrong way is told elsewhere. Innoslate itself joins a group of tests to its test plan with `references`. */
  const misnamed = e => { if (!strict) return []; const out = [], name = x => S.relationName(x);
    for (const r of e.rels) { const t = byId.get(r.targetId), l = t && ALLOWED.get(`${kindOf.get(e.id)} ${kindOf.get(t.id)}`), dropped = t && [r.relationId, S.back(r.relationId)].some(x => window.Chain.DROPPED.has(name(x)));
      if (!t || [e, t].some(x => kindOf.get(x.id) === 'documents') && [REL.references, S.back(REL.references)].includes(r.relationId) || !l && !dropped || l && (l.has(r.relationId) || l.has(S.back(r.relationId)) || e.rels.some(x => x.targetId === t.id && l.has(x.relationId))) || l && !dropped && r.relationId === REL.inside) continue;
      out.push({ t, is: name(r.relationId), want: l ? [...l].map(name) : [] }); }
    return out; };
  const before = new Map(), after = new Map(), push = (m, k, v) => { const l = m.get(k); if (!l) m.set(k, [v]); else if (!l.includes(v)) l.push(v); };
  for (const e of items) {
    const a = rank(kindOf.get(e.id));
    if (a < 0) continue;
    for (const r of e.rels) {
      const t = byId.get(r.targetId), b = t ? rank(kindOf.get(t.id)) : -1;
      if (b < 0 || b === a || !counts(e, t, r)) continue;
      if (b > a) { push(after, e.id, t); push(before, t.id, e); } else { push(before, e.id, t); push(after, t.id, e); }
    }
  }
  const follows = (e, kind) => (after.get(e.id) ?? []).filter(x => !kind || kindOf.get(x.id) === kind).sort(byNumber);
  const comesFrom = (e, kind) => (before.get(e.id) ?? []).filter(x => !kind || kindOf.get(x.id) === kind).sort(byNumber);
  /* An item together with everything above and below it in its own breakdown. Work done on a parent or a child counts for it. */
  const line = new Map();
  function family(e) {
    if (line.has(e.id)) return line.get(e.id);
    const k = kindOf.get(e.id), out = new Set([e]);
    const walk = (x, next) => { for (const y of next(x)) if (kindOf.get(y.id) === k && !out.has(y)) { out.add(y); walk(y, next); } };
    if (!strict || !FLAT.includes(k)) { walk(e, up); walk(e, down); }
    line.set(e.id, [...out]);
    return line.get(e.id);
  }
  const meets = (e, kinds) => family(e).some(x => (after.get(x.id) ?? []).some(y => kinds.includes(kindOf.get(y.id))));
  /* The checks of a need are those of its stakeholder requirements. It was validated when a test with its users closed one of them, or when an older project says so directly. */
  const checksOf = need => [...new Set(family(need).flatMap(n => follows(n, 'requirements')).flatMap(family).flatMap(r => follows(r, 'checks')))];
  const reaches = (e, kinds) => meets(e, kinds) || kinds.includes('validation') && kindOf.get(e.id) === 'needs' && checksOf(e).some(c => meets(c, ['validation']));
  const leaves = list => list.filter(e => !isTop(e) && (strict && FLAT.includes(kindOf.get(e.id)) || !children(e).some(c => kindOf.get(c.id) === kindOf.get(e.id))));
  /* Which level a requirement or a check belongs to: 1 stakeholder, 2 system, 3 subsystem. A check has the level of what it verifies, and can have more than one. */
  const SUB = /^(SUBSYS|SSR|SUB)(?![a-z])/i, binding = e => /\b(shall|must)\b/i.test(e.html);
  const isSub = e => SUB.test(no(e)) || SUB.test(no(docOf(e))) || /sub-?systems?\b/i.test(docOf(e)?.name ?? '') || !(strict && starts(e, 'SYS')) && up(e).some(binding);
  const levels = new Map(), levelOf = e => { if (!levels.has(e.id)) { const k = kindOf.get(e.id); levels.set(e.id, k === 'requirements' ? 1 : k === 'system' ? isSub(e) ? 3 : 2 : 0); } return levels.get(e.id); };
  /* The page an item is on, and what a page lists. pageFor: the page for a few items of one kind. */
  const pageOf = e => levelOf(e) === 3 ? 'subsystem' : kindOf.get(e.id), on = page => KEEP[page] ? lists[window.Chain.kindOn(page)].filter(KEEP[page]) : ['system', 'subsystem'].includes(page) ? lists.system.filter(e => pageOf(e) === page) : lists[page];
  /* Which items a box of the process map holds. A check goes by the requirement it is for, then by its number or its document. */
  const wears = (e, l) => labels(e).includes(l), inner = e => !isOutside(e) && !isSystem(e) && !wears(e, 'System'), group = e => inner(e) && !wears(e, 'Selected Component') && (wears(e, 'Subsystem') || parents(e).some(p => isSystem(p) || wears(p, 'System')));
  const planOf = e => { const from = comesFrom(e).map(levelOf).filter(Boolean); return from.length ? Math.max(...from) : Number(/^VR\.([123])/i.exec(no(e))?.[1]) || docLevel(docOf(e) ?? { name: '', number: '' }) || 2; };
  const inStep = e => parents(e).some(p => kindOf.get(p.id) === 'functions' && !isTop(p));
  /* The list of stakeholders is kept like notes, and has a page of its own. "Notes from stakeholders" are still notes. */
  const namesPeople = d => /^(list of |our |the )?stakeholders?( list)?$/i.test(d.name.trim()) || /^SD(?![a-z])/i.test(no(d)) && /stakeholder/i.test(d.name) && !/interview|note|extract|minute|need|require/i.test(d.name);
  const person = e => { const d = docOf(e); return d ? namesPeople(d) : /^(SH|SD|STK)(?![a-z])/i.test(no(e)); };
  /* What a need can come from: what somebody said, and on a standard project not the person. One that is linked already still shows. */
  const quoted = strict ? lists.notes.filter(e => !person(e) || e.rels.some(r => kindOf.get(r.targetId) === 'needs')) : lists.notes, sources = kind => kind === 'notes' ? quoted : lists[kind];
  /* On the standard a function is what the system does. ACT.1 holds everything, and what somebody outside does is theirs. */
  const theirs = e => { const by = to(e, id('performed by')); return by.length > 0 && by.every(isOutside); };
  const KEEP = {
    ...(strict && { functions: e => !isTop(e) && !theirs(e) }),
    people: person, notes: e => !person(e), vr1: e => planOf(e) === 1, vr2: e => planOf(e) === 2, vr3: e => planOf(e) === 3,
    context: e => isOutside(e), high: e => !isTop(e) && !inStep(e), low: e => !isTop(e) && inStep(e), subsystems: group, components: e => inner(e) && wears(e, 'Selected Component'), tech: e => levelOf(e) === 3 && wears(e, 'Performance Requirement'),
  };
  /* What an item is called in a list of every kind: on the standard a requirement goes by its level. */
  const callOf = e => window.Chain.wordsOf(!strict ? kindOf.get(e.id) : levelOf(e) === 3 ? KEEP.tech(e) ? 'tech' : 'subsystem' : kindOf.get(e.id)).one;
  const pageFor = (kind, list) => kind === 'system' && list.length && list.every(e => pageOf(e) === 'subsystem') ? 'subsystem' : kind === 'notes' && list.length && list.every(person) ? 'people' : kind;
  /* The parts that meet a requirement, linked to it or to a function of it. split: a subsystem has its share of a system requirement. */
  const partsOf = e => e.rels.map(r => [r, byId.get(r.targetId)]).filter(([r, t]) => t && kindOf.get(t.id) === 'parts' && counts(e, t, r, true)).map(x => x[1]), carriers = e => [...new Set([...partsOf(e), ...follows(e, 'functions').flatMap(partsOf)])].sort(byNumber);
  const split = e => e.rels.some(r => { const t = byId.get(r.targetId); return t && levelOf(t) === 3; });
  /* The level a document is for, by its name or its number. 0: it takes any. */
  const docLevel = d => /sub-?systems?\b/i.test(d.name) || SUB.test(no(d)) ? 3 : /stakeholder/i.test(d.name) ? 1 : /\bsystem\b/i.test(d.name) ? 2 : /^VR\.[23]$/i.test(no(d)) ? Number(d.number.at(-1)) : 0;

  /* The subsystem documents after the system ones, which their numbers alone would turn around. */
  const byLevel = (a, b) => (docLevel(a) === 3) - (docLevel(b) === 3);

  /* A person or a system around ours, and a connection that leads to one: it crosses the boundary. */
  const isOutside = e => is(e, 'Asset') && (starts(e, 'EXT') || labels(e).some(l => OUTSIDE.includes(l))), crosses = e => e.rels.some(r => { const t = byId.get(r.targetId); return t && isOutside(t); });

  /* A risk or an open question is open until a Decision is the result of it. A project that still closes them by their status is followed too. */
  const SHUT = ['Closed', 'Resolved', 'Declined', 'Duplicate'];
  const settledBy = e => e.rels.filter(r => REL.settled.includes(r.relationId)).map(r => byId.get(r.targetId)).filter(d => d && kindOf.get(d.id) === 'decisions').sort(byNumber);
  const isOpen = e => !settledBy(e).length && (strict || !SHUT.includes(attr(e, 'Status'))), standing = e => settledBy(e).length ? 'Settled' : !strict && attr(e, 'Status') || 'Open';   // standing: the same in one word, for a copy

  /* Nothing before it: neither the item nor anything it is a part of comes from an earlier stage. */
  const placed = e => isTop(e) || kindOf.get(e.id) === 'functions' && parents(e).some(p => kindOf.get(p.id) === 'scenarios');   // a step stands in its scenario, and needs no requirement of its own
  const alone = (e, seen = new Set()) => !placed(e) && !seen.has(e.id) && !!seen.add(e.id) && !(before.get(e.id) ?? []).length && up(e).every(p => alone(p, seen));
  /* A user need stands on something somebody said or that was seen: a note or a file it is linked to. */
  const grounded = e => family(e).some(x => x.rels.some(r => ['notes', 'files'].includes(kindOf.get(r.targetId))));
  /* Everything that belongs to one user needs document: its needs, all that follows from them, and what stands beside those. */
  function around(doc) {
    const out = new Set(), queue = [], add = e => { if (e && !out.has(e.id)) { out.add(e.id); queue.push(e); } };
    const held = new Map(); for (const e of items) { const d = docOf(e); if (d && d !== e) push(held, d.id, e); }
    add(doc);
    for (const e of queue) {
      const k = kindOf.get(e.id);
      if (k === 'documents') { (held.get(e.id) ?? []).forEach(add); [...to(e, id('related to')), ...to(e, REL.source)].forEach(add); continue; }
      add(docOf(e));
      if (rank(k) >= 0) { (after.get(e.id) ?? []).forEach(add); up(e).forEach(add); down(e).forEach(add); }
      for (const r of e.rels) { const t = byId.get(r.targetId); if (t && rank(kindOf.get(t.id)) < 0 && kindOf.get(t.id) !== 'documents' && (rank(k) >= 0 || kindOf.get(t.id) !== 'notes')) add(t); }
    }
    return out;
  }

  /* status: what the live plan says. Only this is edited, recorded and saved. */
  const status = e => attr(e, 'Status') || 'Not Run';
  /* result: what every page and file shows. The live plan counts when it has a result. Innoslate empties that plan with every test round, so a test that was not run since then keeps the result of the newest round that has one, and says which. */
  const result = e => { const now = status(e); return (now === 'Not Run' && earlier.get(e.id)) || { status: now, actual: connector.plain(String(attr(e, 'Actual Result') ?? '')).trim(), round: null }; };
  const inRound = e => { const { round } = result(e); return round ? ` in ${round}` : ''; }, sayResult = e => result(e).status + inRound(e);

  /* What has to follow each stage. A requirement that a part meets directly needs no function. */
  const NEXT = { needs: ['requirements'], requirements: ['system'], system: ['functions', 'parts'], functions: ['parts'], checks: ['tests', 'validation'] };
  const CHECKED = ['checks', 'tests'];
  /* kind: a page. by: kinds, or a test of its own. */
  function coverage(kind, by) {
    const all = leaves(on(kind)), missing = all.filter(e => typeof by === 'function' ? !by(e) : !reaches(e, [].concat(by)));
    return { total: all.length, covered: all.length - missing.length, missing };
  }

  /* One user need, step by step: what there should be, what there is, and what is missing. */
  function story(need) {
    const cols = Object.fromEntries(CHAIN.map(k => [k, new Set()])), queue = [need], seen = new Set([need.id]);
    cols.needs.add(need);
    for (const e of queue) {
      const k = kindOf.get(e.id);
      if (k === 'validation') continue;
      for (const x of [...follows(e), ...down(e)])
        if (!seen.has(x.id)) { seen.add(x.id); cols[kindOf.get(x.id)].add(x); queue.push(x); }
    }
    const columns = Object.fromEntries(CHAIN.map(k => [k, [...cols[k]].sort(byNumber)])), steps = walk(columns);
    return { need, columns, steps, stop: steps.find(s => s.state !== 'done') ?? null };
  }
  /* Each stage measured against the one it answers. col: the items to look at, by stage.
     state: done, part, none, failed, or waiting when the stage before it has nothing yet. */
  function walk(col) {
    const needs = leaves(col.needs), reqs = leaves(col.requirements), sys = leaves(col.system), funcs = leaves(col.functions), specs = [...sys, ...reqs.filter(r => !reaches(r, ['system']))];
    const step = (kind, wanted, kinds, all) => {
      const results = leaves(all ?? []), is = t => result(t).status, missing = wanted.filter(e => !reaches(e, kinds)), failed = results.filter(t => is(t) === FAILED), open = results.filter(t => is(t) !== PASSED && is(t) !== FAILED);
      const have = wanted.length - missing.length;
      const state = !wanted.length ? 'waiting' : failed.length ? 'failed' : !have ? 'none' : missing.length || open.length ? 'part' : 'done';
      return { kind, state, have, want: wanted.length, missing, failed, open };
    };
    const TESTED = ['tests', 'validation'], tested = [...leaves(col.checks), ...[...reqs, ...sys].filter(r => !reaches(r, ['checks']) && reaches(r, ['tests']))];
    return [
      { kind: 'needs', state: needs.length ? 'done' : 'none', have: needs.length, want: needs.length, missing: [], failed: [], open: [] },
      step('requirements', needs, ['requirements']),
      step('system', reqs, ['system']),
      step('functions', specs, ['functions', 'parts']),
      step('parts', funcs.length ? funcs : specs.filter(e => reaches(e, ['parts'])), ['parts']),
      step('checks', [...reqs, ...sys], CHECKED),
      step('tests', tested, TESTED, col.tests),
      step('validation', needs, ['validation'], col.validation),
    ].sort((a, b) => rank(a.kind) - rank(b.kind));
  }
  let whole = null;
  const overall = () => whole ??= walk(lists);
  /* The same for the page of subsystem requirements, which is no stage of its own. */
  function splits() {
    const want = on('system').filter(e => split(e) || leaves([e]).length), missing = want.filter(e => !split(e)), have = want.length - missing.length;
    return { kind: 'subsystem', state: !want.length ? 'waiting' : !have ? 'none' : missing.length ? 'part' : 'done', have, want: want.length, missing, failed: [], open: [] };
  }

  /* The next free number under a stem. A number is given once: what a deleted item had stays used. */
  const taken = items.map(no);   // SR.1.4 and REQ.1.4 never stand for two things, also when the prefix was changed in between
  const count = (pre, sep = '.') => { const at = std(pre) + sep; return 1 + Math.max(0, ...[at, own(at)].map(s => spent.get(s.toUpperCase()) ?? 0), ...taken.filter(n => n.startsWith(at)).map(n => n.slice(at.length)).filter(n => /^\d+$/.test(n)).map(Number)); };
  /* The way most items of a kind are numbered already, when that is not a number inside something else: [stem, sign]. */
  const styles = new Map(), ownStyle = kind => { if (!styles.has(kind)) styles.set(kind, styleOf(kind)); return styles.get(kind); };
  function styleOf(kind) {
    const free = lists[kind].filter(e => e.number && !isTop(e) && !isSystem(e) && !(kind === 'parts' && starts(e, 'EXT')) && !parents(e).some(p => p.id !== e.id && kindOf.get(p.id) === kind)), own = free.map(e => /^(.*?[A-Za-z][\w ]*)([.-])\d+$/.exec(no(e))).filter(Boolean), tally = new Map();
    for (const m of own) tally.set(m[1] + m[2], (tally.get(m[1] + m[2]) ?? 0) + 1);
    const [top, n] = [...tally].sort((a, b) => b[1] - a[1])[0] ?? [];
    return n * 2 > free.length || n && KINDS[kind].inside ? [top.slice(0, -1), top.at(-1)] : null;
  }
  /* The next free number of a kind: the project's own style when it has one, else the one of the standard. place: the document or test group it goes in. */
  function nextNumber(kind, place) {
    const K = KINDS[kind], usual = place?.number && (!K.doc?.prefix || GROUP.test(no(place))) ? null : ownStyle(kind);
    if (usual) return own(usual[0] + usual[1] + count(...usual));
    if (place?.number) return own(`${place.number}.${count(place.number)}`);
    return K.bare || K.inside || !K.prefix ? '' : `${K.prefix}.${count(K.prefix)}`;
  }
  const inside = e => e.number ? own(`${e.number}.${count(e.number)}`) : '';
  const starting = K => [std(K.prefix), ...(K.doc.old ?? []), ...(K.doc.also ?? []).map(a => a[0])];
  /* The documents a new item of a kind can go in. For a test with a test plan those are the groups of the plan, or the plan itself when whole. */
  const plan = () => documents.find(d => isSuite(d) && (isPlan(d) || groups(d).length));
  /* What a team takes as given stands beside the requirements. It is a statement, and nobody has to meet it. */
  const given = e => is(e, 'Statement') && labels(e).some(l => l === 'Assumption' || l === 'Constraint');
  const docsFor = (kind, whole = true) => {
    const K = KINDS[kind], p = K.doc?.prefix && plan(), user = kind === 'validation';
    if (p) return whole ? [p] : groups(p).filter(x => /validation/i.test(x.name) === user);
    return documents.filter(d => K.doc && (K.doc.prefix ? isSuite(d) && /validation/i.test(d.name) === user : !isSuite(d) && (starts(d, ...starting(K)) || items.some(e => kindOf.get(e.id) === kind && docOf(e) === d && !given(e)))));
  };

  /* The whole path as a table: one row for each system requirement, or for the last item reached when the path stops earlier. */
  function traceRows() {
    const rows = [], uniq = l => [...new Set(l)].sort(byNumber), of = (list, kind) => uniq(list.filter(Boolean).flatMap(e => follows(e, kind)));
    const add = (need, req, sys) => {
      const functions = of([sys ?? req], 'functions'), checks = of([sys, ...(sys ? [] : [req])], 'checks');
      rows.push({ needs: need ? [need] : [], requirements: req ? [req] : [], system: sys ? [sys] : [], functions, parts: of([sys, ...functions], 'parts'), checks, tests: uniq([...of(checks, 'tests'), ...of([sys ?? req], 'tests')]), validation: uniq([...of([need], 'validation'), ...(need && req ? family(req).flatMap(r => follows(r, 'checks')).flatMap(c => follows(c, 'validation')) : [])]) });
    };
    const down = (need, req) => { const next = follows(req, 'system'); next.length ? next.forEach(s => add(need, req, s)) : add(need, req, null); };
    for (const n of leaves(lists.needs)) { const next = follows(n, 'requirements'); next.length ? next.forEach(r => down(n, r)) : add(n, null, null); }
    for (const r of leaves(lists.requirements)) if (!comesFrom(r, 'needs').length) down(null, r);
    for (const s of leaves(lists.system)) if (!comesFrom(s, 'requirements').length) add(null, null, s);
    return rows;
  }

  return { strict, documents, counts, misnamed, callOf, namesPeople, sources, given, byStandard, isTop, isSystem, isOutside, isFrame, crosses, isGroup, groupOf, homeOf, groups, plan, rootOf, checksOf, levelOf, pageOf, pageFor, on, carriers, split, splits, docLevel, byLevel, settledBy, isOpen, standing, count, ownStyle, inside, unfilled, traceRows, items, shown: only ? items.filter(e => only.has(e.id)) : items, around, alone, grounded, up, down, schema: S, byId, lists, kind: e => kindOf.get(e.id), REL, parents, children, docOf, docsFor, labels, attr, status, result, sayResult, inRound, isSuite, is, follows, comesFrom, reaches, family, leaves, coverage, story, overall, nextNumber, NEXT, CHECKED };
}

window.Graph = { build, byNumber, numCmp, PASSED, FAILED };
})();
