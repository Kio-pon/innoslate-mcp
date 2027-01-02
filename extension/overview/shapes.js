// The few shapes a check can have. Most of them are a row: which items, and what each one must not lack or have. standard.json holds the rows of the standard, and a project can add its own (settings.js).
// What needs more than a row, like the wording of a requirement, stays code in the page that looks for it.
(() => {
const { KINDS, CHECKS } = window.Chain;
/* The three levels of requirements. Anything else a row names is a kind. */
const LEVEL = { requirements: 1, system: 2, subsystem: 3, level1: 1, level2: 2, level3: 3 }, LEVELED = ['requirements', 'system'], is = (x, k) => x.g.lists[k] !== undefined;
const said = (x, e, field) => { const own = { Text: () => window.Kit.textOf(e), Name: () => e.name, Number: () => e.number }[field]; return own ? own() : (KINDS[x.g.kind(e)].lead ?? []).some(l => l[0] === field) ? window.Kit.opening(x.g.kind(e), window.Kit.textOf(e)).said[field] : connector.plain(String(x.g.attr(e, field) ?? '')); };
/* What an item is linked to, by a kind, a level or the name of the link. level1 to level3 are exact; "system" is the kind, so a subsystem requirement counts too. */
const linked = (x, e, to) => x.ends(e).filter(([r, t]) => is(x, to) ? x.g.kind(t) === to : LEVEL[to] ? LEVELED.includes(x.g.kind(t)) && x.g.levelOf(t) === LEVEL[to] : r === (x.rel[to] ??= window.Kit.relId(x.S, to)));
const SHAPES = {
  no: (x, e, to, direct) => to.every(t => is(x, t) ? !(direct ? x.direct : x.has)(e, t) : !linked(x, e, t).length),   // linked to none of these
  empty: (x, e, field) => !(said(x, e, field) ?? '').trim(),                            // says nothing there
  words: (x, e, words) => new RegExp(`(?<![\\p{L}\\p{N}])(${words.map(w => w.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join('|')})(?![\\p{L}\\p{N}])`, 'iu').test(`${e.name} ${window.Kit.textOf(e)}`),   // says one of these
  many: (x, e, to) => new Set(linked(x, e, to).map(([, t]) => t.id)).size > 1,   // linked to more than one
};
/* row: { of: kinds or levels, label, leaf: not one that only holds others, strict: only in a project on the standard, and one or more shapes, which all have to be true }.
   direct: in an older project a link of what an item is inside counts for it too, except here. by: the link of that name is missing. Older projects used other links, and older(x, e) says whether one of those is there. */
function find(row, x, older) {
  if (row.strict && !x.g.strict) return [];
  let list = row.of.flatMap(k => LEVEL[k] ? x.level(LEVEL[k]) : x.kinds(k)); if (row.leaf) list = x.leaf(list);
  return list.filter(e => (!row.label || x.labelled(e, row.label)) && (!row.by || !x.named(e, row.by, () => older(x, e))) && Object.keys(SHAPES).every(s => !(s in row) || SHAPES[s](x, e, row[s], row.direct)));
}

/* ---------- a project's own checks ---------- */
/* What they can be about, and what those can be linked to: [id, one, many]. */
const ABOUT = ['needs', 'requirements', 'system', 'subsystem', 'checks', 'tests', 'validation', 'scenarios', 'functions', 'parts', 'connections', 'flows', 'notes', 'studies', 'decisions', 'risks', 'issues', 'measures'].map(k => { const w = window.Chain.wordsOf(k); return [k, w.one, w.many]; });
const TO = [...ABOUT.map(a => [({ requirements: 'level1', system: 'level2', subsystem: 'level3' })[a[0]] ?? a[0], a[1], a[2]]), ['files', KINDS.files.one, KINDS.files.many]];
/* What can be wrong, in words. The first four look at each item. The last two count: fewer or more items than a number, in the whole project or in one document (in: its number or its name). */
const SAID = { no: 'has no link to', empty: 'says nothing under', words: 'says one of these words', many: 'is linked to more than one', fewer: 'fewer than', more: 'more than' }, COUNTS = ['fewer', 'more'], MOST = 9999;
const shapeOf = c => Object.keys(SAID).find(s => s in c), counts = c => COUNTS.includes(shapeOf(c));
const fieldsOf = of => { const K = KINDS[window.Chain.kindOn(of)]; return ['Name', ...(K.bare ? [] : ['Number']), 'Text', ...(K.lead ?? []).map(l => l[0]), ...(K.fields ?? [])]; };
/* The word of a list somebody most likely meant, as a question, or ''. One letter in three may be wrong, left out or too many, or all of them in another order. */
function meant(word, list) {
  const letters = w => [...w.toLowerCase()].sort().join('');
  const far = (a, b) => { let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; } return row.at(-1); };
  const near = typeof word === 'string' && word.length < 60 ? list.map(w => [letters(w) === letters(word) ? 1 : far(word.toLowerCase(), w.toLowerCase()), w]).filter(([n, w]) => n <= w.length / 3).sort((a, b) => a[0] - b[0])[0] : null;
  return near ? ` Did you mean "${near[1]}"?` : '';
}
const labelsOf = of => KINDS[window.Chain.kindOn(of)].labels ?? [];
/* What is wrong with a check somebody made: [field, words, what it can be], or nothing. when: the gate it is due at, as for the searches of the standard. Without one it is asked from the first day. */
function fault(c) {
  const shapes = Object.keys(SAID).filter(s => Object.hasOwn(c, s)), [s] = shapes, v = c[s], fields = ['of', 'label', ...Object.keys(SAID), 'in', 'say', 'level', 'when'], to = TO.map(t => t[0]);
  const odd = Object.keys(c).find(k => !fields.includes(k) || k === 'in' && !COUNTS.includes(s)); if (odd) return ['', `"${odd}" is no part of ${odd === 'in' ? 'a check that does not count' : 'a check'}.${meant(odd, fields.filter(f => !(f in c)))}`];
  if (!ABOUT.some(a => a[0] === c.of)) return ['of', 'Pick what it is about.', ABOUT.map(a => a[0])];
  if (c.label !== undefined && !labelsOf(c.of).includes(c.label)) return ['label', 'Pick one of the labels of that kind.', labelsOf(c.of)];
  if (shapes.length !== 1) return ['', shapes.length ? `Keep only one of ${window.Kit.andList(shapes.map(x => `"${x}"`))}.` : `It needs one of ${window.Kit.andList(Object.keys(SAID).map(x => `"${x}"`))}.`];
  if (COUNTS.includes(s) ? !Number.isInteger(v) || v < (s === 'fewer' ? 1 : 0) || v > MOST : s === 'empty' ? !fieldsOf(c.of).includes(v) : s === 'words' ? !Array.isArray(v) || !v.length || v.length > 20 || v.some(w => typeof w !== 'string' || !w.trim() || w.length > 60) : !to.includes(v)) return [s, { empty: 'Pick a field.', words: 'Write at least one word.', no: 'Pick what it should be linked to.', many: 'Pick what it is linked to.', fewer: `Write a whole number from 1 to ${MOST}.`, more: `Write a whole number from 0 to ${MOST}.` }[s], { empty: fieldsOf(c.of), no: to, many: to }[s]];
  if (c.in !== undefined && (typeof c.in !== 'string' || !c.in.trim() || c.in.length > 200)) return ['in', 'Pick a document.'];
  if (typeof c.say !== 'string' || !c.say.trim() || c.say.length > 120) return ['say', 'Write what the page says about it, in 120 characters or less.'];
  if (c.when !== undefined && !window.Settings.WHEN.some(w => w[0] === c.when)) return ['when', 'Pick when it is due.'];
  return [1, 2, 3].includes(c.level) ? null : ['level', 'Pick how serious it is.'];
}
/* The same in words, or ''. In a file nobody sees a form, so it names the field and what stands in it. */
function wrong(c, inFile) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return 'This is no check.';
  const [at, words, can = []] = fault(c) ?? ['', '']; if (!words || !at || !inFile) return words;
  const is = JSON.stringify(c[at]) ?? '';
  return !Object.hasOwn(c, at) ? `"${at}" is missing. ${words}` : `"${at}" is ${is.length > 80 ? `${is.slice(0, 76)}...` : is}. ${words}${meant(c[at], can)}`;
}
const upper = t => t[0].toUpperCase() + t.slice(1), noun = (c, n) => `${c.label ? `${window.Chain.ownLabel(c.label)} ` : ''}${ABOUT.find(a => a[0] === c.of)[n === 1 ? 1 : 2]}`;
/* A check as a sentence, without what the page says about it. */
function rule(c) {
  const s = shapeOf(c), v = c[s];
  if (counts(c)) return `${upper(SAID[s])} ${window.OverviewUI.fmtNum(v)} ${noun(c, v)}${c.in ? ` in ${window.Chain.own(c.in)}` : ''}`;
  return `${upper(noun(c, 2))}: ${SAID[s]} ${s === 'words' ? v.join(', ') : s === 'empty' ? window.Settings.sayLine('', v).toLowerCase() : TO.find(t => t[0] === v)[1]}`;
}
/* The items an own check finds. */
const look = (c, x) => find({ of: [c.of], label: c.label, ...(c.no && { no: [c.no] }), ...(c.empty && { empty: c.empty }), ...(c.words && { words: c.words }), ...(c.many && { many: c.many }) }, x).filter(e => !x.g.isTop(e) && !x.g.unfilled(e));
/* The document a check counts in. */
function docOf(g, name) { const { std } = window.Chain, same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase(), docs = g.items.filter(e => g.kind(e) === 'documents'); return docs.find(d => same(std(d.number), std(name))) ?? docs.find(d => same(d.name, name)) ?? null; }
/* How many there are, as the page of that kind counts them: { n, hit, doc, gone }. gone: the project has no such document. While only another part of the project is shown, nothing can be said about a document. */
function tally(c, x) {
  const { g } = x, doc = c.in ? docOf(g, c.in) : null, away = doc && !g.shown.includes(doc);
  const n = g.on(c.of).filter(e => !g.isTop(e) && !g.unfilled(e) && (!c.label || x.labelled(e, c.label)) && (!c.in || doc && g.docOf(e) === doc)).length;
  return { n, hit: !away && ('fewer' in c ? n < c.fewer : n > c.more), doc, gone: !!c.in && !doc };
}
/* A count is about no single item. It stands at its document, or else at the whole project, and its button opens the page that lists the kind. */
const WHOLE = { id: 0, number: '', name: 'The whole project', html: '', rels: [] }, PAGE = { issues: 'risks', decisions: 'studies' };
function openList(app, c, doc) { const page = PAGE[c.of] ?? c.of; (app.state[page] ??= { filter: 'all', query: '', doc: 'all' }).doc = doc ? String(doc.id) : 'all'; app.go(page); }
const now = (c, t) => `${window.OverviewUI.fmtNum(t.n)} ${noun(c, t.n)} now.${t.gone ? ` There is no document "${window.Chain.own(c.in)}" in this project.` : ''}`;
function total(c, x) { const t = tally(c, x); return t.hit ? [[t.doc ?? WHOLE, now(c, t), [`Open ${ABOUT.find(a => a[0] === c.of)[2]}`, app => openList(app, c, t.doc)]]] : []; }
/* An own check as the page Check the project shows it. */
const own = (id, c) => ({ id: 'own-' + id, level: c.level, when: c.when ?? 0, name: n => counts(c) ? `${rule(c)}: ${c.say}` : `${window.OverviewUI.fmtNum(n)} ${noun(c, n)}: ${c.say}`, why: 'A check of this project, next to those of the standard.', button: 'Edit', fix: (app, e) => app.edit(e), look: (g, S) => (counts(c) ? total : look)(c, window.Gaps.look(g, S)) });
/* Whether the form still asks for what a check looks at. A line that is not asked is not missed either. */
const asked = (id, e, g) => { const { row, asks } = CHECKS[id] ?? {}, f = asks ?? row?.empty; return !f || !window.Settings.now().set.forms?.[g.kind(e)]?.includes(f); };

window.Shapes = { find, own, look, tally, now, wrong, meant, labelsOf, asked, rule, shapeOf, counts, SAID, WHOLE, ABOUT, TO, fieldsOf };
})();
