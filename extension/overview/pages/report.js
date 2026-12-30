// The stage report: the story of the project in the words of the team, one text for each section, with the team's own items placed under it.
// The text is kept in Innoslate, one document for each stage (REP.1) and one item for each section (REP.1.2).
(() => {
const { el, count, fmtNum } = window.OverviewUI;
const { title, textOf, pageHead, icon, wordBtn, iconBtn, area, rich, day } = window.Kit;
const Draft = window.Draft;

/* What the dashboard places under a text: [deliverable, which of its tables, columns, one, many, page to fill it in, what a row needs to count].
   The tables are those of "What to hand in", so both always show the same items. */
const has = i => r => !!r[i];
const risks = (id, table) => [id, table, [0, 1, 4, 5], 'risk', 'risks', 'risks'];
/* [stage, gate, name, sections]. A section: [number, title, what to write, what is placed under it, deliverable whose diagrams go in].
   The number says which section an item in Innoslate belongs to, so a number is never given to another section. */
const STAGES = [
  [1, 2, 'Requirements and functions', [
    [1, 'The problem', 'What goes wrong today, for whom, and how do you know?', []],
    [2, 'The people and what they need', 'Who has to live with the system, and what matters most to each of them?', [['1.1', 0, [0, 1, 2], 'stakeholder', 'stakeholders', 'notes'], ['1.1', 1, [0, 1], 'user need', 'user needs', 'needs']]],
    [3, 'The system and what is around it', 'What is part of your system, what is not, and what happens when somebody uses it?', [['1.2', 0, [0, 1, 2], 'person or system around it', 'people and systems around it', 'parts'], ['1.2', 1, [0, 1], 'scenario', 'scenarios', 'scenarios']], '1.2'],
    [4, 'What the system has to do', 'Which requirements shape the design most, and why?', [['1.3', 0, [0, 1, 3], 'stakeholder requirement', 'stakeholder requirements', 'requirements'], ['1.4', 0, [0, 1], 'main function', 'main functions', 'functions']]],
    [5, 'How you will check it', 'How will you show that the system does what people need?', [['1.5', 0, [0, 1, 3, 4], 'planned check', 'planned checks', 'checks', has(2)]]],
  ]],
  [2, 3, 'System concept', [
    [1, 'The concepts you compared', 'Which different designs did you think of, and what did you judge them by?', [['2.2', 0, [0, 1], 'trade study', 'trade studies', 'studies']]],
    [2, 'The concept you chose', 'Which one did you pick, why, and what did you give up for it?', [['2.2', 0, [2, 3], 'decision', 'decisions', 'decisions', has(2)]]],
    [3, 'How the concept works', 'What goes in, what happens to it, and what comes out?', [['2.1', 0, [0, 1], 'input or output', 'inputs and outputs', 'flows'], ['2.1', 1, [0, 1, 2], 'function with a part that does it', 'functions with a part that does them', 'functions', has(2)]], '2.1'],
    [4, 'What could go wrong', 'Which risks worry you most, and what do you do about them?', [risks('2.2', 1)]],
  ]],
  [3, 4, 'First system architecture', [
    [1, 'The parts and how they work together', 'What are the parts, and what passes between them?', [['3.8', 0, [0, 1, 2], 'part', 'parts', 'parts'], ['3.2', 0, [0, 1, 2, 3], 'connection', 'connections', 'connections']], '3.2'],
    [2, 'What each subsystem has to do', 'How did you divide the work, and which requirements are still open?', [['3.5', 0, [0, 1, 3], 'subsystem requirement', 'subsystem requirements', 'system']]],
    [3, 'The components you chose', 'Which components did you compare, and why did you pick these?', [['3.7', 0, [0, 1, 2, 3], 'trade study for components', 'trade studies for components', 'studies']]],
    [4, 'Does the design hold', 'What did your calculations or simulations show? Give the numbers.', []],
    [5, 'How you will check the subsystems', 'What will you test first, and what counts as a pass?', [['3.6', 0, [0, 1, 3, 4], 'planned check', 'planned checks', 'checks', has(2)]]],
    [6, 'The risks that are left', 'Which risks are still open, and what will you do about them?', [risks('3.4', 1)]],
    [7, 'What comes next', 'What will you build and test in the next months, and in what order?', []],
  ]],
];
const MOST = 12, PICTURES = 2;   // a longer list is only counted, because the full table comes later in the file
const DOC = /^REP\.(\d+)$/i, RICH = /<(table|img|ul|ol|a|b|strong|i|em|u|h\d|code|sup|sub|figure)\b/i;
const is = d => DOC.test(d?.number ?? ''), words = html => connector.plain(html), lines = t => t.split('\n').map(l => l.trim()).filter(Boolean);
const numberOf = (stage, n) => `REP.${stage}.${n}`, somebody = by => by || 'Somebody';

/* Who approved a stage and when: { by, date }, or null. The one place that knows, for the page and for the file.
   Where an approval is recorded is not decided yet, so nobody has. With an answer, the text of that stage can only be read. */
const approved = (app, stage) => null;

/* ---------- two people, one text ---------- */
/* Where the lines of a are found again in b, in order. -1: gone. */
function follow(a, b) {
  const len = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0)), at = new Array(a.length).fill(-1);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  for (let i = 0, j = 0; i < a.length && j < b.length;) if (a[i] === b[j]) at[i++] = j++; else len[i + 1][j] >= len[i][j + 1] ? i++ : j++;
  return at;
}
/* Both changes in one text when they are in different paragraphs, or null when a person has to choose. */
function merge(base, mine, theirs) {
  const m = follow(base, mine), t = follow(base, theirs), out = [], same = (a, b) => a.join('\n') === b.join('\n');
  const pick = (b, x, y) => same(x, b) || same(x, y) ? y : same(y, b) ? x : null;
  let i = 0, j = 0, k = 0;
  for (let n = 0; n <= base.length; n++) {
    if (n < base.length && (m[n] < 0 || t[n] < 0)) continue;
    const b = base.slice(i, n), x = mine.slice(j, n < base.length ? m[n] : undefined), y = theirs.slice(k, n < base.length ? t[n] : undefined);
    const both = pick(b, x, y) ?? (b.length === x.length && b.length === y.length ? b.map((p, z) => pick([p], [x[z]], [y[z]])) : [null]);
    if (both.includes(null)) return null;
    out.push(...both.flat()); if (n < base.length) out.push(base[n]);
    i = n + 1; j = m[n] + 1; k = t[n] + 1;
  }
  return out;
}
const entry = id => Draft.data().update.find(u => u.id === id);
const forget = u => { delete u.set.html; delete u.base; delete u.clash; delete u.joined; if (!Object.keys(u.set).length) { const d = Draft.data(); d.update = d.update.filter(x => x !== u); } };
/* A new item for a section, filed in the document of its stage. The document is made with the first section. */
function put(S, items, number, name, html) {
  const at = number.replace(/\.\d+$/, ''), find = l => l.find(e => e.number === at), artifact = S.classId('Artifact'), rel = S.relation('sourced by').id;
  const doc = find(items)?.id ?? find(Draft.data().create)?.key ?? Draft.add({ classId: artifact, number: at, name: `Stage ${DOC.exec(at)[1]} report`, labelIds: [S.label('Project Management Plan Document', artifact)].filter(Boolean), fixed: true });   // without a document label Innoslate does not list it
  const key = Draft.add({ classId: S.classId('Statement'), number, name, html, fixed: true });
  Draft.link(key, rel, doc, S.back(rel), true);
}
/* Before the draft is laid over the project: puts it on top of what teammates saved in the meantime. A paragraph only one of them changed is taken from that one.
   Where both changed the same words, their text waits beside the student's (clash) and nothing is saved until somebody chose. */
function settle(m) {
  const d = Draft.data(), S = m.schema, taken = d.create.filter(c => c.fixed).map(c => [c, m.items.find(e => e.number === c.number && e.classId === c.classId)]).filter(x => x[1]);
  if (!taken.length && !d.update.some(u => 'base' in u)) return;
  const byId = new Map(m.items.map(e => [e.id, e]));
  Draft.batch(() => {
    /* A teammate started the same section, or the same document, first: go on in theirs. */
    for (const [c, e] of taken) {
      d.create = d.create.filter(x => x !== c);
      for (const l of d.link) for (const k of ['a', 'b']) if (l[k] === c.key) l[k] = e.id;
      if (!is(c)) { d.link = d.link.filter(l => l.a !== e.id || !l.quiet); d.update = [...d.update.filter(u => u.id !== e.id), { id: e.id, version: e.version, set: { html: c.html }, base: '' }]; }
    }
    for (const u of d.update.filter(u => 'base' in u)) {
      const e = byId.get(u.id), mine = u.set.html;
      if (!e) { d.update = d.update.filter(x => x !== u); if (words(mine)) put(S, m.items, u.at ?? numberOf(1, 1), u.name ?? '', mine); continue; }   // they deleted it: the text stays, as a new section
      if (e.html === u.base) { delete u.clash; continue; }
      if (words(mine) === words(e.html)) { forget(u); continue; }
      if (u.clash?.html === e.html) continue;
      const both = RICH.test(e.html) ? null : merge(lines(words(u.base)), lines(words(mine)), lines(words(e.html)));
      if (!both) { u.clash = { html: e.html, by: somebody(e.modifiedBy) }; continue; }
      u.base = e.html; u.joined = somebody(e.modifiedBy); delete u.clash; u.set.html = connector.toHtml(both.join('\n'));
      if (words(u.set.html) === words(e.html)) forget(u);
    }
  }, false);
}
/* What still has to be chosen before a save: { say, button, go }, or null. */
function held(app) {
  const u = Draft.data().update.find(u => u.clash), e = u && app.ctx.g.byId.get(u.id);
  return e ? { say: `${u.clash.by} also changed "${e.name}" while you were writing. Nothing is saved yet and both texts are kept. Choose what stays, then save.`, button: 'Compare the two texts', go: () => open(app, e) } : null;
}

/* ---------- what is there ---------- */
const mine = (app, stage) => app.ctx.items.filter(e => new RegExp(`^REP\\.${stage}\\.\\d`, 'i').test(e.number) && app.ctx.g.kind(e) === 'report').sort((a, b) => window.Kit.byNumber(a, b) || (Draft.isNew(a.id) ? 1 : a.id - b.id));
/* The sections of a stage: { number, name, ask, adds, pics, items }. items is a list, because two people can save the same new section at the same moment, and both texts have to show.
   Text under a number that is no section, made in Innoslate itself, comes last. */
function sectionsOf(app, [stage, , , list]) {
  const all = mine(app, stage), out = list.map(([n, name, ask, adds, pics]) => { const number = numberOf(stage, n); return { number, name, ask, adds, pics, items: all.filter(e => e.number.toUpperCase() === number) }; }), known = new Set(out.flatMap(s => s.items));
  return [...out, ...all.filter(e => !known.has(e) && textOf(e)).map(e => ({ number: e.number, name: e.name || e.number, ask: '', adds: [], items: [e] }))];
}
const written = s => s.items.some(e => textOf(e) || RICH.test(e.html));
const progress = list => `${fmtNum(list.filter(written).length)} of ${count(list.length, 'section')} written`;
/* The items for a section, read from the tables of "What to hand in": { one, many, view, head, rows, from }. */
const deliverables = app => new Map(window.Handin.work(app).flatMap(([, l]) => l.map(d => [d.id, d])));
const tables = (work, s) => s.adds.map(([id, i, cols, one, many, view, keep = () => true]) => { const [, head, rows] = work.get(id).copy()[i], seen = new Set(); return { one, many, view, from: id, head: cols.map(c => head[c]), rows: rows.filter(keep).map(r => cols.map(c => r[c])).filter(r => !seen.has(r.join('\n')) && seen.add(r.join('\n'))) }; });
const drawings = (work, s) => s.pics ? (work.get(s.pics).pics ?? []).slice(0, PICTURES) : [];

/* ---------- the file ---------- */
/* The text of every stage up to this one, for the front of a file. appendix: where the full table of a deliverable is in that file, as a Map. */
async function story(app, upTo, appendix = new Map()) {
  const work = deliverables(app), out = [];
  for (const st of STAGES.filter(x => x[0] <= upTo)) {
    const yes = window.Report.approved(app, st[0]), parts = [];
    for (const s of sectionsOf(app, st)) {
      const under = tables(work, s).filter(t => t.rows.length), pictures = (await Promise.all(drawings(work, s).map(async ([e, key]) => { const src = await connector.picture(key).catch(() => null); return src && { src, words: title(e) }; }))).filter(Boolean);
      if (!written(s) && !under.length && !pictures.length) continue;
      const texts = s.items.filter(e => textOf(e) || RICH.test(e.html)).map(e => RICH.test(e.html) ? { html: e.html } : { text: textOf(e), story: true });
      parts.push({ ...(texts[0] ?? {}), title: s.name }, ...texts.slice(1), ...(pictures.length ? [{ pictures }] : []));
      for (const t of under) { const say = `The project has ${count(t.rows.length, t.one, t.many)}.`; parts.push(t.rows.length > MOST ? { text: `${say} The full list is in ${appendix.get(t.from) ?? 'Innoslate'}.` } : { text: say, head: t.head, rows: t.rows }); }
    }
    if (parts.length) out.push({ part: `Stage ${st[0]}: ${st[2].toLowerCase()}`, text: yes ? `Approved by ${yes.by} on ${day(yes.date)}.` : '' }, ...parts);
  }
  return out;
}
/* The report as one line in the window of a gate file. */
function line(app, gate, ready) {
  const st = STAGES.find(x => x[1] === gate), list = sectionsOf(app, st), n = list.filter(written).length, some = STAGES.some(x => x[0] <= st[0] && sectionsOf(app, x).some(written));
  const l = { id: 'report', able: some, on: some, sections: appendix => story(app, st[0], appendix) };
  l.box = el('input', { type: 'checkbox', checked: some, disabled: !some, onchange: () => { l.on = l.box.checked; ready(); } });
  l.node = el('li', { className: some ? '' : 'off', attrs: { 'data-line': 'report' } }, el('label', {}, l.box, el('span', {}, 'Stage report', el('span', { className: `small ${!some ? 'quiet' : n < list.length ? 'warn' : 'good'}`, textContent: some ? `${progress(list)}.${st[0] > 1 ? ' The earlier stages go in front of it.' : ''} The lists you tick become its appendices.` : 'Nothing written yet. Write it under "Stage report".' }))));
  return l;
}

/* ---------- writing ---------- */
let typing = null;   // the section somebody is typing in: one visit is one step to undo
function write(app, s, e, value) {
  if (window.Report.approved(app, Number(s.number.split('.')[1]))) return;
  const html = connector.toHtml(value), step = typing !== s.number, before = Draft.data().create.length; typing = s.number;
  if (!e && !html) return;
  Draft.batch(() => {
    if (!e) return put(app.ctx.S, app.model.items, s.number, s.name, html);
    if (Draft.isNew(e.id)) {
      if (html) return Draft.edit(e, { html });
      const doc = Draft.data().link.find(l => l.a === e.id)?.b; Draft.drop(e.id);   // emptied again: nothing to add, and no document without a section
      if (Draft.isNew(doc) && !Draft.data().link.some(l => l.b === doc)) Draft.drop(doc);
      return;
    }
    const saved = app.model.items.find(x => x.id === e.id); Draft.edit(saved, { html });
    const u = entry(e.id); u.base ??= saved.html; u.at = s.number; u.name = s.name;
    if (!u.clash && words(html) === words(saved.html)) forget(u);
  }, step);
  app.wrote(before !== Draft.data().create.length);
}
/* From a list, a search or a comment to the section itself. */
function open(app, item, more = {}) {
  if (more?.focus === 'comments' && !Draft.isNew(item.id)) { const d = window.Kit.dialog('wide', `Comments on ${title(item)}`); d.append(el('h2', { textContent: title(item) }), window.Kit.commentsBox(app, item), el('div', { className: 'acts' }, el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() }))); return d.showModal(); }
  const stage = Number(/^REP\.(\d+)/i.exec(item.number)?.[1]); if (STAGES.some(x => x[0] === stage)) (app.state.report ??= {}).stage = stage;
  app.go('report');
  const box = document.getElementById(`rp-${item.number.toUpperCase()}`); box?.scrollIntoView({ block: 'center' }); box?.querySelector('textarea, button')?.focus({ preventScroll: true });
}

/* ---------- the page ---------- */
/* The two texts of one section, and the choice between them. */
function clash(app, s, e, u) {
  const { by, html } = u.clash, plainText = !RICH.test(html), theirs = words(html), own = lines(words(u.set.html));
  const choose = (value, say) => { typing = null; Draft.batch(() => { const x = entry(e.id); x.base = html; delete x.clash; if (value === null) forget(x); else x.set.html = connector.toHtml(value); }); app.refresh(); app.announce(say); document.getElementById(`rp-t-${s.number}`)?.focus(); };
  return el('div', { className: 'rp-clash', attrs: { role: 'group', 'aria-label': `Two texts for ${s.name}` } }, el('p', { className: 'warn', textContent: `${by} also changed this section while you were writing. Your text is in the box above. This is theirs, with their new words in bold:` }),
    plainText ? el('div', { className: 'rp-theirs', dir: 'auto' }, window.Office.marked(theirs, words(u.base), 'b')) : el('div', { className: 'rp-theirs rich' }, rich(html)),
    el('div', { className: 'rp-acts' }, plainText ? el('button', { type: 'button', className: 'main', textContent: 'Keep both texts', onclick: () => choose([theirs, ...own.filter(p => !lines(theirs).includes(p))].join('\n'), 'Both texts are in the box now. Read them once more, then save.') }) : null,
      el('button', { type: 'button', textContent: 'Use only my text', onclick: () => choose(words(u.set.html), 'Your text stays.') }), el('button', { type: 'button', textContent: 'Use only theirs', onclick: () => choose(null, `The text of ${by} stays.`) })));
}
function section(app, s, work, frozen, changed) {
  const say = el('p', { className: 'status' }), box = el('article', { className: 'panel rp', id: `rp-${s.number}`, attrs: { 'aria-labelledby': `rp-h-${s.number}` } }), known = e => e && !Draft.isNew(e.id);
  const tell = on => { say.className = `status ${on ? 'good' : 'warn'}`; say.textContent = on ? 'Written' : 'Not written yet'; }; tell(written(s));
  const first = s.items[0];
  box.append(el('div', { className: 'sechead' }, el('h3', { id: `rp-h-${s.number}`, dir: 'auto', textContent: s.name }), el('div', { className: 'rp-side' }, say, known(first) ? iconBtn('comment', `Comment on ${s.name}`, () => window.Comments.write(app, { item: first }), { tip: 'Comment' }) : null)));
  for (const [i, e] of (s.items.length ? s.items : [null]).entries()) {
    const u = known(e) && entry(e.id), id = `rp-t-${s.number}${i ? '-' + i : ''}`;
    if (i) box.append(el('p', { className: 'warn', textContent: 'Two people saved this section at the same moment, so it has a second text. Move what you want to keep into one box, then empty the other.' }));
    if (frozen || e && RICH.test(e.html)) {
      box.append(...[s.ask && !i ? el('p', { className: 'rp-ask', textContent: s.ask }) : null, e ? el('div', { className: 'rp-text rich', dir: 'auto' }, rich(e.html)) : null, frozen ? null : el('p', { className: 'small quiet' }, 'This text has formatting that was made in Innoslate. ', el('button', { type: 'button', className: 'ref', textContent: 'Change it there', onclick: () => app.openIn(e) }))].filter(Boolean));
      continue;
    }
    let now = e; const text = area(e ? textOf(e) : '', { id, className: 'main-text rp-box', rows: 4, attrs: i ? { 'aria-label': `Second text of ${s.name}` } : {} });
    /* The first letter makes the item, so later ones have to find it. */
    text.addEventListener('input', () => { write(app, s, now, text.value); const list = mine(app, s.number.split('.')[1]).filter(x => x.number.toUpperCase() === s.number.toUpperCase()); if (!now || Draft.isNew(now.id)) now = list.find(x => Draft.isNew(x.id)) ?? null; tell(!!text.value.trim()); changed(s, !!text.value.trim()); });
    text.addEventListener('blur', () => { typing = null; });
    box.append(...[s.ask && !i ? el('label', { className: 'rp-ask', htmlFor: id, textContent: s.ask }) : null, text, u?.clash ? clash(app, s, e, u) : null, u?.joined ? el('p', { className: 'small good', textContent: `${u.joined} changed another paragraph here in the meantime. Their change is in this text too.` }) : null].filter(Boolean));
  }
  /* What is placed under the text by itself, and what is missing for that. */
  const under = tables(work, s), there = under.filter(t => t.rows.length), pics = drawings(work, s), byNumber = new Map(app.ctx.g.shown.filter(e => e.number).map(e => [e.number, e]));
  const adds = [...there.map(t => count(t.rows.length, t.one, t.many)), ...(pics.length ? [count(pics.length, 'diagram')] : [])];
  if (adds.length) box.append(el('details', { className: 'rp-adds' }, el('summary', { textContent: `Added under your text: ${window.Kit.andList(adds)}` }), ...there.map(t => el('div', {}, el('p', { className: 'flabel', textContent: t.many[0].toUpperCase() + t.many.slice(1) }),
    t.rows.length > MOST ? el('p', { className: 'quiet' }, `More than ${MOST}, so the report only gives the number and says where the full list is. `, el('button', { type: 'button', className: 'ref', textContent: 'Open them here', onclick: () => app.go(t.view) }))
      : el('ul', {}, ...t.rows.map(([a, ...rest]) => { const e = byNumber.get(a) ?? byNumber.get(String(a).split(' ')[0]); return el('li', { dir: 'auto' }, e ? el('button', { type: 'button', className: 'ref', textContent: a, onclick: () => app.edit(e) }) : a, ` ${rest.filter(Boolean).join('. ')}`); })))),
    pics.length ? el('p', { textContent: `Diagram of ${window.Kit.andList(pics.map(([e]) => title(e)))}.` }) : null));
  const missing = under.filter(t => !t.rows.length), nodraw = s.pics && !pics.length;
  if (missing.length || nodraw) box.append(el('p', { className: 'small rp-missing' }, el('span', { className: 'warn', textContent: `Not in the project yet: ` }), ...[...missing.map(t => [t.many, t.view]), ...(nodraw ? [['a diagram', 'diagrams']] : [])].flatMap(([name, view], i, l) => [i ? (i === l.length - 1 ? ' and ' : ', ') : null, el('button', { type: 'button', className: 'ref', textContent: name, onclick: () => app.go(view) })]), '.'));
  if (!s.adds.length && !s.pics && s.ask) box.append(el('p', { className: 'small quiet', textContent: 'Nothing is added here. This section is only your words.' }));
  return box;
}

window.Views.report = (host, app) => {
  typing = null;
  const st = app.state.report ??= {}, lists = new Map(STAGES.map(x => [x[0], sectionsOf(app, x)]));
  if (!lists.has(st.stage)) st.stage = (STAGES.find(x => lists.get(x[0]).some(s => !written(s))) ?? STAGES[0])[0];
  const stage = STAGES.find(x => x[0] === st.stage), list = lists.get(st.stage), yes = window.Report.approved(app, st.stage), work = deliverables(app), done = new Map(list.map(s => [s, written(s)]));
  const tally = el('p', { className: 'quiet', attrs: { role: 'status' } }), draw = () => { tally.textContent = `${fmtNum([...done.values()].filter(Boolean).length)} of ${count(list.length, 'section')} written. It goes into the file for Gate ${stage[1]}${st.stage > 1 ? `, after the text of ${st.stage === 2 ? 'stage 1' : 'stages 1 and 2'}` : ''}.`; };
  const file = async format => window.Office.save(format, window.Office.explain(app, { name: `Stage ${st.stage} report`, project: app.ctx.project, sections: await story(app, st.stage) }));
  host.append(pageHead('Stage report', 'Tell the story of your project, for somebody who has never heard of it. You write the sentences. The dashboard adds your own lists and diagrams under them.', window.Office.pick('Download', 'download', [['pdf', 'PDF'], ['docx', 'Word']], file)),
    el('section', { className: 'panel', attrs: { 'aria-labelledby': 'rp-h' } }, el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Stage' } }, ...STAGES.map(([n]) => el('button', { type: 'button', id: `rp-s-${n}`, textContent: `Stage ${n}`, onclick: () => { st.stage = n; app.refresh(); app.announce(`Showing stage ${n}.`); }, attrs: { 'aria-pressed': String(n === st.stage) } }))),
      el('div', {}, el('h2', { id: 'rp-h', textContent: `Stage ${st.stage}: ${stage[2].toLowerCase()}` }), tally),
      el('p', { className: 'small quiet', textContent: yes ? `Approved by ${yes.by} on ${day(yes.date)}. This text can only be read now.` : 'A stage cannot be approved here yet, because the course has not decided who does that and where. Until then everybody in your team can change this text.' })),
    ...list.map(s => section(app, s, work, !!yes, (x, on) => { done.set(x, on); draw(); })));
  draw();
};
window.Report = { is, settle, held, open, line, approved, merge };
})();
