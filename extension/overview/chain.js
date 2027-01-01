// The project's stages and every other kind of item, in one list. Reorder CHAIN or edit KINDS to change the architecture; the pages follow.
// The numbers, labels and links here are those of the artifacts and relationships standard, version 1.1. They are what new items get.
// Older projects are read as they are: OLD holds the links that are no longer written, graph.js knows the older numbers.
(() => {
/* From the first user need to the proof that it was met. */
const CHAIN = ['needs', 'requirements', 'system', 'functions', 'parts', 'checks', 'tests', 'validation'];

/* one, many: names used in sentences. cls: Innoslate class for new items. prefix: how new numbers start.
   doc: the document new items go into, with its Innoslate label and the link that puts them there. make: Innoslate does not ship with that label, so the first document adds it. fields: Innoslate properties shown on the form. labels: label choices shown on the form.
   bare: the standard gives these no number. inside: the number comes from the item it is inside, so one that is inside nothing has none yet. unasked: fields that are only shown when they hold something. */
const REQUIREMENT_TYPES = ['Functional Requirement', 'Performance Requirement', 'Interface Requirement', 'Environmental Requirement', 'Reliability Requirement', 'Safety Requirement'];
const METHODS = ['Test', 'Analysis', 'Demonstration', 'Inspection', 'Modeling & Simulation'];
const REQ_DOC = { label: 'Requirements Document', link: 'sourced by' }, SUITE = { label: 'Test Suite', link: 'references' };
/* lead: the opening lines of a description, each "Word: answer". [word, what the form asks, choices or example, only for, how it reads in a description somebody wrote freely] */
const SCENARIO_KINDS = ['Nominal', 'Start-up and shut-down', 'Abnormal but expected', 'Failure and fault', 'Recovery'];
const KINDS = {
  needs: { title: 'User needs', one: 'user need', many: 'user needs', cls: 'Statement', prefix: 'UN', doc: { ...REQ_DOC, name: 'User Needs Document' },
    what: 'What each person can do once their problem is solved. It names no solution and no number.',
    ask: 'What do they need?', example: 'The supervisor can tell that a machine has stopped without walking to it.' },
  requirements: { naming: 'What is required, in two to five words.', title: 'Stakeholder requirements', one: 'stakeholder requirement', many: 'stakeholder requirements', cls: 'Requirement', prefix: 'SR', doc: { ...REQ_DOC, name: 'Stakeholder Requirements Document' },
    what: 'What the system shall do for a user need. One sentence, one "shall".',
    ask: 'What shall the system do?', example: 'The system shall alert the supervisor within 5 seconds of a machine stopping.', fields: ['Rationale'], unasked: ['Status'], labels: REQUIREMENT_TYPES, wording: true },
  system: { naming: 'What is required, in two to five words. For a technical requirement, the quantity it sets.', title: 'System requirements', one: 'system requirement', many: 'system requirements', cls: 'Requirement', prefix: 'SYS', doc: { ...REQ_DOC, name: 'System Requirements Document', also: [['SUBSYS', 'Subsystem Requirements Document']], old: ['FR', 'SSR'] },
    what: 'Each stakeholder requirement turned into a target you can design for and test.',
    ask: 'What shall the system do, with a number you can measure?', example: 'The system shall detect a machine stop within 2 seconds.', fields: ['Rationale'], unasked: ['Status'], labels: REQUIREMENT_TYPES, wording: true },
  functions: { naming: 'A verb, then its object.', title: 'Functions', one: 'function', many: 'functions', cls: 'Action', prefix: 'ACT.1.1', inside: true,
    what: 'What the system does. Start each name with a verb. The steps inside a function make up its action diagram.',
    ask: 'What does this function do?', example: 'Compare the sensor reading with the limit.', nameExample: 'Detect a machine stop' },
  parts: { naming: 'What it is, or what the subsystem does.', title: 'Parts', one: 'part', many: 'parts', cls: 'Asset', prefix: 'AST.1',
    what: 'The hardware, software and people that carry out the functions, and how they connect.',
    ask: 'What is this part and what does it do?', example: 'Measures vibration on one machine.', nameExample: 'Vibration sensor', labels: ['System', 'Subsystem', 'Selected Component', 'External System', 'Personnel', 'Environment'],
    lead: [['Mission', 'What is this subsystem for, in one line?', 'Notices every machine stop', 'subsystem', /\w/], ['Grouped because', 'Why do these parts belong together?', 'They sit on the machine and share its power', 'subsystem', /\b(because|group|together)/i]] },
  checks: { naming: 'The name of the requirement it checks.', title: 'Verification plan', one: 'check', many: 'checks', cls: 'Requirement', prefix: 'VR', newLabels: ['Verification Requirement'],
    doc: { ...REQ_DOC, number: 'VR.1', name: 'Stakeholder Verification Requirements', also: [['VR.2', 'System Verification Requirements'], ['VR.3', 'Subsystem Verification Requirements']] },
    what: "How you'll check each requirement: the method, the setup and what counts as a pass.",
    ask: 'How will you check it, and what counts as a pass?', example: 'Stop one machine and time the alert. Pass if the alert arrives within 5 seconds in 10 of 10 trials.', labels: METHODS, labelTitle: 'Method', fields: ['Rationale'],
    lead: [['Evidence', 'What will show it?', 'Log of ten alerts', '', /\w[^.]*\.\s+\w[^.]*\.\s+\w/], ['Judged by', 'Who judges it, and where?', 'The night supervisor, on the factory floor', 'level1', /\bjudge/i]] },
  tests: { title: 'Tests', one: 'test', many: 'tests', cls: 'Test Case', prefix: 'TS.1.1', doc: { ...SUITE, prefix: 'TS', name: 'Verification Tests', plan: 'Test Plan', group: 'Development, Integration, Verification' },
    what: 'The tests you ran and what happened.',
    ask: 'What are the test steps?', example: 'Start the machine, trigger a stop, and record the alert time.', nameExample: 'Alert time after machine stop', fields: ['Set Up', 'Expected Result', 'Actual Result', 'Status'] },
  validation: { title: 'Validation', one: 'validation', many: 'validations', cls: 'Test Case', prefix: 'TS.1.2', doc: { ...SUITE, prefix: 'TS', name: 'Validation with Users', plan: 'Test Plan', group: 'System Validation' },
    what: 'Try the system with real users to see if it solves their need.',
    ask: 'Who will try it, and what will they do?', example: 'Two supervisors use the alert system for one shift and report whether they still walk the floor to check machines.', nameExample: 'One-shift trial with two supervisors', fields: ['Set Up', 'Expected Result', 'Actual Result', 'Status'] },

  connections: { naming: 'What joins the two ends, without naming a technology.', title: 'Connections', one: 'connection', many: 'connections', cls: 'Conduit', prefix: 'CN', bare: true, what: 'A cable, network or pipe between two parts.', ask: 'What passes through this connection?', example: 'Vibration readings over Wi-Fi.', nameExample: 'Machine reading', fields: ['Capacity', 'Units', 'Latency'], labels: ['Interface', 'Cable', 'Network', 'Wireless', 'Pipe'] },
  flows: { naming: 'What is handed over.', title: 'Inputs and outputs', one: 'input or output', many: 'inputs and outputs', cls: 'Input/Output', prefix: 'IO', bare: true, what: 'The data, signals and material that pass between functions.', ask: 'What passes between functions?', example: 'Vibration reading, one sample per second.', nameExample: 'Vibration reading', fields: ['Size', 'Units'], labels: ['Analog', 'Digital', 'Physical', 'Verbal'] },
  notes: { title: 'Evidence and notes', one: 'note', many: 'notes', cls: 'Statement', prefix: 'EX', doc: { label: 'Notes Document', make: true, link: 'sourced by', name: 'Interview and Source Notes', also: [['SD', 'List of Stakeholders']], asks: { SD: ['What does the project have to do with them?', 'Decides what happens when a machine stops.'], SR: ['What do you take as given?', 'The factory Wi-Fi covers every machine.'] } }, what: "What people said and what you saw: interview extracts, meeting minutes and other text that isn't a requirement. User needs link back to these.", ask: 'What did the source say?', example: '"I only find out a machine stopped when I walk past it."' },
  scenarios: { naming: 'A command: a verb, then its object.', title: 'Scenarios', one: 'scenario', many: 'scenarios', cls: 'Action', prefix: 'ACT.1', what: 'Step by step, what happens when somebody uses the system, both normally and when things go wrong.', ask: 'What happens, and who is there?', example: 'A machine stops at night. The sensor notices, the supervisor gets an alert and confirms it.', nameExample: 'Report a stop at night', newLabels: ['Scenario'],
    lead: [['Kind', 'What kind of scenario is it?', SCENARIO_KINDS, '', /\b(nominal|start-?up|shut-?down|abnormal|failure|fault|recovery)\b/i], ['Priority', 'Priority', ['H', 'M', 'L'], '', /[,(:]\s*(H|M|L|high|medium|low)\b/], ['Who', 'Who is involved?', 'Supervisor, operator', '', /\w/], ['Starts when', 'What starts it?', 'A machine stops', '', /\b(start|trigger|begin|when)/i], ['Ends when', 'How does it end?', 'The supervisor confirms the alert', '', /\b(end|until|finish)/i]] },
  risks: { naming: 'The event that may happen, without its consequence.', title: 'Risks', one: 'risk', many: 'risks', cls: 'Risk', prefix: 'RSK', what: 'What could go wrong, how likely it is, and how hard it would hit.', ask: 'What could go wrong, and why?', example: 'The factory Wi-Fi drops and machine stop alerts arrive late.', nameExample: 'Factory Wi-Fi drops', fields: ['Probability', 'Consequence', 'Consequence Description'], unasked: ['Status'], labels: ['Technical', 'Schedule', 'Cost', 'Other'] },
  issues: { naming: 'The question to settle.', title: 'Open questions', one: 'open question', many: 'open questions', cls: 'Issue', prefix: 'ISS', what: 'Things you still need to find out or decide, including anything marked TBD.', ask: 'What do you still need to find out or decide?', example: 'How long are alerts kept?', nameExample: 'How long are alerts kept?', unasked: ['Priority', 'Status', 'Assignee'] },
  studies: { title: 'Trade studies', one: 'trade study', many: 'trade studies', cls: 'Artifact', prefix: 'ART', what: 'Weigh your options side by side before picking one.', newLabels: ['Trade Study'] },
  decisions: { naming: 'What was decided.', title: 'Decisions', one: 'decision', many: 'decisions', cls: 'Decision', prefix: 'DEC', what: 'What you chose and why.', ask: 'What was decided?', example: 'Use a vibration sensor on each machine.', nameExample: 'Vibration sensor chosen', fields: ['Justification', 'Assumptions'] },
  measures: { title: 'Technical measures', one: 'measure', many: 'measures', cls: 'Measure', prefix: 'M', bare: true, what: 'Numbers you track as you design, like alert time or weight.', ask: 'What does this measure track?', example: 'Time from machine stop to supervisor alert.', nameExample: 'Alert time', fields: ['Threshold Value', 'Objective Value', 'Projected Value', 'Units'], labels: ['MOE', 'MOP', 'KPP', 'TPM'] },
  amounts: { title: 'Weights and costs', one: 'weight or cost', many: 'weights and costs', cls: 'Characteristic', prefix: '', bare: true, what: 'What one part weighs or costs.', ask: 'Where does this number come from?', example: 'Weighed on the lab scale.', nameExample: 'Weight of vibration sensor', fields: ['Value', 'Amount', 'Units', 'Rate'] },
  documents: { title: 'Documents', one: 'document', many: 'documents', cls: 'Artifact', prefix: 'DOC', what: 'Documents and test suites that hold your items.',
    lead: [['Said by', 'Who said it? Their role', 'Forklift operator', 'notes', /\w/], ['Got by', 'How did you get it?', ['Meeting', 'Site visit', 'Call', 'Email', 'Survey', 'Document'], 'notes', /\b(meeting|visit|call|e-?mail|survey|interview|message|document|phone|website)/i]] },
  files: { title: 'Files', one: 'file', many: 'files', cls: 'Artifact', prefix: 'ART', what: 'Drawings, photos, datasheets, and other proof you upload.', ask: 'What does this file show?', example: 'Photos from the factory visit.', nameExample: 'Factory visit photos' },
  /* The text a team writes for its stage report, one item for each section. pages/report.js knows the sections. */
  report: { title: 'Stage report', one: 'report section', many: 'report sections', cls: 'Statement', prefix: 'REP', bare: true, what: "The story of your project, in your team's own words. One document for each stage, one item for each section.", ask: 'What does this section say?' },
  /* Section titles, template guidance and tables that came in with a Word file. Innoslate keeps them as requirements, but nobody has to meet them. */
  headings: { title: 'Headings', one: 'heading', many: 'headings', cls: 'Requirement', prefix: '' },
  other: { title: 'Other items', one: 'item', many: 'items', prefix: '', what: 'Anything in the project outside the eight stages.' },
};

/* A page that lists part of a kind. Subsystem requirements are system requirements one level down (graph.levelOf), written once the parts are known.
   level: the documents its new items go in, see LEVEL_DOC. */
const PAGES = {
  subsystem: { ...KINDS.system, kind: 'system', level: 3, labels: REQUIREMENT_TYPES.slice(0, 3), title: 'Subsystem requirements', one: 'subsystem requirement', many: 'subsystem requirements',
    what: 'What each subsystem shall do, so that together they meet the system requirements.',
    ask: 'What shall the subsystem do, with a number you can measure?', example: 'The alert server shall send each alert within 1 second of a machine stop.', src: { system: 'system' } },
  /* The boxes of the process map that are one stage's share of a kind. What each one lists is graph.on; the order is flow.js.
     next: what should follow, when it is not the usual kind. nav: its line in the list. label, home: what a new item here gets. src: the page its sources are on. direct: each source needs one of its own. */
  people: { ...KINDS.notes, kind: 'notes', home: 'doc:SD', title: 'Stakeholders', one: 'stakeholder', many: 'stakeholders', what: 'Everybody the project affects: people, groups and organisations.', example: 'Night supervisor. Answers for the machines after 6 pm.' },
  vr1: { ...KINDS.checks, kind: 'checks', level: 1, title: 'Verification plan for stakeholder requirements', nav: 'Verification plan', src: { requirements: 'requirements' } },
  vr2: { ...KINDS.checks, kind: 'checks', level: 2, title: 'Verification plan for system requirements', nav: 'Verification plan', src: { system: 'system' } },
  vr3: { ...KINDS.checks, kind: 'checks', level: 3, title: 'Verification plan for subsystem requirements', nav: 'Verification plan', src: { system: 'subsystem' } },
  context: { ...KINDS.parts, kind: 'parts', label: 'External System', title: 'Context diagram', one: 'person or outside system', many: 'people and outside systems', what: 'The people and systems around yours, and what joins them to it.', nameExample: 'Supervisor', example: 'Gets the alert and decides what to do.' },
  high: { ...KINDS.functions, kind: 'functions', title: 'High-level action diagrams', one: 'step', many: 'steps', what: 'What happens in each scenario, with your system as one closed box.', next: null },
  subsystems: { ...KINDS.parts, kind: 'parts', label: 'Subsystem', title: 'Subsystems', one: 'subsystem', many: 'subsystems', what: 'What the system is divided into, and why each group belongs together.', src: { system: 'system' } },
  tech: { ...KINDS.system, kind: 'system', level: 3, label: 'Performance Requirement', labels: ['Performance Requirement'], title: 'Technical requirements', one: 'technical requirement', many: 'technical requirements', what: 'The numbers each subsystem has to reach, and the study behind each one.', ask: 'What number shall the subsystem reach?', example: 'The alert server shall send each alert within 1 second of a machine stop.' },
  components: { ...KINDS.parts, kind: 'parts', label: 'Selected Component', title: 'Selected components', one: 'selected component', many: 'selected components', what: 'The parts you picked, and the technical requirement each one meets.', src: { system: 'tech' }, direct: true },
  low: { ...KINDS.functions, kind: 'functions', title: 'Low-level action diagrams', one: 'action', many: 'actions', what: 'The steps opened up, so each action is done by one subsystem.', src: { functions: 'high' } },
};
const srcOn = (page, k) => PAGES[page]?.src?.[k] ?? k;
const kindOn = id => PAGES[id]?.kind ?? id, wordsOf = id => PAGES[id] ?? KINDS[id];

/* Which link joins two kinds: [from, to, link name as Innoslate has it, what the student reads]. The first match is the one written.
   Every link between two stages is read, whatever it is called. */
const ABOUT = ['needs', 'requirements', 'system', 'checks', 'tests', 'scenarios', 'functions', 'parts', 'connections', 'studies', 'documents', 'validation', 'flows', 'files', 'notes'];
const LINKS = [
  ['needs', 'notes', 'traced from', 'From'],
  ['requirements', 'needs', 'traced from', 'From'],
  ['system', 'requirements', 'traced from', 'From'],
  ['system', 'system', 'traced from', 'From'],
  ['scenarios', 'requirements', 'satisfies', 'Calls on'],
  ['functions', 'system', 'satisfies', 'Covers'],
  ['functions', 'requirements', 'satisfies', 'Covers'],
  ['parts', 'functions', 'performs', 'Performs'],
  ['parts', 'system', 'satisfies', 'Meets'],
  ['checks', 'system', 'verifies', 'Verifies'],
  ['checks', 'requirements', 'verifies', 'Verifies'],
  ['tests', 'checks', 'verifies', 'Covers'],
  ['tests', 'system', 'verifies', 'Tests'],
  ['tests', 'requirements', 'verifies', 'Tests'],
  ['validation', 'checks', 'verifies', 'Covers'],
  ['connections', 'parts', 'connects to', 'Connects'],
  ['connections', 'flows', 'transfers', 'Carries'],
  ['connections', 'system', 'satisfies', 'Meets'],
  ['flows', 'functions', 'generated by', 'Sent by'],
  ['flows', 'functions', 'received by', 'Used by'],
  ...ABOUT.map(k => ['risks', k, 'caused by', 'Affects']),
  ...['system', 'parts', 'functions', 'requirements', 'tests', 'validation', 'connections', 'checks'].map(k => ['risks', k, 'mitigated by', 'Reduced by']),
  ...ABOUT.map(k => ['issues', k, 'caused by', 'About']),
  ['documents', 'files', 'sourced by', 'Extracts from'],
  ['decisions', 'studies', 'result of', 'Based on'],
  ['decisions', 'issues', 'result of', 'Settles'],
  ['decisions', 'risks', 'result of', 'Settles'],
  ['decisions', 'system', 'result of', 'Answers'],
  ['decisions', 'requirements', 'result of', 'Answers'],
  ['decisions', 'parts', 'result of', 'Selects'],
  ...ABOUT.filter(k => !['studies', 'system', 'requirements', 'parts'].includes(k)).map(k => ['decisions', k, 'result of', 'About']),
  ['measures', 'system', 'specifies', 'Measures'],
  ['measures', 'requirements', 'specifies', 'Measures'],
  ['measures', 'parts', 'specifies', 'Limit for part'],
  /* A part of something bigger of the same kind. */
  ...[['requirements', 'Part of'], ['system', 'Part of'], ['functions', 'Step of'], ['parts', 'Inside'], ['scenarios', 'Step of']].map(([k, word]) => [k, k, 'decomposes', word]),
  ['functions', 'scenarios', 'decomposes', 'Step of'],
  ...['tests', 'validation', 'checks', 'needs', 'requirements', 'system', 'functions', 'parts', 'risks', 'decisions'].map(k => ['files', k, 'source of', 'Evidence for']),
];
/* The same links from their other end, asked on the form of a requirement too: whichever of the two is made second closes the gap. */
const ASKED = [
  ['requirements', 'scenarios', 'satisfied by', 'Used in'],
  ...['parts', 'functions', 'connections'].map(k => ['system', k, 'satisfied by', 'Met by']),
  ...['studies', 'files'].map(k => ['system', k, 'sourced by', 'Number from']),
];
/* Links of older projects. They are read, and written only where a project already works that way. */
const OLD = [
  ['validation', 'needs', 'traced from', 'Validates'],
  ['scenarios', 'needs', 'traced from', 'From'],
];
/* What an item of each kind comes from, the usual one first. The stage pages put these beside each other. */
const FROM = {
  vr1: ['requirements'], vr2: ['system'], vr3: ['system'], high: ['scenarios'], low: ['functions'], tech: ['system'], subsystems: ['system'], components: ['system'],
  needs: ['notes', 'files'], requirements: ['needs'], system: ['requirements'], subsystem: ['system'], functions: ['system', 'requirements'], parts: ['functions', 'system'],
  checks: ['system', 'requirements'], tests: ['checks', 'system', 'requirements'], validation: ['checks'],
  scenarios: ['requirements'], flows: ['functions'], connections: ['parts'],
};
/* The same for the project at hand. An older one that already links two kinds in a way the standard dropped still shows them beside each other. */
const inUse = (g, [from, to]) => g.lists[from].some(e => e.rels.some(r => { const t = g.byId.get(r.targetId); return t && g.kind(t) === to; }));
function fromOf(g, kind) {
  const old = OLD.filter(l => l[0] === kind && !FROM[kind]?.includes(l[1]) && inUse(g, l)).map(l => l[1]);
  if (kind === 'functions' && g.lists.scenarios.some(g.byStandard)) old.push('scenarios');   // a step comes from the scenario it is in
  if (kind === 'subsystem' && g.on(kind).some(e => g.comesFrom(e, 'requirements').length)) old.push('requirements');   // an older project can skip a level
  const from = FROM[kind]?.filter(k => !isDrawn(g, kindOn(kind), k) && !isOff(g, kindOn(kind), k));
  return from && old.length ? [...from, ...old] : from?.length ? from : undefined;
}
/* Drawing makes these in Innoslate: a lane, an arrow, a connection. A project that follows the standard never enters them by hand, or the diagram and the links say different things. */
const DRAWN = new Set(['performs', 'connects to', 'transfers', 'generated by', 'received by']);
const isDrawn = (g, a, b) => !!g.strict && DRAWN.has((linkFor(a, b) ?? linkFor(b, a))?.[2]);
/* Links that are not on the standard's chain: a requirement is proved by its check and not by a test, a step meets no stakeholder requirement, and no requirement is a part of another. They are read, and no longer offered. */
const OFF = new Set(['tests system verifies', 'tests requirements verifies', 'functions requirements satisfies', 'requirements requirements decomposes', 'system system decomposes']);
const isOff = (g, a, b, rel = linkFor(a, b)?.[2]) => !!g.strict && OFF.has(`${a} ${b} ${rel}`);
/* Names the standard replaced with one of its seven. */
const DROPPED = new Set(['related to', 'relates', 'references', 'referenced by', 'derives', 'derived from', 'refines', 'refined by', 'copies', 'copied by', 'enabled by', 'enables', 'resolves', 'resolved by', 'uses', 'used by']);
const linkFor = (from, to) => [...LINKS, ...ASKED].find(l => l[0] === from && l[1] === to);
/* The links a list or a file of one kind can have. An older project keeps the ones it already uses.
   The number of another system requirement means what the standard says, traced from. Only a project that breaks its system requirements down in the older way reads it as "part of". */
function linksOf(g, kind) {
  const nested = kind === 'system' && g.lists.system.some(e => g.parents(e).some(p => g.kind(p) === 'system')) && !g.lists.system.some(e => e.rels.some(r => r.relationId === g.REL.traced && g.lists.system.some(x => x.id === r.targetId)));
  return [...LINKS, ...OLD.filter(l => l[0] === kind && inUse(g, l))].filter(l => l[0] === kind && !(isOff(g, ...l) && !inUse(g, l)) && !(kind === 'system' && l[1] === 'system' && l[2] === (nested ? 'traced from' : 'decomposes')));
}
const oldLink = (from, to) => OLD.find(l => l[0] === from && l[1] === to);

/* The label Scenario is made by hand in the template project. Where it is missing, the nearest one Innoslate ships with says the same. */
function fit(S) { const id = S.classId('Action'); KINDS.scenarios.newLabels = S.label('Scenario', id) != null ? ['Scenario'] : ['Use Case']; }
/* Everything on the other side of the boundary. These parts are EXT.n, and never inside the system. */
const OUTSIDE = ['External System', 'Personnel', 'Organization', 'Environment'];
/* Which document of its kind a requirement or a check belongs in: 1 for the stakeholder level, 2 for the system, 3 for a subsystem. */
const LEVEL_DOC = { system: { 2: 'new', 3: 'doc:SUBSYS' }, checks: { 1: 'new', 2: 'doc:VR.2', 3: 'doc:VR.3' } };

/* A step of the path in words. have and want count the items of the stage before it. */
const STEP_WORDS = {
  needs: ['user need', 'user needs', 'written'],
  requirements: ['user need has', 'user needs have', 'a stakeholder requirement'],
  system: ['stakeholder requirement has', 'stakeholder requirements have', 'a system requirement'],
  subsystem: ['system requirement has', 'system requirements have', 'a subsystem requirement'],
  functions: ['requirement has', 'requirements have', 'a function or part'],
  parts: ['function has', 'functions have', 'a part'],
  checks: ['requirement has', 'requirements have', 'a check'],
  tests: ['check has', 'checks have', 'a test'],
  validation: ['user need was', 'user needs were', 'validated with users'],
};
function sayStep({ kind, have, want }) {
  const [one, many, rest] = STEP_WORDS[kind];
  if (kind === 'needs') return want ? `${want} ${want === 1 ? one : many} ${rest}` : 'No user needs yet';
  return want ? `${have} of ${want} ${want === 1 ? one : many} ${rest}` : 'Waiting for the previous stage';
}

/* The same, short enough for a column title. */
const sayShort = ({ kind, have, want }) => `${have} of ${want} ${STEP_WORDS[kind][want === 1 ? 0 : 1].replace(/ (has|have|was|were)$/, '')} covered`;

window.Chain = { SCENARIO_KINDS, PAGES, srcOn, kindOn, wordsOf, sayStep, sayShort, CHAIN, KINDS, LINKS, ASKED, FROM, METHODS, OUTSIDE, LEVEL_DOC, fit, fromOf, linksOf, linkFor, isDrawn, isOff, DRAWN, DROPPED, oldLink, rank: k => CHAIN.indexOf(k) };
})();
