Demo.guide({
  id: 'requirements-write', page: 'Stakeholder requirements', title: 'Turn a need into a stakeholder requirement',
  why: 'A need says what people want. The requirement says what the system shall do about it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=requirements]', say: 'Open Stakeholder requirements.' },
    { do: 'click', at: { role: 'button', name: /^User needs with none/ }, say: 'Show only the needs without a requirement.' },
    { do: 'click', at: { role: 'button', name: /^Add stakeholder requirement for UN\.1\.4/, nth: 0 }, call: '+', say: 'Answer this need.' },
    { do: 'type', at: '#cp-text', text: 'The system shall show each alert in text of at least 5 mm on a phone.', say: 'Write one sentence with "shall" and something you can measure.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'requirements-link', page: 'Stakeholder requirements', title: 'Let one requirement answer two needs',
  why: 'Use this when the requirement you need is already there.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=requirements]', say: 'Open Stakeholder requirements.' },
    { do: 'click', at: { role: 'button', name: /^Link stakeholder requirements to UN\.1\.4/ }, call: 'the link icon', say: 'Find the need that has none.' },
    { do: 'click', at: { role: 'checkbox', name: /^SR\.1\.1/ }, call: 'SR.1.1 Alert within 5 seconds', say: 'Tick every requirement that answers it.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Keep the link.' },
  ],
});
Demo.guide({
  id: 'requirements-details', page: 'Stakeholder requirements', title: 'Say where a number in a requirement comes from',
  why: 'Reviewers ask this about every number.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=requirements]', say: 'Open Stakeholder requirements.' },
    { do: 'click', at: { role: 'button', name: /^Edit SR\.1\.1/ }, call: 'the pencil', say: 'Edit the requirement.' },
    { do: 'type', at: { role: 'textbox', name: /^Why\?/ }, text: 'The supervisor said that a stop of more than 5 seconds jams the belt.', say: 'Write the reason and who gave it.' },
    { do: 'pick', at: { role: 'select', name: 'Type' }, option: 'Performance Requirement', say: 'A requirement on how fast or how much is about performance.' },
    { do: 'pick', at: { role: 'select', name: 'Status' }, option: 'In Review', say: 'Pick "In Review" when your team should read it.' },
    { do: 'click', at: { role: 'button', name: 'Save to draft' }, say: 'Keep the change.' },
  ],
});
