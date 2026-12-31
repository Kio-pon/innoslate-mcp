Demo.guide({
  id: 'needs-second-document', page: 'User needs', title: 'Make a second user needs document and put a need in it',
  why: 'Different people need different things. When a second group has needs of its own, give it a document of its own. Here the supervisors have UN.1, and the operators get UN.2.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=needs]', say: 'Open User needs. This page shows the needs of all your documents together.' },
    { do: 'click', at: { role: 'button', name: 'New document' }, say: 'A document is a list of needs that belong together. Make a new one.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Operator needs', say: 'Name it after the people it is about. Then everybody can tell the two documents apart.' },
    { do: 'look', at: { role: 'textbox', name: 'Number' }, call: 'The number is already there', say: 'UN.1 is taken, so this one becomes UN.2. Its needs will be UN.2.1, UN.2.2 and so on.' },
    { do: 'click', at: { role: 'button', name: 'Add document' }, say: 'Add the document. The window for its first need opens straight away.' },
    { do: 'pick', at: { role: 'select', name: 'Document' }, option: 'UN.2 Operator needs', say: 'This line decides which document the need goes in. Look at it every time you write a need.' },
    { do: 'type', at: { role: 'textbox', name: 'What do they need?' }, text: 'Operators need to notice an alert while they wear ear protection.', say: 'Write who needs what, in everyday words. How the system will do it comes later, in the requirements.' },
    { do: 'click', at: { role: 'button', name: 'Add user need' }, say: 'Add the need. It gets the number UN.2.1.' },
    { do: 'click', at: '#save', say: 'The document and the need are only a draft on your computer so far. Open the preview.' },
    { do: 'click', at: { role: 'button', name: 'Save to Innoslate' }, say: 'The preview lists everything that is new. When it is right, save it.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Your team can see both in Innoslate now. Close the window.' },
  ],
  ends: 'The project now has two documents of user needs, UN.1 and UN.2. For the next need, press "Add user need" and choose the document it goes in.',
});
