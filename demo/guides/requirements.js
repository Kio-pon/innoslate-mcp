Demo.guide({
  id: 'requirements-write', page: 'Stakeholder requirements', title: 'Turn a need into a stakeholder requirement',
  why: 'A need says what people want. The requirement says what the system shall do about it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=requirements]', say: 'In Stage 1, open Stakeholder requirements.' },
    { do: 'click', at: { role: 'button', name: /^Add stakeholder requirement for UN\.1\.4/, nth: 0 }, call: '+', say: 'UN.1.4 has no stakeholder requirement yet. Write one.' },
    { do: 'type', at: '#cp-text', text: 'The system shall show each alert in text of at least 5 mm on a phone.', say: 'Write one sentence with "shall" and something you can measure.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'requirements-details', page: 'Stakeholder requirements', title: 'Give a requirement a reason',
  why: 'Reviewers ask where every number comes from.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=requirements]', say: 'In Stage 1, open Stakeholder requirements.' },
    { do: 'click', at: { role: 'button', name: /^Edit SR\.1\.1/ }, call: 'the pencil', say: 'Edit the requirement.' },
    { do: 'type', at: { role: 'textbox', name: /^Why\?/ }, text: 'The supervisor said that a stop of more than 5 seconds jams the belt.', say: 'Write the reason and who gave it.' },
    { do: 'click', at: { role: 'button', name: 'Save to draft' }, say: 'Keep the change.' },
  ],
});
Demo.guide({
  id: 'requirements-assumption', page: 'Stakeholder requirements', title: 'Write down an assumption',
  why: 'Some things you take as true and nobody has to build. If one turns out wrong, requirements may change.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=requirements]', say: 'In Stage 1, open Stakeholder requirements.' },
    { do: 'click', at: { role: 'button', name: 'Add assumption' }, say: 'Find the assumptions below the requirements.' },
    { do: 'type', at: { role: 'textbox', name: 'What do you take as given?' }, text: 'The factory Wi-Fi covers every machine.', say: 'Write one sentence.' },
    { do: 'click', at: { role: 'button', name: 'Add assumption', in: 'dialog.sheet' }, say: 'Add it.' },
  ],
});
