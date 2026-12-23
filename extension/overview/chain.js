// The project's stages and every other kind of item, in one list. Reorder CHAIN or edit KINDS to change the architecture; the pages follow.
(() => {
/* From the first user need to the proof that it was met. */
const CHAIN = ['needs', 'requirements', 'system', 'functions', 'parts', 'checks', 'tests', 'validation'];

/* one, many: names used in sentences. cls: Innoslate class for new items. prefix: how new numbers start.
   doc: the document new items go into, with its Innoslate label and the link that puts them there. fields: Innoslate properties shown on the form. labels: label choices shown on the form. */
const REQUIREMENT_TYPES = ['Functional Requirement', 'Performance Requirement', 'Interface Requirement', 'Environmental Requirement', 'Reliability Requirement', 'Safety Requirement'];
const METHODS = ['Test', 'Analysis', 'Demonstration', 'Inspection', 'Modeling & Simulation'];
const REQ_DOC = { label: 'Requirements Document', link: 'sourced by' }, SUITE = { label: 'Test Suite', link: 'references' };
const KINDS = {
  needs: { title: 'User needs', one: 'user need', many: 'user needs', cls: 'Statement', prefix: 'UN', doc: { ...REQ_DOC, name: 'User Needs Document' },
    what: 'What people need, in everyday words. Every later stage links back to one of these.',
    ask: 'What do they need?', example: 'Supervisors need to know when a machine stops.' },
  requirements: { title: 'Stakeholder requirements', one: 'stakeholder requirement', many: 'stakeholder requirements', cls: 'Requirement', prefix: 'SR', doc: { ...REQ_DOC, name: 'Stakeholder Requirements Document' },
    what: 'What the system shall do for a user need. One sentence, one "shall".',
    ask: 'What shall the system do?', example: 'The system shall alert the supervisor within 5 seconds of a machine stopping.', fields: ['Rationale', 'Status'], labels: REQUIREMENT_TYPES, wording: true },
  system: { title: 'System requirements', one: 'system requirement', many: 'system requirements', cls: 'Requirement', prefix: 'SYS', doc: { ...REQ_DOC, name: 'System Requirements Document', also: [['FR', 'Functional Requirements Document'], ['SSR', 'Subsystem Requirements Document']] },
    what: 'Stakeholder requirements turned into engineering targets you can design and test.',
    ask: 'What shall the system do, with a measurable target?', example: 'The system shall detect a machine stop within 2 seconds.', fields: ['Rationale', 'Status'], labels: REQUIREMENT_TYPES, wording: true },
  functions: { title: 'Functions', one: 'function', many: 'functions', cls: 'Action', prefix: 'F',
    what: 'What the system does. Start each name with a verb. Steps inside a function build its action diagram.',
    ask: 'What does this function do?', example: 'Compare the sensor reading with the limit.', nameExample: 'Detect a machine stop' },
  parts: { title: 'Parts', one: 'part', many: 'parts', cls: 'Asset', prefix: 'C',
    what: 'The hardware, software, or people that run the functions, and how they connect.',
    ask: 'What is this part and what does it do?', example: 'Measures vibration on one machine.', nameExample: 'Vibration sensor', labels: ['System', 'Subsystem', 'External System', 'Personnel', 'Environment'] },
  checks: { title: 'Verification plan', one: 'check', many: 'checks', cls: 'Requirement', prefix: 'VR', doc: { ...REQ_DOC, name: 'Verification Requirements Document' },
    what: 'How you will check each requirement: the method, setup, and what counts as a pass.',
    ask: 'How will you verify it, and what counts as a pass?', example: 'Stop one machine and time the alert. Pass if the alert arrives within 5 seconds in 10 of 10 trials.', labels: METHODS, labelTitle: 'Method', fields: ['Rationale'] },
  tests: { title: 'Tests', one: 'test', many: 'tests', cls: 'Test Case', prefix: 'TC', doc: { ...SUITE, prefix: 'TS', name: 'Verification Tests' },
    what: 'The tests you ran and what happened.',
    ask: 'What are the test steps?', example: 'Start the machine, trigger a stop, and record the alert time.', nameExample: 'Alert time after machine stop', fields: ['Set Up', 'Expected Result', 'Actual Result', 'Status'] },
  validation: { title: 'Validation', one: 'validation', many: 'validations', cls: 'Test Case', prefix: 'VAL', doc: { ...SUITE, prefix: 'TS', name: 'Validation with Users' },
    what: 'Try the system with real users to see if it actually solves their need.',
    ask: 'Who will try it, and what will they do?', example: 'Two supervisors use the alert system for one shift and report whether they still walk the floor to check machines.', nameExample: 'One-shift trial with two supervisors', fields: ['Expected Result', 'Actual Result', 'Status'] },

  connections: { title: 'Connections', one: 'connection', many: 'connections', cls: 'Conduit', prefix: 'CN', what: 'A cable, network, or pipe connecting two parts.', ask: 'What passes through this connection?', example: 'Vibration readings over Wi-Fi.', nameExample: 'Sensor to controller', fields: ['Capacity', 'Units', 'Latency'], labels: ['Interface', 'Cable', 'Network', 'Wireless', 'Pipe'] },
  flows: { title: 'Inputs and outputs', one: 'input or output', many: 'inputs and outputs', cls: 'Input/Output', prefix: 'IO', what: 'Data, signals, or material moving between functions.', ask: 'What passes between functions?', example: 'Vibration reading, one sample per second.', nameExample: 'Vibration reading', fields: ['Size', 'Units'], labels: ['Analog', 'Digital', 'Physical', 'Verbal'] },
  notes: { title: 'Evidence and notes', one: 'note', many: 'notes', cls: 'Statement', prefix: 'EX', doc: { label: 'Notes Document', link: 'sourced by', name: 'Interview and Source Notes', also: [['SD', 'List of Stakeholders']] }, what: 'What people said and what you saw: interview extracts, meeting minutes and other text that is not a requirement. User needs link back to these.', ask: 'What did the source say?', example: '"I only find out a machine stopped when I walk past it."' },
  scenarios: { title: 'Scenarios', one: 'scenario', many: 'scenarios', cls: 'Action', prefix: 'SC', what: 'What happens, step by step, when somebody uses the system. Write the good day and the bad ones.', ask: 'What happens, and who is there?', example: 'A machine stops at night. The sensor notices, the supervisor gets an alert and confirms it.', nameExample: 'Machine stops at night', newLabels: ['Use Case'] },
  risks: { title: 'Risks', one: 'risk', many: 'risks', cls: 'Risk', prefix: 'R', what: 'What could go wrong, how likely it is, and how hard it would hit.', ask: 'What could go wrong, and why?', example: 'Factory Wi-Fi drops and delays machine stop alerts.', nameExample: 'Delayed alerts on Wi-Fi drop', fields: ['Probability', 'Consequence', 'Consequence Description', 'Status'], labels: ['Technical', 'Schedule', 'Cost', 'Other'] },
  issues: { title: 'Open questions', one: 'open question', many: 'open questions', cls: 'Issue', prefix: 'ISS', what: 'Things you still need to find out or decide, including anything marked TBD.', ask: 'What do you still need to find out or decide?', example: 'How long are alerts kept?', nameExample: 'Alert history length', fields: ['Priority', 'Status'] },
  studies: { title: 'Trade studies', one: 'trade study', many: 'trade studies', cls: 'Artifact', prefix: 'TS', what: 'Weigh your options side by side before picking one.', newLabels: ['Trade Study'] },
  decisions: { title: 'Decisions', one: 'decision', many: 'decisions', cls: 'Decision', prefix: 'D', what: 'What you chose and why.', ask: 'What was decided?', example: 'Use a vibration sensor on each machine.', nameExample: 'Sensor type', fields: ['Justification', 'Assumptions'] },
  measures: { title: 'Technical measures', one: 'measure', many: 'measures', cls: 'Measure', prefix: 'M', what: 'Numbers you track as you design, like alert time or weight.', ask: 'What does this measure track?', example: 'Time from machine stop to supervisor alert.', nameExample: 'Alert time', fields: ['Threshold Value', 'Objective Value', 'Projected Value', 'Units'], labels: ['MOE', 'MOP', 'KPP', 'TPM'] },
  documents: { title: 'Documents', one: 'document', many: 'documents', cls: 'Artifact', prefix: 'DOC', what: 'Documents and test suites that hold your items.' },
  files: { title: 'Files', one: 'file', many: 'files', cls: 'Artifact', prefix: 'ART', what: 'Drawings, photos, datasheets, and other proof you upload.', ask: 'What does this file show?', example: 'Photos from the factory visit.', nameExample: 'Factory visit photos' },
  /* Section titles, template guidance and tables that came in with a Word file. Innoslate keeps them as requirements, but nobody has to meet them. */
  headings: { title: 'Headings', one: 'heading', many: 'headings', cls: 'Requirement', prefix: '' },
  other: { title: 'Other items', one: 'item', many: 'items', prefix: '', what: 'Anything in the project outside the eight stages.' },
};

/* Which link joins two kinds: [from, to, link name as Innoslate has it, what the student reads]. The first match is the one written.
   The course has not settled "traced to" and "traced from" yet, so every link between two stages is read, whatever it is called. */
const LINKS = [
  ['needs', 'notes', 'traced from', 'From'],
  ['requirements', 'needs', 'traced from', 'From'],
  ['system', 'requirements', 'traced from', 'From'],
  ['system', 'system', 'traced from', 'From'],
  ['scenarios', 'requirements', 'traced from', 'From'],
  ['scenarios', 'needs', 'traced from', 'From'],
  ['functions', 'system', 'satisfies', 'Covers'],
  ['functions', 'requirements', 'satisfies', 'Covers'],
  ['parts', 'functions', 'performs', 'Performs'],
  ['parts', 'system', 'satisfies', 'Meets'],
  ['checks', 'system', 'verifies', 'Verifies'],
  ['checks', 'requirements', 'verifies', 'Verifies'],
  ['tests', 'checks', 'verifies', 'Covers'],
  ['tests', 'system', 'verifies', 'Tests'],
  ['tests', 'requirements', 'verifies', 'Tests'],
  ['validation', 'needs', 'traced from', 'Validates'],
  ['validation', 'tests', 'related to', 'Backed by'],
  ['connections', 'parts', 'connects to', 'Connects'],
  ['connections', 'flows', 'transfers', 'Carries'],
  ['flows', 'functions', 'generated by', 'Sent by'],
  ['flows', 'functions', 'received by', 'Used by'],
  ['risks', 'requirements', 'caused by', 'Affects'],
  ['risks', 'system', 'caused by', 'Affects'],
  ['risks', 'functions', 'caused by', 'Affects'],
  ['risks', 'parts', 'caused by', 'Affects'],
  ['risks', 'system', 'mitigated by', 'Reduced by'],
  ['risks', 'parts', 'mitigated by', 'Reduced by'],
  ['risks', 'functions', 'mitigated by', 'Reduced by'],
  ['issues', 'requirements', 'caused by', 'About'],
  ['issues', 'system', 'caused by', 'About'],
  ['issues', 'functions', 'caused by', 'About'],
  ['issues', 'parts', 'caused by', 'About'],
  ['risks', 'studies', 'references', 'Found in'],
  ['parts', 'studies', 'references', 'Chosen in'],
  ['documents', 'files', 'related to', 'Extracts from'],
  ['decisions', 'studies', 'result of', 'Based on'],
  ['decisions', 'issues', 'result of', 'Settles'],
  ['decisions', 'system', 'traced from', 'Answers'],
  ['decisions', 'requirements', 'traced from', 'Answers'],
  ['decisions', 'parts', 'enabled by', 'Selects'],
  ['measures', 'system', 'specifies', 'Measures'],
  ['measures', 'requirements', 'specifies', 'Measures'],
  /* A part of something bigger of the same kind. */
  ...[['requirements', 'Part of'], ['system', 'Part of'], ['functions', 'Step of'], ['parts', 'Inside'], ['scenarios', 'Step of']].map(([k, word]) => [k, k, 'decomposes', word]),
  ...['tests', 'validation', 'checks', 'needs', 'requirements', 'system', 'functions', 'parts', 'risks'].map(k => ['files', k, 'referenced by', 'Evidence for']),
];
/* What an item of each kind comes from, the usual one first. The stage pages put these beside each other. */
const FROM = {
  needs: ['notes', 'files'], requirements: ['needs'], system: ['requirements'], functions: ['system', 'requirements'], parts: ['functions', 'system'],
  checks: ['system', 'requirements'], tests: ['checks', 'system', 'requirements'], validation: ['needs', 'tests'],
  scenarios: ['needs', 'requirements'], flows: ['functions'], connections: ['parts'],
};
const linkFor = (from, to) => LINKS.find(l => l[0] === from && l[1] === to);

/* A step of the path in words. have and want count the items of the stage before it. */
const STEP_WORDS = {
  needs: ['user need', 'user needs', 'written'],
  requirements: ['user need has', 'user needs have', 'a stakeholder requirement'],
  system: ['stakeholder requirement has', 'stakeholder requirements have', 'a system requirement'],
  functions: ['requirement has', 'requirements have', 'a function or part'],
  parts: ['function has', 'functions have', 'a part'],
  checks: ['requirement has', 'requirements have', 'a check'],
  tests: ['check has', 'checks have', 'a test'],
  validation: ['user need was', 'user needs were', 'validated with users'],
};
function sayStep({ kind, have, want }) {
  const [one, many, rest] = STEP_WORDS[kind];
  if (kind === 'needs') return want ? `${want} ${want === 1 ? one : many} ${rest}` : 'No user needs yet';
  return want ? `${have} of ${want} ${want === 1 ? one : many} ${rest}` : 'Waiting on the previous stage';
}

/* The same, short enough for a column title. */
const sayShort = ({ kind, have, want }) => `${have} of ${want} ${STEP_WORDS[kind][want === 1 ? 0 : 1].replace(/ (has|have|was|were)$/, '')} covered`;

window.Chain = { sayStep, sayShort, CHAIN, KINDS, LINKS, FROM, METHODS, linkFor, rank: k => CHAIN.indexOf(k) };
})();
