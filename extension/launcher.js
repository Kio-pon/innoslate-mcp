// Runs inside Innoslate: adds the top-bar button, shows our page over the project, and makes the requests that page asks for.
// Both pieces sit in shadow roots, so Innoslate's styles and ours cannot affect each other.
const inProject = () => /^\/[^/]+\/p\/\d+/.test(location.pathname);
function shadow(html) {
  const host = document.createElement('div');
  host.attachShadow({ mode: 'open' }).innerHTML = html;
  return host;
}

const entry = shadow(`<style>
  :host { display: flex; align-items: center; margin: 0 10px; }
  :host(.loose) { position: fixed; right: 20px; bottom: 20px; margin: 0; z-index: 2147483000; }
  button { padding: 7px 14px; border: 0; border-radius: 4px; background: #fff; color: #0a5a86; white-space: nowrap; cursor: pointer;
    font: 600 14px/1.4 Ubuntu, Calibri, "Noto Sans", sans-serif; }
  button:hover { background: #dcebf3; }
  button:focus-visible { outline: 3px solid #5aa9d6; outline-offset: 2px; }
  :host(.loose) button { padding: 11px 16px; background: #0a5a86; color: #fff; box-shadow: 0 3px 14px #0a2a3a66; }
  :host(.loose) button:hover { background: #084a6e; }
</style><button type="button">Project overview</button>`);
const button = entry.shadowRoot.querySelector('button');
button.onpointerdown = () => { if (!cover && inProject()) prefetchChanges(); };
button.onclick = () => open();

// Innoslate redraws its top bar as you move around, so the button is put back whenever it goes missing.
function place() {
  tellBar();
  if (!inProject() || bar) return entry.remove();   // the bar is the way back while it is there
  const icons = innerWidth >= 1220 && document.getElementById('navbar-switch-projects')?.closest('ul');   // narrower, it would cover the menu
  entry.classList.toggle('loose', !icons);
  if (icons ? icons.firstChild !== entry : entry.parentNode !== document.body) (icons || document.body).prepend(entry);
}
let cover = null, prefetched = null, bar = null;   // bar: { host, note } while Innoslate's own screen shows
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
/* back: the page of the dashboard to open, as its address had it. */
function open(back) {
  if (bar) return grow();
  if (cover || !(back || inProject())) return;
  if (!back) prefetchChanges();
  const dark = back ? back.endsWith('#dark') : isDark(), title = 'Project overview';
  const src = chrome.runtime.getURL('overview.html') + (back ?? `?home=${encodeURIComponent(location.href)}${dark ? '#dark' : ''}`);
  cover = shadow(`<style>
    dialog { position: fixed; inset: 0; z-index: 2147483000; width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; overflow: hidden;
      background: ${dark ? '#161513' : '#f7f5f3'}; opacity: 1; clip-path: inset(0); transition: opacity .2s cubic-bezier(.23, 1, .32, 1), transform .2s cubic-bezier(.23, 1, .32, 1), clip-path .35s cubic-bezier(.2, 0, 0, 1); }
    @starting-style { dialog { opacity: 0; transform: translateY(16px); } }
    /* Rolled up behind the bar. Nothing else about it changes, so the page in it stays loaded and keeps its scroll place. */
    dialog.rolled { clip-path: inset(0 0 100%); visibility: hidden; pointer-events: none; transition: clip-path .25s cubic-bezier(.2, 0, 0, 1), visibility 0s .25s; }
    @media (prefers-reduced-motion: reduce) { dialog { transition: opacity .2s; } @starting-style { dialog { transform: none; } } dialog.rolled { clip-path: none; opacity: 0; transition: opacity .2s, visibility 0s .2s; } }
    iframe { display: block; width: 100%; height: 100%; border: 0; }
  </style><dialog open aria-modal="true" aria-label="${title}"><iframe title="${title}" src="${src}"></iframe></dialog>`);
  document.documentElement.append(cover);
  document.body.inert = true;   // in place of a modal dialog: going into the browser's top layer and out of it sometimes made the page in the frame lose its scroll place
  cover.shadowRoot.querySelector('iframe').focus();
}
function close() { document.body.inert = false; cover?.remove(); cover = null; prefetched = null; dropBar()?.remove(); place(); button.focus(); }

/* ---------- one of Innoslate's own screens, with the dashboard waiting behind a thin bar ---------- */
const ROLL = 600;   // milliseconds until the dashboard covers Innoslate again, and a double click is over
const NOTE = 'overview-bar';   // kept for this tab, so the bar is still there after a reload
const at = url => new URL(url).pathname === location.pathname, projectOf = url => /^\/[^/]+\/p\/\d+/.exec(new URL(url).pathname)?.[0];
/* note: { url: the screen, words: what the bar says there, back: the page of the dashboard, from: where Innoslate was before } */
let wentHome = null;   // Innoslate on its way back to the screen it was on
async function show({ url, words, back }) {
  await wentHome;
  if (bar || !cover || !url.startsWith(location.origin + '/')) return false;
  const note = { url, words, back, from: location.href }, title = document.title, same = at(url);
  try { sessionStorage.setItem(NOTE, JSON.stringify(note)); } catch { /* then a reload loses the bar, and the button in the top bar is the way back */ }
  history.pushState({}, '', url);
  if (!same) {
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }));   // Innoslate follows its address without a reload, seen in 4.15
    for (let i = 0; i < 80 && document.title === title; i++) await new Promise(r => setTimeout(r, 50));
    if (!cover) { dropBar()?.remove(); return false; }   // closed while Innoslate was busy
    if (document.title === title) { location.reload(); return true; }   // it did not follow. Its address is right already, so loading it shows the screen, with the bar from the note
  }
  putBar(note); roll();
  return true;
}
function putBar(note) {
  const dark = note.back.endsWith('#dark'), [ground, ink, rule, control, hover, ring] = dark ? ['#161513', '#efeeed', '#494745', '#272624', '#2c2b29', '#90aefe'] : ['#f7f5f3', '#1f1e1b', '#c6c4c0', '#ffffff', '#ebe9e6', '#3c56ab'];
  /* Innoslate's own top bar is 52 px high and everything else starts under it. Its windows have z-index 1050 and more, so they open over this bar. */
  const host = shadow(`<style>
    div { position: fixed; inset: 0 0 auto; z-index: 1029; box-sizing: border-box; height: 52px; padding: 0 12px; display: flex; align-items: center; gap: 16px; background: ${ground}; color: ${ink}; border-bottom: 1px solid ${rule};
      font: 15px/1.3 Seravek, "Gill Sans Nova", Ubuntu, Calibri, "Noto Sans", sans-serif; }
    div:focus { outline: none; }
    p { flex: 1; min-width: 0; margin: 0; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; }
    button { flex: none; display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px; border: 1px solid ${rule}; border-radius: 6px; background: ${control}; color: inherit; font: inherit; font-weight: 600; cursor: pointer; transition: transform .15s ease-out; }
    button:hover { background: ${hover}; } button:active { transform: scale(.96); } button:focus-visible { outline: 3px solid ${ring}; outline-offset: 2px; }
    svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .stay svg { display: none; }
    @media (max-width: 640px) { div { gap: 10px; padding: 0 8px; font-size: 14px; line-height: 1.2; } button { padding: 0 9px; } .stay span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .stay svg { display: block; } }
    @media (max-width: 360px) { .back svg { display: none; } }
  </style><div role="region" aria-label="Project overview" tabindex="-1">
    <button type="button" class="back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>Back to the dashboard</button>
    <p role="status"></p>
    <button type="button" class="stay"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg><span>Stay in Innoslate</span></button></div>`);
  const $ = s => host.shadowRoot.querySelector(s);
  $('.back').onclick = () => grow(); $('.stay').onclick = close;
  bar = { host, note };
  document.body.before(host);   // first with the Tab key, then Innoslate
  place(); $('div').focus();
}
/* Gives back what is to be taken off the page. */
function dropBar() { const host = bar?.host; bar = null; try { sessionStorage.removeItem(NOTE); } catch { /* nothing was kept */ } return host; }
/* The person can go anywhere in Innoslate while the bar is there, so the bar only says what is still true. */
function tellBar() {
  if (!bar) return;
  const { url, words } = bar.note, p = bar.host.shadowRoot.querySelector('p'), now = at(url) ? words : projectOf(url) === projectOf(location.href) ? 'You are in Innoslate. The dashboard is as you left it.' : 'You are outside this project. The dashboard still shows the project you came from.';
  if (p.textContent !== now) p.textContent = now;
}
function roll() {
  cover.shadowRoot.querySelector('dialog').classList.add('rolled'); document.body.inert = false;
  bar.host.shadowRoot.querySelector('div').focus();
}
/* Back to the dashboard, as it was. After a reload there is none any more, so it opens on the same page. */
function grow(wentBack) {
  if (!bar) return;   // pressed twice
  const { note } = bar, host = dropBar();
  if (!cover) { host.remove(); return open(note.back); }
  const dialog = cover.shadowRoot.querySelector('dialog'), frame = dialog.querySelector('iframe');
  document.body.inert = true; dialog.classList.remove('rolled'); frame.focus();
  frame.style.pointerEvents = 'none';   // the second half of a double click would press "Back to Innoslate", which lies in the same place
  /* Once Innoslate is covered again, it goes back to where it was too, so the browser's Back has nothing left over. */
  wentHome = new Promise(done => setTimeout(() => {
    host.remove(); frame.style.pointerEvents = '';
    if (wentBack || !cover || !at(note.url)) return done();
    addEventListener('popstate', done, { once: true }); setTimeout(done, 1000); history.back();
  }, ROLL));
}
/* The browser's Back, and the arrow in Innoslate's simulators, which does the same. */
addEventListener('popstate', ev => { if (!ev.isTrusted || !bar) return; if (location.href === bar.note.from) grow(true); else tellBar(); });
place(); setInterval(place, 1000);
try { const note = JSON.parse(sessionStorage.getItem(NOTE)); if (note && at(note.url) && note.back.startsWith('?')) putBar(note); } catch { /* no bar */ }

const WAIT = 25000;   // milliseconds for one read. Without a limit, one answer that never comes would leave the page loading for ever.
async function request({ method = 'GET', url, body }) {
  if (!url.startsWith(location.origin + '/api/v4/')) return { status: 0, text: 'Not an Innoslate project URL' };
  try {
    const r = await fetch(url, { method, credentials: 'same-origin', headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) }, body, signal: AbortSignal.timeout(method === 'GET' ? WAIT : 120000) });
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
async function picture(url) {
  if (!url.startsWith(location.origin + '/api/v4/')) return null;
  try {
    const r = await fetch(url, { credentials: 'same-origin' }), blob = r.ok ? await r.blob() : null;
    if (!blob || !/^image\//.test(blob.type) || blob.size > 8e6) return null;
    return await new Promise(done => { const f = new FileReader(); f.onload = () => done(f.result); f.onerror = () => done(null); f.readAsDataURL(blob); });
  } catch { return null; }
}
async function requests(list) {
  const out = new Array(list.length); let next = 0;
  const runOne = async item => {
    if (item.method && item.method !== 'GET') return request(item);
    const early = prefetched && prefetched.url === item.url && Date.now() - prefetched.at < 5000 ? prefetched.promise : null;
    if (early) prefetched = null;
    const r = await (early ?? request(item));
    return r.status ? r : request(item);   // a read that got no answer is asked once more
  };
  await Promise.all(Array.from({ length: Math.min(24, list.length) }, async () => { while (next < list.length) { const i = next++; out[i] = await runOne(list[i]); } }));
  return out;
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message === 'open') open();
  else if (message.show) { show(message.show).then(reply); return true; }
  else if (message === 'where') reply(location.href);
  else if (message.title && cover) {
    const dialog = cover.shadowRoot.querySelector('dialog'), frame = dialog?.querySelector('iframe');
    if (dialog) dialog.setAttribute('aria-label', message.title);
    if (frame) frame.title = message.title;
    reply(true);
  } else if (message.requests) { requests(message.requests).then(reply); return true; }
  else if (message.picture) { picture(message.picture).then(reply); return true; }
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
