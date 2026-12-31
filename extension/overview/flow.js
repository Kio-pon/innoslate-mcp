// Which pages are open, worked out only from what is in the project, so every teammate sees the same.
// A closed page is only a kind of EMPTY page: with one item in it, it is open. So nothing that exists can be hidden.
(() => {
const { KINDS } = window.Chain;

/* The path, in the order of the course. by: any one of these kinds opens it. says: the usual one. from: where to go for it. why: the reason, for the closed page. */
const PATH = [
  ['notes'], ['needs'],
  ['scenarios', { by: ['needs', 'requirements'], says: 'a user need', from: 'needs', why: 'A scenario shows a need in a real situation, so the need comes first.' }],
  ['requirements', { by: ['needs'], says: 'a user need', from: 'needs', why: 'Each stakeholder requirement answers a user need, so the need comes first.' }],
  ['system', { by: ['requirements'], says: 'a stakeholder requirement', from: 'requirements', why: 'Each system requirement comes from a stakeholder requirement, so that one comes first.' }],
  ['functions', { by: ['requirements', 'system', 'scenarios'], says: 'a stakeholder requirement', from: 'requirements', why: 'Each function does something a requirement asks for, so the requirement comes first.' }],
  ['parts', { by: ['functions', 'system'], says: 'a function', from: 'functions', why: 'Each part does a job, so write the job down first, as a function.' }],
  ['checks', { by: ['requirements', 'system'], says: 'a stakeholder requirement', from: 'requirements', why: 'Each check belongs to a requirement, so the requirement comes first.' }],
  ['tests', { by: ['checks'], says: 'a check in the verification plan', from: 'checks', why: 'Each test follows a check you planned, so the check comes first.' }],
  ['validation', { by: ['checks'], says: 'a check in the verification plan', from: 'checks', why: 'Each validation follows a check you planned, so the check comes first.' }],
];
/* The other pages join the list when there is something to do on them. any: one item of any kind. */
const ACROSS = [
  ['check', 'Check the project', ['any']],
  ['story', 'How it links', ['requirements', 'system', 'measures']],
  ['diagrams', 'Diagrams', ['needs', 'scenarios', 'functions', 'parts', 'connections', 'flows']],
  ['studies', 'Trade studies', ['requirements', 'system', 'studies', 'decisions']],
  ['risks', 'Risks and open questions', ['needs', 'risks', 'issues']],
  ['documents', 'Documents and files', ['any', 'documents', 'files']],
];
/* Pages that share one line in the list. The first one is what the line opens, the others are its tabs. */
const TABS = {
  handin: [['handin', 'Deliverables'], ['changes', 'What changed'], ['report', 'Stage report']],
  check: [['check', 'What to fix'], ['gaps', 'Missing links'], ['docs', 'Documents']],
  story: [['story', 'Story'], ['matrix', 'Traceability matrix'], ['measures', 'In numbers']],
  functions: [['functions', 'Functions'], ['flows', 'Inputs and outputs']],
  parts: [['parts', 'Parts'], ['connections', 'Connections'], ['amounts', 'Weight and cost']],
  documents: [['documents', 'Documents and files'], ['all', 'All items']],
  guide: [['guide', 'Help'], ['screens', 'Innoslate screens']],
};
const homeOf = page => page === 'draw' ? 'diagrams' : Object.keys(TABS).find(k => TABS[k].some(t => t[0] === page)) ?? page;
/* What the search finds pages by, besides their name. */
const ALSO = { amounts: 'weight mass cost price budget money total kg bill of materials bom', overview: 'overview start next', changes: 'new since last milestone baseline difference history removed', handin: 'gate milestone deliverables submit', report: 'story narrative write text overview document thesis', gaps: 'orphans filter not linked', docs: 'document check quality', check: 'mistakes errors review', matrix: 'traceability table', story: 'trace chain', measures: 'progress coverage numbers', all: 'filter search list', documents: 'upload download export pdf word excel', studies: 'pugh decisions', risks: 'issues tbd open questions', checks: 'verification requirements', guide: 'how it works welcome', screens: 'baseline', flows: 'interfaces signals data', connections: 'interfaces cables', diagrams: 'action physical context draw simulate simulation simulator duration time run', notes: 'interview stakeholders evidence' };

/* n: how many items of each kind the whole project has. The template's own ACT.1 and AST.1 are not counted: they are there before anybody has done anything. */
function counts(g) { return Object.fromEntries(Object.entries(g.lists).map(([k, list]) => [k, list.filter(e => !g.isTop(e) && !g.isSystem(e)).length])); }
/* -> [{ name, pages: [{ id, title, open, says }] }]. all: "Show all pages", or an instructor. here: the page being read is always in the list. */
function list(n, { all = false, here = '', comments = 0 } = {}) {
  const some = Object.entries(n).some(([k, x]) => x && !['documents', 'files'].includes(k)), has = k => k === 'any' ? some : !!n[k], own = id => (TABS[id] ?? [[id]]).some(t => has(t[0]));
  const path = PATH.map(([id, w]) => { const open = !w || own(id) || w.by.some(has); return { id, title: KINDS[id].title, open: open || all, says: open ? '' : `Opens when you have ${w.says}`, why: w?.why, from: w?.from }; });
  const rest = ACROSS.map(([id, title, by]) => ({ id, title, open: all || id === homeOf(here) || by.some(has) })).filter(p => p.open), page = (id, title) => ({ id, title, open: true });
  return [
    { name: '', pages: [page('overview', 'Home'), ...(all || some || comments || here === 'comments' ? [page('comments', 'Comments')] : []), page('handin', 'What to hand in')] },
    { name: 'Your project', path: true, pages: path }, { name: 'Across the project', pages: rest },
    { name: 'foot', pages: [page('jira', 'Jira'), page('guide', 'Help')] },
  ].filter(x => x.pages.length);
}
/* Whether there is something to start a kind from. */
const ready = (n, id) => { const w = [...PATH, ...ACROSS.map(b => [b[0], { by: b[2] }])].find(p => p[0] === id)?.[1]; return !w || w.by.some(k => n[k]); };
const open = l => l.flatMap(x => x.pages).filter(p => p.open).map(p => p.id);

/* "Show all pages" is this browser's own choice. */
const KEY = 'project-pages', all = () => { try { return localStorage.getItem(KEY) === 'all'; } catch { return false; } };
const showAll = on => { try { on ? localStorage.setItem(KEY, 'all') : localStorage.removeItem(KEY); } catch { /* it lasts as long as the page */ } };
window.Flow = { PATH, TABS, ALSO, counts, list, open, ready, homeOf, all, showAll };
})();
