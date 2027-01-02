// Numbers, names and repeated text: what is wrong with an item, and what to change it to. No DOM access.
window.Naming = (() => {
const { KINDS, std, own: ours } = window.Chain;
const { numCmp } = window.Graph;
const textOf = e => window.Kit.textOf(e);   // kit.js comes later
const add = (m, k, v) => { const l = m.get(k); l ? l.push(v) : m.set(k, [v]); };

/* ---------- numbers ----------
   SR.1.2 is a head (SR), what joins it (.) and its steps (1, 2). Numbers without a step, such as TS-BE, are names a team chose, so they are left alone.
   Everything here is compared with the standard's prefixes. A number that is offered gets the prefix of this project, by ours(). */
function parse(number) {
  const m = /^(.*?\p{L}[\p{L}_]*|)([.\-_ ]?)(\d+(?:\.\d+)*)\.?$/u.exec(std(number.trim()));
  return m && { head: m[1], sep: m[2], steps: m[3].split('.'), base: m[1] + m[2] + m[3].slice(0, m[3].lastIndexOf('.') + 1) };
}
const norm = p => `${p.head.toUpperCase()}|${p.steps.map(Number).join('.')}`;   // SC-01 and SC.1 are one number
const keyOf = number => { const p = parse(number); return p ? norm(p) : number.trim().toUpperCase(); };
const under = (p, q) => p.head.toUpperCase() === q.head.toUpperCase() && p.steps.length > q.steps.length && q.steps.every((s, i) => Number(s) === Number(p.steps[i]));   // p continues q
const MOST = .75;

/* What the baselines hold: id -> { number, name, in }. A number a gate has approved is given once, so it is never offered for another one, and nobody else gets it. */
let held = new Map(), heldNumbers = new Map();
const holding = e => { const h = e && held.get(e.id); return !!h && keyOf(h.number) === keyOf(e.number); };
function hold(map) { held = map; heldNumbers = new Map([...map].map(([id, h]) => [keyOf(h.number), id])); studies = new WeakMap(); }
/* Numbers that are not what a baseline says: changed since, or given to something else. [{ item, was, in }] and [{ item, other, in }] */
function moved(g) {
  const out = { changed: [], again: [] }; if (!held.size) return out;
  for (const e of g.shown) {
    const h = held.get(e.id), own = e.number.trim(), id = own && heldNumbers.get(keyOf(own)), o = id != null && id !== e.id && held.get(id), now = o && g.byId.get(id);
    if (h && keyOf(h.number) !== keyOf(own)) out.changed.push({ item: e, was: h.number, in: h.in });
    if (o && !(now && keyOf(now.number) === keyOf(own)) && !holding(e)) out.again.push({ item: e, other: o, in: o.in });
  }
  return out;
}

/* ---------- names ---------- */
const THING = 'action|asset|artifact|requirement|statement|function|part|step|item|entity|element|component|connection|conduit|link|input/output|i/o|risk|issue|decision|document|diagram|test|test case|scenario|use case|measure|check';
const LEFTOVER = new RegExp(`^((new|untitled|unnamed) (${THING})|(${THING})[ _-]?\\d+|untitled|unnamed|copy of .+|test(ing)?|todo|tbd|asdf\\w*|xxx+|lorem ipsum.*|action|asset|artifact|requirement|statement|item|entity|i/o|input/output|performing asset)[ _(#-]*\\d*\\)?$`, 'i');
/* What phones, cameras and scanners call a file. */
const CAMERA = /^(img|dsc[nf]?|pxl|vid|mvi|dji|gopr|scan|screenshot|screen ?shot|screen ?recording|whatsapp (image|video|audio)|document|untitled|new|image|photo|video|audio|recording)[ _(-]*[\d ._:()-]*( ?(at|from) .*)?( copy)?$/i;
const FILE = /\.(docx?|xlsx?|pptx?|pdf|csv|txt|png|jpe?g|gif|heic|mp[34]|m4a|mov|wav|webm|zip)$/i;
const HANGING = new Set('a an the of to for with by from and or is are was were that than but'.split(' '));   // not on, in or when: "Camera powers on" is whole
const LONG = 80;
/* Verbs that functions are named after. A word that is also a common noun ("Reports", "Alerts") only counts as a verb when "the" or the like follows. */
const VERBS = 'accept acknowledge acquire activate adjust allow analyse analyze apply assign authenticate broadcast calculate calibrate capture classify clean close collect compare compile compute confirm connect convert create deliver detect determine disconnect dispatch distribute enable ensure evaluate execute extract forward generate identify inform ingest initialise initialize initiate inspect install maintain make manage measure move notify observe open perform prevent provide receive recognise recognize reduce reject remove restore retrieve save select send separate show submit supply track transfer transmit transport validate verify wait warn'.split(' ');
const NOUNS = 'alert archive charge check control count cool display download drive feed filter guide heat list load lock log map monitor order power process pump read record release report request review sample scan search signal sort start stop store switch sound test update upload view write'.split(' ');
const TWICE = /^(stop|plan|log|map|scan|run|get|set|cut|transmit|submit)$/;
const ings = v => (TWICE.test(v) ? v + v.at(-1) : v.replace(/e$/, '')) + 'ing', thirds = v => /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ies' : /(s|x|z|ch|sh)$/.test(v) ? v + 'es' : v + 's';
const FORMS = new Map([...VERBS, ...NOUNS].flatMap(v => [[ings(v), v], [thirds(v), v]])), SOFT = new Set(NOUNS.map(thirds));
const upper = s => s && s[0].toUpperCase() + s.slice(1);
/* The plain form of the verb at a place in a name: "detects", "detecting" and "alerts the" give one, "Alerts" on its own is a thing. */
const verbAt = (words, i) => { const w = words[i]?.toLowerCase(); return words.length > i + 1 && (!SOFT.has(w) || /^(the|an?|all|any|each|every)$/i.test(words[i + 1])) ? FORMS.get(w) : undefined; };
const asOrder = words => words.map((w, i) => (!i || /^(and|or|then)$/i.test(words[i - 1])) && verbAt(words, i) || w).join(' ').replace(/^.*\b(?:and|or|then) \p{L}{2,}(?:s|ing) (?:it|them|the|an?|all)\b.*$/iu, '');   // a second verb it does not know: no suggestion
const fromFile = name => name.replace(FILE, '').replace(/[_\s]+/g, ' ').trim();
/* A name made of the first words of the text, when there are enough of them to say something. */
const fromText = text => text.trim().split(/\s+/).length > 1 ? upper(connector.shortName(text.split('\n')[0])) : '';

/* The word or the number that makes a need read like a requirement, or nothing. */
const bindsIn = text => /\b(?:must|shall|should)\b/i.exec(text)?.[0].toLowerCase() ?? /(?<![\p{L}\p{N}_-])\d[\d.,:]*(?![\p{L}\p{N}_]*-\p{L})(?:\s?%)?/u.exec(text)?.[0].replace(/[.,:]+$/, '');
/* What is wrong with a name on its own. most: how the rest of the project names this kind of item. */
function nameFaults(kind, name, text, most) {
  const own = name.trim(), named = !!KINDS[kind].nameExample, words = own.split(/\s+/), out = [], say = (code, level, say, why, fix) => out.push({ code, level, say, why, ...(fix && fix !== own ? { fix: { name: fix } } : {}) });
  /* A need says what a person can do. What binds, and how much, comes with the requirement. */
  if (kind === 'needs') { const binds = bindsIn(text); if (binds) say('binds', 'warn', `Says "${binds}"`, 'Say what the person can do. What the system shall do, and how much, goes in the requirement.'); }
  if (!own) { if (named ? !['connections', 'flows'].includes(kind) : !text.trim()) say('noname', 'warn', 'No name', 'Diagrams and tables show it as a blank.', fromText(text)); return out; }
  if (LEFTOVER.test(own)) { say('leftover', 'warn', `"${own}" is a placeholder name`, 'It tells the reader nothing.', text.trim() !== own ? fromText(text) : ''); return out; }
  if (kind === 'files' || kind === 'documents') {
    if (CAMERA.test(fromFile(own))) say('filename', 'warn', 'Named by a phone, a scanner or a new file', 'Say what it shows, who it was with and the date, for example "Factory visit, maintenance supervisor, 12 Jan".');
    else if (FILE.test(own) && (kind === 'documents' || !/^[A-Z]{3}_.+_\d{4}-\d\d-\d\d\./.test(own))) say('filename', 'warn', 'Still the name of a file', 'A plain name reads better in lists and reports.', upper(fromFile(own)));
    return out;
  }
  if (!named) { if (text.startsWith(own) && /^\p{L}/u.test(text.slice(own.length)) && /\p{L}$/u.test(own)) say('cut', 'warn', 'The name stops in the middle of a word', 'It was cut off when it was copied or saved.', fromText(text)); return out; }
  if (/(\.\.\.|…)$/.test(own) || words.length > 3 && HANGING.has(words.at(-1).toLowerCase())) say('cut', 'warn', 'The name is cut off', 'It stops before the sentence ends.');
  else if (own.length > LONG) say('long', 'warn', `The name is ${own.length} characters long`, 'Diagrams and tables cut long names off. Keep a few words and move the rest into the text.');
  if (['parts', 'connections'].includes(kind) && words.length > 1 && VERBS.includes(words[0].toLowerCase())) { say('noun', 'warn', `Starts with "${words[0]}"`, kind === 'parts' ? 'A part is a thing, so name it as one, such as "Stop detector".' : 'Name what joins the two ends, such as "Machine reading".'); return out; }
  if (kind === 'functions') {
    /* "The system detects a stop": what the system does. A step that says who does it ("The operator opens the gate") is fine as it is. */
    const does = /^the (?:system|product|solution)\s+(shall\s+)?(?!not\b)(.+?)\.?$/i.exec(own), rest = does?.[2].split(/\s+/), base = verbAt(words, 0);
    if (does && (does[1] || verbAt(rest, 0))) { say('verb', 'warn', does[1] ? 'Written like a requirement' : `Starts with "${words.slice(0, 2).join(' ')}"`, 'Name a function after what it does, such as "Detect a machine stop".', rest.length <= 12 ? upper(does[1] ? rest.join(' ') : asOrder(rest)) : ''); return out; }
    if (base) { say('verb', 'warn', `Starts with "${words[0]}"`, `Name a function after what it does: "${upper(base)}".`, upper(asOrder(words))); return out; }
  }
  if (most.capital && !['connections', 'flows'].includes(kind) && /^\p{Ll}{3,}$/u.test(words[0])) say('case', 'warn', 'Starts with a small letter', `Most ${KINDS[kind].many} here start with a capital letter.`, upper(own));
  return out;
}

/* ---------- the same, or nearly the same, words ---------- */
const FILLER = new Set('a an the is are was were be been being its their of'.split(' ')), TURNS = /^(to|from|before|after|than|if|when|then|and|or|over|under|into|onto|between|by|with|without)$/;
const SIGNS = { '<': ' less ', '>': ' more ', '≤': ' atmost ', '≥': ' atleast ', '±': ' plusminus ', '%': ' percent ', '°': ' degree ' };
const same = t => t.toLowerCase().replace(/\s+/g, ' ').trim();
const stem = w => /\d/.test(w) || w.length < 5 ? w : w.replace(/ies$/, 'y').replace(/([^su])s$/, '$1').replace(/ing$/, '').replace(/e$/, '');
const tokens = t => t.replace(/\bA\b(?!\s+\p{Ll})/gu, 'a_').toLowerCase()   // the A of "Plan A" is a name
  .replace(/(^|[\s(])-(?=\d)/g, '$1 minus ').replace(/(\d)[.,](?=\d)/g, '$1_').replace(/[<>≤≥±%°]/g, c => SIGNS[c]).split(/[^\p{L}\p{N}_]+/u).filter(w => w && !FILLER.has(w)).map(stem);
/* Word order only matters when a word says which way round: "sensor to server" and "server to sensor" are two things. */
const wordsKey = list => (list.some(w => TURNS.test(w)) ? list : [...list].sort()).join(' ');
/* One letter added, dropped, changed or swapped in a long word that starts the same. */
function slip(a, b) {
  if (a === b || Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1 || a.slice(0, 2) !== b.slice(0, 2) || /\d/.test(a + b)) return false;
  let i = 0, j = 0; while (a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j);
  return x.length < 2 && y.length < 2 || x.length === 2 && x[0] === y[1] && x[1] === y[0];
}
const BY_TEXT = ['needs', 'requirements', 'system', 'checks'], BY_NAME = ['functions', 'parts', 'tests', 'validation', 'risks', 'issues', 'studies', 'decisions', 'measures', 'files', 'scenarios'];
/* The words an item is compared by, and the pool it is compared in. A requirement can repeat a need or a check, a function only another function. */
function wordsOf(kind, name, text) {
  if (BY_TEXT.includes(kind)) return text.split(/\s+/).length > 3 ? { pool: 'text', what: 'text', words: text } : null;
  return BY_NAME.includes(kind) && name.trim() && !LEFTOVER.test(name.trim()) ? { pool: kind, what: 'name', words: name } : null;
}
const without = (pool, list, i) => `${pool} ${i} ${list.length} ${list.slice(0, i).join(' ')}|${list.slice(i + 1).join(' ')}`;

/* The keys of one text. Every change to the draft makes a new reading of the project, and nearly all texts are the same as before. */
const keysOf = new Map();
function keyed(pool, words) {
  const at = `${pool} ${words}`; let k = keysOf.get(at); if (k) return k;
  const t = tokens(words); k = { t, exact: `${pool} ${same(words)}`, close: t.length > 1 ? `${pool} ${wordsKey(t)}` : '', gaps: t.length > 1 ? t.flatMap((word, i) => word.length > 4 && !/\d/.test(word) ? [[without(pool, t, i), word]] : []) : [] };
  if (keysOf.size > 6000) keysOf.clear();
  keysOf.set(at, k); return k;
}

/* ---------- one reading of the project ---------- */
const NEEDED = ['needs', 'requirements', 'system', 'checks', 'tests', 'validation'];
/* On a project that follows the standard these have numbers too. An action with no parent may stand on a context diagram only, and that one has none. */
const OWED = ['functions', 'scenarios', 'parts', 'risks', 'issues', 'decisions'];
const older = (a, b) => (!!a.draft - !!b.draft) || (a.created ?? Infinity) - (b.created ?? Infinity) || numCmp(String(a.id), String(b.id));
const called = e => { const n = window.Kit.nameOf(e); return !n ? 'an item with no name' : n.length > 48 ? `"${n.slice(0, n.lastIndexOf(' ', 46) > 20 ? n.lastIndexOf(' ', 46) : 46)}..."` : `"${n}"`; };   // short enough for one line
const suite = kind => !!KINDS[kind].doc?.prefix;   // tests are numbered across suites
let studies = new WeakMap();
function study(g) {
  let st = studies.get(g);
  if (st) return st;
  studies.set(g, st = { g, found: new Map(), findings: [], used: new Map(), highest: new Map(), promised: new Set(), pattern: new Map(), nested: {}, most: {}, exact: new Map(), close: new Map(), gaps: new Map(), seen: new Map(), read: new Map() });
  const shown = g.shown.filter(e => g.kind(e) !== 'headings').sort(older);
  for (const e of g.items) {
    const p = parse(e.number); if (!e.number.trim()) continue;
    add(st.used, keyOf(e.number), e);
    if (p) { st.read.set(e.id, p); const k = keyOf(p.base + '0') + (p.head ? '' : ' ' + placeOf(g, e)); st.highest.set(k, Math.max(st.highest.get(k) ?? 0, Number(p.steps.at(-1)))); }
  }

  /* The pattern of the numbers that stand together, when most of them agree on one. */
  const groups = new Map(); for (const e of shown) add(groups, groupOf(st, g.kind(e), homeOf(g, e), parentOf(g, e)), e);
  for (const [key, list] of groups) {
    const numbered = list.filter(e => e.number.trim()), tally = new Map(), doc = homeOf(g, list[0]);
    for (const e of numbered) { const p = st.read.get(e.id); if (p) add(tally, p.base, e); }
    const [base, l] = [...tally].sort((a, b) => b[1].length - a[1].length)[0] ?? ['', []], own = !!doc && base === std(doc.number) + '.', n = l.length;
    const holds = n >= 3 && n >= numbered.length * MOST || own && n >= 2 && n * 2 > numbered.length, last = e => st.read.get(e.id).steps.at(-1);
    st.pattern.set(key, { base: holds ? base : '', tally, own, like: l[0]?.number, pad: Math.max(0, ...l.map(e => last(e)[0] === '0' ? last(e).length : 0)), numbered: numbered.length >= 2 && numbered.length > list.length / 2 });
  }
  for (const kind in g.lists) {
    /* Do numbers inside an item start with the number of that item? Teams differ. */
    let yes = 0, all = 0;
    for (const e of g.lists[kind]) { const q = parentOf(g, e), a = st.read.get(e.id), b = q && st.read.get(q.id); if (a && b?.head && alike(a, b)) { all++; if (under(a, b)) yes++; } }
    st.nested[kind] = yes >= 3 && yes >= all * MOST;
    const l = g.lists[kind].filter(e => e.name.trim()), share = f => l.length >= 5 && l.filter(e => f(e.name.trim())).length >= l.length * MOST;
    st.most[kind] = { capital: share(n => !/^\p{Ll}/u.test(n)) };
  }

  /* the words of every item, oldest first, so that a copy points at the original */
  const spec = new Map(shown.map(e => [e, { id: e.id, kind: g.kind(e), number: e.number, name: e.name, text: textOf(e), doc: homeOf(g, e), parent: parentOf(g, e), up: g.parents(e)[0] }]));
  for (const [e, x] of spec) {
    const w = wordsOf(x.kind, x.name, x.text); if (!w) continue;
    const k = keyed(w.pool, w.words), t = w.tokens = k.t; x.words = w;
    add(st.exact, k.exact, e);
    for (const word of new Set(t)) st.seen.set(word, (st.seen.get(word) ?? 0) + 1);
    if (k.close) add(st.close, k.close, e); for (const [gap, word] of k.gaps) add(st.gaps, gap, [e, word]);
  }

  const put = (e, f) => { if (f.fix?.number && holding(e)) { const { fix, ...rest } = f; f = { ...rest, say: `${f.say}. ${held.get(e.id).in} holds this number, so it stays` }; } add(st.found, e.id, f); st.findings.push({ item: e, ...f }); };
  repeats(st, put);
  const place = new Map(shown.map((e, i) => [e, i]));
  for (const [e, x] of spec) {
    if (!st.found.get(e.id)?.some(f => f.fix?.number)) for (const f of numberFaults(st, x)) put(e, f);
    for (const f of nameFaults(x.kind, x.name, x.text, st.most[x.kind])) put(e, fresh(st, x, f));
    const t = twin(st, x, o => place.get(o) < place.get(e) && !apart(g, x, o) && !g.parents(e).includes(o) && !g.parents(o).includes(e));
    if (t) put(e, t);
  }
  st.promised.clear();
  return st;
}
/* The same step in two breakdowns, or the same part in two concepts, is good work. It is a copy when the number is the same too. */
function apart(g, x, o) {
  const up = g.parents(o)[0];
  return !BY_TEXT.includes(x.kind) && !!x.up && !!up && x.up !== up && !(x.number.trim() && keyOf(x.number) === keyOf(o.number));
}
const alike = (p, q) => p.head.toUpperCase() === q.head.toUpperCase();
/* Steps stand under their scenario, scenarios under the top-level action and tests under their group, so those numbers go together as well. */
const ACTS = ['functions', 'scenarios'], holds = (g, p, e) => g.kind(p) === g.kind(e) || ACTS.includes(g.kind(p)) && ACTS.includes(g.kind(e)) || g.isGroup(p) && suite(g.kind(e));
const homeOf = (g, e) => g.kind(e) === 'documents' ? null : g.docOf(e), parentOf = (g, e) => g.parents(e).find(p => p !== e && holds(g, p, e)) ?? null;
/* The neighbours whose numbers show the pattern. */
const groupOf = (st, kind, doc, parent) => parent ? `in ${parent.id}` : `${doc?.id ?? ''} ${kind}`;
/* Where a number has to be the only one: its document, or the breakdown it is part of, or its stage. */
function placeOf(g, e) {
  const kind = g.kind(e), doc = g.docOf(e);
  if (kind === 'documents') return e.id;
  if (suite(kind)) return kind;
  if (doc) return doc.id;
  let top = e; for (const seen = new Set([e]); ;) { const p = g.parents(top)[0]; if (!p || seen.has(p)) break; seen.add(p); top = p; }
  return top === e ? kind : top.id;
}

/* The same number twice. In one place somebody has to change: the older item keeps it. Two documents that use the same numbers are told once, on the newer document. */
function repeats(st, put) {
  const { g } = st, part = new Set(g.shown), pairs = new Map(), why = 'When two items share a number, nobody can tell which one you mean.';
  for (const all of st.used.values()) {
    const list = all.length > 1 ? all.filter(e => part.has(e) && !(g.docOf(e) && keyOf(g.docOf(e).number) === keyOf(e.number))) : [];
    if (list.length < 2) continue;
    const places = new Map(); for (const e of list) add(places, placeOf(g, e), e);
    for (const l of places.values()) {
      const real = l.filter(e => g.kind(e) !== 'headings').sort((a, b) => holding(b) - holding(a) || older(a, b)), title = l.find(e => g.kind(e) === 'headings'), keep = title ?? real[0], rest = title ? real : real.slice(1);
      if (!rest.length) continue;
      if (!title) put(keep, { code: 'taken', level: 'bad', keeps: true, other: rest[0], say: `${keep.number} is also the number of ${called(rest[0])}`, why });
      for (const e of rest) put(e, { code: 'taken', level: 'bad', other: keep, say: `${e.number} is already the number of ${called(keep)}`, why, fix: { number: free(st, g.kind(e), homeOf(g, e), parentOf(g, e), e) } });
    }
    if (places.size < 2 || !parse(list[0].number)?.head) continue;
    const heads = [...places.values()].map(l => l.filter(e => g.kind(e) !== 'headings').sort(older)[0]).filter(Boolean).map(e => [g.kind(e) === 'documents' ? e : homeOf(g, e), e]).filter(([d, e]) => d || !g.parents(e).length);
    const [first, ...rest] = heads.sort((x, y) => (!x[0] - !y[0]) || older(x[0] ?? x[1], y[0] ?? y[1])); if (!first?.[0]) continue;
    for (const [d, e] of rest) {
      if (!d) { if (!st.found.get(e.id)?.some(f => f.code === 'taken')) put(e, { code: 'taken', level: 'warn', other: first[1], say: `${e.number} is already the number of ${called(first[1])} in ${window.Kit.short(first[0])}`, why, fix: { number: free(st, g.kind(e), null, null, e) } }); }
      else if (d !== first[0]) { const k = `${first[0].id} ${d.id}`, pair = pairs.get(k); pair ? pair.items.push(e) : pairs.set(k, { keep: first[0], doc: d, items: [e] }); }
    }
  }
  /* A document that starts its numbers where another one does gets a number of its own, and everything inside moves along. */
  for (const p of pairs.values()) if (keyOf(p.doc.number) === keyOf(p.keep.number) && !st.found.get(p.doc.id)?.some(f => f.code === 'shared')) {
    const number = free(st, 'documents', null, null, p.doc), n = within(g, p.doc, number).length;
    put(p.doc, { code: 'shared', level: 'warn', other: p.keep, say: `${p.doc.number} is also the number of ${called(p.keep)}`, why: `${p.items.length === 1 ? 'One number is' : `${p.items.length} numbers are`} in both documents. A new number for this one also renumbers the ${n} inside.`, fix: { number } });
  }
}

/* The table of numbers of the standard: the form of each, and how its numbers start. Under a heading a requirement sits deeper. Only a project on the standard is held to it. */
const TABLE = { needs: [/^UN\.1(\.\d+)+$/, 'UN.1.'], requirements: [/^SR\.1(\.\d+)+$/, 'SR.1.'], system: [/^(SYS|SUBSYS)\.1(\.\d+)+$/, 'SYS.1.'], checks: [/^VR\.[123](\.\d+)+$/, 'VR.1.'], scenarios: [/^ACT\.1(\.\d+)+$/, 'ACT.1.'], functions: [/^ACT\.1(\.\d+)*$/, 'ACT.1.1.'], parts: [/^AST\.1(\.\d+)*$/, 'AST.1.'],
  tests: [/^TS\.1(\.\d+)+$/, 'TS.1.1.'], validation: [/^TS\.1(\.\d+)+$/, 'TS.1.2.'], risks: [/^RSK\.\d+$/, 'RSK.'], issues: [/^ISS\.\d+$/, 'ISS.'], decisions: [/^DEC\.\d+$/, 'DEC.'] }, EXTERNAL = [/^EXT\.\d+$/, 'EXT.'];
/* Outside the system: it says so, or a context diagram is all it is on. */
const external = (g, e) => g.isOutside(e) || !g.isSystem(e) && g.parents(e).length > 0 && g.parents(e).every(g.isFrame);
const tableOf = (g, kind, e) => !g.strict || e && g.isFrame(e) ? null : kind === 'parts' && e && external(g, e) ? EXTERNAL : TABLE[kind];
const offTable = (g, kind, number, e) => { const t = tableOf(g, kind, e); return !!t && !t[0].test(std(number.trim())); };
/* How the numbers of the standard start where this item is. */
function startOf(g, kind, doc, e) {
  const level = kind === 'system' && e ? g.levelOf(e) : kind === 'checks' ? g.docLevel(doc ?? { name: '' }) || Math.max(0, ...(e ? g.comesFrom(e) : []).map(g.levelOf)) : 0;
  return kind === 'checks' && level ? `VR.${level}.` : level === 3 ? 'SUBSYS.1.' : tableOf(g, kind, e)[1];
}
/* A heading is a statement in the document of the requirements. */
const headingOf = (g, e) => g.strict && e && g.is(e, 'Requirement') ? e.rels.filter(r => r.relationId === g.REL.parent).map(r => g.byId.get(r.targetId)).find(p => p && !g.is(p, 'Requirement') && !offTable(g, g.kind(e), `${p.number}.1`, e) && keyOf(p.number) !== keyOf(g.docOf(p)?.number ?? '')) : null;

/* The next number nobody uses, in the way the neighbours are numbered. e: the item it is for, which takes what is inside it along.
   A number with letters is free when nobody in the project has it. "1.4" starts again in every document and breakdown, so it only has to be free there. */
function free(st, kind, doc, parent, e, code = '') {
  const { g } = st, own = kind === 'documents' ? null : st.pattern.get(groupOf(st, kind, doc, parent)), up = parent && parse(parent.number), old = e && st.read.get(e.id), usual = parse(g.nextNumber(kind, null) || KINDS[kind].prefix + '.1');
  const kept = !code && own?.tally.get(old?.base)?.length > 1 && old.base, heading = headingOf(g, e), outside = kind === 'parts' && e && tableOf(g, kind, e) === EXTERNAL;
  let base = heading ? std(heading.number.trim()).replace(/\.$/, '') + '.' : outside ? 'EXT.' : kept || code !== 'parent' && own?.base || (up && (st.nested[kind] || !old) ? std(parent.number.trim()).replace(/\.$/, '') + '.' : doc && !suite(kind) && parse(doc.number)?.head ? std(doc.number) + '.' : old && !doc ? old.base : usual?.base ?? '');
  if (code === 'odd' && offTable(g, kind, base + '1', e)) base = startOf(g, kind, doc, e);
  const at = parse(base + '1')?.head ? '' : ' ' + (e ? placeOf(g, e) : doc ? doc.id : parent ? placeOf(g, parent) : kind), pad = heading || outside ? 0 : kept ? /^0/.test(old.steps.at(-1)) ? old.steps.at(-1).length : 0 : own?.pad ?? 0, say = n => base + String(n).padStart(pad, '0');
  const used = s => st.promised.has(keyOf(s) + at) || !at && heldNumbers.has(keyOf(s)) && heldNumbers.get(keyOf(s)) !== e?.id || (st.used.get(keyOf(s)) ?? []).some(o => !(o === e && code === 'odd') && (!at || at === ' ' + placeOf(g, o)));
  const taken = n => { const s = say(n); return used(s) || !!e && within(g, e, s).some(c => used(c.to)); };
  const wanted = code && old && Number(old.steps.at(-1));
  const given = /[.\-_ ]$/.test(base) && !at ? g.count(base.slice(0, -1), base.at(-1)) - 1 : 0;   // the number of a deleted item is not given again
  let n = wanted && !taken(wanted) ? wanted : Math.max(st.highest.get(keyOf(base + '0') + at) ?? 0, given) + 1;
  while (taken(n)) n++;
  st.promised.add(keyOf(say(n)) + at); if (e) for (const c of within(g, e, say(n))) st.promised.add(keyOf(c.to) + at);
  return ours(say(n));
}

/* What is wrong with a number, given where the item is. */
function numberFaults(st, x) {
  const { kind, doc, parent } = x, own = x.number.trim(), p = parse(own), group = st.pattern.get(groupOf(st, kind, doc, parent)), P = group?.base ? parse(group.base + '1') : null, e = st.g.byId.get(x.id);
  const { g } = st, unplaced = g.strict && kind === 'parts' && e && !parent && !external(g, e) && !g.isSystem(e) && !g.labels(e).some(l => ['System', 'Subsystem'].includes(l));   // nothing says whether it is outside the system, or which subsystem it is in
  const loose = unplaced || KINDS[kind].inside && !parent && !g.ownStyle(kind);   // the number of a step comes from its scenario, so there is none to suggest yet
  const say = (code, say, why) => [{ code, level: 'warn', say, why, ...(loose ? {} : { fix: { number: free(st, kind, doc, parent, e, code) } }) }];
  if (kind === 'documents' || kind === 'headings') return [];
  /* A file has a number once the model cites it. A design file and the evidence of a run go by the number of the part or test, the proposal by its name. */
  if (!own && kind === 'files' && !(e?.rels ?? []).some(r => { const t = st.g.byId.get(r.targetId); return t && !['tests', 'validation', 'parts', 'files'].includes(st.g.kind(t)); })) return [];
  if (!own) return NEEDED.includes(kind) || st.g.strict && OWED.includes(kind) && (parent || !['functions', 'scenarios'].includes(kind)) || group?.numbered && !/\b(diagram|lanes?)\b/i.test(x.name) ? say('missing', 'No number', 'Reviewers point at items by number, and so do your tables.') : [];
  if (doc && keyOf(own) === keyOf(doc.number)) return [];
  if (offTable(g, kind, own, e)) { const start = ours(startOf(g, kind, doc, e)); return say('odd', `Numbers here are ${start}1, ${start}2 and so on`, 'Searches in Innoslate go by the number, so they miss this one.'); }
  const up = parent && parse(parent.number);
  if (up?.head && p && alike(p, up) && st.nested[kind]) return under(p, up) ? [] : say('parent', `Inside ${parent.number}, but numbered differently`, `Others here do, like ${parent.number}.1.`);
  if (!P?.head || p && (p.base === group.base || under(p, P) || p.steps.length > P.steps.length && under(p, { ...P, steps: P.steps.slice(0, -1) }))) return [];
  /* Outside a numbered document, other letters or a number inside another are taken as meant. */
  if (!group.own && (p ? p.head && (!alike(p, P) || p.steps.length !== P.steps.length || p.steps.slice(0, -1).join() !== P.steps.slice(0, -1).join()) : !/\d/.test(own))) return [];
  return say('odd', `The numbers around it look like ${group.like}`, 'One pattern makes an item easy to find in a report.');
}

/* Another item that says the same. ok: which items may be the original. */
function twin(st, x, ok) {
  const w = x.words ?? wordsOf(x.kind, x.name, x.text); if (!w) return null;
  const t = w.tokens ?? tokens(w.words), rare = word => (st.seen.get(word) ?? 0) < 2, why = 'Keep one and link to it. Two copies soon say different things.';
  const tell = (other, near) => {
    const home = homeOf(st.g, other), where = home && home !== x.doc ? ` in ${window.Kit.short(home)}` : '', number = other.number.trim();
    return { code: 'twin', level: 'warn', near, other, say: near ? `Almost the same ${w.what} as ${number ? number + where + ', ' : ''}${called(other)}` : number ? `Same ${w.what} as ${number === x.number?.trim() ? 'the other ' : ''}${number}${where}` : `Another ${KINDS[st.g.kind(other)].one} has the same ${w.what}`, why };
  };
  let e = st.exact.get(`${w.pool} ${same(w.words)}`)?.find(ok); if (e) return tell(e, false);
  if (t.length < 2) return null;
  if (e = st.close.get(`${w.pool} ${wordsKey(t)}`)?.find(ok)) return tell(e, true);
  for (let i = 0; i < t.length; i++) if (t[i].length > 4) { const hit = st.gaps.get(without(w.pool, t, i))?.find(([o, word]) => ok(o) && slip(t[i], word) && (rare(t[i]) || rare(word))); if (hit) return tell(hit[0], true); }
  return null;
}
/* A new name that somebody else already has would only move the problem. */
function fresh(st, x, f) { if (!f.fix?.name || !st.exact.get(`${x.kind} ${same(f.fix.name)}`)?.some(o => o.id !== x.id)) return f; const { fix, ...rest } = f; return rest; }

/* ---------- moving numbers ---------- */
const inside = (g, e) => g.kind(e) === 'documents' ? g.items.filter(x => x !== e && g.docOf(x) === e) : g.children(e).filter(c => holds(g, e, c));
/* What has to change along with an item: everything inside it whose number starts with the old one. */
const tails = new WeakMap();
function within(g, e, number) {
  let of = tails.get(g); if (!of) tails.set(g, of = new Map());
  let list = of.get(e);
  if (!list) {
    const from = parse(e.number), seen = new Set([e]); of.set(e, list = []);
    if (from) for (const queue = [e]; queue.length;) for (const c of inside(g, queue.shift())) {
      if (seen.has(c)) continue; seen.add(c);
      const p = parse(c.number); if (p && under(p, from)) { list.push([c, p.steps.slice(from.steps.length).join('.')]); queue.push(c); }
    }
  }
  return list.map(([item, tail]) => ({ item, from: item.number, to: `${number}.${tail}` }));
}
const renumber = (g, e, number) => [{ item: e, from: e.number, to: number }, ...within(g, e, number)];

/* Several new numbers at once, the outer items first, so that what is inside ends up under the last number of what it is in. list: [{ item, number }] */
function changes(g, list) {
  const now = new Map(), moved = [], deep = x => g.kind(x.item) === 'documents' ? 0 : parse(x.item.number)?.steps.length ?? 99;
  for (const { item, number } of [...list].sort((a, b) => deep(a) - deep(b))) {
    let to = number; for (const [from, into, set] of moved) if (set.has(item) && to.startsWith(from + '.')) to = into + to.slice(from.length);
    const all = renumber(g, item, to); for (const c of all) now.set(c.item, c.to);
    moved.push([item.number, to, new Set(all.map(c => c.item))]);
  }
  return [...now].map(([item, to]) => ({ item, from: item.number, to })).filter(c => c.from !== c.to && !holding(c.item));
}

/* Documents and stages that can be numbered from 1 again: [{ id, name, count, change, repeated, missing }] */
function places(g) {
  const { found } = study(g), again = e => found.get(e.id)?.some(f => f.code === 'taken' && !f.keeps);
  return [...g.lists.documents.filter(d => !g.isSuite(d)).map(d => [d.id, window.Kit.title(d)]), ...['functions', 'parts', 'scenarios', 'tests', 'validation', 'risks', 'issues'].map(k => [k, KINDS[k].title])].map(([id, name]) => {
    const l = order(g, id), n = f => l.filter(f).length;
    return { id, name, count: l.length, change: n(c => c.from !== c.to), repeated: n(c => again(c.item)), missing: n(c => !c.from.trim()) };
  }).filter(p => p.count > 1 && p.change);
}
/* Every item of a document, or of a stage outside documents, numbered 1, 2, 3 in the order it has now: [{ item, from, to }] */
function order(g, place) {
  const st = study(g), doc = g.byId.get(place), part = new Set(g.shown), list = (doc ? g.shown.filter(e => e !== doc && g.docOf(e) === doc && g.kind(e) !== 'headings') : g.lists[place].filter(e => suite(place) || !g.docOf(e))).filter(e => part.has(e)), here = new Set(list), read = e => st.read.get(e.id);
  if (!list.length) return [];
  /* The letters most of them have now, or else the usual ones for this stage. */
  const heads = new Map(); for (const e of list) { const p = read(e); if (p?.head) add(heads, p.head + p.sep, e); }
  const [head, most] = [...heads].sort((x, y) => y[1].length - x[1].length)[0] ?? ['', []], base = doc && parse(doc.number)?.head ? std(doc.number) + '.' : most.length * 2 > list.filter(e => e.number.trim()).length ? head : doc ? '' : std(KINDS[place].prefix) + '.';
  if (!base) return [];   // sections of an imported file: they carry the numbers of that file
  const isTitle = e => !!doc && keyOf(e.number) === keyOf(doc.number), owner = new Map(), held = new Map(), loose = new Map(), first = new Map(), sizes = new Map();
  for (const e of [...list].sort(older)) { const k = keyOf(e.number), b = read(e)?.base; if (e.number.trim() && !first.has(k)) first.set(k, e); if (b) sizes.set(b, (sizes.get(b) ?? 0) + 1); }
  /* SYS.1.2.1 belongs to SYS.1.2 even when nobody linked the two. When SYS.1.2 is the number of a document, a scenario or anything else outside this list, or of nothing, its group keeps those numbers. */
  for (const e of list) if (!g.parents(e).some(p => here.has(p))) {
    const p = read(e); if (place === 'parts' && /^EXT$/i.test(p?.head ?? '')) { add(loose, p.base, e); continue; }   // what is outside the system keeps numbers of its own
    if (!p?.head || p.steps.length < 2 || p.base === base) continue;
    const up = keyOf(p.base), named = (st.used.get(up) ?? []).some(o => !here.has(o)), top = named ? null : first.get(up);
    if (top) { owner.set(e, top); add(held, top, e); } else if (named || sizes.get(p.base) > 1) add(loose, p.base, e);
  }
  const apart = new Set([...loose.values()].flat()), padOf = l => Math.max(0, ...l.map(e => read(e)?.steps.at(-1) ?? '').map(n => n[0] === '0' ? n.length : 0));
  /* The ones that break the pattern come last, so the others move as little as they can. */
  const fits = (e, base) => read(e)?.base === base, bySeq = base => (a, b) => (!a.number - !b.number) || (fits(b, base) - fits(a, base)) || numCmp(std(a.number), std(b.number)) || older(a, b);
  /* Skip a number that something outside this list has. When another document has the number of this one, that document is told about it instead. */
  const alone = !doc || (st.used.get(keyOf(doc.number)) ?? []).filter(e => g.kind(e) === 'documents').length < 2, losing = o => st.found.get(o.id)?.some(f => f.code === 'taken' && !f.keeps), given = new Set();
  for (const e of list) if (holding(e)) given.add(keyOf(e.number));
  const busy = (n, e) => given.has(keyOf(n)) || heldNumbers.has(keyOf(n)) && heldNumbers.get(keyOf(n)) !== e.id || alone && keyOf(n) !== keyOf(e.number) && (st.used.get(keyOf(n)) ?? []).some(o => !here.has(o) && o !== doc && g.kind(o) !== 'headings' && !losing(o));
  const seen = new Set(), out = [];
  const walk = (items, base) => { const pad = padOf(items.filter(e => fits(e, base))); let i = 0; for (const e of items.sort(bySeq(base))) {
    if (seen.has(e)) continue; seen.add(e);
    const kids = [...g.children(e).filter(c => here.has(c)), ...held.get(e) ?? []];
    if (isTitle(e)) { walk(kids, base); continue; }   // the title of the document
    let to = e.number; if (!holding(e)) do to = ours(base + String(++i).padStart(pad, '0')); while (busy(to, e));
    given.add(keyOf(to)); out.push({ item: e, from: e.number, to }); walk(kids, std(to) + '.');
  } };
  walk(list.filter(e => !apart.has(e) && !owner.has(e) && !g.parents(e).some(p => here.has(p))), base);
  for (const [b, l] of [...loose].sort((a, b) => numCmp(a[0], b[0]))) walk(l, b);
  walk([...list], base);
  return out;
}
/* Texts that mention a number that is about to change: links follow by themselves, words do not. [[item, [numbers]]] */
function mentions(g, changes) {
  const st = study(g), out = new Map();
  if (!st.named) { st.named = new Map(); for (const e of g.items) for (const n of new Set(textOf(e).match(/\p{L}[\p{L}.\-]*\d+(?:\.\d+)*/gu))) add(st.named, n, e); }
  for (const c of changes) if (c.from && c.from !== c.to) for (const e of st.named.get(c.from) ?? []) if (e !== c.item) add(out, e, c.from);
  return [...out];
}

/* ---------- something that is being typed or uploaded ----------
   docId and parentId: where it goes. except: the id of the item being edited, or a list of ids. Empty fields say nothing yet. */
function forNew(g, { kind, number = '', name = '', text = '', docId, parentId, except }) {
  const st = study(g), skip = new Set([].concat(except ?? [])), find = id => g.byId.get(id) ?? g.byId.get(Number(id)) ?? null, doc = find(docId), parent = find(parentId), out = [];
  const id = [...skip][0], was = find(id), x = { id, kind, number, name, text, doc, parent, up: parent ?? (was && g.parents(was)[0]) }, ok = e => !skip.has(e.id), own = number.trim();
  if (own) {
    const at = doc && !suite(kind) ? doc.id : parent ? placeOf(g, parent) : kind, all = (st.used.get(keyOf(own)) ?? []).filter(e => ok(e) && (g.kind(e) !== 'headings' || g.docOf(e) === doc && doc)), here = all.find(e => placeOf(g, e) === at || parent && placeOf(g, e) === parent.id) ?? (kind === 'documents' ? all.find(e => g.kind(e) === 'documents') : null), there = here ?? all[0];
    const next = () => { const n = free(st, kind, doc, parent, null); st.promised.clear(); return n; };
    if (there) out.push({ code: 'taken', level: here ? 'bad' : 'warn', other: there, say: `${own} is already the number of ${called(there)}${here || !homeOf(g, there) ? '' : ` in ${window.Kit.short(homeOf(g, there))}`}`, why: 'When two items share a number, nobody can tell which one you mean.', fix: { number: next() } });
    else out.push(...numberFaults(st, x).map(f => f.fix ? { ...f, fix: { number: f.fix.number } } : f));
    st.promised.clear();
  }
  if (name.trim()) out.push(...nameFaults(kind, name, text, st.most[kind] ?? {}).map(f => fresh(st, x, f)));
  const t = twin(st, x, e => ok(e) && !apart(g, x, e)); if (t) out.push(t);
  return out;
}
const NONE = [];
return { hold, holding, heldIn: e => holding(e) ? held.get(e.id).in : '', given: () => [...held.values()].map(h => h.number), moved, offTable, bindsIn, free: (g, e) => { const st = study(g), n = free(st, g.kind(e), homeOf(g, e), parentOf(g, e), e, 'again'); st.promised.clear(); return n; }, study, of: (g, e) => study(g).found.get(e.id) ?? NONE, forNew, renumber, changes, order, places, mentions };
})();
