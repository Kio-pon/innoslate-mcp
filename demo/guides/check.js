Demo.guide({
  id: 'check-fix', page: 'Check the project', title: 'Find and fix what a reviewer would circle',
  why: 'Do this before each review.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=check]', say: 'Open Check the project.' },
    { do: 'click', at: { role: 'button', name: /^Link a source: UN\.1\.3/ }, call: 'Link a source', say: 'The button beside an item takes you to the fix.' },
    { do: 'click', at: { role: 'option', name: /^EX\.1\.1/ }, call: 'EX.1.1', say: 'Pick the note that this need comes from.' },
    { do: 'click', at: { role: 'button', name: 'Save to draft' }, say: 'Keep the change. The item leaves the list.' },
  ],
});
Demo.guide({
  id: 'check-leave', page: 'Check the project', title: 'Take something off the list that is fine as it is',
  why: 'Some findings are right for your project. Here two items have almost the same name on purpose.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=check]', say: 'Open Check the project.' },
    { do: 'click', at: { role: 'button', name: /^Leave ACT\.1\.1\.2/ }, call: 'the crossed-out eye', say: 'Find the item.' },
    { do: 'look', at: { role: 'button', name: 'Show again' }, call: 'This brings it back', say: 'It moves to the end of the page.' },
  ],
});
Demo.guide({
  id: 'check-number', page: 'Check the project', title: 'Number a list again from 1',
  why: 'Use this when numbers are missing, used twice or in the wrong order.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=check]', say: 'Open Check the project.' },
    { do: 'pick', at: '#nm-place', option: /^Functions/, say: 'Pick the list or document.' },
    { do: 'look', at: '.nm-order .nm-list', call: 'Old and new numbers', say: 'Compare the old and new numbers.' },
    { do: 'click', at: '#nm-order-go', say: 'Change them.' },
  ],
});
Demo.guide({
  id: 'check-gate', page: 'Check the project', title: 'See which links are missing before a gate',
  why: 'Use this in a team meeting, to divide the work before a gate.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=check]', say: 'Open Check the project.' },
    { do: 'click', at: '[data-tab=gaps]', say: 'Go to the links.' },
    { do: 'click', at: '#gp-due-3', call: 'By gate 3', say: 'Pick the gate.' },
    { do: 'click', at: '#gp-level1', call: 'Stakeholder requirements', say: 'Pick one kind of item.' },
    { do: 'click', at: { role: 'button', name: /^Add system requirement: SR\.1\.3/ }, call: 'Add system requirement', say: 'Fix one from here.' },
  ],
});
Demo.guide({
  id: 'check-documents', page: 'Check the project', title: 'See which documents are still missing',
  why: 'The course asks for ten documents. This page shows which of them you have.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=check]', say: 'Open Check the project.' },
    { do: 'click', at: '[data-tab=docs]', say: 'Go to the documents.' },
    { do: 'look', at: { css: '#view tr, #view li', name: /^Subsystem Requirements Document/ }, call: 'Not there yet', say: 'A missing document says for which gate you need it.' },
  ],
});
Demo.guide({
  id: 'check-innoslate', page: 'Check the project', title: 'See what Innoslate flags',
  why: 'Innoslate has a checker of its own. Students see the same list, without the settings.',
  start: { as: 'instructor' },
  steps: [
    { do: 'click', at: '[data-page=check]', say: 'Open Check the project.' },
    { do: 'click', at: '[data-tab=checker]', say: "Open Innoslate's checker." },
    { do: 'click', at: '#ic-set summary', say: 'See which settings the standard would change.' },
    { do: 'look', at: '#ic-set tbody tr:first-child', call: 'Change these in Innoslate', say: 'Each line has the setting of this project and the one the standard recommends.' },
  ],
});
