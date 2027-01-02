// What only Innoslate's own screens can do, and the way there.
(() => {
const { el, plainBtn } = window.OverviewUI;
const { pageHead } = window.Kit;

/* [what the student wants to do, where to click, screen]. A screen that starts with "/" belongs to the organisation, with * for the project's id. One that starts with "#" is a page of the dashboard, where the job begins. */
const JOBS = [
  ['Finish and tidy', [
    ['Export to Word or Excel', 'Open the document and choose "Download Reports". For tests, do the same in their test suite.', 'documents'],
    ['Save a baseline', 'Open the document and choose "More", then "Baseline". You get a copy to compare with later. Only the project owner can do this.', 'documents'],
    ['Start a new test round', 'Open the test plan and choose "More", then "New Test Cycle". The round keeps every result, and the live plan is cleared.', 'test-center'],
    ['Renumber a document', 'Open the document and choose "More", then "Auto Number". Do not do this in an approved document.', 'documents'],
    ['Delete or change many items', "Select the items in the database, then use the toolbar. Deleting can't be undone.", 'database'],
    ['Import a Word, Excel or ReqIF file', 'Pick the file type and follow the steps.', 'import-analyzer'],
  ]],
  ['Draw and simulate', [
    ['Draw or edit a diagram', 'Choose "Create Diagram", or open one you have.', 'diagrams'],
    ['Simulate a process', 'Press "Simulate" on an action diagram. You see which steps still need a duration, then Innoslate runs the steps and shows the total time.', '#diagrams'],
    ['Add up weight or cost', 'Say how many of each part there are, what one weighs and what it costs. The dashboard adds it up and compares it with your limit.', '#amounts'],
  ]],
  ['Plan the work', [
    ['Make a Gantt chart, task board, or calendar', 'Choose "Create Chart" and pick the type.', 'charts'],
    ['Track deadlines', 'Upcoming dates and task boards on one page.', 'project-management-dashboard'],
    ['Make slides', 'Make slides with live diagrams from the project.', 'presentations'],
  ]],
  ['Check and control', [
    ['Run Innoslate\'s model check', 'Choose "Run Intelligence" to check the model against Innoslate\'s rules and get a pass rate.', 'intelligence'],
    ['Change classes, labels, or fields', 'A change here counts for everybody in the project, so ask your team first.', 'schema'],
    ['Copy or export the whole project', 'Use the icons beside the project name.', '/manage-projects'],
    ['Branch the project', 'Try a big change in a branch, then merge it back.', '/version-control/*'],
  ]],
];

const GROUP_ICON = { 'Finish and tidy': 'check-page', 'Draw and simulate': 'diagrams', 'Plan the work': 'measures', 'Check and control': 'validation' };
const PAGE = { '#diagrams': 'Diagrams', '#amounts': 'Weight and cost' };
window.Views.screens = (host, app) => {
  const open = (to, how) => to.startsWith('/') ? connector.leave(app.ctx.home.replace(/\/p\/(\d+)$/, (_, id) => to.replace('*', id))) : app.under(to, how).catch(e => app.announce(connector.saying(e)));
  host.append(pageHead('Innoslate screens', "Some jobs only work on Innoslate's own screens. Here's where each one is."),
    el('div', { className: 'screens' }, ...JOBS.map(([name, list]) => el('section', { className: 'panel' }, el('h2', {}, window.Kit.icon(GROUP_ICON[name] ?? 'screens'), name),
      el('ul', { className: 'jobs' }, ...list.map(([job, how, to]) => el('li', {}, el('div', {}, el('h3', { textContent: job }), el('p', { className: 'quiet', textContent: how })), to.startsWith('#') ? window.Kit.iconBtn(to.slice(1), `Go to ${PAGE[to]}: ${job}`, () => app.go(to.slice(1)), { tip: `Go to ${PAGE[to]}` }) : window.Kit.iconBtn('open', `Open Innoslate: ${job}`, () => open(to, how), { tip: 'Open in Innoslate' }))))))),
    el('p', { className: 'small quiet', textContent: 'These open in this tab, and your draft stays here. "Back to the dashboard" or "Project overview" at the top of Innoslate brings you back.' }));
};
})();
