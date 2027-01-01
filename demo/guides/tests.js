Demo.guide({
  id: 'tests-add', page: 'Tests', title: 'Write a test for a check',
  why: 'The check says what counts as a pass. The test says what you do, step by step.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=tests]', say: 'Open Tests, below After Gate 4.' },
    { do: 'click', at: { role: 'button', name: /^Add test for VR\.1\.2/ }, call: '+', say: 'Find the check.' },
    { do: 'type', at: '#cp-name', text: 'Summary after a power cut', say: 'Name what this test tries.' },
    { do: 'type', at: '#cp-text', text: 'Stop two machines, cut the power for a minute, and compare the summary with the log.', say: 'Write the steps, so that a teammate can repeat them.' },
    { do: 'click', at: { role: 'button', name: 'Add', in: '.it.write' }, say: 'Add it.' },
  ],
});
Demo.guide({
  id: 'tests-result', page: 'Tests', title: 'Write down how a test went',
  why: 'Do it right after each run, also when the test failed.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=tests]', say: 'Open Tests, below After Gate 4.' },
    { do: 'click', at: { role: 'button', name: /^Record in Innoslate: TC\.2/ }, call: 'Record in Innoslate', say: 'Find the test you ran. Its result is written in Innoslate.' },
    { do: 'pick', at: { role: 'select', name: 'Status' }, option: 'Failed', say: 'Innoslate opens on the test. Set its status.' },
    { do: 'type', at: { role: 'textbox', name: 'Actual Result' }, text: 'The summary was 9 minutes short.', say: 'Write what you measured.' },
    { do: 'click', at: { role: 'button', name: 'Save' }, say: 'Save in Innoslate.' },
    { do: 'click', at: { role: 'button', name: 'Back to the dashboard' }, say: 'Go back.' },
    { do: 'click', at: { role: 'button', name: 'Add question' }, say: 'The test failed, so add an open question about the cause.' },
  ],
  ends: 'The result is in Innoslate already. The question is a draft until you save it.',
});
Demo.guide({
  id: 'tests-round', page: 'Tests', title: 'Keep the results before testing again',
  why: 'Do this after you fixed something. A round keeps the old results, so you can show both.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=tests]', say: 'Open Tests, below After Gate 4.' },
    { do: 'click', at: { role: 'button', name: 'Make a round' }, say: 'Save your draft first. A round only keeps what is saved.' },
    { do: 'look', at: '.rd-steps', call: 'You do this in Innoslate', say: 'Read the three steps before you go there.' },
    { do: 'click', at: { role: 'button', name: 'Open in Innoslate' }, say: 'Go there.' },
  ],
  ends: 'Back on this page, the round is in the list and you can run the tests again.',
});
Demo.guide({
  id: 'tests-compare', page: 'Tests', title: 'See what changed between two test rounds',
  why: 'Use this to show that a fix worked.',
  start: {},
  steps: [
    { do: 'click', at: '[data-page=tests]', say: 'Open Tests, below After Gate 4.' },
    { do: 'click', at: { role: 'button', name: 'TC.2' }, say: 'A test whose result changed is named here. Open it.' },
    { do: 'look', at: '.rd-tries', call: 'One line for each round', say: 'Compare what was measured in each round.' },
  ],
});
