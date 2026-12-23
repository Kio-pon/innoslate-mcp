// The toolbar icon does the same as the button inside Innoslate.
chrome.action.onClicked.addListener(tab =>
  chrome.tabs.sendMessage(tab.id, 'open').catch(() => chrome.tabs.create({ url: 'https://cloud.innoslate.com/' })));
