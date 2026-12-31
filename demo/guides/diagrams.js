{
const PATH = '[data-line^="o:"]:not([data-line^="o::"])';   // the lines inside a block, one for each path
Demo.guide({
  id: 'diagrams-steps', page: 'Diagrams', title: 'Draw what happens in a scenario',
  why: 'An action diagram shows the steps of one scenario in order.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'New diagram' }, say: 'Start a new one.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Two machines stop at once', say: 'Name the situation.' },
    { do: 'click', at: { role: 'button', name: 'Start drawing' }, say: 'Go to the drawing.' },
    { do: 'click', at: { role: 'button', name: 'Step' }, say: 'Add the first step. You can also drag it onto the line.' },
    { do: 'type', at: '.dw-name', text: 'Notice both stops', say: 'Write what happens. Start with a verb.' },
    { do: 'click', at: { role: 'button', name: 'Step' }, say: 'Add the next step.' },
    { do: 'type', at: '.dw-name', text: 'Send one alert', say: 'Write what happens then.' },
    { do: 'type', at: { role: 'textbox', name: 'Add to: Done by' }, call: 'Done by', text: 'Alert', say: 'Find the part or person that does this step.' },
    { do: 'click', at: { role: 'option', name: /Alert server/ }, call: 'Alert server', say: 'Pick it.' },
  ],
});
Demo.guide({
  id: 'diagrams-choice', page: 'Diagrams', title: 'Let a scenario go two ways',
  why: 'Use this when the next step depends on something.',
  start: { page: 'draw', params: { item: 'ACT.1.1', type: 'action' } },
  steps: [
    { do: 'drag', at: { role: 'button', name: 'Choice' }, to: '[data-line="o::2"]', onto: 'the line before Confirm the alert', say: 'Drag a choice onto the line where the ways split.' },
    { do: 'type', at: '.dw-name', text: 'Is a supervisor on duty?', say: 'Write it as a question.' },
    { do: 'drag', at: { role: 'button', name: 'Step' }, to: { css: PATH, nth: 1 }, onto: 'the line No', say: 'Drag a step onto the line of one answer.' },
    { do: 'type', at: '.dw-name', text: 'Call the manager', say: 'Write what happens then.' },
  ],
});
Demo.guide({
  id: 'diagrams-lanes', page: 'Diagrams', title: 'Show who does what at the same time',
  why: 'Use this when two parts or people work at once. Each of them gets a lane.',
  start: { page: 'draw', params: { item: 'ACT.1.1', type: 'action' } },
  steps: [
    { do: 'click', at: { role: 'button', name: 'Same time' }, say: 'Add a block with two paths.' },
    { do: 'pick', at: { role: 'select', name: 'Who does this path', nth: 0 }, option: 'C.2 Alert server', say: 'Pick who does the first path.' },
    { do: 'pick', at: { role: 'select', name: 'Who does this path', nth: 1 }, option: 'EXT.1 Supervisor', say: 'Pick who does the second path.' },
    { do: 'drag', at: { role: 'button', name: 'Step' }, to: { css: PATH, nth: 0 }, onto: 'the first path', say: 'Drag a step onto the first path.' },
    { do: 'type', at: '.dw-name', text: 'Write down the stop', say: 'Write what the server does.' },
    { do: 'drag', at: { role: 'button', name: 'Step' }, to: { css: PATH, nth: 2 }, onto: 'the second path', say: 'Drag a step onto the second path.' },
    { do: 'type', at: '.dw-name', text: 'Walk to the machine', say: 'Write what the supervisor does.' },
  ],
});
Demo.guide({
  id: 'diagrams-context', page: 'Diagrams', title: 'Draw the system and what is around it',
  why: 'A context diagram shows who and what the system deals with. The first one shows how things work today, without your system.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'Draw: Context diagram' }, call: 'Draw', say: 'Find Context diagram.' },
    { do: 'click', at: { role: 'button', name: 'Start drawing' }, say: 'Go to the drawing.' },
    { do: 'type', at: { role: 'textbox', name: 'A part that is already in the project' }, text: 'Superv', say: 'The supervisor is in the project already. Find them.' },
    { do: 'click', at: { role: 'option', name: /Supervisor/ }, call: 'Supervisor', say: 'Pick them.' },
    { do: 'click', at: { role: 'button', name: 'Person or thing' }, say: 'Add something new.' },
    { do: 'type', at: '.dw-name', text: 'Machine', say: 'Name it.' },
    { do: 'drag', at: '.dw-box.on + .dw-handle', to: { css: '.dw-box', name: /Supervisor/ }, onto: 'Supervisor', say: 'Pull the blue dot of the machine to the supervisor.' },
    { do: 'type', at: '.dw-name', text: 'Red light', say: 'Name what passes from one to the other. Use a thing, not an action.' },
  ],
});
Demo.guide({
  id: 'diagrams-inside', page: 'Diagrams', title: 'Draw the parts inside a part',
  why: 'Use this to split a part into smaller ones and to show what passes between them.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'Draw: Inside of a part' }, call: 'Draw', say: 'Find Inside of a part.' },
    { do: 'pick', at: { role: 'select', name: 'Part' }, option: 'C.1 Vibration sensor', say: 'Pick the part to look into.' },
    { do: 'click', at: { role: 'button', name: 'Start drawing' }, say: 'Go to the drawing.' },
    { do: 'click', at: { role: 'button', name: 'Part' }, say: 'The battery is there already. Add a part.' },
    { do: 'type', at: '.dw-name', text: 'Radio', say: 'Name it.' },
    { do: 'click', at: { css: '.dw-box', name: /Battery/ }, call: 'Battery', say: 'Pick the battery. A blue dot shows on its edge.' },
    { do: 'drag', at: '.dw-box.on + .dw-handle', to: { css: '.dw-box', name: /Radio|no name/ }, onto: 'Radio', say: 'Pull the blue dot to the part it feeds.' },
    { do: 'type', at: '.dw-name', text: 'Power', say: 'Name what passes.' },
  ],
});
Demo.guide({
  id: 'diagrams-usecase', page: 'Diagrams', title: 'Draw what each person does with the system',
  why: 'A use case diagram shows this on one page, without the steps.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'Draw: Use case diagram' }, call: 'Draw', say: 'Find Use case diagram.' },
    { do: 'click', at: { role: 'button', name: 'Start drawing' }, say: 'The scenarios inside ACT.1 become the use cases.' },
    { do: 'type', at: { role: 'textbox', name: 'Somebody who is already in the project' }, text: 'Superv', say: 'Find the person.' },
    { do: 'click', at: { role: 'option', name: /Supervisor/ }, call: 'Supervisor', say: 'Pick them.' },
    { do: 'drag', at: '.dw-box.on + .dw-handle', to: { css: '.dw-box', name: /A machine stops at night/ }, onto: 'A machine stops at night', say: 'Pull the blue dot of the person to what they do.' },
  ],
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
    { do: 'click', at: { role: 'button', name: 'Picture (PNG)', in: ':popover-open' }, say: 'Pick a picture for a slide, Word for a report.' },
  ],
});
}
