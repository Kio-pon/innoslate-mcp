Demo.guide({
  id: 'help-innoslate', page: 'Help', title: 'Find something only Innoslate can do',
  why: 'Baselines, imports, Gantt charts and deleting items are not in the dashboard.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=guide]', say: 'Open Help.' },
    { do: 'click', at: '[data-tab=screens]', say: 'Go to the list of Innoslate screens.' },
    { do: 'click', at: { role: 'button', name: 'Open Innoslate: Save a baseline' }, call: 'Open', say: 'Find the job. The line under it says what to press in Innoslate.' },
  ],
  ends: '"Project overview" at the top of Innoslate brings you back.',
});
