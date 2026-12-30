// How it works: one idea followed through all eight stages. Also what an empty project shows first.
(() => {
const { el, plainBtn } = window.OverviewUI;
const { CHAIN, KINDS } = window.Chain;
const { pageHead } = window.Kit;

/* [what this stage asks, what one student wrote] */
const STORY = {
  needs: ['What do users need, in their own words?', 'Supervisors need to know when a machine stops.'],
  requirements: ['What shall the system do for them, with a number you can measure?', 'The system shall alert the supervisor within 5 seconds of a machine stopping.'],
  system: ['What engineering target does that take?', 'The system shall detect a machine stop within 2 seconds.'],
  functions: ['What does the system do to make that happen?', 'Detect a machine stop by comparing sensor vibration with a threshold.'],
  parts: ['Which part handles that job?', 'A vibration sensor on each machine.'],
  checks: ['How will you prove it, and what counts as a pass?', 'Stop one machine and time the alert. Pass if the alert arrives within 5 seconds in 10 of 10 trials.'],
  tests: ['What happened during the test?', 'Passed. Longest alert took 4.1 seconds.'],
  validation: ['Did the system solve the real user need?', 'Two supervisors used it for one shift and stopped walking the floor to check machines.'],
};

function path(app) {
  return el('ol', { className: 'path' }, ...CHAIN.map(k => el('li', {}, el('h3', { className: 'panel-head' }, window.Kit.icon(k), el('button', { type: 'button', className: 'open', textContent: KINDS[k].title, onclick: () => app.go(k) })), el('p', { className: 'quiet', textContent: STORY[k][0] }), el('p', { textContent: STORY[k][1] }))));
}
const know = () => el('section', { className: 'panel' }, el('h2', {}, window.Kit.icon('info'), 'How this tool works'), el('dl', { className: 'know' }, ...[
  ['Changes stay in a local draft', 'New items and edits stay on your computer until you choose "Preview and save". You see every change first, and after saving, each item is read back from Innoslate to make sure it matched.'],
  ['Every item links to the stage before it', 'Requirements link to user needs, functions cover requirements, and tests prove checks. Each page flags missing links, and Story shows the full line.'],
  ['Verification vs. validation', 'Verification tests if the system meets its requirements. Validation asks real users if it actually solved their problem.'],
  ['Quick search', 'Press Ctrl+K and type a number or word to jump straight to any item.'],
  ['Delete items in Innoslate', 'Deleting in Innoslate cannot be undone, so this tool opens the item there instead.'],
].flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])));

function guide(host, app) {
  host.append(pageHead('How it works', 'One project runs from a user need to validation. Here is one example across all eight stages.', plainBtn('Show the welcome page', () => app.go('welcome'))), el('section', { className: 'panel' }, path(app)), know());
}
/* What the overview shows while the project has nothing in it. */
guide.first = app => [
  el('section', { className: 'panel' }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { textContent: 'This project is empty. Start with one user need.' }), el('p', { className: 'quiet lead', textContent: 'A need comes from something a person said or did. If you have an interview, upload it first. You can also write the need now and link its source later.' }))),
    el('div', { className: 'welcome-acts' }, el('button', { type: 'button', className: 'main', id: 'start', textContent: 'Add first user need', onclick: () => app.create('needs') }), el('button', { type: 'button', textContent: 'Upload Word or Excel', onclick: () => window.Office.upload(app, 'needs') }), el('button', { type: 'button', textContent: 'Upload an interview', onclick: () => { app.go('documents'); document.getElementById('pick-file').click(); } }))),
  el('section', { className: 'panel' }, el('h2', { textContent: 'One example from start to finish' }), path(app)),
  know(),
];
window.Views = Object.assign(window.Views ?? {}, { guide });
})();
