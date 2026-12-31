Demo.guide({
  id: 'requirements-write', page: 'Stakeholder requirements', title: 'Turn a need into a stakeholder requirement',
  why: 'A need says what people want. The requirement says what the system shall do about it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=requirements]', say: 'Open Stakeholder requirements.' },
    { do: 'click', at: { role: 'button', name: /^Add stakeholder requirement for UN\.1\.4/, nth: 0 }, call: '+', say: 'UN.1.4 has no requirement yet. Write one.' },
    { do: 'type', at: '#cp-text', text: 'The system shall show each alert in text of at least 5 mm on a phone.', say: 'Write one sentence with "shall" and something you can measure.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'requirements-details', page: 'Stakeholder requirements', title: 'Give a requirement a reason and a status',
  why: 'Reviewers ask where every number comes from.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=requirements]', say: 'Open Stakeholder requirements.' },
    { do: 'click', at: { role: 'button', name: /^Edit SR\.1\.1/ }, call: 'the pencil', say: 'Edit the requirement.' },
    { do: 'type', at: { role: 'textbox', name: /^Why\?/ }, text: 'The supervisor said that a stop of more than 5 seconds jams the belt.', say: 'Write the reason and who gave it.' },
    { do: 'pick', at: { role: 'select', name: 'Status' }, option: 'In Review', say: 'Your team should read it now.' },
    { do: 'click', at: { role: 'button', name: 'Save to draft' }, say: 'Keep the change.' },
  ],
});
