// What the standard says, as the pages use it: the stages, every other kind of item, the links between them. It is all read from standard.json, so an amendment to the standard is an edit to that file.
// The numbers, labels and links there are those of the artifacts and relationships standard, version 1.1. They are what new items get.
// Older projects are read as they are: "old" holds the links that are no longer written, graph.js knows the older numbers.
(() => {
/* STANDARD is standard.json, which build.py puts in front of this file.
   kinds: one, many: names used in sentences. cls: Innoslate class for new items. prefix: how new numbers start.
   doc: the document new items go into, with its Innoslate label and the link that puts them there. make: Innoslate does not ship with that label, so the first document adds it. fields: Innoslate properties shown on the form. labels: label choices shown on the form.
   bare: the standard gives these no number. inside: the number comes from the item it is inside, so one that is inside nothing has none yet. unasked: fields that are only shown when they hold something.
   lead: the opening lines of a description, each "Word: answer". [word, what the form asks, choices or example, only for, how it reads in a description somebody wrote freely, "case" when capitals count]
   pages: a page that lists part of a kind, with what is different there. Subsystem requirements are system requirements one level down (graph.levelOf), written once the parts are known. What each page lists is graph.on; the order is flow.js.
   level: the documents its new items go in, see levelDoc. next: what should follow, when it is not the usual kind. nav: its line in the list. label, home: what a new item there gets. src: the page its sources are on. direct: each source needs one of its own.
   links: [from, to, link name as Innoslate has it, what the student reads]; from and to can be several. The first match is the one written. Every link between two stages is read, whatever it is called.
   asked: the same links from their other end, asked on the form of a requirement too: whichever of the two is made second closes the gap.
   old: links of older projects. They are read, and written only where a project already works that way.
   from: what an item of each kind comes from, the usual one first. The stage pages put these beside each other.
   outside: everything on the other side of the boundary. These parts are EXT.n, and never inside the system.
   levelDoc: which document of its kind a requirement or a check belongs in: 1 for the stakeholder level, 2 for the system, 3 for a subsystem.
   drawn, off, dropped: see below. checks: see pages/gaps.js and pages/check.js. */
const { chain: CHAIN, methods: METHODS, outside: OUTSIDE, old: OLD, from: FROM, levelDoc: LEVEL_DOC } = STANDARD;
const ready = k => ({ ...k, ...(k.lead && { lead: k.lead.map(([word, ask, how, only, like, exact]) => [word, ask, how, only, new RegExp(like, exact ? '' : 'i')]) }) });
const KINDS = Object.fromEntries(Object.entries(STANDARD.kinds).map(([id, k]) => [id, ready(k)]));
const PAGES = Object.fromEntries(Object.entries(STANDARD.pages).map(([id, p]) => [id, { ...KINDS[p.kind], ...p }]));
const SCENARIO_KINDS = KINDS.scenarios.lead.find(l => l[0] === 'Kind')[2];
const each = rows => rows.flatMap(([from, to, ...rest]) => [from].flat().flatMap(a => [to].flat().map(b => [a, b, ...rest]))), LINKS = each(STANDARD.links), ASKED = each(STANDARD.asked);
const srcOn = (page, k) => PAGES[page]?.src?.[k] ?? k;
const kindOn = id => PAGES[id]?.kind ?? id, wordsOf = id => PAGES[id] ?? KINDS[id];

/* What a kind comes from in the project at hand. An older one that already links two kinds in a way the standard dropped still shows them beside each other. */
const inUse = (g, [from, to]) => g.lists[from].some(e => e.rels.some(r => { const t = g.byId.get(r.targetId); return t && g.kind(t) === to; }));
function fromOf(g, kind) {
  const old = OLD.filter(l => l[0] === kind && !FROM[kind]?.includes(l[1]) && inUse(g, l)).map(l => l[1]);
  if (kind === 'functions' && g.lists.scenarios.some(g.byStandard)) old.push('scenarios');   // a step comes from the scenario it is in
  if (kind === 'subsystem' && g.on(kind).some(e => g.comesFrom(e, 'requirements').length)) old.push('requirements');   // an older project can skip a level
  const from = FROM[kind]?.filter(k => !isDrawn(g, kindOn(kind), k) && !isOff(g, kindOn(kind), k));
  return from && old.length ? [...from, ...old] : from?.length ? from : undefined;
}
/* Drawing makes these in Innoslate: a lane, an arrow, a connection. A project that follows the standard never enters them by hand, or the diagram and the links say different things. */
const DRAWN = new Set(STANDARD.drawn);
const isDrawn = (g, a, b) => !!g.strict && DRAWN.has((linkFor(a, b) ?? linkFor(b, a))?.[2]);
/* Links that are not on the standard's chain: a requirement is proved by its check and not by a test, a step meets no stakeholder requirement, and no requirement is a part of another. They are read, and no longer offered. */
const OFF = new Set(STANDARD.off);
/* e: the item of the second kind, when it is known. A link can be off for one level only: a function meets a subsystem requirement, and a system requirement is met by subsystems. */
const isOff = (g, a, b, rel = linkFor(a, b)?.[2], e = null) => !!g.strict && (OFF.has(`${a} ${b} ${rel}`) || !!e && OFF.has(`${a} level${g.levelOf(e)} ${rel}`));
/* Names the standard replaced with one of its seven. */
const DROPPED = new Set(STANDARD.dropped);
const linkFor = (from, to) => [...LINKS, ...ASKED].find(l => l[0] === from && l[1] === to);
/* The links a list or a file of one kind can have. An older project keeps the ones it already uses.
   The number of another system requirement means what the standard says, traced from. Only a project that breaks its system requirements down in the older way reads it as "part of". */
function linksOf(g, kind) {
  const nested = kind === 'system' && g.lists.system.some(e => g.parents(e).some(p => g.kind(p) === 'system')) && !g.lists.system.some(e => e.rels.some(r => r.relationId === g.REL.traced && g.lists.system.some(x => x.id === r.targetId)));
  return [...LINKS, ...OLD.filter(l => l[0] === kind && inUse(g, l))].filter(l => l[0] === kind && !(isOff(g, ...l) && !inUse(g, l)) && !(kind === 'system' && l[1] === 'system' && l[2] === (nested ? 'traced from' : 'decomposes')));
}
const oldLink = (from, to) => OLD.find(l => l[0] === from && l[1] === to);

/* The label Scenario is made by hand in the template project. Where it is missing, the nearest one Innoslate ships with says the same. */
function fit(S) { const id = S.classId('Action'); KINDS.scenarios.newLabels = S.label('Scenario', id) != null ? ['Scenario'] : ['Use Case']; }

/* A step of the path in words. have and want count the items of the stage before it. */
const STEP_WORDS = {
  needs: ['user need', 'user needs', 'written'],
  requirements: ['user need has', 'user needs have', 'a stakeholder requirement'],
  system: ['stakeholder requirement has', 'stakeholder requirements have', 'a system requirement'],
  subsystem: ['system requirement has', 'system requirements have', 'a subsystem requirement'],
  functions: ['requirement has', 'requirements have', 'a function or part'],
  parts: ['function has', 'functions have', 'a part'],
  checks: ['requirement has', 'requirements have', 'a check'],
  tests: ['check has', 'checks have', 'a test'],
  validation: ['user need was', 'user needs were', 'validated with users'],
};
function sayStep({ kind, have, want }) {
  const [one, many, rest] = kind === 'functions' && window.Kit?.now()?.strict ? ['system requirement has', 'system requirements have', 'a subsystem'] : STEP_WORDS[kind];
  if (kind === 'needs') return want ? `${want} ${want === 1 ? one : many} ${rest}` : 'No user needs yet';
  return want ? `${have} of ${want} ${want === 1 ? one : many} ${rest}` : 'Waiting for the previous stage';
}

/* The same, short enough for a column title. */
const sayShort = ({ kind, have, want }) => `${have} of ${want} ${STEP_WORDS[kind][want === 1 ? 0 : 1].replace(/ (has|have|was|were)$/, '')} covered`;

/* ---------- what this project calls things ----------
   The code speaks the standard's names everywhere. A project with names of its own (settings.js) is translated at the edge: std() for a number that is read, own() for one that is made, and the same for labels.
   Numbers with the standard's prefix are still read after a change, because an item keeps the number it has. */
let OWN = new Map(), BACK = new Map(), NAMED = new Map(), MEANT = new Map(), dressed = new WeakMap();
const swap = (map, n) => { const head = map.size && /^[a-z]+/i.exec(n)?.[0], to = head && map.get(head.toUpperCase()); return to ? to + n.slice(head.length) : n; };
const std = n => swap(BACK, n ?? ''), own = n => swap(OWN, n ?? ''), ownLabel = l => NAMED.get(l) ?? l, stdLabel = l => MEANT.get(l) ?? l;
/* The schema of the project, asked for a label of the standard by its own name here. Until somebody renamed it in Innoslate the old name still finds it. */
function dress(S) {
  let d = dressed.get(S); if (!d) { d = Object.create(S); d.label = (name, classId) => S.label(ownLabel(name), classId) ?? S.label(name, classId); dressed.set(S, d); }
  return d;
}
/* A check as standard.json has it: what it says about one and about more, why it matters, its button. when: the gate it is due at, 0 for always, several when that hangs on the item. level: how serious, 1 to 3, and 1.5 for numbers and names. off: nobody looks for it.
   The pages add what only code can say: how to find the items and what the button does. */
const CHECKS = Object.fromEntries(Object.entries(STANDARD.checks).map(([id, c]) => [id, { ...c, id, name: n => here(typeof c.say === 'string' ? c.say : c.list === 'links' ? c.say[n === 1 ? 0 : 1] : window.OverviewUI.count(n, ...c.say)) }]));
/* A sentence of the standard that names a prefix, with the prefix of this project. */
const here = t => OWN.size ? t.replace(/\b[A-Z]{2,6}\b/g, p => OWN.get(p) ?? p) : t;
/* Puts the standard back and lays what this project has differently on top. The same objects stay, because every page holds them. set: what settings.js read. */
function adopt(set = {}) {
  const turn = o => [new Map(Object.entries(o ?? {})), new Map(Object.entries(o ?? {}).map(x => x.reverse()))], put = (to, from) => { for (const k in to) delete to[k]; Object.assign(to, from); };
  [OWN, BACK] = turn(set.prefixes); [NAMED, MEANT] = turn(set.labels); dressed = new WeakMap();
  for (const [id, was] of Object.entries(STANDARD.kinds)) {
    const k = ready(was), gone = new Set(set.forms?.[id]), { doc } = k;
    put(KINDS[id], { ...k, prefix: own(k.prefix), ...(doc && { doc: { ...doc, ...(doc.prefix && { prefix: own(doc.prefix) }), ...(doc.number && { number: own(doc.number) }) } }), ...(k.fields && { fields: k.fields.filter(f => !gone.has(f)) }), ...(k.lead && { lead: k.lead.filter(l => !gone.has(l[0])) }) });
  }
  for (const [id, p] of Object.entries(STANDARD.pages)) put(PAGES[id], { ...KINDS[p.kind], ...p });
  for (const [id, c] of Object.entries(STANDARD.checks)) Object.assign(CHECKS[id], { when: c.when, level: c.level, off: false, why: here(c.why), ...set.checks?.[id] });
}
const checksOf = does => Object.entries(does).map(([id, d]) => Object.assign(CHECKS[id], d));

window.Chain = { std, own, ownLabel, stdLabel, dress, adopt, CHECKS, checksOf, SCENARIO_KINDS, PAGES, srcOn, kindOn, wordsOf, sayStep, sayShort, CHAIN, KINDS, LINKS, ASKED, FROM, METHODS, OUTSIDE, LEVEL_DOC, fit, fromOf, linksOf, linkFor, isDrawn, isOff, DRAWN, DROPPED, oldLink, rank: k => CHAIN.indexOf(k) };
})();
