// The toolbar icon does the same as the button inside Innoslate.
chrome.action.onClicked.addListener(tab =>
  chrome.tabs.sendMessage(tab.id, 'open').catch(() => chrome.tabs.create({ url: 'https://cloud.innoslate.com/' })));
// For Firefox: a message from our own page to the Innoslate page around it, in the same tab and nowhere else.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message?.pass || sender.id !== chrome.runtime.id || !sender.tab || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  chrome.tabs.sendMessage(sender.tab.id, message.pass, { frameId: 0 }).then(value => reply({ value }), () => reply(null));
  return true;
});
