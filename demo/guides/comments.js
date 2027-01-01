Demo.guide({
  id: 'comments-write', page: 'Comments', title: 'Ask a teammate to change something',
  why: 'Your question stays with the item it is about, and the date makes it a Jira ticket.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=comments]', say: 'Open Comments.' },
    { do: 'click', at: { role: 'button', name: 'Write a comment' }, say: 'Start a new one.' },
    { do: 'type', at: { role: 'textbox', name: 'Find an item or a whole document' }, text: 'SR.1.2', say: 'Find what it is about.' },
    { do: 'click', at: { role: 'option', name: /^SR\.1\.2/ }, say: 'Pick it.' },
    { do: 'type', at: { role: 'textbox', name: 'What needs to change?' }, text: 'Say at what time on Monday the summary is sent.', say: 'Write what you want to see changed.' },
    { do: 'pick', at: { role: 'select', name: 'Who should fix it' }, option: 'Student B', say: 'Pick a person.' },
    { do: 'type', at: { role: 'textbox', name: 'By when' }, text: '2027-05-03', say: 'Set the last day.' },
    { do: 'click', at: { role: 'button', name: 'Post and create ticket' }, say: 'Send it. A comment is no draft, your team sees it at once.' },
  ],
});
Demo.guide({
  id: 'comments-answer', page: 'Comments', title: 'Answer a comment and close it',
  why: 'Do this when you have made the change, or when you do not agree with it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=comments]', say: 'Open Comments.' },
    { do: 'click', at: { role: 'button', name: /^Reply to comment on UN\.1\.4/ }, call: 'Reply', say: 'Open the item with its comments.' },
    { do: 'type', at: { role: 'textbox', name: 'New comment' }, text: 'We moved it to the document of the operators.', say: 'Write what you did.' },
    { do: 'click', at: { role: 'button', name: 'Post comment' }, say: 'Send it.' },
    { do: 'click', at: { role: 'button', name: 'Back to Comments' }, say: 'Go back to the list.' },
    { do: 'click', at: { role: 'button', name: 'Resolve comment on UN.1.4', nth: 1 }, call: 'Resolve', say: 'Take the comment you answered off the list.' },
  ],
  ends: 'Your answer counts as a comment too. Resolve it when everybody has read it.',
});
Demo.guide({
  id: 'comments-ticket', page: 'Comments', title: 'Give a comment a person and a date',
  why: 'Do this when nobody has picked up a comment yet.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=comments]', say: 'Open Comments.' },
    { do: 'click', at: { role: 'button', name: /^Add a person and a date to the comment on UN\.1\.4/ }, call: 'Add a person and a date', say: 'Find the comment.' },
    { do: 'pick', at: { role: 'select', name: 'Owner' }, option: 'Student A', say: 'Pick who does it.' },
    { do: 'type', at: { role: 'textbox', name: 'Resolve by' }, text: '2027-05-03', say: 'Set the last day.' },
    { do: 'click', at: { role: 'button', name: 'Create ticket' }, say: 'Make the Jira ticket.' },
  ],
});
