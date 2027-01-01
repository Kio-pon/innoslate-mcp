Demo.guide({
  id: 'parts-add', page: 'Parts', title: 'Add a part for a system requirement',
  why: 'Every system requirement needs a part that carries it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'click', at: { role: 'button', name: /^Add part for SYS\.1\.2/, nth: 0 }, call: '+', say: 'Start at the requirement the part has to meet.' },
    { do: 'type', at: '#cp-name', text: 'Warning light', say: 'Name the part.' },
    { do: 'type', at: '#cp-text', text: 'Flashes above the machine until somebody confirms the alert.', say: 'Say what it does.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'parts-draw', page: 'Parts', title: 'Add a part by drawing it',
  why: 'The other way to add a part: draw it in Innoslate, inside the part it belongs to.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'Draw in Innoslate: Physical I/O diagram' }, call: 'Draw in Innoslate', say: 'Find Physical I/O diagram.' },
    { do: 'click', at: { role: 'button', name: 'Asset' }, say: 'Innoslate opens on the diagram. Drag "Asset" onto it. Here, press it.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Warning light', say: 'Name the part.' },
    { do: 'click', at: { role: 'button', name: 'Save' }, say: 'Save in Innoslate.' },
    { do: 'click', at: { role: 'button', name: 'Back to the dashboard' }, say: 'Go back.' },
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'look', at: { role: 'button', nth: 0, name: /^Open C\.1\.2 / }, call: 'The part you drew', say: 'It is in the list, inside the sensor.' },
  ],
  ends: 'A part from the form is the same kind of item. The form links it to its requirement at once. The diagram puts it inside another part.',
});
Demo.guide({
  id: 'parts-share', page: 'Parts', title: 'Say which part does a function',
  why: 'Every function needs a part that does it. One part can do several.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=diagrams]', say: 'It is drawn on the action diagram. Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'ACT.1.1 A machine stops at night' }, say: 'Open the scenario.' },
    { do: 'click', at: { role: 'button', name: 'Draw in Innoslate' }, say: 'Go to its diagram.' },
  ],
  ends: 'In your own project, Innoslate opens on this diagram. Add a "Branch Asset" for the part, or pick the one you have, and put the function in it. Press "Save" there, then come back.',
});
Demo.guide({
  id: 'parts-inside', page: 'Parts', title: 'Put several of the same part inside another',
  why: 'The weight and cost of the whole then count all of them.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'click', at: { role: 'button', nth: 0, name: /^Open C\.1 / }, call: 'C.1', say: 'Open the part they go in.' },
    { do: 'click', at: { role: 'button', name: 'Add chosen part' }, say: 'Start a new one.' },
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
    { do: 'click', at: '[data-page=diagrams]', say: 'Connections are drawn. Open Diagrams.' },
    { do: 'click', at: { role: 'button', name: 'Draw in Innoslate: Context diagram' }, call: 'Draw in Innoslate', say: 'Find Context diagram.' },
  ],
  ends: 'In your own project, Innoslate opens. Drag from one box to the other, name the "Conduit", and add the "Input/Output" that passes through it. Press "Save" there, then come back.',
});
Demo.guide({
  id: 'parts-file', page: 'Parts', title: 'Link a part to its code or drawing',
  why: 'Reviewers ask what exactly you built. The name of the file follows from the part and its version.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=parts]', say: 'Open All parts.' },
    { do: 'click', at: { role: 'button', nth: 0, name: /^Open C\.1 / }, call: 'C.1', say: 'Open the part.' },
    { do: 'click', at: { role: 'button', name: 'Add file' }, say: 'Add a design file.' },
    { do: 'click', at: { role: 'button', name: 'Add a web address instead' }, say: 'The code is on GitHub, so give its address. For a file on your computer, press Choose files.' },
    { do: 'type', at: { role: 'textbox', name: 'What is it?' }, text: 'firmware', say: 'Write what it is.' },
    { do: 'type', at: { role: 'textbox', name: 'Version' }, text: '2', say: 'Write the version.' },
    { do: 'type', at: { role: 'textbox', name: 'Web address' }, text: 'https://github.com/team/firmware', say: 'Write the address.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: 'dialog.fl' }, say: 'Add it.' },
  ],
});
