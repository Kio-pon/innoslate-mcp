Demo.guide({
  id: 'documents-word', page: 'Documents and files', title: 'Get a document as Word or PDF',
  why: 'Use this to send a document to somebody without Innoslate.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=documents]', say: 'Open Documents and files.' },
    { do: 'click', at: { role: 'button', name: /^Download UN\.1/ }, call: 'Download', say: 'Find the document.' },
    { do: 'click', at: { role: 'button', name: 'Word', in: ':popover-open' }, say: 'Pick the kind of file.' },
  ],
});
Demo.guide({
  id: 'documents-report', page: 'Documents and files', title: 'Put the whole project in one file',
  why: 'Use this for a reviewer who wants to read everything.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=documents]', say: 'Open Documents and files.' },
    { do: 'click', at: { role: 'button', name: 'Download project report' }, say: 'Find the project report.' },
    { do: 'click', at: { role: 'button', name: 'PDF', in: ':popover-open' }, say: 'Pick the kind of file.' },
  ],
});
Demo.guide({
  id: 'documents-all', page: 'Documents and files', title: 'See everything in one list',
  why: 'Use this to find an item that is on no other page, or to see who changed something last.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=documents]', say: 'Open Documents and files.' },
    { do: 'click', at: '[data-tab=all]', say: 'Go to all items.' },
    { do: 'pick', at: { role: 'select', name: 'Sort order' }, option: 'Recently updated', say: 'Put the newest change first.' },
    { do: 'pick', at: { role: 'select', name: 'Type' }, option: /^User needs/, say: 'Pick one kind of item.' },
  ],
});
