Demo.guide({
  id: 'handin-missing', page: 'What to hand in', title: 'See what a gate still needs',
  why: 'Look here a week or two before each gate.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=handin]', say: 'Open What to hand in.' },
    { do: 'click', at: '#gate-2', call: 'Gate 2', say: 'Pick the gate you work towards.' },
    { do: 'click', at: { role: 'button', name: /^Show it: 1 user need has no stakeholder requirement/ }, call: 'Show it', say: 'Each deliverable says what is missing. Go to it.' },
  ],
});
Demo.guide({
  id: 'handin-file', page: 'What to hand in', title: 'Make one file for a gate',
  why: 'The reviewers get every deliverable of the gate in one Word or PDF file.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=handin]', say: 'Open What to hand in.' },
    { do: 'click', at: '#gate-2', call: 'Gate 2', say: 'Pick the gate.' },
    { do: 'click', at: { role: 'button', name: 'One file for this gate' }, say: 'See what goes in the file.' },
    { do: 'click', at: { role: 'checkbox', name: /^1\.1/ }, call: '1.1 Stakeholders and user needs', say: 'Leave out what the reviewers should not get yet.' },
    { do: 'look', at: { role: 'button', name: 'Download Word' }, call: 'Word or PDF', say: 'Download the file here.' },
  ],
});
Demo.guide({
  id: 'handin-changes', page: 'What to hand in', title: 'See what changed since the last gate',
  why: 'Reviewers ask for this, and it shows what your teammates did.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=handin]', say: 'Open What to hand in.' },
    { do: 'click', at: { role: 'button', name: 'What changed' }, say: 'Open the second tab.' },
    { do: 'look', at: { role: 'select', name: 'Compare with' }, call: 'The last gate, or a day you pick', say: 'Pick what to compare the project with.' },
    { do: 'click', at: { role: 'button', name: 'UN.1.2 Weekly summary' }, say: 'Open an item that changed.' },
  ],
});
