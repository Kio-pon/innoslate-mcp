Demo.guide({
  id: 'system-write', page: 'System requirements', title: 'Turn a stakeholder requirement into system requirements',
  why: 'A system requirement is exact enough to design and test.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=system]', say: 'Open System requirements.' },
    { do: 'click', at: { role: 'button', name: /^Add system requirement for SR\.1\.3/, nth: 0 }, call: '+', say: 'SR.1.3 has none yet. Write one.' },
    { do: 'type', at: '#cp-text', text: 'The system shall store the name and the time with each confirmed alert.', say: 'Write one thing the system shall do.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
    { do: 'type', at: '#cp-text', text: 'The system shall keep each confirmation for at least 12 months.', say: 'Write the next one. Most requirements need two or three.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'system-second-document', page: 'System requirements', title: 'Make a second system requirements document',
  why: 'Use this when the project has two systems, such as a sensor and a phone app.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=system]', say: 'Open System requirements.' },
    { do: 'click', at: { role: 'button', name: 'New document' }, say: 'Start a document.' },
    { do: 'type', at: { role: 'textbox', name: 'Name' }, text: 'Phone app requirements', say: 'Name it after the system it is about.' },
    { do: 'click', at: { role: 'button', name: 'Add document' }, say: 'Add it. This is SYS.2.' },
    { do: 'type', at: { role: 'textbox', name: /^What shall the system do/ }, text: 'The app shall play a sound for each new alert.', say: 'Write its first requirement.' },
    { do: 'type', at: { role: 'textbox', name: /^From: find/ }, text: 'SR.1.1', say: 'Find the stakeholder requirement it comes from.' },
    { do: 'click', at: { role: 'option', name: /^SR\.1\.1/ }, say: 'Pick it.' },
    { do: 'click', at: { role: 'button', name: 'Add system requirement' }, say: 'Add it.' },
  ],
  ends: 'When you write the next one, pick SYS.1 or SYS.2 under Document.',
});
Demo.guide({
  id: 'system-subsystem', page: 'System requirements', title: 'Write a requirement for a subsystem',
  why: 'Use this when one part of the system has its own team or its own tests.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=system]', say: 'Open System requirements.' },
    { do: 'click', at: { role: 'button', name: /^Edit SYS\.1\.2/ }, call: 'the pencil', say: 'Open the requirement it comes from.' },
    { do: 'click', at: { role: 'button', name: 'Add requirement under it' }, say: 'Start a new one.' },
    { do: 'type', at: { role: 'textbox', name: /^What shall the system do/ }, text: 'The alert server shall send each alert within 1 second of receiving a stop.', say: 'Name the subsystem and say what it shall do.' },
    { do: 'look', at: { role: 'select', name: 'Document' }, call: 'SUBSYS.1', say: 'Requirements of subsystems get a document of their own.' },
    { do: 'click', at: { role: 'button', name: 'Add system requirement' }, say: 'Add it.' },
  ],
});
