{
const SQUARE = { css: '.mx-cell', name: /^SR\.1\.3, UN\.1\.1/ };
Demo.guide({
  id: 'save-preview', page: 'Save and undo', title: 'Save my changes for the team',
  why: 'What you change waits on your computer. Your team sees it after you save.',
  start: { page: 'matrix' },
  steps: [
    { do: 'click', at: SQUARE, call: 'the empty square', say: 'Change something. Here you link two items.' },
    { do: 'click', at: '#save', say: 'Open the list of your changes.' },
    { do: 'look', at: 'dialog[open] .list', call: 'All your changes', say: 'Read the list. "Keep editing" takes you back if something is wrong.' },
    { do: 'click', at: { role: 'button', name: 'Save to Innoslate' }, say: 'Save them all.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Close the window.' },
  ],
});
Demo.guide({
  id: 'save-undo', page: 'Save and undo', title: 'Take back my last change',
  why: 'This works for every change that you have not saved yet.',
  start: { page: 'matrix' },
  steps: [
    { do: 'click', at: SQUARE, call: 'the empty square', say: 'Change something. Here you link two items.' },
    { do: 'click', at: { role: 'button', name: 'Undo', in: '#bar' }, say: 'Take it back. Press again for the change before it.' },
  ],
  ends: 'After saving there is no undo. Change the item back and save again.',
});
}
