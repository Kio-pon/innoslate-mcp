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
    what: 'What people need, in their own words. Every later step has to lead back to one of these.',
    ask: 'What do they need?', example: 'Supervisors need to know when a machine stops.' },
  requirements: { title: 'Stakeholder requirements', one: 'stakeholder requirement', many: 'stakeholder requirements', cls: 'Requirement', prefix: 'SR', doc: { ...REQ_DOC, name: 'Stakeholder Requirements Document' },
    what: 'What the system has to do for each user need. One sentence with one "shall".',
    ask: 'What shall the system do?', example: 'The system shall alert the supervisor within 5 seconds of a machine stopping.', fields: ['Rationale', 'Status'], labels: REQUIREMENT_TYPES, wording: true },
  system: { title: 'System requirements', one: 'system requirement', many: 'system requirements', cls: 'Requirement', prefix: 'SYS', doc: { ...REQ_DOC, name: 'System Requirements Document' },
    what: 'The same promises in engineering terms, precise enough to design and measure.',
    ask: 'What shall the system do, with a number you can measure?', example: 'The system shall detect a machine stop within 2 seconds.', fields: ['Rationale', 'Status'], labels: REQUIREMENT_TYPES, wording: true },
  functions: { title: 'Functions', one: 'function', many: 'functions', cls: 'Action', prefix: 'F',
    what: 'The actions the system carries out. Start each one with a verb. Steps inside a function become its action diagram.',
    ask: 'What does this function do?', example: 'Compare the sensor reading with the limit.', nameExample: 'Detect a machine stop' },
  parts: { title: 'Parts', one: 'part', many: 'parts', cls: 'Asset', prefix: 'C',
    what: 'The hardware, software and people that carry out the functions, and how they are connected.',
    ask: 'What is this part and what is it for?', example: 'Reads the vibration of one machine.', nameExample: 'Vibration sensor', labels: ['System', 'Subsystem', 'External System', 'Personnel', 'Environment'] },
  checks: { title: 'Verification plan', one: 'check', many: 'checks', cls: 'Requirement', prefix: 'VR', doc: { ...REQ_DOC, name: 'Verification Requirements Document' },
    what: 'How you will prove each requirement is met: the method, the setup and the result that counts as a pass.',
    ask: 'How will you check it, and what counts as a pass?', example: 'Stop one machine and time the alert. Pass if it arrives within 5 seconds in 10 of 10 tries.', labels: METHODS, labelTitle: 'Method', fields: ['Rationale'] },
  tests: { title: 'Tests', one: 'test', many: 'tests', cls: 'Test Case', prefix: 'TC', doc: { ...SUITE, prefix: 'TS', name: 'Verification Tests' },
    what: 'The checks you carried out and what happened.',
    ask: 'What are the steps?', example: 'Start the machine, stop it, and read the time on the alert.', nameExample: 'Alert time after a stop', fields: ['Set Up', 'Expected Result', 'Actual Result', 'Status'] },
  validation: { title: 'Validation', one: 'validation', many: 'validations', cls: 'Test Case', prefix: 'VAL', doc: { ...SUITE, prefix: 'TS', name: 'Validation with Users' },
    what: 'Go back to the people with the need and find out whether the system solves their problem.',
    ask: 'Who will try it, and what will they do?', example: 'Two supervisors use the system for one shift and say whether they still walk the floor to check.', nameExample: 'One shift with two supervisors', fields: ['Expected Result', 'Actual Result', 'Status'] },

  connections: { title: 'Connections', one: 'connection', many: 'connections', cls: 'Conduit', prefix: 'CN', what: 'A wire, network link or pipe between two parts.', ask: 'What does this connection carry?', example: 'Sensor readings over Wi-Fi.', nameExample: 'Sensor to controller', fields: ['Capacity', 'Units', 'Latency'], labels: ['Interface', 'Cable', 'Network', 'Wireless', 'Pipe'] },
  flows: { title: 'Inputs and outputs', one: 'input or output', many: 'inputs and outputs', cls: 'Input/Output', prefix: 'IO', what: 'What passes between functions.', ask: 'What is it?', example: 'Vibration reading, one value each second.', nameExample: 'Vibration reading', fields: ['Size', 'Units'], labels: ['Analog', 'Digital', 'Physical', 'Verbal'] },
  notes: { title: 'Notes from sources', one: 'note', many: 'notes', cls: 'Statement', prefix: 'EX', doc: { label: 'Notes Document', link: 'sourced by', name: 'Extracts from Interviews' }, what: 'What people said or what a document says, before you turn it into a user need.', ask: 'What was said?', example: '"I only find out a machine stopped when I walk past it."' },
  risks: { title: 'Risks', one: 'risk', many: 'risks', cls: 'Risk', prefix: 'R', what: 'What could go wrong, how likely it is and how much it would hurt.', ask: 'What could go wrong, and why?', example: 'The Wi-Fi drops on the factory floor, so alerts arrive late.', nameExample: 'Late alerts when Wi-Fi drops', fields: ['Probability', 'Consequence', 'Consequence Description', 'Status'], labels: ['Technical', 'Schedule', 'Cost', 'Other'] },
  issues: { title: 'Open questions', one: 'open question', many: 'open questions', cls: 'Issue', prefix: 'ISS', what: 'Anything you still have to find out or decide, such as a value marked TBD.', ask: 'What do you need to find out?', example: 'How long are alerts kept?', nameExample: 'Alert history length', fields: ['Priority', 'Status'] },
  studies: { title: 'Trade studies', one: 'trade study', many: 'trade studies', cls: 'Artifact', prefix: 'TS', what: 'A fair comparison of options before you pick one.', newLabels: ['Trade Study'] },
  decisions: { title: 'Decisions', one: 'decision', many: 'decisions', cls: 'Decision', prefix: 'D', what: 'What you decided and why.', ask: 'What did you decide?', example: 'Use a vibration sensor on each machine.', nameExample: 'Sensor type', fields: ['Justification', 'Assumptions'] },
  measures: { title: 'Technical measures', one: 'measure', many: 'measures', cls: 'Measure', prefix: 'M', what: 'Numbers you track while designing, such as alert time or weight.', ask: 'What does it measure?', example: 'Time from machine stop to alert.', nameExample: 'Alert time', fields: ['Threshold Value', 'Objective Value', 'Projected Value', 'Units'], labels: ['MOE', 'MOP', 'KPP', 'TPM'] },
  documents: { title: 'Documents', one: 'document', many: 'documents', cls: 'Artifact', prefix: 'DOC', what: 'The documents your items are grouped in.' },
  files: { title: 'Files', one: 'file', many: 'files', cls: 'Artifact', prefix: 'ART', what: 'Drawings, photos, datasheets and other evidence.', ask: 'What is in this file?', example: 'Photos from the factory visit.', nameExample: 'Factory visit photos' },
  other: { title: 'Everything else', one: 'item', many: 'items', prefix: '', what: 'Items that are not part of a stage.' },
};

/* Which link joins two kinds: [from, to, link name as Innoslate has it, what the student reads]. The first match is the one written.
   The course has not settled "traced to" and "traced from" yet, so every link between two stages is read, whatever it is called. */
const LINKS = [
  ['needs', 'notes', 'traced from', 'Comes from'],
  ['requirements', 'needs', 'traced from', 'Comes from'],
  ['system', 'requirements', 'traced from', 'Comes from'],
  ['functions', 'system', 'satisfies', 'Carries out'],
  ['functions', 'requirements', 'satisfies', 'Carries out'],
  ['parts', 'functions', 'performs', 'Does'],
  ['parts', 'system', 'satisfies', 'Meets'],
  ['checks', 'system', 'verifies', 'Checks'],
  ['checks', 'requirements', 'verifies', 'Checks'],
  ['tests', 'checks', 'verifies', 'Carries out'],
  ['tests', 'system', 'verifies', 'Tests'],
  ['tests', 'requirements', 'verifies', 'Tests'],
  ['validation', 'needs', 'traced from', 'Asks about'],
  ['connections', 'parts', 'connects to', 'Connects'],
  ['connections', 'flows', 'transfers', 'Carries'],
  ['flows', 'functions', 'generated by', 'Made by'],
  ['flows', 'functions', 'received by', 'Used by'],
  ['risks', 'requirements', 'caused by', 'Threatens'],
  ['risks', 'system', 'caused by', 'Threatens'],
  ['risks', 'functions', 'caused by', 'Threatens'],
  ['risks', 'parts', 'caused by', 'Threatens'],
  ['risks', 'system', 'mitigated by', 'Reduced by'],
  ['risks', 'parts', 'mitigated by', 'Reduced by'],
  ['risks', 'functions', 'mitigated by', 'Reduced by'],
  ['issues', 'requirements', 'caused by', 'About'],
  ['issues', 'system', 'caused by', 'About'],
  ['issues', 'functions', 'caused by', 'About'],
  ['issues', 'parts', 'caused by', 'About'],
  ['decisions', 'studies', 'result of', 'Based on'],
  ['decisions', 'system', 'traced from', 'Answers'],
  ['decisions', 'requirements', 'traced from', 'Answers'],
  ['decisions', 'parts', 'enabled by', 'Picks'],
  ['measures', 'system', 'specifies', 'Measures'],
  ['measures', 'requirements', 'specifies', 'Measures'],
  ...['tests', 'validation', 'checks', 'needs', 'requirements', 'system', 'functions', 'parts', 'risks'].map(k => ['files', k, 'referenced by', 'Evidence for']),
];
const linkFor = (from, to) => LINKS.find(l => l[0] === from && l[1] === to);

/* A step of the path in words. have and want count the items of the stage before it. */
const STEP_WORDS = {
  needs: ['user need', 'user needs', 'written'],
  requirements: ['user need has', 'user needs have', 'a stakeholder requirement'],
  system: ['stakeholder requirement has', 'stakeholder requirements have', 'a system requirement'],
  functions: ['requirement has', 'requirements have', 'a function or part that carries it out'],
  parts: ['function has', 'functions have', 'a part that does it'],
  checks: ['requirement has', 'requirements have', 'a check'],
  tests: ['check has', 'checks have', 'a test'],
  validation: ['user need was', 'user needs were', 'tried with users'],
};
function sayStep({ kind, have, want }) {
  const [one, many, rest] = STEP_WORDS[kind];
  if (kind === 'needs') return want ? `${want} ${want === 1 ? one : many} ${rest}` : 'No user needs yet';
  return want ? `${have} of ${want} ${want === 1 ? one : many} ${rest}` : 'Nothing to do here yet';
}

/* The same, short enough for a column title. */
const sayShort = ({ kind, have, want }) => `${have} of ${want} ${STEP_WORDS[kind][want === 1 ? 0 : 1].replace(/ (has|have|was|were)$/, '')} covered`;

window.Chain = { sayStep, sayShort, CHAIN, KINDS, LINKS, METHODS, linkFor, rank: k => CHAIN.indexOf(k) };
})();
