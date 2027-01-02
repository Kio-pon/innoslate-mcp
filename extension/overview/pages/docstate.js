// Document check: one line for each document, with three answers. Is it there, does it pass Innoslate's own quality check, and has somebody said that it is right.
// The third answer has no place to be saved yet, so every line says "Not checked yet". Nothing here counts as a pass before somebody or something looked.
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, nameOf, short, textOf, pageHead, icon, iconBtn, refs, byNumber } = window.Kit;

/* The documents of the course: [id, usual name, gate, the items it holds, one, many]. Checks and requirements are told apart by level, so a second document of a kind gets a line of its own. */
const is = (kind, level) => (g, e) => g.kind(e) === kind && (!level || (kind === 'checks' ? g.comesFrom(e).some(r => g.levelOf(r) === level) : g.levelOf(e) === level));
const WANTED = [
  ['people', 'List of Stakeholders', 2, is('notes'), 'entry', 'entries'],
  ['needs', 'User Needs Document', 2, is('needs'), 'user need', 'user needs'],
  ['req1', 'Stakeholder Requirements Document', 2, is('requirements'), 'requirement', 'requirements'],
  ['check1', 'Stakeholder Verification Requirements', 2, is('checks', 1), 'check', 'checks'],
  ['req2', 'System Requirements Document', 3, is('system', 2), 'requirement', 'requirements'],
  ['check2', 'System Verification Requirements', 3, is('checks', 2), 'check', 'checks'],
  ['req3', 'Subsystem Requirements Document', 4, is('system', 3), 'requirement', 'requirements'],
  ['check3', 'Subsystem Verification Requirements', 4, is('checks', 3), 'check', 'checks'],
  ['tests', 'Test Plan', 5, (g, e) => ['tests', 'validation'].includes(g.kind(e)), 'test', 'tests'],
];
const STARTS = { needs: /^UN\b/i, req1: /^SR\b/i, req2: /^SYS\b/i, req3: /^(SUBSYS|SSR)\b/i }, WHEN = { 2: 'due by gate 2', 3: 'due by gate 3', 4: 'due by gate 4', 5: 'due by the final architecture' };

/* What Innoslate's quality check left on a requirement. 78 is the most a computer can give: the last two ticks are for a person. */
const BAR = 77.5;
const scoreOf = (S, e) => { const id = Object.keys(e.attrs).find(id => S.propertyById(id)?.type === 'QUALITY_SCORE' && e.attrs[id] != null); return id == null ? null : Number(e.attrs[id]); };
function qualityOf(S, e) {
  const score = scoreOf(S, e), ticks = [];
  for (const [id, v] of Object.entries(e.attrs)) { const p = S.propertyById(id); if (p?.type === 'QUALITY' && v) ticks.push([v.value, (v.suggestions ?? []).some(s => /human/i.test(s))]); }
  if (score == null && !ticks.length) return 'none';
  return (score != null ? score >= BAR : ticks.every(([ok, person]) => ok || person)) ? 'pass' : 'fail';
}

/* [{ id, name, doc, items, words, gate, quality: null | { pass, fail: [], none } }] */
function lines(app) {
  const { g, S } = app.ctx, docs = g.lists.documents, held = new Map(); for (const e of g.items) { const d = g.docOf(e); if (d && d !== e && g.kind(e) !== 'headings') held.has(d) ? held.get(d).push(e) : held.set(d, [e]); }
  const people = d => /^SD\b/i.test(window.Chain.std(d.number)) || /stakeholders?\s*$/i.test(d.name) && !/require/i.test(d.name), out = [];
  for (const [id, name, gate, mine, one, many] of WANTED) {
    const level = id.startsWith('check') ? Number(id.at(-1)) : 0;
    const fits = docs.filter(d => {
      const items = held.get(d) ?? [];
      if (id === 'people') return people(d);
      if (id === 'tests') return g.isSuite(d);
      if (people(d) || g.isSuite(d)) return false;
      if (items.some(e => mine(g, e))) return items.filter(e => mine(g, e)).length * 3 >= items.filter(e => g.kind(e) !== 'notes').length || level > 0;   // one stray item does not make it a document of this kind
      return !items.length && (level ? /^VR\b/i.test(window.Chain.std(d.number)) && (g.docLevel(d) || 1) === level : STARTS[id].test(window.Chain.std(d.number)));
    });
    for (const doc of fits.length ? fits.sort(byNumber) : [null]) {
      const rows = id === 'people' && doc && g.strict ? window.Stakeholders.read(doc.html)?.rows.length : 0, items = doc ? (held.get(doc) ?? []).filter(e => mine(g, e)) : [], checked = id.startsWith('req') ? g.leaves(items).map(e => [qualityOf(S, e), e]) : null, of = k => checked.filter(c => c[0] === k).map(c => c[1]);
      out.push({ id, name, doc, gate, items, rows, words: count(rows || items.length, one, many), quality: checked && checked.length ? { all: checked.length, pass: of('pass').length, fail: of('fail').sort(byNumber), none: of('none').length } : null });
    }
  }
  return out;
}
const there = x => !x.doc ? ['quiet', `Not there yet, ${WHEN[x.gate]}`] : x.items.length || x.rows || x.id === 'people' && textOf(x.doc) ? ['good', x.items.length || x.rows ? `Yes, with ${x.words}` : 'Yes'] : ['warn', 'There, but still empty'];
function passes(x) {
  if (!x.doc) return ['quiet', 'Nothing to check yet'];
  if (!x.id.startsWith('req')) return ['quiet', x.id.startsWith('check') ? 'Not used for checks' : 'Innoslate only checks requirements'];
  const q = x.quality; if (!q || q.none === q.all) return ['quiet', 'Not checked yet'];
  const left = q.none ? `, ${fmtNum(q.none)} not checked yet` : '';
  return q.fail.length || q.none ? [q.fail.length ? 'warn' : 'quiet', `${fmtNum(q.pass)} of ${fmtNum(q.all)} pass${left}`] : ['good', q.all === 1 ? 'Yes, it passes' : `Yes, all ${fmtNum(q.all)} pass`];
}
const RIGHT = ['quiet', 'Not checked yet'];

window.Views = Object.assign(window.Views ?? {}, { docs(host, app) {
  const { g, project } = app.ctx, all = lines(app), HEAD = ['Document', 'Is it there?', 'Does it pass the quality check?', 'Has somebody said it is right?'];
  const say = ([tone, words]) => el('span', { className: `line status ${tone}` }, tone === 'good' ? icon('done') : tone === 'warn' ? icon('alert') : null, el('span', { textContent: words }));
  const save = window.Office.menu(() => ({ name: 'Document check', project, sections: [{ title: 'Document check', head: HEAD, rows: all.map(x => [x.doc ? title(x.doc) : x.name, there(x)[1], passes(x)[1] + (x.quality?.fail.length ? `. Did not pass: ${x.quality.fail.map(short).join(', ')}` : ''), RIGHT[1]]) }] }));
  const cell = (label, ...kids) => el('td', { attrs: { 'data-label': label } }, ...kids.filter(Boolean));
  const row = x => el('tr', { attrs: { 'data-doc': x.id } },
    el('th', { scope: 'row', dir: 'auto' }, x.doc ? el('button', { type: 'button', className: 'open', textContent: title(x.doc), onclick: () => app.open(x.doc), attrs: { 'aria-label': `Open ${title(x.doc)}` } }) : el('span', { className: 'quiet', textContent: x.name }),
      x.doc && nameOf(x.doc) !== x.name ? el('p', { className: 'small quiet dc-as', textContent: x.name }) : null),   // one document can stand for two of the course's
    cell(HEAD[1], say(there(x))), cell(HEAD[2], say(passes(x)), x.quality ? refs(app, 'Did not pass:', x.quality.fail) : null), cell(HEAD[3], say(RIGHT)),
    el('td', { className: 'gp-act' }, x.doc && !window.Draft.isNew(x.doc.id) ? iconBtn('open', `Open ${title(x.doc)} in Innoslate`, () => app.openIn(x.doc), { tip: 'Open in Innoslate' }) : null));
  const have = all.filter(x => x.doc && there(x)[0] === 'good').length;
  host.append(pageHead('Documents', '', save),
    el('section', { className: 'panel', attrs: { 'aria-labelledby': 'dc-h' } }, el('div', {}, el('h2', { id: 'dc-h', textContent: `${fmtNum(have)} of ${count(all.length, 'document')} written` }),
      el('p', { className: 'quiet ck-why', textContent: "To run Innoslate's quality check, open a document there, press More, then Quality Check. Only a person can say if a document is right, and there's no place to write that down yet." })),
    el('table', { className: 'gp-docs' }, el('thead', {}, el('tr', {}, ...HEAD.map(h => el('th', { scope: 'col', textContent: h })), el('td'))), el('tbody', {}, ...all.map(row)))));
} });
window.Docs = { BAR, scoreOf, lines, there, passes };
})();
