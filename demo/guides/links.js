Demo.guide({
  id: 'links-story', page: 'How it links', title: 'Follow one need to its tests',
  why: 'Use this to show a reviewer that a need was built and tested, or to find where the line stops.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=story]', say: 'Open How it links.' },
    { do: 'click', at: { role: 'button', name: /^UN\.1\.3/ }, call: 'UN.1.3', say: 'Pick a need. This one stops early.' },
    { do: 'click', at: '#to-stop', say: 'Go to the place where it stops.' },
    { do: 'click', at: { role: 'button', name: 'Add system requirement for SR.1.3' }, call: 'Add system requirement', say: 'Add what is missing.' },
  ],
});
Demo.guide({
  id: 'links-matrix', page: 'How it links', title: 'Link many items in one table',
  why: 'This is quicker than opening each item.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=story]', say: 'Open How it links.' },
    { do: 'click', at: '[data-tab=matrix]', say: 'Go to the table.' },
    { do: 'pick', at: '#pair', option: 'Scenarios vs. stakeholder requirements', say: 'Pick what goes in the rows and columns.' },
    { do: 'click', at: { css: '.mx-cell', name: /^ACT\.1\.1, SR\.1\.3/ }, call: 'the empty square', say: 'Press a square to link its row and column.' },
    { do: 'click', at: { css: '.mx-cell', name: /^ACT\.1\.1, SR\.1\.3/ }, call: 'the same square', say: 'Press again to take the link away.' },
  ],
});
Demo.guide({
  id: 'links-measure', page: 'How it links', title: 'Keep track of a number, such as battery life',
  why: 'Use this for a number that decides whether the design works. You update it each time you know more.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=story]', say: 'Open How it links.' },
    { do: 'click', at: '[data-tab=measures]', say: 'Go to the numbers.' },
    { do: 'click', at: '#add', say: 'Add one.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Delivery time', say: 'Name the number.' },
    { do: 'type', at: { role: 'textbox', name: 'Limit' }, text: '3', say: 'Write the value the design has to reach.' },
    { do: 'type', at: { role: 'textbox', name: 'Goal' }, text: '1', say: 'Write the value you hope for.' },
    { do: 'type', at: { role: 'textbox', name: 'Current value' }, text: '2.2', say: 'Write what you have now.' },
    { do: 'type', at: { role: 'textbox', name: 'Units' }, text: 's', say: 'Write the unit.' },
    { do: 'click', at: { css: 'dialog[open] button.main', name: 'Add measure' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'links-spider', page: 'How it links', title: 'See what one item is linked to',
  why: 'It shows the direct links of one item, and what is missing.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=story]', say: 'Open How it links.' },
    { do: 'click', at: { role: 'button', name: 'Spider diagram' }, say: 'Open the third tab.' },
    { do: 'click', at: { css: '.sp-box', name: /^satisfied by ACT\.1\.1/ }, call: 'ACT.1.1', say: 'Move to one of the items around it.' },
    { do: 'click', at: '#sp-back', call: 'the arrow', say: 'Go back to the one before.' },
  ],
});
Demo.guide({
  id: 'links-chain', page: 'How it links', title: 'Explain one requirement from the evidence to its test',
  why: 'A coach can ask for this at any gate.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=story]', say: 'Open How it links.' },
    { do: 'click', at: { role: 'button', name: 'One chain' }, say: 'Open the second tab.' },
    { do: 'click', at: { role: 'button', name: 'Next chain' }, call: 'the arrow', say: 'Go to the next requirement.' },
  ],
});
Demo.guide({
  id: 'links-sdg', page: 'How it links', title: 'Say which development goals the project serves',
  why: 'Gate 2 asks for it: which goal, through which user need, and how.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=story]', say: 'Open How it links.' },
    { do: 'click', at: '[data-tab=sdg]', say: 'Go to the SDG mapping.' },
    { do: 'click', at: { role: 'button', name: /^UN\.1\.1 and 9 Industry/ }, call: 'the square', say: 'Press where a goal and a user need meet.' },
    { do: 'type', at: { role: 'textbox', name: /^How does the project serve 9 Industry/ }, text: 'A small factory loses less time when a machine stops.', say: 'Say how in one sentence.' },
    { do: 'look', at: { role: 'button', name: /^Comment on 9 Industry/ }, call: 'Comment', say: 'A coach can comment on one goal here.' },
  ],
});
