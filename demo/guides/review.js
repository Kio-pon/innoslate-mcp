Demo.guide({
  id: 'review-changes', page: 'Review', title: 'See what a team changed since last time',
  why: 'For coaches and instructors. You do not have to read everything again.',
  start: { as: 'instructor' },
  steps: [
    { do: 'click', at: { css: '[id^="rv-"]', name: 'Not looked at yet', nth: 0 }, say: 'Open the changes of a document. The newest is at the top.' },
    { do: 'click', at: { css: '.rv-changes button', name: 'UN.1.2 Weekly summary' }, say: 'Read what you want to check.' },
    { do: 'click', at: { role: 'button', name: 'Back to Review' }, say: 'Go back.' },
    { do: 'click', at: { css: '.rv-changes button', name: /^Mark / }, call: 'Mark as looked at', say: 'Finish the document.' },
  ],
  ends: 'Next time you only see what changed after today. Only this browser remembers it.',
});
Demo.guide({
  id: 'review-comment', page: 'Review', title: 'Ask a team to change something',
  why: 'For coaches and instructors. With a person and a date, somebody does it.',
  start: { as: 'instructor' },
  steps: [
    { do: 'click', at: { role: 'button', name: /^Comment on SR\.1 / }, call: 'Comment', say: 'Find the document. You can also comment on one item in it.' },
    { do: 'type', at: { role: 'textbox', name: 'What needs to change?' }, text: 'SR.1.2 does not say what is in the summary.', say: 'Write what is wrong. Name the item.' },
    { do: 'pick', at: { role: 'select', name: 'Who should fix it' }, option: 'Student A', say: 'Pick who fixes it.' },
    { do: 'type', at: { css: 'input[type=date]', name: 'By when' }, text: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), say: 'Set the last day.' },
    { do: 'click', at: { role: 'button', name: 'Post and create ticket' }, say: 'Post it. The team sees it at once.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Close the window.' },
  ],
  ends: 'When the ticket is done, the comment is back at the top of Review.',
});
Demo.guide({
  id: 'review-back', page: 'Review', title: 'Close a comment that a team has dealt with',
  why: 'For coaches and instructors. The team says it is done, and you check it.',
  start: { as: 'instructor' },
  steps: [
    { do: 'click', at: { role: 'button', name: /^VR\.1\.2 / }, say: 'Open the item and look at the change.' },
    { do: 'click', at: { role: 'button', name: 'Back to Review' }, say: 'Go back.' },
    { do: 'click', at: { role: 'button', name: 'Resolve comment on VR.1.2' }, call: 'Resolve', say: 'It is good, so close the comment. If not, press Reply.' },
  ],
});
Demo.guide({
  id: 'review-late', page: 'Review', title: 'See who has too much or is late',
  why: 'For coaches and instructors. Look here before you meet the team.',
  start: { as: 'instructor' },
  steps: [
    { do: 'look', at: { css: '.rv-people' }, call: 'One line for each person', say: 'Compare what each person has to do.' },
    { do: 'click', at: { role: 'button', name: 'Show tickets of Student A' }, call: 'Student A', say: 'Pick a person to see their tickets.' },
    { do: 'click', at: { role: 'button', name: /^Comment on R\.1/ }, call: 'Comment', say: 'Ask about the late one.' },
  ],
});
Demo.guide({
  id: 'review-projects', page: 'Review', title: 'See all your projects in one list',
  why: 'For coaches and instructors. Each line has what is missing now and by the next gate, TBDs, open issues and risks, and what Innoslate\'s checker flags.',
  start: { as: 'instructor' },
  steps: [
    { do: 'click', at: '[data-page=projects]', say: 'Open All projects.' },
    { do: 'pick', at: '#pr-only', option: 'With errors or warnings', say: 'Keep the projects where the checker flags something.' },
    { do: 'click', at: { css: '#pr-list button[aria-expanded]', nth: 0 }, say: 'Open its details: what is missing, who owns each issue and risk, and how each week went.' },
    { do: 'click', at: { css: '#pr-list button.open', nth: 0 }, say: 'Press a project to open its review.' },
    { do: 'look', at: 'h1', call: 'Review', say: 'You are in that project now.' },
  ],
});
