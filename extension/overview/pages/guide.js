// How it works: one idea followed through all eight stages. Also what an empty project shows first.
(() => {
const { el } = window.OverviewUI;
const { CHAIN, KINDS } = window.Chain;
const { pageHead } = window.Kit;

/* [what this stage asks, what one student wrote] */
const STORY = {
  needs: ['What does somebody need, in their own words?', 'Supervisors need to know when a machine stops.'],
  requirements: ['What must the system do for them, with a number you can measure?', 'The system shall alert the supervisor within 5 seconds of a machine stopping.'],
  system: ['What does that mean in engineering terms?', 'The system shall detect a machine stop within 2 seconds.'],
  functions: ['What does the system do to make that happen?', 'Detect a machine stop by comparing the vibration with a limit.'],
  parts: ['What does the job?', 'A vibration sensor on each machine.'],
  checks: ['How will you prove it, and what counts as a pass?', 'Stop one machine and time the alert. Pass if it takes 5 seconds or less in 10 of 10 tries.'],
  tests: ['What happened when you tried it?', 'Passed. The longest alert took 4.1 seconds.'],
  validation: ['Did it help the person who asked?', 'Two supervisors used it for one shift and stopped walking the floor to check.'],
};

function path(app) {
  return el('ol', { className: 'path' }, ...CHAIN.map(k => el('li', {}, el('h3', {}, el('button', { type: 'button', className: 'open', textContent: KINDS[k].title, onclick: () => app.go(k) })), el('p', { className: 'quiet', textContent: STORY[k][0] }), el('p', { textContent: STORY[k][1] }))));
}
const know = () => el('section', { className: 'panel' }, el('h2', { textContent: 'Good to know' }), el('dl', { className: 'know' }, ...[
  ['Your changes wait for you', 'What you add stays on this computer until you press "Preview and save". Then you see every change, and after saving, each one is read back from Innoslate and compared.'],
  ['Every item says where it comes from', 'A requirement comes from a need, a function carries out a requirement, a test proves one. Pages point out what is missing, and Story shows the whole line.'],
  ['Verification and validation are different', 'Verification asks if you built it right: does it meet the requirement? Validation asks if you built the right thing: does it help the person who asked?'],
  ['Find anything', 'Press Ctrl+K and type a number or a word.'],
  ['Deleting is done in Innoslate', 'It cannot be undone there, so this app only opens the item for you.'],
].flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])));

function guide(host, app) {
  host.append(pageHead('How it works', 'A project is one line from what somebody needs to proof that it helped. Here is one idea followed all the way.'), el('section', { className: 'panel' }, path(app)), know());
}
/* What the overview shows while the project has nothing in it. */
guide.first = app => [
  el('section', { className: 'panel' }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { textContent: 'This project is empty. Start with one user need.' }), el('p', { className: 'quiet lead', textContent: 'Write what somebody needs, then answer it one stage at a time. This is how one idea goes all the way:' })), el('button', { type: 'button', className: 'main', id: 'start', textContent: 'Write your first user need', onclick: () => app.create('needs') })), path(app)),
  know(),
];
window.Views = Object.assign(window.Views ?? {}, { guide });
})();
