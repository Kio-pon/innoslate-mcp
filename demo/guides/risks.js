Demo.guide({
  id: 'risks-add', page: 'Risks and open questions', title: 'Write down something that could go wrong',
  why: 'Do this as soon as somebody in the team mentions it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=risks]', say: 'Open Risks and open questions.' },
    { do: 'click', at: '#add', say: 'Add a risk.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Sensor battery runs out', say: 'Name it.' },
    { do: 'type', at: { role: 'textbox', name: 'What could go wrong, and why?' }, text: 'The battery is empty before the monthly check, so a stop is not noticed.', say: 'Write what happens and why.' },
    { do: 'type', at: { role: 'textbox', name: /^Affects: find/ }, call: 'Affects', text: 'Battery', say: 'Find what it would hurt.' },
    { do: 'click', at: { role: 'option', name: /^C\.1\.1/ }, call: 'C.1.1', say: 'Pick it.' },
    { do: 'type', at: { role: 'textbox', name: 'Probability (%)' }, text: '50', say: 'Guess how likely it is.' },
    { do: 'type', at: { role: 'textbox', name: 'Impact (%)' }, text: '90', say: 'Guess how bad it would be. 100 stops the project.' },
    { do: 'click', at: { css: 'dialog[open] button.main', name: 'Add risk' }, say: 'Add it.' },
  ],
  ends: 'The two numbers put it in the table at the top.',
});
Demo.guide({
  id: 'risks-reduce', page: 'Risks and open questions', title: 'Show what we do about a risk',
  why: 'A reviewer looks for this at each high risk.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=risks]', say: 'Open Risks and open questions.' },
    { do: 'click', at: { role: 'button', name: /^Reduced by: change links of R\.1/ }, call: 'the link icon', say: 'Find the risk.' },
    { do: 'click', at: { role: 'button', name: 'Functions' }, say: 'Say what makes it smaller: a requirement, a part, a function or a test.' },
    { do: 'click', at: { role: 'checkbox', name: /^F\.1 / }, call: 'F.1', say: 'Tick it.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Keep the link.' },
  ],
});
Demo.guide({
  id: 'risks-question', page: 'Risks and open questions', title: 'Keep a question we cannot answer yet',
  why: 'Use this for anything marked TBD.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=risks]', say: 'Open Risks and open questions.' },
    { do: 'click', at: '#add-issue', say: 'Add a question.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Number of machines', say: 'Name it.' },
    { do: 'type', at: { role: 'textbox', name: 'What do you still need to find out or decide?' }, text: 'How many machines can stop at the same time?', say: 'Write the question.' },
    { do: 'type', at: { role: 'textbox', name: /^About: find/ }, call: 'About', text: 'SR.1.1', say: 'Find the item that waits for the answer.' },
    { do: 'click', at: { role: 'option', name: /^SR\.1\.1/ }, call: 'SR.1.1', say: 'Pick it.' },
    { do: 'click', at: { css: 'dialog[open] button.main', name: 'Add open question' }, say: 'Add it.' },
  ],
  ends: 'Once it is saved, make a Jira ticket for it, so that somebody finds the answer.',
});
