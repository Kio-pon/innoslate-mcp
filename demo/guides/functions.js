Demo.guide({
  id: 'functions-write', page: 'Functions', title: 'Write a function for a requirement',
  why: 'A function is one job the system does. Which part does it comes later.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=functions]', say: 'Open Functions.' },
    { do: 'pick', at: { role: 'select', name: 'Come from' }, option: 'System requirements', say: 'Pick what your functions should answer.' },
    { do: 'click', at: { role: 'button', name: /^Add function for SYS\.1\.2/, nth: 0 }, call: '+', say: 'Start at the requirement.' },
    { do: 'type', at: '#cp-name', text: 'Send the alert again', say: 'Start with a verb.' },
    { do: 'type', at: '#cp-text', text: 'Repeat the alert when nobody has confirmed it after one minute.', say: 'Say what goes in and what comes out.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'functions-flow', page: 'Functions', title: 'Say what one function hands to the next',
  why: 'x',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=functions]', say: 'Open Functions.' },
    { do: 'click', at: { role: 'button', name: 'Inputs and outputs' }, say: 'Open the second tab.' },
    { do: 'click', at: { role: 'button', name: 'Add input or output for F.1 Detect a machine stop', nth: 0 }, call: '+', say: 'Start at the function that makes it.' },
    { do: 'type', at: '#cp-name', text: 'Stop signal', say: 'Name what is handed over.' },
    { do: 'type', at: '#cp-text', text: 'The number of the machine and the time it stopped.', say: 'Say what is in it.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
    { do: 'click', at: { role: 'button', name: /^Edit .*Stop signal/ }, say: 'x' },
  ],
});
