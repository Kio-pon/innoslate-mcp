// The list of pages, and what Home may suggest next. No page is ever closed.
(() => {
const { wordsOf } = window.Chain;

/* The path, in the order of the course. by: any one of these kinds is enough for Home to suggest it next. */
const PATH = [
  ['notes'], ['needs'],
  ['scenarios', { by: ['needs', 'requirements'] }],
  ['requirements', { by: ['needs'] }],
  ['system', { by: ['requirements'] }],
  ['functions', { by: ['requirements', 'system', 'scenarios'] }],
  ['parts', { by: ['functions', 'system'] }],
  ['subsystem', { by: ['system'] }],
  ['checks', { by: ['requirements', 'system'] }],
  ['tests', { by: ['checks'] }],
  ['validation', { by: ['checks'] }],
];
/* The process map as a list: [stage, name, gate, lanes], and each lane with its pages. After Gate 4 is not on the map. */
const STAGES = [
  [1, 'Requirements', 2, [['Requirements', ['people', 'notes', 'needs', 'requirements', 'vr1']], ['Synthesis', ['context']], ['Functional analysis', ['scenarios', 'high']]]],
  [2, 'System concept', 3, [['Requirements', ['system', 'vr2']], ['Synthesis', ['concept']]]],
  [3, 'Initial architecture', 4, [['Requirements', ['subsystem', 'vr3']], ['Synthesis', ['subsystems', 'sizing', 'tech', 'choosing', 'components']], ['Functional analysis', ['low']]]],
  [4, 'Build and test', 0, [['', ['phases', 'tests', 'validation']]]],
];
/* Trade studies by what they were for. Their pages are in studies.js. */
const STUDIES = { concept: 'System concept', sizing: 'Studies for technical requirements', choosing: 'Studies for components' };
const ORDER = STAGES.flatMap(s => s[3].flatMap(l => l[1])), stageOf = page => STAGES.find(s => s[3].some(l => l[1].includes(homeOf(page))))?.[0];
/* The other pages. The first three hold one kind from every stage. */
const ACROSS = [
  ['checks', 'Whole verification plan', ['requirements', 'system']],
  ['functions', 'All functions', ['requirements', 'system', 'scenarios']],
  ['parts', 'All parts', ['functions', 'system']],
  ['check', 'Check the project', ['any']],
  ['story', 'How it links', ['requirements', 'system', 'measures']],
  ['diagrams', 'Diagrams', ['needs', 'scenarios', 'functions', 'parts', 'connections', 'flows']],
  ['studies', 'Trade studies', ['requirements', 'system', 'studies', 'decisions']],
  ['risks', 'Risks and open questions', ['needs', 'risks', 'issues']],
  ['documents', 'Documents and files', ['any', 'documents', 'files']],
  ['settings', 'Settings', ['any']],
];
/* Pages that share one line in the list. The first one is what the line opens, the others are its tabs. */
const TABS = {
  handin: [['handin', 'Deliverables'], ['changes', 'What changed'], ['report', 'Stage report']],
  check: [['check', 'What to fix'], ['gaps', 'Missing links'], ['docs', 'Documents'], ['checker', "Innoslate's checker"]],
  story: [['story', 'Story'], ['chain', 'One chain'], ['spider', 'Spider diagram'], ['matrix', 'Traceability matrix'], ['sdg', 'SDG mapping'], ['measures', 'In numbers']],
  functions: [['functions', 'Functions'], ['flows', 'Inputs and outputs']],
  parts: [['parts', 'Parts'], ['connections', 'Connections'], ['amounts', 'Weight and cost']],
  documents: [['documents', 'Documents and files'], ['all', 'All items']],
  guide: [['guide', 'Help'], ['screens', 'Innoslate screens']],
};
const homeOf = page => Object.keys(TABS).find(k => TABS[k].some(t => t[0] === page)) ?? page;
/* What the search finds pages by, besides their name. */
const ALSO = { settings: 'labels prefixes numbers forms checks severity standard rename configure coach', phases: 'after gate 4 final architecture development integration verification validation leave regression run again test plan', spider: 'links relationships neighbours network graph web traceability', map: 'process stages lanes gates systems engineering', amounts: 'weight mass cost price budget money total kg bill of materials bom', overview: 'overview start next', changes: 'new since last milestone baseline difference history removed', handin: 'gate milestone deliverables submit', report: 'story narrative write text overview document thesis', gaps: 'orphans filter not linked', docs: 'document check quality', check: 'mistakes errors review', checker: 'intelligence heuristics severity settings health', matrix: 'traceability table', sdg: 'sustainable development goals sdgs un impact society', story: 'trace chain', measures: 'progress coverage numbers', all: 'filter search list', documents: 'upload download export pdf word excel', studies: 'pugh decisions', risks: 'issues tbd open questions', checks: 'verification requirements', subsystem: 'subsys ssr', guide: 'how it works welcome', screens: 'baseline', flows: 'interfaces signals data', connections: 'interfaces cables', diagrams: 'action physical context draw simulate simulation simulator duration time run', notes: 'interview stakeholders evidence' };

/* n: how many items of each kind the whole project has. The template's own ACT.1 and AST.1 are not counted: they are there before anybody has done anything. */
function counts(g) { return Object.fromEntries(Object.entries(g.lists).map(([k, list]) => [k, list.filter(e => !g.isTop(e) && !g.isSystem(e)).length])); }
const titleOf = id => id === 'phases' ? 'Phases' : STUDIES[id] ?? wordsOf(id).nav ?? wordsOf(id).title;
/* -> [{ name, pages: [{ id, title }] }]. Every page is open from the first day: the lanes of a stage are worked together, and a team goes back. Home says what to do next. */
function list() {
  const page = (id, title) => ({ id, title });
  return [
    { name: '', pages: [page('overview', 'Home'), page('map', 'Process map'), page('comments', 'Comments'), page('handin', 'What to hand in')] },
    ...STAGES.map(([stage, name, gate, lanes]) => ({ stage, name, gate, path: true, lanes, pages: lanes.flatMap(l => l[1]).map(id => page(id, titleOf(id))) })), { name: 'Across the project', pages: ACROSS.map(([id, title]) => page(id, title)) },
    { name: 'foot', pages: [page('jira', 'Jira'), page('guide', 'Help')] },
  ];
}
/* Whether there is something to start a kind from. */
const ready = (n, id) => { const w = [...PATH, ...ACROSS.map(b => [b[0], { by: b[2] }])].find(p => p[0] === id)?.[1]; return !w || w.by.some(k => n[k]); };

window.Flow = { PATH, STAGES, STUDIES, ORDER, stageOf, titleOf, TABS, ALSO, counts, list, ready, homeOf };
})();
