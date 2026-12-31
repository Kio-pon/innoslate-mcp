Demo.guide({
  id: 'tests-result', page: 'Tests', title: 'Write down how a test went',
  why: 'Do it right after each run, also when the test failed.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=tests]', say: 'Open Tests.' },
    { do: 'click', at: { role: 'button', name: /^Record result for TC\.2/ }, call: 'Record result', say: 'Find the test you ran.' },
    { do: 'click', at: { role: 'radio', name: 'Failed' }, say: 'Pick what happened.' },
    { do: 'type', at: { role: 'textbox', name: 'Actual result' }, text: 'The summary was 3 minutes short.', say: 'Write what you measured.' },
    { do: 'click', at: { role: 'button', name: 'Save to draft' }, say: 'Keep the result.' },
  ],
});
