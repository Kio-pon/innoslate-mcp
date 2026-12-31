Demo.guide({
  id: 'system-write', page: 'System requirements', title: 'Turn a stakeholder requirement into system requirements',
  why: 'A system requirement is exact enough to design and test.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=system]', say: 'Open System requirements.' },
    { do: 'click', at: { role: 'button', name: /^Add system requirement for SR\.1\.3/, nth: 0 }, call: '+', say: 'SR.1.3 has none yet.' },
    { do: 'type', at: '#cp-text', text: 'The system shall store the name and the time with each confirmed alert.', say: 'Write one thing the system shall do.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
    { do: 'type', at: '#cp-text', text: 'The system shall keep each confirmation for at least 12 months.', say: 'Write the next one. Most requirements need two or three.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'system-second-document', page: 'System requirements', title: 'Make a second system requirements document',
  why: 'Use this when the project has two systems, such as a sensor and a phone app.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=system]', say: 'Open System requirements.' },
    { do: 'click', at: { role: 'button', name: 'New document' }, say: 'Start a document.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Phone app requirements', say: 'Name it after the system it is about.' },
    { do: 'click', at: { role: 'button', name: 'Add document' }, say: 'Add it. This is SYS.2.' },
    { do: 'look', at: 'dialog[open]', call: 'x', say: 'x' },
  ],
});
Demo.guide({
  id: 'system-split', page: 'System requirements', title: 'Split a requirement that says two things',
  why: 'Each part then gets its own check and test.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=system]', say: 'Open System requirements.' },
    { do: 'click', at: { role: 'button', name: /^Edit SYS\.1\.3/ }, call: 'the pencil', say: 'Open the requirement.' },
    { do: 'click', at: { role: 'button', name: 'Add requirement under it' }, say: 'x' },
    { do: 'look', at: 'dialog[open]', call: 'x', say: 'x' },
  ],
});
