Demo.guide({
  id: 'parts-add', page: 'Parts', title: 'Add a part and say what it does',
  why: 'Every function needs a part that does it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'click', at: { role: 'button', name: /^Add part for F\.2/ }, call: '+', say: 'Start at the function the part does.' },
    { do: 'type', at: '#cp-name', text: 'Warning light', say: 'Name the part.' },
    { do: 'type', at: '#cp-text', text: 'Flashes above the machine until somebody confirms the alert.', say: 'Say what it does.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'parts-share', page: 'Parts', title: 'Let a part do one more function',
  why: 'Use this when the part you need is already there.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'click', at: { role: 'button', name: 'Link parts to ACT.1' }, call: 'the link icon', say: 'No part does ACT.1 yet. Link one.' },
    { do: 'click', at: { role: 'checkbox', name: /^C\.1 / }, call: 'C.1 Vibration sensor', say: 'Tick every part that does it.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Keep the link.' },
  ],
});
Demo.guide({
  id: 'parts-inside', page: 'Parts', title: 'Put several of the same part inside another',
  why: 'The weight and cost of the whole then count all of them.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'click', at: { role: 'button', name: /^Edit C\.1 / }, call: 'the pencil', say: 'Open the part they go in.' },
    { do: 'click', at: { role: 'button', name: 'Add part inside' }, say: 'Start a new one.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Mounting screw', say: 'Name the part.' },
    { do: 'type', at: { role: 'textbox', name: 'How many' }, text: '4', say: 'Write how many there are in one sensor.' },
    { do: 'type', at: { role: 'textbox', name: 'Weight of one' }, text: '5 g', say: 'Weigh one, not all four.' },
    { do: 'type', at: { role: 'textbox', name: 'Cost of one' }, text: 'Rs 20', say: 'The same goes for the cost.' },
    { do: 'click', at: { role: 'button', name: 'Add part' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'parts-weight', page: 'Parts', title: 'Fill in what the parts weigh and cost',
  why: 'One table for all parts, with the total of the whole product.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'click', at: { role: 'button', name: 'Weight and cost' }, say: 'Open the third tab.' },
    { do: 'type', at: { role: 'textbox', name: /^How many of C\.1\.1/ }, text: '2', say: 'Write how many batteries are in one sensor.' },
    { do: 'type', at: { role: 'textbox', name: /^Weight of C\.2/ }, text: '1.5 kg', say: 'Write what one weighs, with the unit.' },
    { do: 'type', at: { role: 'textbox', name: /^Cost of C\.2/ }, text: 'Rs 18000', say: 'Write what one costs.' },
    { do: 'look', at: '[data-total=weight] .am-total', call: 'The total weight', say: 'The total counts each part as often as it is in the product.' },
  ],
});
Demo.guide({
  id: 'parts-limit', page: 'Parts', title: 'Set a limit for the total weight or cost',
  why: 'The page then warns you when the product goes over it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'click', at: { role: 'button', name: 'Weight and cost' }, say: 'Open the third tab.' },
    { do: 'click', at: { role: 'button', name: 'Set a limit for the total weight' }, call: 'Set limit', say: 'Start with the weight.' },
    { do: 'type', at: { role: 'textbox', name: 'Limit' }, text: '2', say: 'Write the most it may weigh.' },
    { do: 'look', at: { role: 'textbox', name: 'Units' }, call: 'kg', say: 'Check the unit.' },
    { do: 'click', at: { role: 'button', name: 'Add measure' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'parts-connect', page: 'Parts', title: 'Connect a part to something else',
  why: 'Do this for every cable, network or pipe, also to people and systems outside yours.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'click', at: { role: 'button', name: 'Connections' }, say: 'Open the second tab.' },
    { do: 'click', at: { role: 'button', name: /^Add connection for C\.2/ }, call: '+', say: 'Start at one end.' },
    { do: 'type', at: '#cp-name', text: 'Server to supervisor', say: 'Name the two ends.' },
    { do: 'type', at: '#cp-text', text: 'Alerts over the phone network.', say: 'Say what goes through it.' },
    { do: 'click', at: { role: 'button', name: 'Change where it comes from' }, call: 'the pencil', say: 'Now the other end.' },
    { do: 'click', at: { role: 'checkbox', name: /^EXT\.1/ }, call: 'EXT.1 Supervisor', say: 'Tick it. Both ends have to be ticked.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Go back to the connection.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'parts-file', page: 'Parts', title: 'Link a part to its code or drawing',
  why: 'Reviewers ask what exactly you built. The name of the file follows from the part and its version.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'click', at: { role: 'button', name: /^Edit C\.1 / }, call: 'the pencil', say: 'Open the part.' },
    { do: 'click', at: { role: 'button', name: 'Add file' }, say: 'Add a design file.' },
    { do: 'click', at: { role: 'button', name: 'Add a web address instead' }, say: 'The code is on GitHub, so give its address. For a file on your computer, press Choose files.' },
    { do: 'type', at: { role: 'textbox', name: 'What is it?' }, text: 'firmware', say: 'Write what it is.' },
    { do: 'type', at: { role: 'textbox', name: 'Version' }, text: '2', say: 'Write the version.' },
    { do: 'type', at: { role: 'textbox', name: 'Web address' }, text: 'https://github.com/team/firmware', say: 'Write the address.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: 'dialog.fl' }, say: 'Add it.' },
  ],
});
