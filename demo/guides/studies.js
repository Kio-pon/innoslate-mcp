Demo.guide({
  id: 'studies-compare', page: 'Trade studies', title: 'Compare options before we choose one',
  why: 'Do this for each choice that a reviewer will ask about.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=studies]', say: 'Open Trade studies.' },
    { do: 'click', at: '#add', say: 'Start a new one.' },
    { do: 'type', at: '#ts-q', text: 'How does the alert reach the supervisor?', say: 'Write the choice as a question.' },
    { do: 'look', at: { css: 'label', name: /^Pugh matrix/ }, call: 'Better, same or worse', say: 'Keep this way of scoring until you have measurements.' },
    { do: 'type', at: '#ts-o0', text: 'Phone app', say: 'Name the first option. The others are compared with it.' },
    { do: 'type', at: '#ts-o1', text: 'Radio', say: 'Name the second option.' },
    { do: 'type', at: '#ts-c0', text: 'Cost', say: 'Write what matters for this choice.' },
    { do: 'pick', at: '#ts-s0-1', option: '− worse', say: 'Is the second option better or worse here?' },
    { do: 'click', at: '#ts-add-c', say: 'Add the next thing that matters.' },
    { do: 'type', at: '#ts-c1', text: 'Works without Wi-Fi', say: 'Name it.' },
    { do: 'type', at: '#ts-w1', text: '3', say: 'A higher weight makes it count more.' },
    { do: 'pick', at: '#ts-s1-1', option: '+ better', say: 'Score it.' },
    { do: 'click', at: '#ts-keep', say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'studies-update', page: 'Trade studies', title: 'Change a score after we measured it',
  why: 'A new price or test result can make another option win.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=studies]', say: 'Open Trade studies.' },
    { do: 'click', at: { role: 'button', name: /^Edit comparison in ART\.3/ }, call: 'Edit comparison', say: 'Find the comparison.' },
    { do: 'pick', at: '#ts-s0-0', option: '1', say: 'The sensor costs more than we thought. Give it a lower score.' },
    { do: 'look', at: '.ts-result', call: 'The winner', say: 'Read which option leads, and whether that depends on one weight.' },
    { do: 'click', at: '#ts-keep', say: 'Keep the change.' },
  ],
});
Demo.guide({
  id: 'studies-decide', page: 'Trade studies', title: 'Write down what we chose and why',
  why: 'Do this when the team has decided.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=studies]', say: 'Open Trade studies.' },
    { do: 'click', at: { role: 'button', name: /^Add decision for ART\.3/ }, call: 'Add decision', say: 'Find the comparison.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Sensor type', say: 'Name what you decided about.' },
    { do: 'type', at: { role: 'textbox', name: 'What was decided?' }, text: 'Each machine gets a vibration sensor.', say: 'Write what you chose.' },
    { do: 'type', at: { role: 'textbox', name: 'Selects: find part' }, call: 'Selects', text: 'Vibration', say: 'Find the part you chose.' },
    { do: 'click', at: { role: 'option', name: /^C\.1 / }, call: 'C.1', say: 'Pick it.' },
    { do: 'type', at: { role: 'textbox', name: 'Why did you pick this?' }, text: 'It works in the dark.', say: 'Write the reason that settled it.' },
    { do: 'click', at: { css: 'dialog[open] button.main', name: 'Add decision' }, say: 'Add it.' },
  ],
});
