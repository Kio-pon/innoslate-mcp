Demo.guide({
  id: 'needs-first', page: 'User needs', title: 'Write a user need',
  why: 'Start here. Every requirement, part and test later links back to a need.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=needs]', say: 'In Stage 1, open User needs.' },
    { do: 'click', at: '#add', say: 'Start a new one.' },
    { do: 'type', at: { role: 'textbox', name: 'What do they need?' }, text: 'The operator can report a false alert.', say: 'Write what the person can do.' },
    { do: 'click', at: { role: 'button', name: 'Change where it comes from' }, call: 'the pencil', say: 'Say who told you.' },
    { do: 'click', at: { role: 'checkbox', name: /^SD\.1\.2/ }, call: 'SD.1.2 Operator', say: 'Tick the note or the person.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Go back to the need.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
  ends: 'The need is in the list below, and the empty box is for the next one.',
});
Demo.guide({
  id: 'needs-several', page: 'User needs', title: 'Add several user needs at once',
  why: 'Use this when you have a list, for example in a spreadsheet.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=needs]', say: 'In Stage 1, open User needs.' },
    { do: 'click', at: { role: 'button', name: 'Add several' }, say: 'Start a list.' },
    { do: 'type', at: { role: 'textbox', name: 'User needs' }, text: 'Supervisors need to see all stopped machines in one place.\nManagers need to know what an hour of downtime costs.', say: 'Write one need on each line, or paste your list.' },
    { do: 'click', at: { role: 'button', name: /^Add 2 user needs/ }, say: 'Add them.' },
  ],
});
Demo.guide({
  id: 'needs-file', page: 'User needs', title: 'Add user needs from a Word or Excel file',
  why: 'Use this when the team writes the needs together in one file first.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=needs]', say: 'In Stage 1, open User needs.' },
    { do: 'click', at: { role: 'button', name: 'Add from a file' }, say: 'Open the menu.' },
    { do: 'look', at: { role: 'button', name: 'Get the Excel template' }, call: 'A file with the right columns', say: 'Download a template and fill it in.' },
    { do: 'click', at: { role: 'button', name: 'Upload a filled-in file' }, say: 'Come back with the file.' },
  ],
});
Demo.guide({
  id: 'needs-source', page: 'User needs', title: 'Link a user need to what somebody said',
  why: 'A need without a source looks invented.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=needs]', say: 'In Stage 1, open User needs.' },
    { do: 'click', at: { role: 'button', name: /^Change what UN\.1\.3/ }, call: 'the link icon', say: 'Nothing shows where UN.1.3 comes from. Link it.' },
    { do: 'click', at: { role: 'checkbox', name: /^SD\.1\.1/ }, call: 'SD.1.1 Supervisor', say: 'Tick every note it comes from.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Keep the link.' },
  ],
});
Demo.guide({
  id: 'needs-change', page: 'User needs', title: 'Change something that is already written',
  why: 'This works the same on every page.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=needs]', say: 'Open the page it is on.' },
    { do: 'click', at: { role: 'button', name: /^Edit UN\.1\.3/ }, call: 'the pencil', say: 'Edit it.' },
    { do: 'type', at: { role: 'textbox', name: 'What do they need?' }, text: 'The supervisor can see who confirmed each alert, and when.', say: 'Write the new text.' },
    { do: 'click', at: { role: 'button', name: 'Save to draft' }, say: 'Keep the change.' },
  ],
});
Demo.guide({
  id: 'needs-second-document', page: 'User needs', title: 'Make a second user needs document',
  why: 'Give each group of people a document of its own. Here the supervisors have UN.1, and the operators get UN.2.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=needs]', say: 'In Stage 1, open User needs.' },
    { do: 'click', at: { role: 'button', name: 'New document' }, say: 'Make a new document.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Operator needs', say: 'Name it after the people it is about.' },
    { do: 'look', at: { role: 'textbox', name: 'Number' }, call: 'The number is already there', say: 'This one is UN.2. Its needs will be UN.2.1, UN.2.2 and so on.' },
    { do: 'click', at: { role: 'button', name: 'Add document' }, say: 'Add the document. A window for its first need opens.' },
    { do: 'pick', at: { role: 'select', name: 'Document' }, option: /^UN\.2 /, say: 'Choose the document the need goes in.' },
    { do: 'type', at: { role: 'textbox', name: 'What do they need?' }, text: 'The operator can notice an alert while wearing ear protection.', say: 'Write what the person can do. How the system does it goes in the requirements.' },
    { do: 'click', at: { role: 'button', name: 'Add user need' }, say: 'Add the need.' },
    { do: 'click', at: '#save', say: 'Both are still a draft on your computer. Open the preview.' },
    { do: 'click', at: { role: 'button', name: 'Save to Innoslate' }, say: 'Check the list, then save it.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Your team can see both now. Close the window.' },
  ],
  ends: 'For the next need, press "Add user need" and choose UN.1 or UN.2.',
});
Demo.guide({
  id: 'needs-move', page: 'User needs', title: 'Move a user need to another document',
  why: 'UN.1.4 is about operators, but it is in the document of the supervisors.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=needs]', say: 'In Stage 1, open User needs.' },
    { do: 'click', at: { role: 'button', name: /^Edit UN\.1\.4/ }, call: 'the pencil', say: 'Edit the need.' },
    { do: 'click', at: { role: 'button', name: 'More' }, say: 'Number and document are under More.' },
    { do: 'pick', at: { role: 'select', name: 'Document' }, option: 'New document: UN.2', say: 'Pick the document. The operators have none yet, so make one.' },
    { do: 'type', at: { role: 'textbox', name: 'What to call it' }, text: 'Operator needs', say: 'Name it after the people it is about.' },
    { do: 'type', at: { role: 'textbox', name: 'Number' }, text: 'UN.2.1', say: 'Give the need the next number of that document.' },
    { do: 'click', at: { role: 'button', name: 'Save to draft' }, say: 'Keep the change.' },
  ],
  ends: 'With two documents, the list "Show" above the pages hides everything of the other one.',
});
