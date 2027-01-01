Demo.guide({
  id: 'system-write', page: 'System requirements', title: 'Turn a stakeholder requirement into system requirements',
  why: 'A system requirement is exact enough to design and test.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=system]', say: 'In Stage 2, open System requirements.' },
    { do: 'click', at: { role: 'button', name: /^Add system requirement for SR\.1\.3/, nth: 0 }, call: '+', say: 'SR.1.3 has none yet. Write one.' },
    { do: 'type', at: '#cp-text', text: 'The system shall store the name and the time with each confirmed alert.', say: 'Write one thing the system shall do.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
    { do: 'type', at: '#cp-text', text: 'The system shall keep each confirmation for at least 12 months.', say: 'Write the next one.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'system-second-document', page: 'System requirements', title: 'Make a second system requirements document',
  why: 'Use this when the project has two systems, such as a sensor and a phone app.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=system]', say: 'In Stage 2, open System requirements.' },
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
  id: 'system-subsystem', page: 'Subsystem requirements', title: 'Split a system requirement over the subsystems',
  why: 'Do this once you know the parts, so each subsystem knows what it has to do.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=subsystem]', say: 'In Stage 3, open Subsystem requirements.' },
    { do: 'click', at: { role: 'button', name: /^Add subsystem requirement for SYS\.1\.2/, nth: 0 }, call: '+', say: 'SYS.1.2 has none yet. Write one.' },
    { do: 'type', at: '#cp-text', text: 'The alert server shall send each alert within 1 second of receiving a stop.', say: 'Name the subsystem and say what it shall do.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it. It goes in SUBSYS.1, the Subsystem Requirements Document.' },
    { do: 'click', at: { role: 'button', name: /^Link SUBSYS\.1\.1 to the subsystem/ }, call: 'No subsystem', say: 'Say which subsystem meets it.' },
    { do: 'type', at: { role: 'textbox', name: /^Met by: find/ }, text: 'C.2', say: 'Find the part.' },
    { do: 'click', at: { role: 'option', name: /^C\.2/ }, say: 'Pick it.' },
    { do: 'click', at: { role: 'button', name: 'Save to draft' }, say: 'Keep it.' },
  ],
});
