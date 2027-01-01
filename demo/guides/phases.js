Demo.guide({
  id: 'phases', page: 'Phases', title: 'See what is left before you leave a phase',
  why: 'After Gate 4 you build and test in phases. Each one has its own list.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=phases]', say: 'Open Phases, below After Gate 4.' },
    { do: 'look', at: '#ph-final .ph-head', call: 'The first phase', say: 'Close these before you build.' },
    { do: 'look', at: '#ph-proven', call: 'Proven so far', say: 'How many checks a passed test has closed, for each level.' },
    { do: 'click', at: { role: 'button', name: /^Show them: .* missing link/ }, call: '+', say: 'Go to what is missing.' },
  ],
});
