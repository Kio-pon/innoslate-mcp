Demo.guide({
  id: 'validation-add', page: 'Validation', title: 'Plan a try-out with real users',
  why: 'Tests show that the system meets its requirements. A try-out shows whether it helps the people who asked for it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=validation]', say: 'Open Validation, below After Gate 4.' },
    { do: 'click', at: { role: 'button', name: /^Add validation for UN\.1\.4/, nth: 0 }, call: '+', say: 'Find a need that nobody has tried yet.' },
    { do: 'type', at: '#cp-name', text: 'Reading alerts on the floor', say: 'Name the try-out.' },
    { do: 'type', at: '#cp-text', text: 'Three operators read five alerts on their own phones while they work.', say: 'Write who tries it and what they do.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
  ends: 'Afterwards, press "Record in Innoslate" beside it, as for a test.',
});
