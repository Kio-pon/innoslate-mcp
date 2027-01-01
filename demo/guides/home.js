Demo.guide({
  id: 'home-next', page: 'Home', title: 'Find out what to do next',
  why: 'Use this when you do not know where to go on.',
  start: {},
  steps: [
    { do: 'click', at: { role: 'button', name: 'Link a source' }, say: 'Take the first step.' },
    { do: 'click', at: { role: 'option', name: /^SD\.1\.1/ }, say: 'Pick the note this need comes from.' },
    { do: 'click', at: { role: 'button', name: 'Save to draft' }, say: 'Keep the change. Home then shows the next step.' },
  ],
});
Demo.guide({
  id: 'home-find', page: 'Home', title: 'Find one item in the project',
  why: 'Use this when you know a number or a word, but not the page.',
  start: {},
  steps: [
    { do: 'type', at: { role: 'textbox', name: 'Find anything in the project' }, text: 'battery', say: 'Type a number or a word.' },
    { do: 'click', at: { role: 'option', name: /^C\.1\.1/ }, say: 'Pick the item to open it.' },
  ],
});
Demo.guide({
  id: 'home-map', page: 'Home', title: 'See the whole process and what is missing in it',
  why: 'Every box is a page of the list on the left.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=map]', say: 'Open Process map.' },
    { do: 'click', at: '[data-box=sub] .pm-name', say: 'Open the page of a box.' },
  ],
});
