// What one project does differently from the standard: its own prefixes, labels, forms and checks. They live in the project itself, as the text of one document, so everybody in it has the same and a copy of the project takes them along.
// The document holds only the differences. A value nobody can use is left out with a line on the page Settings, and the rest still holds.
(() => {
const { KINDS, CHECKS } = window.Chain;
const NAME = 'Silsila settings', INTRO = 'Made by Silsila. Change it on the page Settings.';
const object = v => !!v && typeof v === 'object' && !Array.isArray(v), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* The document is found by its name. It is none of the team's documents, so no page lists, counts or checks it. Of two, the older one holds. */
const is = e => e.name.trim() === NAME, without = items => items.some(is) ? items.filter(e => !is(e)) : items;
const find = items => items.filter(is).sort((a, b) => (typeof a.id === 'string') - (typeof b.id === 'string') || a.id - b.id);

/* ---------- reading ---------- */
/* Prefixes that already say something: those of the standard, and those graph.js reads in older projects. */
const TAKEN = new Set([...Object.keys(STANDARD.prefixes), 'SC', 'UC', 'SSR', 'SUB', 'FR', 'TR', 'SH', 'STK', 'VAL', 'F', 'DOC', 'REP', 'CN', 'IO', 'M', 'TC', 'R', 'C', 'D']);
const LEVELS = [[1, 'Must fix'], [2, 'Should fix'], [3, 'Worth a look']], WHEN = [[0, 'Always'], [2, 'By gate 2'], [3, 'By gate 3'], [4, 'By gate 4'], [5, 'By the final architecture']];
/* Why a prefix or a label can't be used, or ''. among: the others, as this project has them. */
function wrongPrefix(key, v, among) {
  if (typeof v !== 'string' || !/^[A-Z]{1,8}$/.test(v)) return 'Use 1 to 8 capital letters.';
  const other = Object.keys(STANDARD.prefixes).find(k => k !== key && (among[k] ?? k) === v);
  return other ? `${v} is already the prefix of ${STANDARD.prefixes[other].toLowerCase()}.` : v !== key && TAKEN.has(v) ? `${v} already means something else in numbers.` : '';
}
function wrongLabel(key, v, among) {
  if (typeof v !== 'string' || !v.trim() || v.length > 60) return 'Use 1 to 60 characters.';
  return Object.keys(STANDARD.labels).some(k => k !== key && [k, among[k]].includes(v)) ? `"${v}" is already another label.` : '';
}
const RESULT = ['Actual Result', 'Status'];   // what a run of a test writes. Every test has it
const lines = kind => [...(STANDARD.kinds[kind]?.lead ?? []).map(l => l[0]), ...(STANDARD.kinds[kind]?.fields ?? []).filter(f => !RESULT.includes(f))];   // what the form of a kind asks besides its name and its text
function wrongCheck(id, c) {
  const row = STANDARD.checks[id];
  if (!object(c)) return 'has no value that can be used';
  for (const [k, v] of Object.entries(c)) {
    if (k === 'off' ? v !== true : k === 'level' ? row.list !== 'review' || row.level === 1.5 || !LEVELS.some(l => l[0] === v) : k === 'when' ? row.list !== 'links' || !WHEN.some(w => w[0] === v) : true) return `can't have ${k} set to ${JSON.stringify(v)}`;
  }
  return '';
}
const GUIDE = 'guide', PARTS = {
  prefixes: (key, v, all) => !Object.hasOwn(STANDARD.prefixes, key) ? 'The standard has no such prefix.' : wrongPrefix(key, v, all),
  labels: (key, v, all) => !Object.hasOwn(STANDARD.labels, key) ? 'The standard has no such label.' : wrongLabel(key, v, all),
  forms: (key, v) => !Array.isArray(v) || !lines(key).length ? 'There is no such form.' : v.some(l => !lines(key).includes(l)) ? `It does not ask for ${v.filter(l => !lines(key).includes(l)).map(l => JSON.stringify(l)).join(', ')}.` : '',
  checks: (key, v) => !Object.hasOwn(STANDARD.checks, key) ? 'There is no such check.' + window.Shapes.meant(key, Object.keys(STANDARD.checks)) : wrongCheck(key, v) && `It ${wrongCheck(key, v)}.`,
  own: (key, v) => /^\w{1,16}$/.test(key) ? window.Shapes.wrong(v, true) : 'Its short name can only have letters and digits, 16 at most.',
};
/* The settings in a text. An answer of an AI often has words or a code fence around them, and those words can have brackets too. */
function jsonIn(text) {
  const open = /\{\s*["}]/g, ours = [GUIDE, ...Object.keys(PARTS)]; let other = null;
  for (let m; (m = open.exec(text));) {
    let to = m.index, deep = 0, quoted = false, found = null;
    for (; to < text.length; to++) { const c = text[to]; if (quoted) { if (c === '\\') to++; else if (c === '"') quoted = false; } else if (c === '"') quoted = true; else if (c === '{') deep++; else if (c === '}' && !--deep) break; }
    const part = text.slice(m.index, to + 1); try { found = JSON.parse(part); } catch { /* an example in a sentence, or broken settings */ }
    if (found ? ours.some(k => Object.hasOwn(found, k)) : ours.some(k => part.includes(`"${k}"`))) return found;
    other ??= found; open.lastIndex = to + 1;
  }
  return other;
}
/* A value that is what the standard says anyway is no difference. */
const standard = (part, key, v) => part === 'checks' ? Object.entries(v).every(([k, x]) => STANDARD.checks[key][k] === x) : part !== 'own' && v === key;
/* { set, faults, left, unread } of the text of the document or of a file. left: the places of what can't be used. unread: none of it can be read. */
function read(text) {
  if (!text) return { set: {}, faults: [], left: [] };
  const raw = jsonIn(text), set = {}, faults = [], left = [];
  if (!raw) return { set, left, unread: true, faults: ["The settings document can't be read, so the standard holds. Saving here writes it again."] };
  for (const [part, all] of Object.entries(raw)) {
    if (part === GUIDE) continue;
    if (!Object.hasOwn(PARTS, part)) { faults.push(`"${part}" is no part of the settings.${window.Shapes.meant(part, Object.keys(PARTS).filter(p => !(p in raw)))}`); continue; }
    if (!object(all)) { faults.push(`"${part}" has to be written as { "name": ... }.`); continue; }
    for (const [key, v] of Object.entries(all)) { const bad = PARTS[part](key, v, all); if (bad) { left.push(`${part} ${key}`); faults.push(part === 'own' && typeof v?.say === 'string' && v.say.trim() ? `Own check "${v.say.slice(0, 120)}": ${bad}` : `${part}, ${key}: ${bad}`); } else if (!standard(part, key, v)) (set[part] ??= {})[key] = v; }
  }
  return { set, faults, left };
}
const textOf = e => e ? connector.plain(e.html) : '', write = set => connector.toHtml(`${INTRO}\n${JSON.stringify(set)}`);

/* ---------- the settings of the project that is open ---------- */
let state = { doc: null, set: {}, faults: [] }, adopted = '{}';
/* Takes the document out of the items and lets the pages follow what it says. */
function take(items) {
  const [doc = null, ...more] = find(items); state = doc ? { doc, ...read(textOf(doc)) } : { doc, set: {}, faults: [] };
  if (more.length) state.faults.push(`This project has ${more.length + 1} settings documents. The oldest one holds. Delete the others in Innoslate.`);
  const now = JSON.stringify(state.set); if (now !== adopted) { window.Chain.adopt(state.set); adopted = now; }
  return without(items);
}
/* Works something out for another project, under its own settings. job must not wait for anything: the open project is back as soon as it returns. */
function during(items, job) {
  const was = state, names = adopted;
  try { return job(take(items)); } finally { state = was; if (adopted !== names) { window.Chain.adopt(was.set); adopted = names; } }
}
/* Every single value of a set, by its place: "prefixes SR" -> "REQ". */
const flat = set => new Map(Object.entries(set).flatMap(([part, all]) => Object.entries(all).map(([key, v]) => [`${part} ${key}`, v])));
function unflat(map) { const set = {}; for (const [at, v] of map) { const i = at.indexOf(' '); (set[at.slice(0, i)] ??= {})[at.slice(i + 1)] = v; } return set; }
/* What is different between two sets, by its place. */
const changed = (from, to) => { const a = flat(from), b = flat(to); return [...new Set([...a.keys(), ...b.keys()])].filter(k => !same(a.get(k), b.get(k))).map(k => [k, a.get(k), b.get(k)]); };
/* Mine on top of what somebody else saved since: only the values I changed. */
function join(from, mine, theirs) { const out = flat(theirs); for (const [k, , v] of changed(from, mine)) v === undefined ? out.delete(k) : out.set(k, v); return unflat(out); }

/* Before the draft is laid over the project: settings a teammate saved in the meantime stay, value by value. was: the text mine began from. */
function settle(m) {
  const { Draft } = window, d = Draft.data(), [here] = find(m.items), c = here && d.create.find(is), u = here && d.update.find(u => u.id === here.id);
  if (!c && !(u && 'html' in u.set && u.was !== undefined && u.was !== here.html)) return;
  Draft.batch(() => {
    const mine = read(connector.plain((c ?? u.set).html)).set, begun = c ? {} : read(connector.plain(u.was)).set;
    d.create = d.create.filter(x => x !== c); d.update = d.update.filter(x => x !== u);
    const set = join(begun, mine, read(textOf(here)).set);
    if (!same(set, read(textOf(here)).set)) d.update.push({ id: here.id, version: here.version, set: { html: write(set) }, was: here.html });
  }, false);
}
/* The new settings wait in the draft like every other change. Back at what is saved, nothing waits. */
function put(app, set) {
  const { Draft } = window, { base, S } = app.ctx, [saved] = find(base), d = Draft.data();
  Draft.batch(() => {
    const now = saved ? read(textOf(saved)) : { set: {}, faults: [] };
    if (same([...flat(set)].sort(), [...flat(now.set)].sort()) && !now.faults.length) { const x = find(Draft.apply(base))[0]; if (!x) return; if (!saved) return Draft.drop(x.id); const at = Draft.data(); at.update = at.update.filter(u => u.id !== saved.id); return; }
    if (!saved && state.doc) return Draft.edit(state.doc, { html: write(set) });
    if (!saved) return Draft.add({ classId: S.classId('Artifact'), number: '', name: NAME, html: write(set) });
    Draft.edit(saved, { html: write(set) }); Draft.data().update.find(u => u.id === saved.id).was ??= saved.html;
  });
  app.refresh();
}
/* The settings with other values at some places: [[place, value]]. Without a value it is the standard again. */
const withAll = list => { const all = flat(state.set); for (const [at, v] of list) v === undefined ? all.delete(at) : all.set(at, v); return unflat(all); };
const changeAll = (app, list) => put(app, withAll(list)), change = (app, part, key, v) => changeAll(app, [[`${part} ${key}`, v]]);

/* ---------- in words ---------- */
const nameOfCheck = c => { const t = c.name(2), x = c.list === 'links' ? `${c.about ?? c.noun?.[1] ?? window.Chain.wordsOf(c.row.of[0]).many} ${t}` : t.replace(/^2 /, ''); return x[0].toUpperCase() + x.slice(1); };
const sayLine = (kind, l) => window.Kit.FIELD_WORDS[l] ?? l;
function sayCheck(id, c = {}) { const row = STANDARD.checks[id], of = (list, v) => list.find(x => x[0] === v)?.[1].toLowerCase(); return c.off ? 'off' : row.list === 'links' ? Array.isArray(c.when ?? row.when) ? 'by the gate of each item' : of(WHEN, c.when ?? row.when) : of(LEVELS, c.level ?? row.level) ?? 'on'; }
/* A change as somebody reads it before saving. */
function say([at, was, now]) {
  const i = at.indexOf(' '), part = at.slice(0, i), key = at.slice(i + 1), list = (a = [], b = []) => a.filter(l => !b.includes(l)).map(l => `"${sayLine(key, l)}"`).join(', ');
  if (part === 'prefixes') return `Prefix of ${STANDARD.prefixes[key].toLowerCase()}: ${was ?? key} to ${now ?? key}`;
  if (part === 'labels') return `Label "${was ?? key}" to "${now ?? key}"`;
  if (part === 'forms') return `Form of ${KINDS[key].many}: ${[['no longer asks', list(now, was)], ['asks again', list(was, now)]].filter(x => x[1]).map(x => x.join(' ')).join(', ')}`;
  if (part === 'own') return !now ? `Own check "${was.say}" removed` : `Own check "${now.say}" ${was ? 'changed' : 'added'}`;
  return `Check "${nameOfCheck(CHECKS[key])}": ${sayCheck(key, was)} to ${sayCheck(key, now)}`;
}
/* What the draft does to the settings, one line for each value. */
function waiting(app) { const [saved] = find(app.ctx.base); return window.Draft.data().create.some(is) || saved && window.Draft.data().update.some(u => u.id === saved.id) ? changed(read(textOf(saved)).set, state.set).map(say) : []; }

/* ---------- as a file ---------- */
/* What somebody else, or an AI, needs to know to write a check into the file. It stands in the file beside the settings, and reading leaves it out. */
function guide(app) {
  const { Shapes } = window, { kindOn, ownLabel, std } = window.Chain, words = list => Object.fromEntries(list), numbers = list => list.map(x => x.join(' ')).join(', '), documents = app.ctx.g.lists.documents.filter(d => d.number.trim());
  return {
    how: 'These are the settings of one project. Everything outside "guide" counts. Change only what was asked and keep the rest. A new check goes into "own", under a short name of letters and digits. Answer with the whole file as JSON.',
    fields: {
      of: 'What the check is about: a word of "kinds".',
      label: 'Optional. Only items with this label: a word under "label" of that kind, left of the colon. Right of it is its name in this project.',
      no: 'Wrong when an item has no link to: a word of "links".', empty: 'Wrong when an item says nothing under: one of "empty" of that kind.', words: 'Wrong when an item says one of these words: a list.', many: 'Wrong when an item is linked to more than one: a word of "links".',
      fewer: 'Wrong when there are fewer than this number.', more: 'Wrong when there are more than this number.', in: 'Optional, only with "fewer" or "more": count in one document, a word of "documents". Without it the whole project counts.',
      say: 'What the page says about it, in 120 characters or less. It stands after the name of the items and a colon.', level: `How serious, as a number: ${numbers(LEVELS)}.`, when: `Optional. When it is due, as a number: ${numbers(WHEN)}.`,
    },
    rule: 'A check has "of", "say", "level" and exactly one of "no", "empty", "words", "many", "fewer" and "more". When what was asked does not fit this, say so and change nothing.',
    examples: { photo: { of: 'parts', no: 'files', say: 'no photo of it', level: 3 }, oneneed: { of: 'needs', fewer: 1, say: 'write at least one', level: 1, when: 2 } },
    kinds: words(Shapes.ABOUT.map(([id, , many]) => [id, { means: many, ...(Shapes.labelsOf(id).length && { label: words(Shapes.labelsOf(id).map(l => [l, ownLabel(l)])) }), empty: Shapes.fieldsOf(id) }])),
    links: words(Shapes.TO.map(([id, , many]) => [id, many])), documents: words(documents.map(d => [std(d.number).trim(), d.name.trim()])),
    others: {
      prefixes: 'The prefix in the standard, and the one of this project in 1 to 8 capital letters.', labels: 'The label in the standard, and its name in this project.', forms: 'What the form of a kind does not ask: a list.',
      checks: 'A check of the standard, by its short name: { "off": true }, or another "level" or "when", whichever stands beside it here.', names: words(Object.values(CHECKS).map(c => [c.id, `${nameOfCheck(c)}. ${c.list === 'links' ? 'when' : c.level === 1.5 ? 'off' : 'level'}`])),
    },
  };
}
const file = app => JSON.stringify({ [GUIDE]: guide(app), ...state.set }, null, 2);

/* ---------- labels in Innoslate ---------- */
/* The labels that have another name in this Innoslate project than the settings want: [{ id, name, was: its name now }]. was: the names of the settings before. A label the project does not have is not made. */
const renamesIn = (S, was = {}) => Object.entries(STANDARD.labels).flatMap(([key, cls]) => {
  let classId; try { classId = S.classId(cls); } catch { return []; }
  const want = window.Chain.ownLabel(key), names = [...new Set([was[key], key])].filter(n => n && n !== want); if (!names.length || S.label(want, classId) != null) return [];
  const old = names.find(n => S.label(n, classId) != null); return old ? [{ id: S.label(old, classId), name: want, was: old }] : [];
});
/* After a save that changed the settings. -> the labels that kept their old name, because only an owner may rename one. */
async function rename(app, was) {
  const list = renamesIn(app.model.schema, was), may = list.length && await connector.rights().catch(() => null);
  return !list.length ? [] : may?.('write_schema') ? connector.renameLabels(list) : list.map(l => l.name);
}
/* The names of the labels in the settings as they were saved before, when the save that just went out changed them. The page has not read the project again yet. */
const namesBefore = app => { const was = read(textOf(find(app.ctx.base)[0])).set.labels ?? {}; return same(was, state.set.labels ?? {}) ? null : was; };

/* ---------- in another project ---------- */
/* Prefixes and labels are an owner's to change. The settings of one side, with the prefixes and labels of the other. */
function sameNames(set, of) { const out = { ...set }; for (const k of ['prefixes', 'labels']) if (of[k]) out[k] = of[k]; else delete out[k]; return out; }
/* What is set there now and what would change: { doc, schema, set, next, lines }. owner: whether the person is one there. names: the prefixes or labels differ. */
async function there(pid) {
  const { docs: [doc = null], schema } = await connector.documentsIn(pid, NAME), { set } = read(textOf(doc)), owner = (await connector.rights())('write_schema', pid), next = owner ? state.set : sameNames(state.set, set);
  return { doc, schema, set, next, owner, names: !same(sameNames(state.set, set), state.set), lines: changed(set, next).map(say) };
}
/* Gives that project these settings. -> the labels that kept their old name there. */
async function give(pid, { doc, schema, set, next, owner }) {
  await connector.writeDocumentIn(pid, NAME, write(next), doc, schema.classId('Artifact'));
  return owner ? connector.renameLabels(renamesIn(schema, set.labels ?? {}), pid) : [];
}

window.Settings = { during, file, sameNames, NAME, there, give, LEVELS, WHEN, is, without, take, settle, read, write, put, change, changeAll, withAll, changed, say, waiting, rename, renamesIn, namesBefore, lines, sayLine, nameOfCheck, wrongPrefix, wrongLabel, join, now: () => state, find };
})();
