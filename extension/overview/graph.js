// Works out what each item is, how the items hang together and where a user need's story stops. No DOM access.
(() => {
const { CHAIN, KINDS, rank } = window.Chain;
const numCmp = new Intl.Collator('en', { numeric: true }).compare;
const byNumber = (a, b) => (!a.number - !b.number) || numCmp(a.number, b.number) || numCmp(a.name, b.name);   // items without a number come last
const PASSED = 'Passed', FAILED = 'Failed';

function build(items, schema) {
  const byId = new Map(items.map(e => [e.id, e])), S = schema;
  const id = name => { try { return S.relation(name).id; } catch { return null; } };
  const REL = { parent: id('decomposes'), child: id('decomposed by'), source: id('sourced by'), inside: id('source of'), references: id('references'), traced: id('traced from') };
  const is = (e, cls) => S.family(e.classId).some(c => S.className(c) === cls);
  const to = (e, rel) => e.rels.filter(r => r.relationId === rel).map(r => byId.get(r.targetId)).filter(Boolean);
  const labels = e => e.labelIds.map(l => S.labelNames.get(l)).filter(Boolean);
  const isSuite = e => labels(e).includes('Test Suite');

  const parents = e => to(e, REL.parent).filter(p => p.id !== e.id && is(e, 'Statement') === is(p, 'Statement'));
  const children = e => to(e, REL.child).filter(c => c.id !== e.id).sort(byNumber);
  /* The document an item is in, its own or the one its parent is in. */
  const docs = new Map();
  function docOf(e, seen = new Set()) {
    if (docs.has(e.id)) return docs.get(e.id);
    if (seen.has(e.id)) return null;
    seen.add(e.id);
    let d = to(e, REL.source)[0] ?? (is(e, 'Test Case') ? to(e, REL.references).find(isSuite) : null) ?? null;
    for (const p of d ? [] : parents(e)) if (d = docOf(p, seen)) break;
    docs.set(e.id, d);
    return d;
  }

  const starts = (e, ...prefixes) => prefixes.some(p => new RegExp(`^${p}(?![a-z])`, 'i').test(e?.number ?? ''));
  function sort(e) {
    const doc = docOf(e);
    if (is(e, 'Test Case')) return starts(e, 'VAL') || /validation/i.test(doc?.name ?? '') || to(e, REL.traced).some(n => is(n, 'Statement') && !is(n, 'Requirement')) ? 'validation' : 'tests';
    if (is(e, 'Task')) return 'other';
    if (is(e, 'Action')) return 'functions';
    if (is(e, 'Port')) return 'other';
    if (is(e, 'Asset')) return 'parts';
    if (is(e, 'Connection') || is(e, 'Conduit')) return 'connections';
    if (is(e, 'Input/Output')) return 'flows';
    if (is(e, 'Requirement')) {
      for (const x of [e, doc]) {
        if (starts(x, 'UN')) return 'needs';
        if (starts(x, 'SR')) return 'requirements';
        if (starts(x, 'VR')) return 'checks';
        if (starts(x, 'EX')) return 'notes';
        if (starts(x, 'SYS', 'SSR', 'SUB', 'FR')) return 'system';
      }
      return labels(e).includes('Verification Requirement') ? 'checks' : 'system';
    }
    if (is(e, 'Statement')) return starts(e, 'UN') || starts(doc, 'UN') || labels(e).includes('User Need') ? 'needs' : 'notes';
    if (is(e, 'Decision')) return 'decisions';
    if (is(e, 'Risk')) return 'risks';
    if (is(e, 'Issue')) return 'issues';
    if (is(e, 'Characteristic')) return 'measures';
    if (is(e, 'Artifact')) {
      const own = labels(e);
      if (own.includes('Trade Study')) return 'studies';
      if (isSuite(e) || own.some(l => / Document$/.test(l)) || e.rels.some(r => r.relationId === REL.inside)) return 'documents';
      return starts(e, 'TS') ? 'studies' : 'files';
    }
    return 'other';
  }

  const kindOf = new Map(items.map(e => [e.id, sort(e)])), lists = Object.fromEntries(Object.keys(KINDS).map(k => [k, []]));
  for (const e of items) lists[kindOf.get(e.id)].push(e);
  for (const k in lists) lists[k].sort(byNumber);

  /* A link between two stages, whatever its name. The item in the later stage is the one that follows. */
  const before = new Map(), after = new Map(), push = (m, k, v) => { const l = m.get(k); if (!l) m.set(k, [v]); else if (!l.includes(v)) l.push(v); };
  for (const e of items) {
    const a = rank(kindOf.get(e.id));
    if (a < 0) continue;
    for (const r of e.rels) {
      const t = byId.get(r.targetId), b = t ? rank(kindOf.get(t.id)) : -1;
      if (b < 0 || b === a) continue;
      if (b > a) { push(after, e.id, t); push(before, t.id, e); } else { push(before, e.id, t); push(after, t.id, e); }
    }
  }
  const follows = (e, kind) => (after.get(e.id) ?? []).filter(x => !kind || kindOf.get(x.id) === kind).sort(byNumber);
  const comesFrom = (e, kind) => (before.get(e.id) ?? []).filter(x => !kind || kindOf.get(x.id) === kind).sort(byNumber);
  /* An item together with everything above and below it in its own breakdown. Work done on a parent or a child counts for it. */
  const line = new Map();
  function family(e) {
    if (line.has(e.id)) return line.get(e.id);
    const k = kindOf.get(e.id), out = new Set([e]);
    const walk = (x, next) => { for (const y of next(x)) if (kindOf.get(y.id) === k && !out.has(y)) { out.add(y); walk(y, next); } };
    walk(e, parents); walk(e, children);
    line.set(e.id, [...out]);
    return line.get(e.id);
  }
  const reaches = (e, kinds) => family(e).some(x => (after.get(x.id) ?? []).some(y => kinds.includes(kindOf.get(y.id))));
  const leaves = list => list.filter(e => !children(e).some(c => kindOf.get(c.id) === kindOf.get(e.id)));

  const attr = (e, name) => { const p = S.property(name, e.classId); return p == null ? undefined : e.attrs[p]; };
  const status = e => attr(e, 'Status') || 'Not Run';

  /* What has to follow each stage. A requirement that a part meets directly needs no function. */
  const NEXT = { needs: ['requirements'], requirements: ['system'], system: ['functions', 'parts'], functions: ['parts'], checks: ['tests'] };
  const CHECKED = ['checks', 'tests'];
  function coverage(kind, by) {
    const all = leaves(lists[kind]), missing = all.filter(e => !reaches(e, [].concat(by)));
    return { total: all.length, covered: all.length - missing.length, missing };
  }

  /* One user need, step by step: what there should be, what there is, and what is missing. */
  function story(need) {
    const cols = Object.fromEntries(CHAIN.map(k => [k, new Set()])), queue = [need], seen = new Set([need.id]);
    cols.needs.add(need);
    for (const e of queue) {
      const k = kindOf.get(e.id);
      if (k === 'validation') continue;
      for (const x of [...follows(e), ...children(e).filter(c => kindOf.get(c.id) === k)])
        if (!seen.has(x.id)) { seen.add(x.id); cols[kindOf.get(x.id)].add(x); queue.push(x); }
    }
    const columns = Object.fromEntries(CHAIN.map(k => [k, [...cols[k]].sort(byNumber)])), steps = walk(columns);
    return { need, columns, steps, stop: steps.find(s => s.state !== 'done') ?? null };
  }
  /* Each stage measured against the one it answers. col: the items to look at, by stage.
     state: done, part, none, failed, or waiting when the stage before it has nothing yet. */
  function walk(col) {
    const needs = leaves(col.needs), reqs = leaves(col.requirements), sys = leaves(col.system), funcs = leaves(col.functions), specs = [...sys, ...reqs.filter(r => !reaches(r, ['system']))];
    const step = (kind, wanted, kinds, results) => {
      const missing = wanted.filter(e => !reaches(e, kinds)), failed = results?.filter(t => status(t) === FAILED) ?? [], open = results?.filter(t => status(t) !== PASSED && status(t) !== FAILED) ?? [];
      const have = wanted.length - missing.length;
      const state = !wanted.length ? 'waiting' : failed.length ? 'failed' : !have ? 'none' : missing.length || open.length ? 'part' : 'done';
      return { kind, state, have, want: wanted.length, missing, failed, open };
    };
    const tested = [...leaves(col.checks), ...[...reqs, ...sys].filter(r => !reaches(r, ['checks']) && reaches(r, ['tests']))];
    return [
      { kind: 'needs', state: needs.length ? 'done' : 'none', have: needs.length, want: needs.length, missing: [], failed: [], open: [] },
      step('requirements', needs, ['requirements']),
      step('system', reqs, ['system']),
      step('functions', specs, ['functions', 'parts']),
      step('parts', funcs.length ? funcs : specs.filter(e => reaches(e, ['parts'])), ['parts']),
      step('checks', [...reqs, ...sys], CHECKED),
      step('tests', tested, ['tests'], col.tests),
      step('validation', needs, ['validation'], col.validation),
    ].sort((a, b) => rank(a.kind) - rank(b.kind));
  }
  let whole = null;
  const overall = () => whole ??= walk(lists);

  /* The next free number, in the project's own style when it has one. */
  function nextNumber(kind, doc) {
    const taken = items.map(e => e.number), count = (pre, sep) => 1 + Math.max(0, ...taken.filter(n => n.startsWith(pre + sep)).map(n => n.slice(pre.length + 1)).filter(n => /^\d+$/.test(n)).map(Number));
    if (doc?.number) return `${doc.number}.${count(doc.number, '.')}`;
    const own = lists[kind].map(e => /^(.*?[A-Za-z][\w ]*)([.-])\d+$/.exec(e.number)).filter(Boolean), tally = new Map();
    for (const m of own) tally.set(m[1] + m[2], (tally.get(m[1] + m[2]) ?? 0) + 1);
    const [top, n] = [...tally].sort((a, b) => b[1] - a[1])[0] ?? [], usual = n * 2 > lists[kind].filter(e => e.number).length ? top : KINDS[kind].prefix + '.';
    return usual.length > 1 ? `${usual.slice(0, -1)}${usual.at(-1)}${count(usual.slice(0, -1), usual.at(-1))}` : '';
  }
  const docsFor = kind => lists.documents.filter(d => KINDS[kind].doc && (KINDS[kind].doc.label === 'Test Suite'
    ? isSuite(d) && /validation/i.test(d.name) === (kind === 'validation')
    : !isSuite(d) && (starts(d, KINDS[kind].prefix) || lists[kind].some(e => docOf(e) === d))));

  /* The whole path as a table: one row for each system requirement, or for the last item reached when the path stops earlier. */
  function traceRows() {
    const rows = [], uniq = l => [...new Set(l)].sort(byNumber), of = (list, kind) => uniq(list.filter(Boolean).flatMap(e => follows(e, kind)));
    const add = (need, req, sys) => {
      const functions = of([sys ?? req], 'functions'), checks = of([sys, ...(sys ? [] : [req])], 'checks');
      rows.push({ needs: need ? [need] : [], requirements: req ? [req] : [], system: sys ? [sys] : [], functions, parts: of([sys, ...functions], 'parts'), checks, tests: uniq([...of(checks, 'tests'), ...of([sys ?? req], 'tests')]), validation: of([need], 'validation') });
    };
    const down = (need, req) => { const next = follows(req, 'system'); next.length ? next.forEach(s => add(need, req, s)) : add(need, req, null); };
    for (const n of leaves(lists.needs)) { const next = follows(n, 'requirements'); next.length ? next.forEach(r => down(n, r)) : add(n, null, null); }
    for (const r of leaves(lists.requirements)) if (!comesFrom(r, 'needs').length) down(null, r);
    for (const s of leaves(lists.system)) if (!comesFrom(s, 'requirements').length) add(null, null, s);
    return rows;
  }

  return { traceRows, items, schema: S, byId, lists, kind: e => kindOf.get(e.id), REL, parents, children, docOf, docsFor, labels, attr, status, isSuite, is, follows, comesFrom, reaches, family, leaves, coverage, story, overall, nextNumber, NEXT, CHECKED };
}

window.Graph = { build, byNumber, numCmp, PASSED, FAILED };
})();
