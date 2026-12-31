Demo.guide({
  id: 'scenarios-first', page: 'Scenarios', title: 'Write a scenario',
  why: 'It tells one story of somebody who uses the system. Write the bad days too.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=scenarios]', say: 'Open Scenarios.' },
    { do: 'click', at: { role: 'button', name: /^Add scenario for SR\.1\.2/ }, call: '+', say: 'Start at the requirement the story is about.' },
    { do: 'type', at: '#cp-name', text: 'A manager reads the summary on Monday', say: 'Say what happens in one line.' },
    { do: 'type', at: '#cp-text', text: 'Starts when the week is over, ends when the manager knows which machine cost the most time.', say: 'Write where it starts and where it ends.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
    { do: 'click', at: { role: 'button', name: /^Open diagram for .* A manager reads/ }, call: 'the diagram icon', say: 'Draw its steps.' },
  ],
});
