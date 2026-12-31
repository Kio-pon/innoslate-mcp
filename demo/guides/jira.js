Demo.guide({
  id: 'jira-ticket', page: 'Jira', title: 'Give an open question to somebody',
  why: 'Each open question and risk needs one person and one date. Both are kept in a Jira ticket.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=jira]', say: 'Open Jira.' },
    { do: 'click', at: { role: 'button', name: /^Create Jira ticket for ISS\.2/ }, call: 'Create ticket', say: 'Find the question without a ticket.' },
    { do: 'pick', at: { role: 'select', name: 'Owner' }, option: 'Student B', say: 'Pick who finds the answer.' },
    { do: 'type', at: { css: 'input[type=date]', name: 'Resolve by' }, text: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), say: 'Set the last day.' },
    { do: 'click', at: { role: 'button', name: 'Create ticket' }, say: 'Make the ticket. This goes to Jira at once.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Close the window.' },
  ],
});
Demo.guide({
  id: 'jira-mine', page: 'Jira', title: 'See which tickets are mine and which are late',
  why: 'Look here before a team meeting.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=jira]', say: 'Open Jira.' },
    { do: 'click', at: { css: '.filter-tabs button', name: /^Needs a look/ }, call: 'Needs a look', say: 'See the tickets that are late or have no owner.' },
    { do: 'click', at: { css: '.filter-tabs button', name: /^Open/ }, call: 'Open', say: 'See the tickets of everybody.' },
    { do: 'pick', at: '#jira-owner', option: 'Student B', say: 'Pick one person.' },
  ],
  ends: 'To change the status, the owner or the date, press the ticket number. That opens Jira.',
});
