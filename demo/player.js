// Plays guides on the practice project. A guide is data (see demo/README.md). The dashboard runs in a frame, so nothing here can cover it, and its pages are not changed.
(() => {
const $ = id => document.getElementById(id), stage = $('stage'), panel = $('guide'), mark = $('mark'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, props = {}, ...kids) => { const { attrs, ...own } = props, n = Object.assign(document.createElement(tag), own); for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); n.append(...kids.filter(Boolean)); return n; };
const button = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });
const sleep = ms => new Promise(done => setTimeout(done, ms)), clamp = (low, x, high) => Math.min(Math.max(x, low), high);

/* The parts of the list, in the order of the dashboard's own list of pages. A guide names one of them. */
const PARTS = ['Home', 'Comments', 'What to hand in', 'Evidence and notes', 'User needs', 'Scenarios', 'Stakeholder requirements', 'System requirements', 'Functions', 'Parts', 'Verification plan', 'Tests', 'Validation', 'Check the project', 'How it links', 'Diagrams', 'Trade studies', 'Risks and open questions', 'Documents and files', 'Stage report', 'Jira', 'Review', 'Save and undo', 'Sign in', 'Help'];
const guides = [];
function guide(g) {
  if (!PARTS.includes(g.page)) throw new Error(`Guide ${g.id}: "${g.page}" is not in PARTS of player.js`);
  if (guides.some(x => x.id === g.id)) throw new Error(`Two guides are called ${g.id}`);
  guides.push(g); guides.sort((a, b) => PARTS.indexOf(a.page) - PARTS.indexOf(b.page));
}

/* ---------- the dashboard in its frame ---------- */
const theirs = Object.keys(sessionStorage).filter(k => !['practice', 'project'].includes(k));   // of another page at this address
let frame = null; const win = () => frame.contentWindow, doc = () => frame.contentDocument;
/* fresh: the practice project as it was at first. */
async function load({ page = '', params = {}, as = 'student' } = {}, fresh = true) {
  frame?.remove();   // it writes down what it knows as it goes, so it goes first
  if (fresh) { for (const k of Object.keys(sessionStorage)) if (!theirs.includes(k)) sessionStorage.removeItem(k); }
  const mine = frame = el('iframe', { className: 'loading', title: 'Project dashboard, practice project' });
  const q = new URLSearchParams({ ...(page && { view: page }), ...params }), ready = new Promise(done => { mine.onload = done; });
  mine.src = `overview.html${q.size ? '?' + q : ''}${location.hash === '#dark' ? '#dark' : ''}`; stage.append(mine); await ready;
  if (!mine.contentDocument) { mine.remove(); stage.textContent = 'Open this page from a web server. It cannot run from a file on your computer.'; throw LEFT; }
  const here = panel.contains(document.activeElement);
  /* Who is looking, and which item a number stands for, is only known once the project is there. Then it opens again. */
  const { Practice } = mine.contentWindow, item = fresh && Practice.id(params.item);
  if (fresh && (as !== 'student' || item)) { Practice.as(as); return load({ page, params: { ...params, ...(item && { item }) } }, false); }
  mine.onload = watch;   // the dashboard can load itself again
  watch(); mine.classList.remove('loading');
  for (let i = 0; mine === frame && i < 200 && (doc().getElementById('work')?.hidden ?? true); i++) await sleep(25);
  if (here && mine === frame && !panel.contains(document.activeElement)) panel.querySelector('h1, h2')?.focus();   // the dashboard takes the keyboard when it opens
}

/* ---------- finding a place ---------- */
const ROLES = { button: 'button, summary, [role=button]', link: 'a[href]', textbox: 'input:not([type]), input[type=text], input[type=search], input[type=number], input[type=date], textarea', select: 'select', checkbox: 'input[type=checkbox]', radio: 'input[type=radio]', heading: 'h1, h2, h3, h4', option: '[role=option]', window: 'dialog', region: 'section, article, [role=region]' };
const clean = s => (s ?? '').replace(/\s+/g, ' ').trim();
const labelText = l => { const c = l.cloneNode(true); c.querySelectorAll('input, select, textarea').forEach(x => x.remove()); return c.textContent; };
/* What a screen reader calls it. */
const nameOf = n => clean(n.getAttribute('aria-label') || (n.getAttribute('aria-labelledby') ?? '').split(' ').map(id => doc().getElementById(id)?.textContent).join(' ')) || clean([...n.labels ?? []].map(labelText).join(' ')) || (n.matches('dialog, section, article') ? clean(n.querySelector('h1, h2, h3')?.textContent) : clean(n.textContent) || n.title || n.placeholder || '');
const seen = n => n.getClientRects().length > 0 && n.checkVisibility({ visibilityProperty: true });
const fits = (n, name) => name === undefined || (name instanceof RegExp ? name.test(nameOf(n)) : nameOf(n) === name);
const sayAt = at => typeof at === 'string' ? at : `${at.role ?? at.css}${at.name === undefined ? '' : ` "${at.name}"`}${at.in ? ` in ${sayAt(at.in)}` : ''}`;
/* at: a CSS selector, or { role, name, in, nth }. With a window open only what is in it counts, as for a person. -> { n } or { why } */
function locate(at) {
  if (!doc()?.body) return { why: 'The page is still loading.' };
  let root = [...doc().querySelectorAll('dialog[open]')].at(-1) ?? doc();
  if (at.in) { const r = locate(at.in); if (!r.n) return r; root = r.n; }
  const css = typeof at === 'string' ? at : at.css ?? ROLES[at.role]; if (!css) return { why: `There is no role "${at.role}".` };
  const all = [...(root.matches?.(css) ? [root] : []), ...root.querySelectorAll(css)].filter(n => typeof at === 'string' || fits(n, at.name)), here = all.filter(seen);
  if (at.nth !== undefined && here[at.nth]) return { n: here[at.nth] };
  if (here.length === 1) return { n: here[0] };
  if (here.length) return { why: `${here.length} places fit ${sayAt(at)}: ${here.slice(0, 3).map(nameOf).join(' | ')}` };
  const menu = doc().getElementById('menu'); if (all[0]?.closest('#pages') && menu && seen(menu)) return { n: menu, first: true };   // a small screen keeps the list of pages behind a button
  return { why: `${sayAt(at)} is not on the page.` };
}
async function find(step, wait = 5000) {
  for (const end = Date.now() + wait; ; await sleep(40)) { const r = locate(step.at); if (r.n && !(r.n.disabled && step.do !== 'look')) return r; if (Date.now() > end) throw new Error(r.why ?? `${sayAt(step.at)} is there but cannot be pressed yet.`); }
}
const boxOf = n => { const f = frame.getBoundingClientRect(), b = n.getBoundingClientRect(); return { x: f.x + b.x, y: f.y + b.y, width: b.width, height: b.height }; };
/* Something that stays in place, such as the buttons at the foot of a window, can lie over it. */
const under = p => doc().elementFromPoint(p.clientX, p.clientY) ?? doc().body;
const hidden = (n, b) => [b.y + b.height / 2, b.bottom - 2].some(y => { const over = under({ clientX: b.x + b.width / 2, clientY: y }); return !n.contains(over) && !over.contains(n); });
const inView = n => { const b = n.getBoundingClientRect(), top = doc().getElementById('leave')?.offsetHeight ?? 0, foot = n.closest('dialog, #bar') ? 0 : doc().getElementById('bar')?.offsetHeight ?? 0; if (b.top < top + 8 || b.bottom > win().innerHeight - foot - 8 || b.left < 0 || b.right > win().innerWidth || n.closest('dialog') && hidden(n, b)) n.scrollIntoView({ block: b.height > win().innerHeight * .6 ? 'start' : 'center', behavior: 'instant' }); };

/* ---------- doing a step ---------- */
const fire = (n, Kind, type, more) => n.dispatchEvent(new (win()[Kind])(type, { bubbles: true, cancelable: true, composed: true, view: win(), ...more }));
const spot = n => { const b = n.getBoundingClientRect(); return { clientX: b.x + b.width / 2, clientY: b.y + b.height / 2, button: 0, pointerId: 1, isPrimary: true, pointerType: 'mouse' }; };
function press(n) {   // the press can draw the page anew, so what comes after it goes to whatever is there then
  const at = spot(n); fire(n, 'PointerEvent', 'pointerdown', { ...at, buttons: 1 });
  if (n.ownerSVGElement) return fire(under(at), 'PointerEvent', 'pointerup', at);
  fire(n, 'MouseEvent', 'mousedown', { ...at, buttons: 1 }); n.focus?.({ preventScroll: true }); fire(n, 'PointerEvent', 'pointerup', at); fire(n, 'MouseEvent', 'mouseup', at); fire(n, 'MouseEvent', 'click', { ...at, detail: 1 });   // n.click() looks like the Enter key
}
const option = (n, name) => [...n.options].find(o => name instanceof RegExp ? name.test(clean(o.text)) : clean(o.text) === name);
/* each: called between two letters. Without it the text is there at once. */
async function perform(step, n, each) {
  if (step.do === 'click') press(n);
  else if (step.do === 'type') {
    n.focus({ preventScroll: true }); if (!n.isConnected) { n = (await find(step)).n; n.focus({ preventScroll: true }); }   // leaving the field before it can draw this one anew
    n.value = '';
    if (each) for (let i = 1; i <= step.text.length; i++) { n.value = step.text.slice(0, i); fire(n, 'InputEvent', 'input'); await each(); } else { n.value = step.text; fire(n, 'InputEvent', 'input'); }
    fire(n, 'Event', 'change');
  } else if (step.do === 'pick') {
    const o = option(n, step.option); if (!o) throw new Error(`"${step.option}" is not in the list: ${[...n.options].map(x => clean(x.text)).join(' | ')}`);
    n.focus({ preventScroll: true }); n.value = o.value; fire(n, 'Event', 'input'); fire(n, 'Event', 'change');
  } else if (step.do === 'drag') {
    const to = locate(step.to); if (!to.n) throw new Error(to.why);
    inView(to.n); to.n.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });   // on a small screen the place can be further down or to the side
    const a = spot(n), b = spot(to.n);
    fire(n, 'PointerEvent', 'pointerdown', { ...a, buttons: 1 });
    for (let i = 1; i <= 8; i++) { const p = { ...a, buttons: 1, clientX: a.clientX + (b.clientX - a.clientX) * i / 8, clientY: a.clientY + (b.clientY - a.clientY) * i / 8 }; fire(under(p), 'PointerEvent', 'pointermove', p); await each?.(); }
    fire(under(b), 'PointerEvent', 'pointerup', b);
  } else if (step.do !== 'look') throw new Error(`"${step.do}" is not something a step can do.`);
}
const picked = (step, n) => step.do === 'pick' && !!option(n, step.option)?.selected;
/* The words beside the ring: what to do there. */
function callOf(step, n, first) {
  if (first) return 'Press "Pages"';
  if (picked(step, n)) return `"${clean(n.selectedOptions[0].text)}" is picked already`;
  const name = step.call ?? (typeof step.at.name === 'string' ? step.at.name : clean(n.getAttribute('aria-label') || n.querySelector('span')?.textContent || n.textContent)).slice(0, 80);
  return { click: /^the /.test(name) ? `Press ${name}` : `Press "${name}"`, type: `Type here:\n${step.text}`, pick: `Pick "${step.option instanceof RegExp ? clean(option(n, step.option)?.text) : step.option}"`, drag: `Drag this to "${step.onto ?? ''}"`, look: step.call ?? 'Look here' }[step.do];
}

/* ---------- pointing ---------- */
const covered = n => { const top = [...doc().querySelectorAll('dialog[open]')].at(-1); return !!top && !top.contains(n); };
let pointed = null, hand = null, turn = 0;   // hand: where the pointer is now
function follow(p) {
  if (pointed !== p) return;
  requestAnimationFrame(() => follow(p));
  if (!p.n.isConnected || !seen(p.n)) p.n = p.step && locate(p.step.at).n || p.n;
  const there = p.n.isConnected && seen(p.n) && !covered(p.n);
  mark.classList.toggle('on', there && !!p.placed); if (!there) return;
  if (p.lost) { p.lost = false; help(); }   // the window over it was closed
  const b = boxOf(p.n), s = stage.getBoundingClientRect(), pad = 6, x = clamp(s.left + 2, b.x - pad, s.right - 20), y = clamp(s.top + 2, b.y - pad, s.bottom - 20), w = Math.min(b.x + b.width + pad, s.right - 2) - x, h = Math.min(b.y + b.height + pad, s.bottom - 2) - y;
  Object.assign($('ring').style, { translate: `${x}px ${y}px`, width: `${Math.max(w, 12)}px`, height: `${Math.max(h, 12)}px` });
  /* The words go where they do not cover the place: under it, above it, beside it. */
  const c = $('call'), cw = c.offsetWidth, ch = c.offsetHeight, gap = 26, left = clamp(s.left + 8, x, s.right - cw - 8), mid = clamp(s.top + 8, y, s.bottom - ch - 8);
  const at = y + h + gap + ch < s.bottom ? [left, y + h + gap] : y - 10 - ch > s.top ? [left, y - 10 - ch] : x - 10 - cw > s.left ? [x - 10 - cw, mid] : x + w + gap + cw < s.right ? [x + w + gap, mid] : null;
  c.hidden = !at; if (at) c.style.translate = `${at[0]}px ${at[1]}px`;
  hand = { x: b.x + Math.min(b.width / 2, 120), y: b.y + b.height / 2 }; $('hand').style.translate = `${hand.x}px ${hand.y}px`; p.placed = true;
}
/* glide: milliseconds, 0 for at once. */
async function point(n, { step, words, glide = 0, shows }) {
  const mine = ++turn; pointed = null; mark.classList.remove('on'); inView(n); await sleep(30); if (mine !== turn) return;
  mark.hidden = false; mark.classList.toggle('shows', shows);
  const b = boxOf(n), to = { x: b.x + Math.min(b.width / 2, 120), y: b.y + b.height / 2 }, from = hand ?? { x: innerWidth / 2, y: innerHeight / 2 };
  if (shows && glide && !calm.matches) {
    const far = Math.hypot(to.x - from.x, to.y - from.y), ms = clamp(300, far * .9, 750) * glide, move = $('hand').animate([{ translate: `${from.x}px ${from.y}px` }, { translate: `${to.x}px ${to.y}px` }], { duration: ms, easing: 'cubic-bezier(.45, .05, .25, 1)' });
    $('hand').style.translate = `${to.x}px ${to.y}px`; await move.finished.catch(() => {}); if (mine !== turn) return;
  }
  $('call').textContent = words; follow(pointed = { n, step });
}
function unpoint() { turn++; pointed = null; mark.hidden = true; mark.classList.remove('on'); }

/* ---------- playing ---------- */
/* run: { guide, mode: 'show' or 'try', n: the step, paused, skip, over }. Only the newest one counts, and one that was left stops at its next look. */
let run = null, speed = 1;
const LEFT = Symbol('left'), check = me => { if (run !== me) throw LEFT; };
async function hold(me, ms) { for (let gone = 0; gone < ms && !me.skip || me.paused && !me.skip; ) { await sleep(40); check(me); if (!me.paused) gone += 40; } }
const readFor = words => clamp(1600, words.split(/\s+/).length * 300, 7000);
/* Does the step that is on, and the press that opens the list of pages before it on a small screen. */
async function advance(me, each) {
  const step = me.guide.steps[me.n]; let r = await find(step);
  if (r.first) { press(r.n); r = await find(step); }
  await perform(step, r.n, each); check(me); me.n++;
}
/* From the start of a guide to its step n, at once. */
async function setUp(g, mode, n = 0, more = {}) {
  const me = run = { guide: g, mode, n: 0, paused: false, ...more }; unpoint(); draw();
  try { await load(g.start); check(me); while (me.n < n) { await advance(me); await sleep(30); check(me); } } catch (e) { return stuck(me, e); }
  draw(); return me;
}
async function play(g, mode = 'show', n = 0, more) {
  const me = await setUp(g, mode, n, more); if (!me) return;
  if (mode === 'show') return show(me); aim(me);
}
async function show(me) {
  try {
    while (me.n < me.guide.steps.length) {
      const step = me.guide.steps[me.n]; draw(); let r = await find(step); check(me);
      for (; ;) {
        await point(r.n, { step: r.first ? null : step, words: callOf(step, r.n, r.first), glide: 1 / speed, shows: true }); check(me);
        await hold(me, r.first ? 900 : readFor(step.say) / speed);
        if (!r.first) break;
        press(r.n); r = await find(step); check(me);
      }
      r = await find(step); check(me);   // somebody may have looked around while it was paused
      const quick = me.skip, kept = document.activeElement;
      mark.classList.add('press'); if (step.do === 'click') { await sleep(150); pointed = null; mark.classList.remove('on'); }   // the press can change the page, so the ring goes first
      await perform(step, r.n, quick || step.do === 'type' && step.text.length > 160 ? null : async () => { await sleep(22 / speed); check(me); while (me.paused && !me.skip) { await sleep(40); check(me); } });
      mark.classList.remove('press'); check(me); if (panel.contains(kept)) kept.focus({ preventScroll: true });   // the keyboard stays on Pause
      me.n++; me.skip = false; if (step.do !== 'look') { pointed = null; mark.classList.remove('on'); await sleep(350 / speed); check(me); }
    }
    finish(me);
  } catch (e) { stuck(me, e); }
}
function finish(me) { me.over = true; unpoint(); draw(); panel.querySelector('h2')?.focus(); }
function stuck(me, e) {
  mark.classList.remove('press'); if (e === LEFT || run !== me) return;
  console.error(`Guide ${me.guide.id}, step ${me.n + 1}:`, e); me.failed = e; me.paused = true; unpoint(); draw();
  help('The page has changed, so this step cannot go on.', [again(me)]);
}
const again = me => button('Take me to this step', () => play(me.guide, me.mode, me.n));

/* ---------- "Let me try" ---------- */
let byKeys = false; addEventListener('keydown', () => { byKeys = true; }, true); addEventListener('pointerdown', () => { byKeys = false; }, true);
async function aim(me) {
  if (me.n >= me.guide.steps.length) return finish(me);
  draw(); const step = me.guide.steps[me.n];
  try {
    const r = await find(step); if (run !== me || step !== me.guide.steps[me.n]) return;
    await point(r.n, { step: r.first ? null : step, words: callOf(step, r.n, r.first), shows: false });
    if (byKeys && step.do !== 'look' && !doc().activeElement?.matches('input, textarea')) r.n.focus({ preventScroll: true });
    me.opening = r.first; if (picked(step, r.n) !== !!me.passes) { me.passes = !me.passes; draw(); }   // nothing to do here but read
  } catch (e) { stuck(me, e); }
}
let typing = 0;
function did(me) { clearTimeout(typing); me.n++; me.passes = false; help(); aim(me); }
const touches = (ev, n) => !!n && ev.composedPath().includes(n);
function tried(me, ev) {
  const step = me.guide.steps[me.n], n = pointed?.n ?? (step && locate(step.at).n); if (!step || !n) return;   // quicker than the ring
  if (me.opening) { if (ev.type === 'click' && touches(ev, n)) { me.opening = false; setTimeout(() => aim(me)); } return; }
  if (step.do === 'type') {
    clearTimeout(typing);
    if (ev.type === 'input' && touches(ev, n) && n.value.trim()) typing = setTimeout(() => run === me && did(me), 1200);
    else if (ev.type === 'pointerdown' && !touches(ev, n) && n.value.trim()) did(me);   // whoever goes on without waiting has finished typing
  } else if (step.do === 'pick') {
    if (ev.type === 'change' && touches(ev, n)) option(n, step.option)?.selected ? did(me) : help(`You picked "${clean(n.selectedOptions[0]?.text)}". ${callOf(step, n)} for this step.`);
  } else if (step.do === 'drag' || step.do === 'click' && n.ownerSVGElement) { const to = locate(step.to ?? step.at).n; if (ev.type === 'pointerup' && to) { const b = to.getBoundingClientRect(); if (ev.clientX >= b.left && ev.clientX <= b.right && ev.clientY >= b.top && ev.clientY <= b.bottom) setTimeout(() => did(me)); } }
  else if (step.do === 'click' && ev.type === 'click') {
    if (touches(ev, n)) return void setTimeout(() => run === me && did(me));
    const other = ev.target.closest?.('button, a, summary, select, input, textarea'); if (other && !(other.labels && n.closest('label')?.contains(other))) setTimeout(() => {
      const what = `That was "${nameOf(other).slice(0, 60) || 'another button'}".`, r = locate(step.at);
      r.n && !covered(r.n) && !r.n.disabled ? help(`${what} ${callOf(step, r.n)}, where the ring is.`) : (pointed && (pointed.lost = true), help(`${what} ${covered(n) ? 'Close its window to go on.' : 'The place for this step is gone.'}`, [again(me)]));
    }, 250);
  }
}
/* What the person does in the dashboard. What the guide does there is not trusted by the browser, so the two never mix. */
function watch() {
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'click', 'input', 'change']) win().addEventListener(type, ev => {
    if (type === 'keydown') byKeys = true; else if (type === 'pointerdown') byKeys = false;
    const me = run; if (!ev.isTrusted || !me || me.over) return;
    if (me.mode === 'try') return tried(me, ev);
    if (!me.paused && (type === 'pointerdown' || type === 'keydown')) { me.paused = true; draw(); help('Paused. Press Play to go on.'); }
  }, true);
}
addEventListener('message', ev => { if (ev.source === frame?.contentWindow && ev.data?.outside) help(/^https?:/.test(ev.data.outside) ? `In your own project this opens ${ev.data.outside}.` : `In your own project this opens ${/Jira/.test(ev.data.outside) ? 'Jira' : 'Innoslate'}.`); });

/* ---------- the panel ---------- */
let open = null, closed = false;   // open: the guide whose first page is shown
function help(words = '', acts = []) { const h = panel.querySelector('.help'); if (!h) return; h.replaceChildren(...words ? [el('p', { textContent: words }), acts.length ? el('div', { className: 'acts' }, ...acts) : null].filter(Boolean) : []); if (words) $('said').textContent = words; h.scrollIntoView?.({ block: 'nearest' }); }
const later = g => guides[guides.indexOf(g) + 1];
const toList = () => { const was = open ?? run?.guide; run = open = null; unpoint(); draw(); (panel.querySelector(`[data-guide="${was?.id}"]`) ?? panel.querySelector('h1'))?.focus(); };
const look = g => { run = null; unpoint(); open = g; draw(); panel.querySelector('h2').focus(); };
function shut(on) { closed = on; draw(); panel.querySelector('button')?.focus(); }
const start = (g, mode) => { play(g, mode); panel.querySelector('h2')?.focus(); };
const both = (g, main = 'show') => [['show', 'Show me'], ['try', 'Let me try']].map(([mode, words]) => button(words, () => start(g, mode), mode === main ? 'main' : ''));
function draw() {
  const me = run, box = (...kids) => el('div', { className: 'scroll' }, ...kids), aid = () => el('div', { className: 'help' }), head = (words, tag = 'h2') => el(tag, { textContent: words, tabIndex: -1 });
  document.body.classList.toggle('closed', closed); document.body.classList.toggle('playing', !!me && !me.over && !closed);
  const had = panel.contains(document.activeElement) ? document.activeElement.dataset.k : null; let kids;
  if (closed) kids = [el('p', { className: 'small', textContent: 'Practice project' }), aid(), button('Show the guides', () => shut(false))];
  else if (me && !me.over) {
    const g = me.guide, all = g.steps.length, on = (k, b) => { b.dataset.k = k; return b; }, paused = me.paused, reads = me.passes || g.steps[me.n]?.do === 'look';
    const steps = el('ol', { className: 'steps' }, ...g.steps.map((s, i) => el('li', { attrs: { 'data-n': i + 1, 'aria-current': i === me.n ? 'step' : null } }, el('span', { textContent: s.say }), i === me.n && me.mode === 'try' && s.do === 'type' ? el('span', { className: 'words', textContent: s.text }) : null)));
    kids = [box(el('div', { className: 'lead' }, head(g.title), el('p', { className: 'small quiet', textContent: 'Practice project' })), steps),
      el('div', { className: 'foot' }, aid(), el('p', { className: 'small quiet', textContent: `Step ${Math.min(me.n + 1, all)} of ${all}` }),
        me.mode === 'show' ? el('div', { className: 'acts' }, on('play', button(paused ? 'Play' : 'Pause', () => { me.failed ? play(g, 'show', me.n) : (me.paused = !me.paused, draw()); }, 'main')), on('back', back(me)), on('next', button('Next step', () => { me.skip = true; })))
          : el('div', { className: 'acts' }, on('do', button(reads ? 'Go on' : 'Do it for me', () => doIt(me), reads ? 'main' : '')), on('back', back(me))),
        el('div', { className: 'acts' }, on('again', button('Start again', () => play(g, me.mode))), on('stop', button('Stop', toList)), me.mode === 'show' ? el('label', { className: 'speed small' }, 'Speed ', on('speed', pace())) : null))];
    $('said').textContent = me.n < all && !paused ? `Step ${me.n + 1} of ${all}. ${g.steps[me.n].say}` : '';
  } else if (me) {
    const next = later(me.guide);
    kids = [box(el('div', { className: 'lead' }, head('Done'), me.guide.ends ? el('p', { textContent: me.guide.ends }) : null),
      el('div', { className: 'acts' }, me.mode === 'show' ? button('Try it yourself', () => start(me.guide, 'try'), 'main') : null, button(me.mode === 'show' ? 'Watch it again' : 'Try again', () => start(me.guide, me.mode)), button('All guides', toList)),
      next ? el('div', {}, el('h3', { textContent: 'Next guide' }), Object.assign(button(next.title, () => look(next)), { className: 'pick' })) : null, aid())];
  } else if (open) {
    kids = [box(el('div', { className: 'lead' }, head(open.title), ...[open.why].flat().map(p => el('p', { textContent: p }))), el('div', { className: 'acts' }, ...both(open)),
      el('p', { className: 'small quiet', textContent: `${open.steps.length} steps. Starting clears what you changed in the practice project.` }), aid(), Object.assign(button('All guides', toList), { className: 'plain' }))];
  } else {
    kids = [box(el('div', { className: 'lead' }, head('Practice project', 'h1'), el('p', { textContent: 'The project dashboard, with a made-up factory project in it.' }), el('div', { className: 'acts' }, button('Start over', async () => { await load(); help('Started over.'); }), button('Hide the guides', () => shut(true)))), aid(),
      el('div', { className: 'lead' }, el('h2', { textContent: 'How do I…' }), ...PARTS.map(p => [p, guides.filter(g => g.page === p)]).filter(([, l]) => l.length).map(([p, l]) => el('section', {}, el('h3', { textContent: p }), el('ul', {}, ...l.map(g => el('li', {}, el('button', { type: 'button', className: 'pick', textContent: g.title, onclick: () => look(g), attrs: { 'data-guide': g.id } }))))))))];
  }
  panel.replaceChildren(...kids); if (had) (panel.querySelector(`[data-k="${had}"]`) ?? panel.querySelector('h2'))?.focus({ preventScroll: true });
  panel.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
}
const back = me => Object.assign(button('Back', () => play(me.guide, me.mode, me.n - 1, { paused: me.mode === 'show' })), { disabled: !me.n });
const pace = () => { const s = el('select', { onchange: () => { speed = Number(s.value); } }, ...[['.6', 'Slow'], ['1', 'Normal'], ['2', 'Fast']].map(([v, t]) => new Option(t, v))); s.value = String(speed).replace(/^0/, ''); return s; };
/* A press here must not take the keyboard out of the page: an open list would close, and a name being typed would end. */
panel.addEventListener('mousedown', ev => { if (run?.mode === 'try' && !run.over && ev.target.closest('button')) ev.preventDefault(); });
async function doIt(me) {
  clearTimeout(typing); const n = me.n;
  try {
    try { await advance(me); } catch (e) { if (e === LEFT || !byKeys) throw e; me = await setUp(me.guide, me.mode, n); if (!me) return; await advance(me); }   // pressed with the keyboard, which had to leave the page
    if (me.n === n + 1) { me.passes = false; help(); aim(me); }
  } catch (e) { stuck(me, e); }
}

/* ---------- for the tests, and for the script that makes the Word document ---------- */
window.Demo = {
  guides, guide, load,
  /* Opens a guide without pointing at anything. bare: only the dashboard is on screen. */
  async open(id, { bare = false } = {}) { document.body.classList.toggle('bare', bare); const g = guides.find(x => x.id === id), me = await setUp(g, 'script'); if (!me) throw new Error(`${id}: ${run.failed.message}`); return g.steps.length; },
  /* Where the step that is on now is, scrolled into view and not pressed. null when the guide is over. first: the button that opens the list of pages on a small screen, for the same step. */
  async place() { const me = run, step = me.guide.steps[me.n]; if (!step) return null; try { const r = await find(step); inView(r.n); await sleep(50); return { n: me.n, do: step.do, say: step.say, call: callOf(step, r.n, r.first), first: !!r.first, ...boxOf(r.n) }; } catch (e) { throw new Error(`Guide ${me.guide.id}, step ${me.n + 1} (${step.say}): ${e.message}`); } },
  /* Does that step. */
  async next() { const me = run, step = me.guide.steps[me.n]; try { await advance(me); await sleep(60); } catch (e) { throw new Error(`Guide ${me.guide.id}, step ${me.n + 1} (${step.say}): ${e.message}`); } },
  begin() { draw(); const g = guides.find(x => x.id === new URLSearchParams(location.search).get('guide')); load(undefined, false).catch(() => {}); if (g) look(g); },
};
})();
