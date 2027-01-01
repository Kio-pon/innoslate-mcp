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
const fieldsOf = of => { const K = KINDS[window.Chain.kindOn(of)]; return ['Name', ...(K.bare ? [] : ['Number']), 'Text', ...(K.lead ?? []).map(l => l[0]), ...(K.fields ?? [])]; };
/* What is wrong with a check somebody made, or ''. */
function wrong(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return 'This is no check.';
  const shapes = Object.keys(SHAPES).filter(s => s in c), odd = Object.keys(c).find(k => !['of', 'label', 'say', 'level', ...shapes].includes(k)), to = t => TO.some(x => x[0] === t);
  if (odd) return `"${odd}" is no part of a check.`;
  if (!ABOUT.some(a => a[0] === c.of)) return 'Pick what it is about.';
  if (c.label !== undefined && !(KINDS[window.Chain.kindOn(c.of)].labels ?? []).includes(c.label)) return 'Pick one of the labels of that kind.';
  if (shapes.length !== 1) return 'Pick what is wrong with an item.';
  const [s] = shapes, v = c[s];
  if (s === 'empty' ? !fieldsOf(c.of).includes(v) : s === 'words' ? !Array.isArray(v) || !v.length || v.length > 20 || v.some(w => typeof w !== 'string' || !w.trim() || w.length > 60) : !to(v)) return { empty: 'Pick a field.', words: 'Write at least one word.', no: 'Pick what it should be linked to.', many: 'Pick what it is linked to.' }[s];
  if (typeof c.say !== 'string' || !c.say.trim() || c.say.length > 120) return 'Write what the page says about it, in 120 characters or less.';
  return [1, 2, 3].includes(c.level) ? '' : 'Pick how serious it is.';
}
const noun = (c, n) => `${c.label ? `${window.Chain.ownLabel(c.label)} ` : ''}${ABOUT.find(a => a[0] === c.of)[n === 1 ? 1 : 2]}`;
/* The items an own check finds, and the check as the page Check the project shows it. */
const look = (c, x) => find({ of: [c.of], label: c.label, ...(c.no && { no: [c.no] }), ...(c.empty && { empty: c.empty }), ...(c.words && { words: c.words }), ...(c.many && { many: c.many }) }, x).filter(e => !x.g.isTop(e) && !x.g.unfilled(e));
const own = (id, c) => ({ id: 'own-' + id, level: c.level, name: n => `${window.OverviewUI.fmtNum(n)} ${noun(c, n)}: ${c.say}`, why: 'A check of this project, next to those of the standard.', button: 'Edit', fix: (app, e) => app.edit(e), look: (g, S) => look(c, window.Gaps.look(g, S)) });
/* Whether the form still asks for what a check looks at. A line that is not asked is not missed either. */
const asked = (id, e, g) => { const { row, asks } = CHECKS[id] ?? {}, f = asks ?? row?.empty; return !f || !window.Settings.now().set.forms?.[g.kind(e)]?.includes(f); };

window.Shapes = { find, own, look, wrong, asked, noun, ABOUT, TO, fieldsOf };
})();
