{
Demo.guide({
  id: 'diagrams-context', page: 'Diagrams', title: 'Draw the system and what is around it',
  why: 'A context diagram shows who and what the system deals with. The first one shows how things work today, without your system.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'Draw in Innoslate: Context diagram' }, call: 'Draw in Innoslate', say: 'Find Context diagram.' },
  ],
  ends: 'In your own project, Innoslate opens. Add an "Asset" for each person or thing, and connect the ones that pass something on. Press "Save" there, then come back.',
});
Demo.guide({
  id: 'diagrams-steps', page: 'Diagrams', title: 'Draw what happens in a scenario',
  why: 'An action diagram shows the steps of one scenario in order, and who does each one.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'ACT.1.1 A machine stops at night' }, say: 'Open the scenario.' },
    { do: 'click', at: { role: 'button', name: 'Draw in Innoslate' }, say: 'Go to its diagram.' },
  ],
  ends: 'In your own project, Innoslate opens on this diagram. Add a "Branch Asset" for each part or person and put their steps in it. Press "Save" there, then come back.',
});
Demo.guide({
  id: 'diagrams-simulate', page: 'Diagrams', title: 'Find out how long a scenario takes',
  why: 'The simulator of Innoslate runs the steps and adds up their times.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: /^Simulate ACT\.1\.1/ }, call: 'Simulate', say: 'Find the scenario.' },
    { do: 'pick', at: { role: 'select', name: /^Unit for ACT\.1\.1\.3/ }, option: 'seconds', say: 'One step has no time yet. Pick a unit.' },
    { do: 'type', at: { css: 'input', name: /^Duration of ACT\.1\.1\.3/ }, text: '30', say: 'Write how long it takes.' },
    { do: 'click', at: { css: 'dialog[open] button', name: 'Preview and save' }, say: 'Save it. The simulator only sees what is saved.' },
    { do: 'click', at: { role: 'button', name: 'Save to Innoslate' }, say: 'Save.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Close.' },
    { do: 'click', at: { role: 'button', name: 'Run it once' }, say: 'Run it.' },
  ],
  ends: 'In your own project, Innoslate opens. Press the triangle on the left to start.',
});
Demo.guide({
  id: 'diagrams-picture', page: 'Diagrams', title: 'Put a diagram in a report or on a slide',
  why: 'The picture shows the diagram as it is in your draft.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'ACT.1.1 A machine stops at night' }, say: 'Open the diagram.' },
    { do: 'click', at: { role: 'button', name: 'Download' }, say: 'Get it as a file.' },
    { do: 'click', at: { role: 'button', name: 'PNG picture', in: ':popover-open' }, say: 'Pick the kind of file.' },
  ],
});
}
