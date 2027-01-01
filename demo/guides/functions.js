Demo.guide({
  id: 'functions-write', page: 'Functions', title: 'Write a function for a requirement',
  why: 'A function is one job the system does, whatever part does it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=functions]', say: 'Open All functions.' },
    { do: 'pick', at: { role: 'select', name: 'Come from' }, option: 'System requirements', say: 'Pick what your functions should answer.' },
    { do: 'click', at: { role: 'button', name: /^Add function for SYS\.1\.2/, nth: 0 }, call: '+', say: 'Start at the requirement.' },
    { do: 'type', at: '#cp-name', text: 'Send the alert again', say: 'Start with a verb.' },
    { do: 'type', at: '#cp-text', text: 'Repeat the alert when nobody has confirmed it after one minute.', say: 'Say when it happens and what it does.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'functions-flow', page: 'Functions', title: 'Say what one function hands to the next',
  why: 'It shows which data, signals or material the parts have to pass on.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'It is drawn on the action diagram. Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'ACT.1.1 A machine stops at night' }, say: 'Open the scenario.' },
    { do: 'click', at: { role: 'button', name: 'Draw in Innoslate' }, say: 'Go to its diagram.' },
  ],
  ends: 'In your own project, Innoslate opens on this diagram. Add an "Input/Output" between the step that makes it and the step that uses it. Press "Save" there, then come back.',
});
