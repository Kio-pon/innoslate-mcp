// What changed: everything that is new, changed or gone since a baseline or a day, on the page and as a file.
(() => {
const { el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { title, short, nameOf, pageHead, row, refs, select, iconBtn } = window.Kit;

/* The list of days to choose from, with a field for any other day. The window of the gate file uses it too. onchange gets the day. */
function choose(app, list, now, onchange) {
  const id = 'since-' + Math.random().toString(36).slice(2, 7), own = !now || now.id.startsWith('day:');
  const date = el('input', { type: 'date', value: own && now ? window.Past.isoDay(now.date) : '', max: window.Past.isoDay(Date.now()), attrs: { 'aria-label': 'Day' }, hidden: !own, onchange: () => { if (date.value && date.validity.valid) onchange(window.Past.onDay(date.value)); } });
  const pick = select([...list.map(p => [p.id, p.name[0].toUpperCase() + p.name.slice(1)]), ['day', 'A day you pick']], own ? 'day' : now.id, { id, onchange: () => { const p = list.find(x => x.id === pick.value); date.hidden = !!p; if (p) onchange(p); else { date.focus(); if (date.value) onchange(window.Past.onDay(date.value)); } } });
  return el('div', { className: 'ch-since' }, el('label', { htmlFor: id, textContent: 'Compare with' }), pick, date);
}
const monthAgo = () => window.Past.onDay(window.Past.isoDay(Date.now() - 30 * 864e5));

/* One difference, with the words that went struck out and the words that came underlined. */
function difference(f) {
  const line = (word, node) => el('p', { className: 'of-text' }, el('span', { className: 'quiet', textContent: word + ' ' }), node), words = (a, b, tag) => window.Office.marked(a, b, tag);
  if (f.unkept) return el('li', {}, el('span', { className: 'ch-what', textContent: f.what }), el('p', { textContent: f.now }));
  return el('li', {}, el('span', { className: 'ch-what', textContent: f.what }), el('div', {}, line('Before:', f.was ? words(f.was, f.now, 'del') : el('span', { textContent: 'nothing' })), line('Now:', f.now ? words(f.now, f.was, 'ins') : el('span', { textContent: 'nothing' }))));
}
function entry(app, x, tone, word) {
  const { e, kind } = x, there = app.ctx.g.byId.has(e.id), name = e.number || nameOf(e);
  const text = tone === 'changed' ? '' : window.Past.sayOf(e, kind);
  return row({ id: e.id, name: [there ? el('button', { type: 'button', className: 'open', textContent: tone === 'changed' ? title(e) : name, dir: 'auto', onclick: () => app.edit(e) }) : el('b', { textContent: name }), el('span', { className: 'small quiet', textContent: window.Past.what(x) }), window.Kit.mark(e)],
    text: text === name ? '' : text, main: x.diffs ? [el('ul', { className: 'ch-diffs of-diff' }, ...x.diffs.map(difference))] : [], side: x.from?.length ? [refs(app, 'Comes from', x.from)] : [] });
}
const GROUPS = [['added', 'New'], ['changed', 'Changed'], ['removed', 'Removed']];

/* What the comparison rests on, so that nobody takes it for more than it is. */
function basis(app, day, closed) {
  const docs = day.copies.map(c => app.model.items.find(e => String(e.id) === String(c.key))).filter(Boolean), by = [...new Set(day.copies.map(c => c.createdBy).filter(Boolean))];
  if (docs.length) return `${window.Kit.andList(docs.map(short))} ${docs.length === 1 ? 'is' : 'are'} compared with the baseline${by.length ? ` made by ${window.Kit.andList(by)}` : ''}. Everything else is compared with the project as it was at that moment, from Innoslate's history.`;
  return `The project as it was then comes from Innoslate's history.${closed ? ' Innoslate did not show this project\'s baselines.' : ''}`;
}
const more = app => el('details', {}, el('summary', { textContent: 'About this comparison' }),
  el('p', { textContent: 'It covers every item of the project, also functions, parts, risks and items that were deleted. Documents are not listed, only what is in them.' }),
  el('p', { textContent: 'For a diagram it can only say that somebody changed it. To see how it looked, open an earlier file or the copy of the project from that gate.' }),
  el('p', {}, el('b', { textContent: 'A baseline ' }), 'is a copy of one document that Innoslate keeps under a name, such as "Gate 2". Only the owner of the project can make one, which is usually the coach: open the document in Innoslate, choose More, then Baseline. Give all documents of one gate the same name, and this page offers that gate as a day to compare with.'),
  plainBtn('Open documents in Innoslate', () => app.screen('documents')));

window.Views.changes = (host, app) => {
  const P = window.Past, days = P.points(app), box = el('section', { className: 'panel', attrs: { 'aria-label': 'Compare with' } }), lists = el('div', { className: 'ch-lists' }), acts = el('div', { className: 'head-acts' });
  const head = pageHead('What changed', 'What is new, changed or gone since the last milestone, or since any day.'); head.append(acts);
  host.append(head, box, lists);
  const waiting = words => el('p', { className: 'quiet', textContent: words, attrs: { role: 'status' } });
  const failed = e => el('div', {}, el('p', { className: 'bad', attrs: { role: 'alert' }, textContent: connector.saying(e, 'The earlier state of the project could not be read.') }), el('button', { type: 'button', textContent: 'Try again', onclick: () => app.refresh() }));
  /* The page is drawn at once when everything is known, and otherwise as soon as Innoslate has answered. */
  const when = (x, say, draw) => { if (x.now) return draw(x.now); say(waiting('Reading the history of the project...')); x.soon.then(v => { if (box.isConnected) draw(v); }, e => { if (box.isConnected) say(failed(e)); }); };
  when(days, n => box.replaceChildren(n), ({ list, closed }) => {
    const day = P.picked(app, list) ?? P.last(list) ?? monthAgo(), say = el('div', { className: 'ch-say' });
    box.replaceChildren(choose(app, list, day, d => { app.state.since = d; app.refresh(); }),
      ...(list.some(p => p.copies.length) ? [] : [el('p', { className: 'small quiet', textContent: 'This project has no baseline yet, so pick the day of your last milestone.' })]), say, more(app));
    when(P.since(app, day), n => say.replaceChildren(n), d => {
      const some = GROUPS.filter(([k]) => d[k].length);
      say.replaceChildren(el('h2', {}, ...(some.length ? some.flatMap(([k, word], i) => [i ? (i === some.length - 1 ? ' and ' : ', ') : null, el('button', { type: 'button', className: 'ref', textContent: `${fmtNum(d[k].length)} ${word.toLowerCase()}`, onclick: () => { app.jumpTo('ch-' + k); document.getElementById('ch-' + k)?.focus({ preventScroll: true }); } })]) : ['Nothing changed']), ` since ${day.name}`),
        el('p', { className: 'small quiet', textContent: `${basis(app, day, closed)}${window.Draft.size() ? ' Your draft changes are in the list too.' : ''}${app.focus ? ' This page always shows the whole project.' : ''}` }));
      lists.replaceChildren(...some.map(([k, word]) => {
        const rows = el('div', { className: 'rows' });
        renderPaged(rows, d[k], el('p'), x => entry(app, x, k, word), { onAnnounce: app.announce });
        return el('section', { className: 'panel', attrs: { 'aria-labelledby': 'ch-' + k } }, el('h2', { id: 'ch-' + k, tabIndex: -1, textContent: `${word}: ${count(d[k].length, 'item')}` }), rows);
      }));
      if (some.length) acts.replaceChildren(window.Office.menu(format => ({ name: `What changed since ${day.name}`, project: app.ctx.project, intro: `${P.words(d)[0].toUpperCase()}${P.words(d).slice(1)}.`, sections: P.sections(d, window.Office.forReader(format)) })));
    });
  });
};
/* The same comparison as one line in the window of a gate file. The day can be changed there. ready(on): it can be ticked now, and whether it should be. */
function line(app, gate, ready) {
  const P = window.Past, say = el('span', { className: 'small quiet', textContent: 'Reading the history of the project...' }), place = el('div', { className: 'ch-line' });
  const l = { id: 'changes', able: false, on: false, box: el('input', { type: 'checkbox', disabled: true, onchange: () => { l.on = l.box.checked; ready(); } }), sections: () => l.made };
  const tell = (words, tone = 'quiet') => { say.className = 'small ' + tone; say.textContent = words; };
  function use(day, first) {
    app.state.since = day; tell('Reading the history of the project...');
    const x = P.since(app, day), draw = d => {
      l.able = P.total(d) > 0; l.box.disabled = !l.able; if (!l.able) l.on = l.box.checked = false; else if (!first) l.on = l.box.checked = true;
      tell(l.able ? `${P.words(d)[0].toUpperCase()}${P.words(d).slice(1)}.` : 'Nothing changed since then.');
      l.made = [{ part: `What changed since ${day.name}`, text: `${P.words(d)[0].toUpperCase()}${P.words(d).slice(1)}.` }, ...P.sections(d)]; ready(first ? l.able : null);
    };
    x.now ? draw(x.now) : x.soon.then(v => { if (app.state.since === day) draw(v); }, e => tell(connector.saying(e, 'The earlier state of the project could not be read.'), 'bad'));
  }
  const start = ({ list }) => { const day = P.picked(app, list) ?? P.last(list, gate); place.replaceChildren(choose(app, list, day, d => use(d))); day ? use(day, true) : tell(list.length ? 'Pick what to compare with.' : 'No earlier milestone found. Pick its day to add this part.'); };
  const days = P.points(app); days.now ? queueMicrotask(() => start(days.now)) : days.soon.then(start);
  l.node = el('li', { attrs: { 'data-line': 'changes' } }, el('label', {}, l.box, el('span', {}, 'What changed since the last milestone', say)), place);
  return l;
}
window.Changes = { choose, line };
})();
