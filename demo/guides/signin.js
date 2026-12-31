Demo.guide({
  id: 'signin-account', page: 'Sign in', title: 'Sign in with another Jira account',
  why: 'The account decides what you see: a Habib staff address opens Review, a student address opens Home.',
  start: { page: 'jira' },
  steps: [
    { do: 'click', at: { role: 'button', name: 'Disconnect Jira' }, say: 'Sign out first.' },
    { do: 'click', at: '#jira-out', say: 'Your draft and your tickets stay.' },
    { do: 'click', at: '#gate-in', say: 'Sign in with the other account.' },
  ],
  ends: 'In your own project, the sign-in page of Atlassian opens in a new window.',
});
