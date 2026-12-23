// Runs inside Innoslate: adds the top-bar buttons, shows our page over the project, and makes the requests that page asks for.
// Both pieces sit in shadow roots, so Innoslate's styles and ours cannot affect each other.
const inProject = () => /^\/[^/]+\/p\/\d+/.test(location.pathname);
function shadow(html) {
  const host = document.createElement('div');
  host.attachShadow({ mode: 'open' }).innerHTML = html;
  return host;
}

const entry = shadow(`<style>
  :host { display: flex; align-items: center; gap: 6px; margin: 0 10px; }
  :host(.loose) { position: fixed; right: 20px; bottom: 20px; margin: 0; z-index: 2147483000; flex-wrap: wrap; justify-content: flex-end; }
  button { padding: 7px 14px; border: 0; border-radius: 4px; background: #fff; color: #0a5a86; white-space: nowrap; cursor: pointer;
    font: 600 14px/1.4 Ubuntu, Calibri, "Noto Sans", sans-serif; }
  button.alt { background: #e9eff1; }
  button:hover { background: #dcebf3; }
  button:focus-visible { outline: 3px solid #5aa9d6; outline-offset: 2px; }
  :host(.loose) button { padding: 11px 16px; background: #0a5a86; color: #fff; box-shadow: 0 3px 14px #0a2a3a66; }
  :host(.loose) button.alt { background: #fff; color: #0a5a86; border: 1px solid #0a5a86; }
  :host(.loose) button.alt:hover { background: #dcebf3; }
</style><button type="button" class="alt" data-page="overview.html">Project overview</button><button type="button" data-page="page.html">Write requirements</button>`);
let lastTrigger = entry.shadowRoot.querySelector('button[data-page="page.html"]');
for (const btn of entry.shadowRoot.querySelectorAll('button')) {
  btn.onpointerdown = () => { if (!cover && inProject()) prefetchChanges(); };
  btn.onclick = () => { lastTrigger = btn; open(btn.dataset.page); };
}

// Innoslate redraws its top bar as you move around, so the buttons are put back whenever they go missing.
function place() {
  if (!inProject()) return entry.remove();
  const icons = innerWidth >= 1220 && document.getElementById('navbar-switch-projects')?.closest('ul');   // narrower, they would cover the menu
  entry.classList.toggle('loose', !icons);
  if (icons ? icons.firstChild !== entry : entry.parentNode !== document.body) (icons || document.body).prepend(entry);
}
place(); setInterval(place, 1000);

let cover = null, prefetched = null;
function isDark() {
  const [r, g, b, a = 1] = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).map(Number);
  return a > 0 && r * .3 + g * .6 + b * .1 < 100;
}
function prefetchChanges() {
  if (prefetched && Date.now() - prefetched.at < 2000) return;
  const m = location.pathname.match(/^\/([^/]+)\/p\/(\d+)/);
  if (!m) return;
  const url = `${location.origin}/api/v4/o/${m[1]}/p/${m[2]}/entities/changes?limit=1&offset=0`;
  prefetched = { url, at: Date.now(), promise: request({ url }) };
}
function pageTitle(page) { return page === 'overview.html' ? 'Project overview' : 'Write requirements'; }
function open(page = 'page.html') {
  if (cover || !inProject()) return;
  prefetchChanges();
  const dark = isDark(), title = pageTitle(page);
  const src = `${chrome.runtime.getURL(page)}?home=${encodeURIComponent(location.href)}${dark ? '#dark' : ''}`;
  cover = shadow(`<style>
    dialog { position: fixed; inset: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; overflow: hidden;
      background: ${dark ? '#161513' : '#f7f5f3'}; opacity: 1; transition: opacity .2s cubic-bezier(.23, 1, .32, 1), transform .2s cubic-bezier(.23, 1, .32, 1); }
    @starting-style { dialog { opacity: 0; transform: translateY(16px); } }
    @media (prefers-reduced-motion: reduce) { dialog { transition: opacity .2s; } @starting-style { dialog { transform: none; } } }
    iframe { display: block; width: 100%; height: 100%; border: 0; }
  </style><dialog aria-label="${title}"><iframe title="${title}" src="${src}"></iframe></dialog>`);
  document.documentElement.append(cover);
  const dialog = cover.shadowRoot.querySelector('dialog');
  dialog.oncancel = e => e.preventDefault();   // Escape must not throw away what is being typed
  dialog.showModal();
  dialog.querySelector('iframe').focus();
}
function close() { cover?.remove(); cover = null; prefetched = null; lastTrigger?.focus(); }

async function request({ method = 'GET', url, body }) {
  if (!url.startsWith(location.origin + '/api/v4/')) return { status: 0, text: 'Not an Innoslate project URL' };
  try {
    const r = await fetch(url, { method, credentials: 'same-origin', headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) }, body });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { status: 0, text: String(e) }; }
}
async function upload({ url, name, type, data }) {
  if (!url.startsWith(location.origin + '/api/v4/')) return { status: 0, text: 'Not an Innoslate project URL' };
  const body = new FormData();
  body.append('upload_file', new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], name, { type }));
  try {
    const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json' }, body });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { status: 0, text: String(e) }; }
}
async function requests(list) {
  const out = new Array(list.length); let next = 0;
  const runOne = item => {
    if ((!item.method || item.method === 'GET') && prefetched && prefetched.url === item.url && Date.now() - prefetched.at < 5000) {
      const p = prefetched.promise; prefetched = null; return p;
    }
    return request(item);
  };
  await Promise.all(Array.from({ length: Math.min(24, list.length) }, async () => { while (next < list.length) { const i = next++; out[i] = await runOne(list[i]); } }));
  return out;
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message === 'open') open('page.html');
  else if (message === 'where') reply(location.href);
  else if (message.title && cover) {
    const dialog = cover.shadowRoot.querySelector('dialog'), frame = dialog?.querySelector('iframe');
    if (dialog) dialog.setAttribute('aria-label', message.title);
    if (frame) frame.title = message.title;
    reply(true);
  } else if (message.requests) { requests(message.requests).then(reply); return true; }
  else if (message.upload) { upload(message.upload).then(reply); return true; }
  else if (message.download) {   // Innoslate only gives a file to its own pages, so the link is pressed here
    const { url, name } = message.download, mine = url.startsWith(location.origin + '/api/v4/');
    if (mine) Object.assign(document.createElement('a'), { href: url, download: name }).click();
    reply(mine);
  }
  else if ('leave' in message) {   // after a save, land on the saved document so the new items are on screen
    reply(true);
    if (message.leave?.startsWith(location.origin + '/')) location.assign(message.leave); else close();
  }
});
