// Which document new items go into. One window can fill several, and some of those may not exist yet:
// a new one is only made when the student adds the items. Used by the item form, the paste window, the upload window and the Documents page.
(() => {
const { el, count, fmtNum } = window.OverviewUI;
const { KINDS } = window.Chain, { Draft } = window;
const { title, short, textOf, leadFields, leadLines, nameOf, select, field, dialog, wordBtn, into } = window.Kit;

/* A name to learn from, for the second document of a kind. */
const EXAMPLE = { needs: 'Operator needs', requirements: 'Requirements for the night shift', system: 'Requirements for the alert server', notes: 'Extracts from the factory visit', checks: 'Checks on the factory floor', tests: 'Tests on the factory floor', validation: 'Validation with the night shift' };
/* The same for a group of the test plan. */
const PHASE = { tests: 'Integration on the factory floor', validation: 'System Validation with the night shift' };
/* The documents that share a kind with others: what goes in, and what that is. */
const OTHER = {
  'doc:SUBSYS': ['Subsystem requirements', 'What each subsystem has to do to meet the system requirements.'], 'doc:SD': ['Stakeholders', 'Everybody the project affects.'],
  'checks new': ['Checks of stakeholder requirements', "How you'll show that each stakeholder requirement is met."], 'doc:VR.2': ['Checks of system requirements', "How you'll show that each system requirement is met."], 'doc:VR.3': ['Checks of subsystem requirements', "How you'll show that each subsystem requirement is met."],
};
const sortOf = (kind, of) => OTHER[of] ?? OTHER[`${kind} ${of}`];
const isNew = v => v === 'new' || /^doc:/.test(v), key = t => t.trim().toLowerCase().replace(/\s+/g, ' ');
const usual = (app, kind, of) => app.newDoc(kind, of).name;
const like = (app, kind, of) => { const { pre } = app.newDoc(kind, of); return app.ctx.g.lists.documents.filter(d => /\d$/.test(pre) ? window.Chain.std(d.number) === window.Chain.std(pre) : new RegExp(`^${window.Chain.std(pre)}(?![a-z])`, 'i').test(window.Chain.std(d.number))); };   // the documents of that sort that are here already
const called = (app, name) => app.ctx.items.find(d => app.ctx.g.kind(d) === 'documents' && key(d.name) === key(name));
/* A test and a validation are told apart by the name of the group or the suite they are in, so that name has to say it. */
function misnamed(kind, name) {
  if (!KINDS[kind].doc.prefix || !name.trim() || /validation/i.test(name) === (kind === 'validation')) return '';
  return kind === 'validation' ? 'Put "validation" in the name. Without it, everything in this document counts as an ordinary test.' : 'Leave "validation" out of the name. With it, everything in this document counts as a trial with users.';
}
/* What a document holds: what is in it, or what its number says when it is still empty. */
function kindOf(g, d) {
  const tally = new Map(); for (const e of g.items) if (e !== d && g.docOf(e) === d && KINDS[g.kind(e)].doc) tally.set(g.kind(e), (tally.get(g.kind(e)) ?? 0) + 1);
  return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? Object.keys(KINDS).find(k => KINDS[k].doc && g.docsFor(k).includes(d)) ?? null;
}

/* doc: where to start. name: what a new document is called at first. none: words for "no document at all". also: documents to offer besides the usual ones. source: the file a new document is taken from. */
function plan(app, kind, { doc = null, name = '', none = '', also = [], links = [], source = null, onchange = () => {} } = {}) {
  const { g } = app.ctx, K = KINDS[kind], grouped = app.grouped(kind), word = grouped ? 'group' : 'document', New = `New ${word}`, docs = [...new Set([...also, ...g.docsFor(kind, false)])].filter(d => !(g.strict && kind === 'notes' && g.namesPeople(d))), apart = !K.doc.prefix || grouped;   // grouped: the student picks a group of the test plan. apart: every document has numbers of its own
  if (doc != null && grouped && !isNew(String(doc)) && !docs.some(d => String(d.id) === String(doc)) && !g.isGroup(g.byId.get(/^new:/.test(doc) ? doc : Number(doc)) ?? {})) doc = null;   // the test plan itself: the test goes in one of its groups
  let made = [], picked = doc != null, main = picked ? String(doc) : String(into(app, kind, docs, links)), testPlan = null, seq = 0, held = null, used = () => [], kept = () => used();   // held: the one picked in the split window
  const plain = of => grouped ? app.newGroup(kind).name : usual(app, kind, of), twinOf = name => grouped ? docs.find(d => key(d.name) === key(name)) : called(app, name);
  const first = of => !(!grouped && like(app, kind, of).length) && !twinOf(plain(of)) && !made.some(m => live(m) && m.of === of);
  const fresh = (of, name) => { const m = { key: `plan:${++seq}`, of, name: name ?? (first(of) ? plain(of) : ''), leads: asksWho(kind, of) ? leadFields(KINDS.documents.lead, { 'Said by': whoIn(source) }) : [] }; made.push(m); return m; };
  const planned = k => made.find(m => m.key === k);
  /* Numbers in the order the documents were made, so two new ones never get the same. */
  const live = m => m.key === main || m.key === held || used().includes(m.key);
  const next = (of, given) => grouped ? app.newGroup(kind, given).number : app.newDocNumber(kind, of, given), numberOf = (of, before) => next(of, before.filter(live).reduce((given, m) => [...given, next(m.of, given)], []));
  const number = k => { const m = planned(k); return m ? numberOf(m.of, made.slice(0, made.indexOf(m))) : now(k)?.number ?? ''; };
  const idOf = k => /^new:/.test(k) ? k : Number(k);
  /* While this window is open another tab can save a document, or make the one that is planned here. */
  const now = k => app.ctx.g.byId.get(Draft.real(idOf(k))) ?? g.byId.get(idOf(k)), come = m => m && !m.home && app.ctx.g.docsFor(kind, false).find(d => key(d.name) === key(m.name) && !docs.some(x => Draft.real(x.id) === d.id));
  const say = k => { const m = planned(k); return m ? `${number(k)} ${m.name.trim()}`.trim() : k === '' ? none : title(g.byId.get(idOf(k))); };
  const kinds = () => ['new', ...(K.doc.also ?? []).map(([pre]) => 'doc:' + pre)].filter(of => !g.strict || of !== 'doc:SD');   // there the list of stakeholders is a table
  const offer = of => [of, `${New}: ${numberOf(of, made)}${first(of) ? ' ' + plain(of) : ''}`];
  const choices = (skip = []) => [...(none ? [['', none]] : []), ...docs.map(d => [String(d.id), title(d)]), ...made.map(m => [m.key, `${New}: ${say(m.key)}`]), ...kinds().filter(of => !skip.includes(of)).map(offer)];
  if (isNew(main)) main = fresh(main, name || undefined).key;
  const planOf = of => (made.find(m => m.of === of) ?? fresh(of)).key;

  /* A list of documents, with a box for the name when a new one is picked. get and set say which document it stands for. */
  function chooser(label, get, set) {
    const pick = select([], ''), box = el('input', { type: 'text', dir: 'auto', maxLength: 200, placeholder: `Example: ${(grouped ? PHASE : EXAMPLE)[kind] ?? K.doc.name}` }), hint = el('p', { className: 'small quiet' }), named = field('What to call it', box), who = el('div', { className: 'duo' });
    named.append(hint, who); hint.id = box.id + '-h'; box.setAttribute('aria-describedby', hint.id);
    const fill = () => { const now = get(), m = planned(now); /* Another new one is on offer once this one is in use. */ pick.replaceChildren(...choices(m && (get() === main && !held || !used().includes(m.key)) ? [m.of] : []).map(([v, t]) => new Option(t, v))); pick.value = now; named.hidden = !m; who.hidden = !m?.leads.length; who.replaceChildren(...(m?.leads ?? []).map(l => l.node)); if (m && box.value !== m.name) box.value = m.name; tell(); };
    const tell = () => { const m = planned(get()); if (!m) return; const twin = twinOf(m.name) ?? null, odd = misnamed(kind, m.name); hint.className = 'small ' + (twin || odd ? 'warn' : 'quiet'); hint.textContent = odd || (twin ? `${short(twin)} already has this name. Pick one that tells them apart.` : `It gets the number ${number(m.key)}.`); };
    pick.onchange = () => { set(isNew(pick.value) ? fresh(pick.value).key : pick.value); fill(); if (planned(get()) && !box.value) box.focus(); };
    box.addEventListener('input', () => { const m = planned(get()); if (!m) return; m.name = box.value; box.removeAttribute('aria-invalid'); const o = [...pick.options].find(o => o.value === m.key); if (o) o.textContent = `${New}: ${say(m.key)}`; tell(); onchange(); });
    fill();
    return { pick, box, fill, nodes: [field(label, pick), named], ask: () => { const m = planned(get()), wrong = m && (m.name.trim() ? misnamed(kind, m.name) : `Give the new ${word} a name first.`); if (!wrong) return true; homes.wrong = wrong; box.setAttribute('aria-invalid', 'true'); hint.className = 'small bad'; hint.textContent = wrong; box.focus(); return false; } };
  }
  /* A new document that nothing goes into any more is forgotten, so its number is free again. */
  const sweep = () => { const keep = new Set([main, held, ...kept()]); made = made.filter(m => keep.has(m.key)); };
  const top = chooser(grouped ? 'Phase it is first due in (test plan group)' : 'Document', () => main, v => { main = v; picked = true; sweep(); onchange(); });

  const homes = {
    docs, nodes: top.nodes, pick: top.pick, ask: top.ask, say,
    get main() { return main; }, set main(v) { v = String(v); main = !isNew(v) ? v : planned(main)?.of === v ? main : planOf(v); sweep(); top.fill(); },
    /* The level of the document things go in, as in graph.docLevel. */
    get level() { const m = planned(main); return g.docLevel(m ? { name: m.name, number: number(main) } : now(main) ?? { name: '', number: '' }); },
    /* Whether the student said where things go. Until then the document follows what an item is linked to. */
    get picked() { return picked; },
    /* The document for one row of a list, when what it comes from asks for another one than the rest: a check of a system requirement goes with the checks of system requirements. number: what a file calls the row. above: it comes from a row of its own kind. */
    fits(ends = [], { number: n = '', above = false } = {}) {
      if (picked || !window.Chain.LEVEL_DOC[kind]) return undefined;
      const own = K.doc.also?.find(([pre]) => window.Chain.std(n).toUpperCase().startsWith(pre + '.')), of = own ? 'doc:' + own[0] : above ? 'doc:SUBSYS' : null; if (!of && !ends.length) return undefined;
      const have = of && docs.findLast(d => g.docLevel(d) === { 'doc:VR.2': 2 }[of] || g.docLevel(d) === 3 && of !== 'doc:VR.2'), at = String(of ? have?.id ?? of : into(app, kind, docs, ends.map(to => ({ to })))), k = isNew(at) ? planOf(at) : at;
      return k === main ? undefined : k;
    },
    /* rows() gives the documents that rows were given on their own. keep() may name more of them: a line that is gone for now can come back. */
    watch(rows, keep = rows) { used = rows; kept = keep; },
    redraw() { sweep(); top.fill(); },
    /* The first free number in a document. The tests of an older project are numbered across their suites. */
    from(k = main) { const d = come(planned(k)); return !apart ? app.numberIn(kind, k === '' ? undefined : d ? d.id : planned(k)?.of ?? Draft.real(idOf(k))) : app.ctx.g.nextNumber(kind, k === '' ? null : d || (planned(k) ? { number: number(k) } : now(k) ?? null)); },
    /* Gives out the numbers of a list of new items, one for each call. Two documents that share a row of numbers never give the same one. */
    counter() { const at = new Map(), rows = new Map(); return (k = main) => { if (!at.has(k)) { const m = /^(.*?)(\d+)$/.exec(homes.from(k)); if (m && !rows.has(m[1])) rows.set(m[1], { stem: m[1], n: Number(m[2]) }); at.set(k, m ? rows.get(m[1]) : null); } return at.get(k); }; },
    /* The numbers of a list of new items. where: the document of each one. */
    numbers(where) { const next = homes.counter(); return where.map(k => { const c = next(k ?? main); return c ? c.stem + c.n++ : ''; }); },
    /* A document by its number or name, as somebody wrote it in a file. */
    find(words) { const w = key(words), hit = [...docs.map(d => [String(d.id), d.number, d.name]), ...made.map(m => [m.key, number(m.key), m.name])]; return (hit.find(([, n, t]) => w === key(`${n} ${t}`)) ?? hit.find(([, n, t]) => n && w === key(n) || w === key(t)))?.[0] ?? null; },
    /* Whether those words mean the test plan itself. Nothing hangs on that directly, so they name no group. */
    whole(words) { const p = grouped && g.plan(), w = key(words); return grouped && [p?.number, p?.name, p && title(p), 'Test Plan'].some(x => x && key(x) === w); },
    /* The document a number belongs to: UN.2 for UN.2.4, and the group TS.1.2 for TS.1.2.3. */
    owner(n) {
      if (!apart) return null;
      const holds = x => x && window.Chain.std(n).toUpperCase().startsWith(window.Chain.std(x).toUpperCase() + '.'), other = grouped && !docs.some(d => holds(d.number)) && g.plan() && g.groups(g.plan()).find(d => holds(d.number)); if (other) docs.push(other);   // the number says it is one of the other sort
      return [...docs.map(d => [String(d.id), d.number]), ...made.map(m => [m.key, number(m.key)])].filter(([, x]) => holds(x)).sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? null;
    },
    /* One that a file asks for and that is not there yet. */
    plan(name, of = 'new') { return fresh(of, name).key; },
    /* Where an item goes: { id, rel }, the document or group and the link that puts it there. One that does not exist yet is made now. Call it inside Draft.batch. */
    put(k = main) {
      const m = planned(k), d = come(m); if (d) return app.homeFor(kind, d.id); if (!m) return k === '' ? null : app.homeFor(kind, Draft.real(idOf(k)));
      if (!m.home) { m.home = app.homeFor(kind, m.of, { number: number(k), name: m.name.trim() || plain(m.of), plan: testPlan, ...(leadLines(m.leads).length ? { html: connector.toHtml(leadLines(m.leads).join('\n')) } : {}), ...(source ? { source } : {}) }); testPlan = m.home.plan ?? null; }
      return m.home;
    },
    /* Reads "3 in UN.1 Supervisor needs and 2 in UN.2 Operator needs". */
    sum(where) { const n = new Map(); for (const k of where) n.set(k ?? main, (n.get(k ?? main) ?? 0) + 1); return n.size < 2 ? '' : window.Kit.andList([...n].map(([k, c]) => `${fmtNum(c)} in ${say(k)}`)) + '.'; },
    /* Tick some rows, pick a document, and do it again for the next ones. rows: { home, words } */
    split(rows, done) {
      const d = dialog('choose hm-split', `Use several ${word}s`), ticked = new Set(), others = [...docs.map(x => String(x.id)), ...made.map(m => m.key)].filter(k => k !== main), now = used();
      held = others.findLast(k => now.includes(k)) ?? others.at(-1) ?? fresh('new').key; let last = null;
      const to = chooser('Goes in', () => held, v => { held = v; sweep(); paint(); }), list = el('ul', { className: 'choose-list' }), go = el('button', { type: 'button', className: 'main', onclick: () => move() });
      const boxes = rows.map((r, i) => { const box = el('input', { type: 'checkbox', onclick: ev => { if (ev.shiftKey && last != null) for (let n = Math.min(i, last); n <= Math.max(i, last); n++) { boxes[n].checked = box.checked; box.checked ? ticked.add(rows[n]) : ticked.delete(rows[n]); } last = i; }, onchange: () => { box.checked ? ticked.add(r) : ticked.delete(r); paint(); } }); return box; });
      const where = rows.map(() => el('span', { className: 'small quiet' }));
      list.append(...rows.map((r, i) => el('li', {}, el('label', {}, boxes[i], el('span', { dir: 'auto' }, el('span', { className: 'clamp', textContent: r.words }), where[i])))));
      function paint() { rows.forEach((r, i) => { where[i].textContent = `In ${say(r.home ?? main)}`; }); go.disabled = !ticked.size; go.textContent = ticked.size ? `Move ${count(ticked.size, K.one, K.many)}` : 'Move ticked rows'; }
      function move() { if (!to.ask()) return; for (const r of ticked) r.home = held === main ? undefined : held;
        if (rows.every(r => r.home)) { main = rows[0].home; for (const r of rows) if (r.home === main) r.home = undefined; }   // nothing is left for the first document, so it is not made
        d.close(); }
      d.append(el('h2', { textContent: `Use several ${word}s` }), el('p', { className: 'quiet', textContent: `Tick the ${K.many} that belong together, then say where they go. You can do the next ${word} after that.` }), list, el('div', { className: 'hm-pick' }, ...to.nodes), el('div', { className: 'acts' }, go, el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() })));
      d.addEventListener('close', () => { held = null; done(rows); });
      paint(); d.showModal(); (boxes[0] ?? go).focus();
    },
    /* The button that opens it, for a window that adds a list of rows. */
    button: open => wordBtn('list', `Use several ${word}s`, open),
  };
  return homes;
}

/* Who said what a new notes document holds, and how the team got it. The name of an interview file already says who. */
const asksWho = (kind, of) => kind === 'notes' && of !== 'doc:SD', whoIn = e => e && /^(?:INT|MIN|ACK|AUD)_(.+?)(?:_\d{4}-\d\d-\d\d)?$/.exec(nameOf(e))?.[1].replace(/_/g, ' ');

/* A document in the draft. It carries a document label, because the Documents page in Innoslate lists nothing without one. */
function make(app, kind, { number, name, source = null, html = '' }) {
  const { S } = app.ctx, artifact = S.classId('Artifact'), D = KINDS[kind].doc, own = S.label(D.label, artifact), asks = own == null && D.make, label = own ?? (asks ? null : S.label('Requirements Document', artifact));
  const id = window.Draft.add({ classId: artifact, number, name, html, labelIds: [label].filter(Boolean), ...(asks && { asks: [D.label] }) });
  if (source) { const rel = S.relation('sourced by').id; window.Draft.link(id, rel, source.id, S.back(rel)); }
  return id;
}

/* ---------- the New document window ---------- */
/* kind, of: what goes in it, already picked. then: what comes after, with the id of the new document. */
function create(app, { kind: first, of = 'new', then } = {}) {
  const all = Object.keys(KINDS).filter(k => KINDS[k].doc).sort((a, b) => (window.Chain.rank(a) + 1 || 99) - (window.Chain.rank(b) + 1 || 99));
  const { g } = app.ctx, byGroup = app.grouped('tests'), one = byGroup && !g.plan();   // one: the project has no test plan yet, and one is all it needs
  const kinds = all.filter(k => !KINDS[k].doc.prefix || !byGroup || one && k === 'tests').flatMap(k => ['new', ...(KINDS[k].doc.also ?? []).map(([pre]) => 'doc:' + pre)].map(of => [`${k} ${of}`, KINDS[k].doc.prefix && one ? 'Tests and validation' : sortOf(k, of)?.[0] ?? KINDS[k].title]));
  const d = dialog('hm-new', 'New document'), what = select(kinds, kinds[0][0]), name = el('input', { type: 'text', dir: 'auto', maxLength: 200 }), number = el('input', { type: 'text', dir: 'ltr' }), about = el('p', { className: 'small quiet' }), hint = el('p', { className: 'small quiet' }), err = el('p', { className: 'bad', attrs: { role: 'alert' } });
  const spare = el('p', { className: 'small quiet', hidden: true, textContent: "Tests don't need a new document. When you write a test, pick a group in the test plan." });
  let typed = false, numbered = false; const now = () => what.value.split(' '), leads = leadFields(KINDS.documents.lead), who = el('div', { className: 'duo' }, ...leads.map(l => l.node));
  function show() {
    const [kind, of] = now(), n = usual(app, kind, of), have = like(app, kind, of);
    const plan = one && kind === 'tests'; if (plan) typed = false; name.readOnly = plan;   // the name is how the pages know a test plan from an older suite
    if (!typed) name.value = have.length || called(app, n) ? '' : n; name.placeholder = `Example: ${of === 'new' ? EXAMPLE[kind] ?? n : n}`;
    if (!numbered) number.value = app.newDocNumber(kind, of);
    about.textContent = have.length ? `This project already has ${window.Kit.andList(have.slice(0, 4).map(title))}${have.length > 4 ? ` and ${have.length - 4} more` : ''}.` : plan ? 'All the tests of the project, in groups. You pick the group when you write a test.' : sortOf(kind, of)?.[1] ?? KINDS[kind].what;
    who.hidden = !asksWho(kind, of);
    const first = app.newDocNumber(kind, of); hint.textContent = KINDS[kind].doc.prefix ? 'The next free number.' : `The next free number. Items inside continue it: ${first}.1, ${first}.2 and so on.`; spare.hidden = byGroup === one;
  }
  what.onchange = () => { numbered = false; err.textContent = ''; show(); }; name.oninput = () => { typed = !!name.value; err.textContent = ''; }; number.oninput = () => { numbered = true; err.textContent = ''; };
  const fail = (box, words) => { err.textContent = words; box.focus(); };
  function add() {
    const [kind, of] = now(), pre = app.newDoc(kind, of).pre.replace(/\.\d+$/, ''), n = number.value.trim(), t = name.value.trim(), taken = app.ctx.items.find(e => key(e.number) === key(n)), twin = called(app, t);
    if (!t) return fail(name, 'Give the document a name first.');
    const odd = one ? '' : misnamed(kind, t); if (odd) return fail(name, odd);
    if (twin) return fail(name, `${title(twin)} already has this name. Pick one that tells them apart.`);
    if (!new RegExp(`^${pre}[.\\-_ ]?\\d+$`, 'i').test(n)) return fail(number, `Write ${pre}. and a whole number, such as ${app.newDocNumber(kind, of)}. The letters show what the document holds.`);
    const other = kinds.map(([v]) => v.split(' ')).find(([k, o]) => k === kind && o !== of && key(app.newDoc(k, o).pre) === key(n)); if (other) return fail(number, `${n} is for the ${sortOf(...other)[0].toLowerCase()}. The next free one is ${app.newDocNumber(kind, of)}.`);
    if (taken) return fail(number, `${title(taken)} already has that number. The next free one is ${app.newDocNumber(kind, of)}.`);
    const id = make(app, kind, { number: n, name: t, html: asksWho(kind, of) ? connector.toHtml(leadLines(leads).join('\n')) : '' });
    d.close(); app.refresh(); app.announce(`Added ${n} ${t} to draft.`); if (then) return void then(id);
    requestAnimationFrame(() => { const row = document.querySelector(`#view [data-id="${CSS.escape(id)}"]`); row?.scrollIntoView({ block: 'nearest' }); row?.querySelector('[data-first]')?.focus({ preventScroll: true }); });
  }
  d.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('input') && !ev.isComposing) { ev.preventDefault(); add(); } });
  d.append(el('h2', { textContent: 'New document' }), el('div', { className: 'hm-form' }, el('div', {}, field('What goes in it', what), about), field('Name', name), who, el('div', {}, field('Number', number), hint), spare), err, el('div', { className: 'acts' }, el('button', { type: 'button', className: 'main', textContent: 'Add document', onclick: add }), el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() })));
  if (first) what.value = `${first} ${of}`;
  show(); d.showModal(); (first ? name : what).focus();
}

/* ---------- what every project starts with ---------- */
/* The empty documents, the two context diagrams, the action everything happens in and the two types, as far as this project lacks them. An older project, made in another way, is left as it is. -> [{ what, words, add }] */
const SET = [['notes', 'doc:SD'], ['needs', 'new'], ['requirements', 'new'], ['system', 'new'], ['system', 'doc:SUBSYS'], ['checks', 'new'], ['checks', 'doc:VR.2'], ['checks', 'doc:VR.3'], ['tests', 'new']], TYPES = [['Scenario', 'Action'], ['Selected Component', 'Asset']];
function lacking(app) {
  const { g, S } = app.ctx, { std, own, ownLabel } = window.Chain, { Draft } = window; if (!g.strict) return [];
  const has = re => app.ctx.items.some(e => re.test(std(e.number).trim())), put = (cls, number, name) => Draft.add({ classId: S.classId(cls), number, name });
  const docs = SET.filter(([kind, of]) => kind === 'tests' ? app.grouped(kind) && !g.plan() : !like(app, kind, of).length && !called(app, usual(app, kind, of))).map(([kind, of]) => ({ what: 'doc', words: `${app.newDocNumber(kind, of)} ${usual(app, kind, of)}`, add: () => app.ensureDoc(kind, of) }));
  const frames = window.Diagrams.CONTEXT.map((name, i) => [own(`OCD.${i + 1}`), name, new RegExp(`^OCD\\.${i + 1}$`, 'i')]).filter(f => !has(f[2])).map(([number, name]) => ({ what: 'frame', words: `${number} ${name}`, add: () => put('Asset', number, name) }));
  const top = has(/^ACT\.\d+$/i) ? [] : [{ what: 'top', words: own('ACT.1'), add: name => put('Action', own('ACT.1'), name) }];
  const types = TYPES.map(([name, cls]) => [ownLabel(name), S.classId(cls), cls, name]).filter(([name, id, , was]) => S.label(was, id) == null && !Draft.data().label.some(l => l.name === name && l.classId === id)).map(([name, id, cls]) => ({ what: 'type', words: `The type "${name}" for ${cls} items`, add: () => Draft.label(name, id) }));
  return [...docs, ...frames, ...top, ...types];
}
/* One line with what is missing and the button that adds it all, or null when nothing is. */
function startLine(app) {
  const l = lacking(app), n = what => l.filter(x => x.what === what).length; if (!l.length) return null;
  const said = [n('doc') && count(n('doc'), 'document'), n('frame') && count(n('frame'), 'context diagram'), n('top') && window.Chain.own('ACT.1'), n('type') && count(n('type'), 'type')].filter(Boolean);
  return el('div', { id: 'set-up' }, el('p', { className: 'small', textContent: `Every project starts with these, and this one doesn't have them yet: ${window.Kit.andList(said)}.` }), wordBtn('plus', 'Set up project', () => setUp(app), { id: 'set-up-open' }));
}
/* All of it in one press. Only the name of the action is the team's to choose. */
function setUp(app) {
  const l = lacking(app), top = l.find(x => x.what === 'top'), d = dialog('hm-new', 'Set up project'), err = el('p', { className: 'bad', attrs: { role: 'alert' } }), name = el('input', { type: 'text', dir: 'auto', maxLength: 200, placeholder: 'Example: Run the loading bay', oninput: () => { err.textContent = ''; } });
  const add = () => {
    if (top && !name.value.trim()) { err.textContent = `Name ${top.words} first.`; return name.focus(); }
    window.Draft.batch(() => l.forEach(x => x.add(name.value.trim())));
    d.close(); app.refresh(); app.announce(`Added ${l.length} to draft.`);
  };
  name.onkeydown = ev => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); add(); } };
  d.append(el('h2', { textContent: 'Set up project' }), el('p', { className: 'quiet', textContent: 'The documents start empty. You draw the context diagrams in Innoslate.' }), top ? el('div', { className: 'hm-form' }, field(`Name of ${top.words}`, name), el('p', { className: 'small quiet', textContent: 'The whole job of your system, as a verb and its object. Your scenarios go inside it.' })) : '', err,
    el('ul', { id: 'set-up-list' }, ...l.filter(x => x !== top).map(x => el('li', { dir: 'auto', textContent: x.words }))),
    el('div', { className: 'acts' }, el('button', { type: 'button', className: 'main', textContent: 'Add to draft', onclick: add }), el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() })));
  d.showModal(); if (top) name.focus();
}

/* ---------- from a file to what it says ---------- */
/* The documents with sentences taken from a file. Older projects used "related to" for the same thing. */
const extracts = (g, file) => g.lists.documents.filter(d => d.rels.some(r => r.targetId === file.id));
/* Write down what a recording, a transcript or a photo says. The sentences go in one document that points at the file, and user needs link to the sentences. */
function writeDown(app, file) {
  const have = extracts(app.ctx.g, file)[0], name = nameOf(file);
  window.Kit.several(app, 'notes', null, { doc: have ? have.id : 'new', name: `Extracts from ${name}`, source: file, head: `Write down what ${name} says`, what: 'Copy the sentences that matter, word for word, one per line. User needs link back to them.' });
}
/* What came out of a file: its sentences, and the user needs that rest on them. */
function outcome(g, file) {
  const docs = extracts(g, file), said = g.items.filter(e => g.kind(e) === 'notes' && docs.includes(g.docOf(e))), ids = new Set([file.id, ...said.map(e => e.id)]);
  return { docs, said, needs: g.items.filter(e => g.kind(e) === 'needs' && e.rels.some(r => ids.has(r.targetId))).sort(window.Graph.byNumber) };
}

window.Homes = { lacking, startLine, plan, make, create, kindOf, writeDown, outcome };
})();
