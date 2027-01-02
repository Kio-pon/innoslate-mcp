Demo.guide({
  id: 'report-write', page: 'Stage report', title: 'Write the stage report',
  why: 'You write the story. The dashboard adds your lists and diagrams under it.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=handin]', say: 'Open What to hand in.' },
    { do: 'click', at: '[data-tab=report]', say: 'Go to the report.' },
    { do: 'type', at: { role: 'textbox', name: /^What goes wrong today/ }, text: 'At night one supervisor watches 40 machines. A machine can stand still for an hour before anybody notices.', say: 'Answer the question for somebody who does not know the project.' },
    { do: 'click', at: { css: 'summary', name: /^Added under your text: 3 stakeholders/ }, call: 'Added under your text', say: 'See what the dashboard adds, so you do not write it twice.' },
    { do: 'click', at: { role: 'button', name: 'Download' }, say: 'Get the report as a file.' },
    { do: 'click', at: { role: 'button', name: 'Word', in: ':popover-open' }, say: 'Pick the kind of file.' },
  ],
});
