Demo.guide({
  id: 'checks-add', page: 'Verification plan', title: 'Plan how to check a requirement',
  why: 'Do this as soon as the requirement is written.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=checks]', say: 'Open Whole verification plan.' },
    { do: 'click', at: { role: 'button', name: 'Add check', nth: 1 }, say: 'SR.1.3 has no check yet. Add one.' },
    { do: 'type', at: { role: 'textbox', name: 'How will you check it, and what counts as a pass?' }, text: 'Confirm 10 alerts from two accounts. Pass if the history names the right person for all 10.', say: 'Write what you will do, and the result that counts as a pass.' },
    { do: 'pick', at: { role: 'select', name: 'Method' }, option: 'Demonstration', say: 'Pick the method. Test needs a measurement, Demonstration only shows that it works.' },
    { do: 'click', at: { css: 'dialog[open] button.main', name: 'Add check' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'checks-share', page: 'Verification plan', title: 'Use one check for two requirements',
  why: 'One try on the factory floor can prove more than one requirement.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=checks]', say: 'Open Whole verification plan.' },
    { do: 'click', at: { role: 'button', name: /^Link checks to SYS\.1\.3/ }, call: 'the link icon', say: 'Find the second requirement.' },
    { do: 'click', at: { role: 'checkbox', name: /^VR\.1\.1/ }, call: 'VR.1.1 Time an alert', say: 'Tick the check that proves it too.' },
    { do: 'click', at: { role: 'button', name: 'Done' }, say: 'Keep the link.' },
  ],
});
