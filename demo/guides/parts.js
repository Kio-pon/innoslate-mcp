Demo.guide({
  id: 'parts-add', page: 'Parts', title: 'Add a part and say what it does',
  why: 'Every function needs a part that does it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open Parts.' },
    { do: 'click', at: { role: 'button', name: /^Add part for F\.2/ }, call: '+', say: 'Start at the function the part does.' },
    { do: 'type', at: '#cp-name', text: 'Warning light', say: 'Name the part.' },
    { do: 'type', at: '#cp-text', text: 'Flashes above the machine until somebody confirms the alert.', say: 'Say what it does.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'parts-inside', page: 'Parts', title: 'Put four of the same part inside another',
  why: 'The weight and cost of the whole then count all four.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open Parts.' },
    { do: 'click', at: { role: 'button', name: /^Edit C\.1 / }, call: 'the pencil', say: 'Open the part it goes in.' },
    { do: 'click', at: { role: 'button', name: 'Add part inside' }, say: 'x' },
    { do: 'look', at: 'dialog[open]', call: 'x', say: 'x' },
  ],
});
Demo.guide({
  id: 'parts-weight', page: 'Parts', title: 'Fill in what the parts weigh and cost',
  why: 'x',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open Parts.' },
    { do: 'click', at: { role: 'button', name: 'Weight and cost' }, say: 'Open the third tab.' },
    { do: 'type', at: { role: 'textbox', name: /^How many of C\.1\.1/ }, text: '2', say: 'Write how many batteries are in one sensor.' },
    { do: 'type', at: { role: 'textbox', name: /^Weight of C\.2/ }, text: '1.5 kg', say: 'Write what one weighs, with the unit.' },
    { do: 'type', at: { role: 'textbox', name: /^Cost of C\.2/ }, text: 'Rs 18000', say: 'Write what one costs.' },
    { do: 'look', at: { role: 'button', name: 'Set a limit for the total weight' }, say: 'x' },
  ],
});
Demo.guide({
  id: 'parts-limit', page: 'Parts', title: 'Set a limit for the total weight or cost',
  why: 'x',
  start: { page: 'amounts' },
  steps: [
    { do: 'click', at: { role: 'button', name: 'Set a limit for the total weight' }, say: 'x' },
    { do: 'look', at: 'dialog[open]', call: 'x', say: 'x' },
  ],
});
Demo.guide({
  id: 'parts-connect', page: 'Parts', title: 'Connect two parts',
  why: 'x',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open Parts.' },
    { do: 'click', at: { role: 'button', name: 'Connections' }, say: 'Open the second tab.' },
    { do: 'click', at: '#add', say: 'x' },
  ],
});
