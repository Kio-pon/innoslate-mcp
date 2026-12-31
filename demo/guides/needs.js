Demo.guide({
  id: 'needs-second-document', page: 'User needs', title: 'Make a second user needs document',
  why: 'Give each group of people a document of its own. Here the supervisors have UN.1, and the operators get UN.2.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=needs]', say: 'Open User needs.' },
    { do: 'click', at: { role: 'button', name: 'New document' }, say: 'Make a new document.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Operator needs', say: 'Name it after the people it is about.' },
    { do: 'look', at: { role: 'textbox', name: 'Number' }, call: 'The number is already there', say: 'This one is UN.2. Its needs will be UN.2.1, UN.2.2 and so on.' },
    { do: 'click', at: { role: 'button', name: 'Add document' }, say: 'Add the document. A window for its first need opens.' },
    { do: 'pick', at: { role: 'select', name: 'Document' }, option: /^UN\.2 /, say: 'Choose the document the need goes in.' },
    { do: 'type', at: { role: 'textbox', name: 'What do they need?' }, text: 'Operators need to notice an alert while they wear ear protection.', say: 'Write who needs what. Leave out how the system will do it, that goes in the requirements.' },
    { do: 'click', at: { role: 'button', name: 'Add user need' }, say: 'Add the need.' },
    { do: 'click', at: '#save', say: 'Both are still a draft on your computer. Open the preview.' },
    { do: 'click', at: { role: 'button', name: 'Save to Innoslate' }, say: 'Check the list, then save it.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Your team can see both now. Close the window.' },
  ],
  ends: 'For the next need, press "Add user need" and choose UN.1 or UN.2.',
});
