// Two screens of Innoslate, cut down to what a guide needs: a test, and the diagram of what is inside a part. build.py puts this in front of standin.js.
// Resolves when the person is back on the dashboard, as if the other page had been closed.
const SCREENS = (() => {
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); Object.assign(n, props); n.append(...kids.filter(k => k != null)); return n; };
const field = (words, input) => el('label', {}, el('span', { textContent: words }), input);
const plain = html => new DOMParser().parseFromString(html ?? '', 'text/html').body.textContent.trim();
/* store: what a screen reads and writes, see standin.js */
function test(item, { property, save }) {
  const choices = property(item, 'Status').typeParameters.choices, id = n => property(item, n).id, now = { ...item.attrs };
  const status = el('select', {}, ...choices.map(c => new Option(c, c, false, c === (now[id('Status')] ?? 'Not Run')))), actual = el('textarea', { rows: 4, value: plain(now[id('Actual Result')]) }), said = el('p', { role: 'status' });
  return el('div', { className: 'in-form' }, el('h2', { textContent: `${item.number} ${item.name}` }), el('p', { textContent: `Expected Result: ${plain(now[id('Expected Result')]) || 'empty'}` }), field('Status', status), field('Actual Result', actual),
    el('div', {}, el('button', { type: 'button', className: 'in-save', textContent: 'Save', onclick: () => { save([{ ...item, attrs: { ...now, [id('Status')]: status.value, [id('Actual Result')]: actual.value } }]); said.textContent = 'Saved'; } })), said);
}
function diagram(item, { inside, blank, link, save }) {
  const canvas = el('div', { className: 'in-canvas' }), side = el('div', { className: 'in-side' }), said = el('p', { role: 'status' }), made = [];
  const box = (number, name) => el('div', { className: 'in-box' }, el('span', { textContent: number }), el('b', { textContent: name }));
  const add = () => {
    const e = blank(item, inside(item).length + made.length + 1), b = box(e.number, 'New Asset'), name = el('input', { type: 'text', oninput: () => { e.name = name.value; b.lastChild.textContent = name.value; } });
    made.push(e); canvas.append(b); said.textContent = ''; side.replaceChildren(el('h3', { textContent: 'Attributes' }), el('p', { textContent: `Number: ${e.number}` }), field('Name', name)); name.focus();
  };
  const tools = () => side.replaceChildren(el('h3', { textContent: 'New' }), el('button', { type: 'button', textContent: 'Asset', onclick: add }));
  canvas.append(...inside(item).map(e => box(e.number, e.name))); tools();
  return el('div', { className: 'in-draw' }, side, el('div', {}, el('div', { className: 'in-tools' }, el('button', { type: 'button', className: 'in-save', textContent: 'Save', onclick: () => { if (made.length) save(link(item, made.splice(0))); said.textContent = 'Saved'; tools(); } }), el('span', { textContent: `Inside ${item.number} ${item.name}` }), said), canvas));
}
return {
  /* null: there is no such screen here */
  open(path, words, store) {
    const [, kind, id] = /(database\/entity|diagrams\/physicalio)\/(\d+)$/.exec(path) ?? [], item = store.item(id), isTest = kind === 'database/entity';
    if (!item || (isTest ? !store.property(item, 'Actual Result') : /^OCD/.test(item.number))) return null;
    return new Promise(done => {
      const d = el('dialog', { className: 'inno', onclose: () => { d.remove(); done(true); setTimeout(() => dispatchEvent(new Event('focus')), 60); } });
      d.setAttribute('aria-label', 'Innoslate');
      d.append(el('div', { className: 'in-back' }, el('button', { type: 'button', textContent: 'Back to the dashboard', onclick: () => d.close() }), el('span', { textContent: words ?? '' })),
        el('div', { className: 'in-head' }, el('b', { textContent: 'Innoslate' }), el('span', { textContent: isTest ? 'Database' : 'Diagrams' })), (isTest ? test : diagram)(item, store), el('p', { className: 'in-note', textContent: 'A simple copy for practice. The real screen has more on it.' }));
      document.body.append(d); d.showModal();
    });
  },
};
})();
