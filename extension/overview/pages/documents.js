// Documents, files, and everything a student hands in: tables for Excel, a printable report and a full copy.
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { CHAIN, KINDS, rank, wordsOf } = window.Chain;
const { title, short, nameOf, textOf, mark, pageHead, row, rich, refs, csv, download, relId, andList } = window.Kit;

/* A file that somebody speaks or writes in. The next step for it is to write down what it says. */
const SPOKEN = /\.(txt|md|docx?|pdf|vtt|srt|m4a|mp3|wav|ogg|aac|mp4|mov|webm|mkv)\b|interview|transcript|recording|meeting|minutes|\b(INT|MIN|AUD)_/i;
const known = new Map();   // file key -> what Innoslate says about it, for as long as the page is open
const sizeOf = n => n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} KB` : `${n} bytes`;

/* What a document holds, by stage: Map(document -> Map(kind -> number of items)) */
function contents(g) { const out = new Map(); for (const e of g.items) { const d = g.docOf(e); if (!d || d === e) continue; const m = out.get(d) ?? out.set(d, new Map()).get(d), k = g.kind(e); m.set(k, (m.get(k) ?? 0) + 1); } return out; }

function documents(host, app) {
  const { g, S } = app.ctx, fileProp = S.property('File', S.classId('Artifact')), inside = contents(g);
  host.append(pageHead('Documents and files'));

  const main = d => [...(inside.get(d) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0] ?? window.Homes.kindOf(g, d), place = d => { const i = rank(main(d)); return i < 0 ? CHAIN.length : i; };
  const numbers = g.lists.documents.map(d => d.number).filter(Boolean), twice = new Set(numbers.filter((n, i) => numbers.indexOf(n) !== i));
  const sub = (d, k) => k === 'system' && g.docLevel(d) === 3 ? 'sub' : '';   // "subsystem requirements"
  const copyOf = d => { const m = window.Office.menu(format => whole(app, d, format)); m.querySelector('button').setAttribute('aria-label', `Download ${title(d)}`); return m; };
  const docs = el('section', { className: 'panel' }, el('div', { className: 'sechead' }, el('h2', { className: 'panel-head' }, window.Kit.icon('documents'), 'Documents'), window.Kit.wordBtn('plus', 'New document', () => window.Homes.create(app), { id: 'new-doc' })), g.lists.documents.length
    ? el('div', { className: 'rows' }, ...[...g.lists.documents].sort((a, b) => place(a) - place(b) || g.byLevel(a, b)).map(d => {
      const m = [...(inside.get(d) ?? [])].sort((a, b) => b[1] - a[1]), kind = m[0] && g.pageFor(m[0][0], g.items.filter(e => g.docOf(e) === d && g.kind(e) === m[0][0])), holds = main(d), who = g.strict && g.namesPeople(d), K = who ? wordsOf('people') : KINDS[holds]?.doc ? KINDS[holds] : null, listed = who ? window.Stakeholders.read(d.html)?.rows.length : 0;
      return row({ id: d.id, name: [el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(d), onclick: () => app.open(d), attrs: { 'aria-label': `Open ${title(d)}` } }), mark(d)],
        main: [el('p', { className: 'small quiet', textContent: listed ? count(listed, 'stakeholder') : m.length ? andList(m.map(([k, n]) => k === 'headings' && g.isSuite(d) ? count(n, 'group') : count(n, sub(d, k) + KINDS[k].one, sub(d, k) + KINDS[k].many))) : K ? `Empty. It's for ${sub(d, holds) + K.many}.` : 'Empty' }), twice.has(d.number) ? el('p', { className: 'small warn', textContent: `Another document has the number ${d.number} too` }) : null],
        acts: [g.strict && window.Sdg.homes(app).includes(d) ? plainBtn('SDG mapping', () => window.Sdg.open(app, d), `SDG mapping in ${title(d)}`) : null, m.length ? copyOf(d) : null, K ? window.Kit.iconBtn('plus', `Add ${sub(d, holds)}${K.one} to ${title(d)}`, () => app.create(holds, [], undefined, d.id), { tip: `Add ${sub(d, holds)}${K.one}`, className: m.length || listed ? '' : 'go', attrs: { 'data-first': '' } }) : null, listed ? plainBtn('Show list', () => app.go('people'), `Show the list in ${title(d)}`) : kind && window.Views[kind] ? plainBtn('Show items', () => { app.state[kind] = { filter: 'all', query: '', doc: String(d.id) }; app.go(kind); }, `Show items in ${title(d)}`) : null, window.Draft.isNew(d.id) ? null : plainBtn('Open in Innoslate', () => app.openIn(d), `Open ${title(d)} in Innoslate`)] });
    }))
    : el('p', { className: 'quiet', textContent: 'No documents yet. Your first user need or requirement makes one for you, or press New document.' }),
    window.Homes.startLine(app),
    g.lists.documents.length ? el('p', { className: 'small quiet', textContent: 'For ReqIF exports and baselines, open a document in Innoslate and look under Reports and More.' }) : null);

  /* files */
  const pick = el('input', { type: 'file', multiple: true, hidden: true, id: 'pick-file' }), say = el('div', { className: 'small', attrs: { role: 'status' } }), add = window.Kit.wordBtn('upload', 'Upload files', () => pick.click(), { className: 'main', id: 'upload' });
  const files = el('section', { className: 'panel drop' }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { className: 'panel-head' }, window.Kit.icon('files'), 'Files'), el('p', { className: 'quiet', textContent: 'Drop or upload recordings, transcripts, drawings, photos, datasheets or test videos. Write down what a recording or transcript says, and link the others to what they prove.' })), add), pick, say);
  const list = el('div', { className: 'rows' }), all = g.lists.files; files.append(list);
  const write = e => window.Homes.writeDown(app, e), proves = ['source of', 'referenced by'].map(n => relId(S, n));   // the second is how older projects link a file
  const draw = () => list.replaceChildren(...all.map(e => {
    const from = window.Homes.outcome(g, e), key = e.attrs[fileProp], f = key && known.get(key), name = f?.name && f.name !== e.name ? f.name : '';
    return row({ id: e.id, name: [el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.open(e), attrs: { 'aria-label': `Open ${title(e)}` } }), mark(e)], text: textOf(e) === nameOf(e) ? '' : textOf(e),
      main: [name || f?.size ? el('p', { className: 'small quiet', textContent: [name, f?.size ? sizeOf(f.size) : ''].filter(Boolean).join(', ') }) : null, refs(app, 'Evidence for', [...new Set(e.rels.filter(r => proves.includes(r.relationId)).map(r => g.byId.get(r.targetId)))].filter(t => t && g.kind(t) !== 'documents')), refs(app, 'Written down in', from.docs), !from.docs.length && SPOKEN.test(`${name} ${e.name}`) ? el('p', { className: 'small' }, plainBtn('Write down what it says', () => write(e), `Write down what ${title(e)} says`)) : null, from.said.length ? refs(app, 'User needs from it', from.needs) ?? el('p', { className: 'small' }, plainBtn('Write user needs from it', () => toNeeds(app, from.said), `Write user needs from ${title(e)}`)) : null],
      acts: [key ? plainBtn('Download', () => connector.download(key, f?.name ?? nameOf(e)).catch(x => say.replaceChildren(el('p', { className: 'bad', textContent: connector.saying(x) }))), `Download ${f?.name ?? title(e)}`) : el('span', { className: 'small quiet', textContent: 'No file attached' }), plainBtn(key ? 'Replace file' : 'Attach file', () => { const one = el('input', { type: 'file' }); one.onchange = () => one.files[0] && send([one.files[0]], e); one.click(); }, `${key ? 'Replace' : 'Attach'} file for ${title(e)}`),
        from.docs.length || !SPOKEN.test(`${name} ${e.name}`) ? window.Kit.iconBtn('notes', `Write down what ${title(e)} says`, () => write(e), { tip: from.docs.length ? 'Write down more of it' : 'Write down what it says' }) : null, from.needs.length ? window.Kit.iconBtn('needs', `Write user needs from ${title(e)}`, () => toNeeds(app, from.said), { tip: 'Write more user needs from it' }) : null] });
  }), ...(all.length ? [] : [el('p', { className: 'quiet', textContent: 'No files yet.' })]));
  draw();
  const missing = all.map(e => e.attrs[fileProp]).filter(k => k && !known.has(k));
  if (missing.length) connector.fileInfo([...new Set(missing)]).then(m => { for (const [k, f] of m) known.set(k, f); if (list.isConnected) draw(); }).catch(() => {});   // the list still works without names and sizes

  /* A file for an item that is here already. New ones go through their own window. */
  async function send(chosen, onto) {
    const queue = [...chosen], bad = [], keys = []; add.disabled = true;
    for (const [i, f] of queue.entries()) {
      say.replaceChildren(el('p', { textContent: `Uploading ${queue.length > 1 ? `${i + 1} of ${queue.length}: ` : ''}${f.name}` }));
      try { const key = await connector.upload(f); known.set(key, { name: f.name, size: f.size }); keys.push([key, f]); } catch (e) { bad.push(connector.saying(e, `Couldn't upload ${f.name}.`)); }
    }
    add.disabled = false; pick.value = '';
    if (keys.length) window.Draft.batch(() => { for (const [key] of keys) window.Draft.edit(app.ctx.g.byId.get(onto.id) ?? onto, { attrs: { [fileProp]: key } }); });
    app.refresh();
    const now = document.querySelector('.drop [role=status]');
    now?.replaceChildren(...(keys.length ? [el('p', { textContent: `${count(keys.length, 'file')} uploaded. Press "Preview and save" to add ${keys.length === 1 ? 'it' : 'them'} to the project.` })] : []), ...bad.map(m => el('p', { className: 'bad', textContent: m })));
  }
  pick.onchange = () => { const chosen = [...pick.files]; pick.value = ''; if (chosen.length) window.Files.open(app, { files: chosen }); };
  files.ondragover = ev => { if ([...ev.dataTransfer.types].includes('Files')) { ev.preventDefault(); files.classList.add('over'); } };
  files.ondragleave = ev => { if (!files.contains(ev.relatedTarget)) files.classList.remove('over'); };
  files.ondrop = ev => { ev.preventDefault(); files.classList.remove('over'); if (ev.dataTransfer.files.length) window.Files.open(app, { files: [...ev.dataTransfer.files] }); };

  const held = g.lists.documents.filter(d => inside.get(d)?.size).sort((a, b) => place(a) - place(b)), one = window.Kit.select(held.map(d => [d.id, title(d)]), app.state.copy ?? held[0]?.id, { onchange: ev => { app.state.copy = ev.target.value; }, attrs: { 'aria-label': 'Document to download' } });
  const line = (name, what, ...buttons) => el('div', { className: 'next-row' }, el('div', { className: 'next-copy' }, el('h3', { textContent: name }), el('p', { className: 'small quiet next-note', textContent: what })), el('div', { className: 'row-acts' }, ...buttons));
  const copies = el('section', { className: 'panel exports' }, el('h2', {}, window.Kit.icon('download'), 'Exports'),
    window.Draft.size() ? el('p', { className: 'small warn', textContent: 'The files you download include your draft changes.' }) : null,
    held.length ? line('One document', 'The PDF and Word copies explain how to read them, for somebody who has never used Innoslate.', one, window.Office.menu(format => whole(app, held.find(d => String(d.id) === one.value), format))) : null,
    line('Project report', 'Every stage, the traceability table, test results, risks and trade studies in one document.', window.Kit.iconBtn('print', 'Print project report', () => window.Kit.printCopy(report(app)), { tip: 'Print' }), window.Kit.copyIcon('project report', () => report(app))),
    line('Traceability table', 'Each user need with its requirements, functions, parts, checks, tests and validation.', window.Kit.copyIcon('traceability table', () => oneTable(app, 'Traceability table', traceTable(g)))),
    line('All items', 'Number, name, text, document, status, and links for every item in the project.', window.Kit.copyIcon('all items', () => oneTable(app, 'All items', itemTable(app.ctx)))),
    line('JSON backup', "All project data from Innoslate. Uploaded files aren't included.", window.Kit.iconBtn('download', 'Download JSON backup', () => download('Project copy.json', JSON.stringify({ project: app.ctx.project, made: new Date().toISOString(), items: app.ctx.items.map(({ draft, ...e }) => e) }, null, 1), 'application/json'), { tip: 'Download' })));
  host.append(el('div', { className: 'halves' }, docs, files), copies);
}

const HEADS = [...CHAIN.slice(0, 7).map(k => KINDS[k].title), 'Test result', 'Validation'];
const traceTable = g => [HEADS, ...g.traceRows().map(r => [...CHAIN.slice(0, 7).map(k => r[k].map(title).join('; ')), r.tests.map(g.sayResult).join('; '), r.validation.map(e => `${title(e)}: ${g.sayResult(e)}`).join('; ')])];
const itemTable = ({ g, S, items }) => [['Number', 'Name', 'Text', 'Stage or type', 'Class', 'Types', 'Document', 'Status', 'Links'], ...[...items].sort(window.Graph.byNumber).map(e => [e.number, e.name, textOf(e), KINDS[g.kind(e)].title, S.className(e.classId), g.labels(e).map(window.Chain.ownLabel).join('; '), g.docOf(e) ? title(g.docOf(e)) : '', g.attr(e, 'Status') ?? '', e.rels.map(r => { const t = g.byId.get(r.targetId); return t ? `${S.relationName(r.relationId)} ${short(t)}` : ''; }).filter(Boolean).join('; ')])];

/* The user needs page, with the sentences of one file in view. */
function toNeeds(app, said) {
  app.state.needs = { ...app.state.needs, filter: 'all', query: '', doc: 'all', src: 'notes', view: 'linked', idle: true, shown: 1e4, compose: null };
  app.go('needs'); requestAnimationFrame(() => document.querySelector(`.src-card[data-id="${CSS.escape(String(said.sort(window.Graph.byNumber)[0].id))}"]`)?.scrollIntoView({ block: 'center' }));
}

/* The whole project in one document. */
function report(app) {
  const { g, project } = app.ctx, to = window.Office.onward(app), names = l => l.map(short).join(', '), sections = [{ title: 'Project summary', html: el('ul', {}, ...g.overall().map(s => el('li', { textContent: window.Chain.sayStep(s) }))).outerHTML }];
  const part = (name, head, rows) => rows.length && sections.push({ title: name, head, rows }), sayBoth = e => textOf(e) && textOf(e) !== e.name ? `${e.name}. ${textOf(e)}` : e.name;
  for (const k of CHAIN) {
    const test = k === 'tests' || k === 'validation';
    part(KINDS[k].title, ['Number', 'Text', ...(rank(k) ? ['Comes from'] : []), 'Goes to', ...(test ? ['Result', 'Actual result'] : [])], g.lists[k].map(e => [e.number, KINDS[k].nameExample ? sayBoth(e) : textOf(e) || e.name, ...(rank(k) ? [names(g.comesFrom(e))] : []), names(to(e)), ...(test ? [g.sayResult(e), g.result(e).actual] : [])]));
  }
  sections.push(...window.Rounds.sections(app, ['tests', 'validation'].flatMap(k => g.leaves(g.lists[k]))));
  part('Traceability', HEADS, g.traceRows().map(r => [...CHAIN.slice(0, 7).map(k => names(r[k])), r.tests.map(g.sayResult).join(', '), names(r.validation)]));
  part('Risks', ['Number', 'Risk', 'Probability (%)', 'Impact (%)', 'Status'], g.lists.risks.map(e => [e.number, sayBoth(e), g.attr(e, 'Probability'), g.attr(e, 'Consequence'), g.standing(e)]));
  part('Open questions', ['Number', 'Question', 'Status'], g.lists.issues.map(e => [e.number, sayBoth(e), g.standing(e)]));
  for (const e of g.lists.studies) sections.push({ title: `Trade study: ${title(e)}`, html: e.html });
  part('Technical measures', ['Measure', 'Limit', 'Goal', 'Current', 'Units'], g.lists.measures.map(e => [title(e), ...['Threshold Value', 'Objective Value', 'Projected Value', 'Units'].map(p => g.attr(e, p))]));
  return { name: 'Project report', project, sections };
}
/* One document of the project with everything in it, stage by stage. For a reader from outside it also says what it is and what its numbers mean. */
const isText = (g, d) => g.labels(d).includes('Concept of Operations Document') || window.Report.is(d);   // written to be read from start to end, so it is no table
const insideOf = (g, d) => g.items.filter(e => e !== d && g.docOf(e) === d && g.kind(e) !== 'documents');
function whole(app, d, format, bare = false) {
  const { g } = app.ctx, inside = new Map(), reader = window.Office.forReader(format); for (const e of g.items) if (e !== d && g.docOf(e) === d && !['headings', 'documents'].includes(g.kind(e))) inside.set(g.kind(e), [...(inside.get(g.kind(e)) ?? []), e]);
  if (reader && isText(g, d)) return { name: title(d), project: app.ctx.project, intro: textOf(d), sections: insideOf(g, d).sort(window.Graph.byNumber).map(e => ({ title: title(e), html: e.html })) };
  const parts = [...inside].sort((a, b) => b[1].length - a[1].length).map(([kind, list]) => [g.pageFor(kind, list), list]).map(([k, list]) => [k, window.Office.listDoc(app, k, list.sort(window.Graph.byNumber)), reader && window.Office.listDoc(app, k, list, { reader }).sections[0]]);
  const doc = { name: title(d), project: app.ctx.project, stamp: parts.length === 1 ? parts[0][1].stamp : null, intro: textOf(d), sections: parts.map(([k, plain, own]) => ({ title: wordsOf(k).title, ...(own || plain.sections[0]) })).concat(window.Rounds.sections(app, ['tests', 'validation'].flatMap(k => g.leaves(inside.get(k) ?? [])))) };
  return reader && !bare ? window.Office.explain(app, doc, parts.map(([k]) => window.Office.ABOUT_KIND[k] ?? wordsOf(k).what).join(' ')) : doc;
}
const oneTable = (app, name, [head, ...rows]) => ({ name, project: app.ctx.project, sections: [{ title: name, head, rows }] });
window.Views = Object.assign(window.Views ?? {}, { documents });
/* What can go in a file for a gate, and what a student should know about it first. */
window.Kit.wholeDocument = whole;
window.Kit.sayDocument = (g, d) => { const l = insideOf(g, d), bare = isText(g, d) ? l.filter(e => !textOf(e)).length : 0; return count(l.filter(e => isText(g, d) || g.kind(e) !== 'headings').length, isText(g, d) ? 'section' : 'item') + (bare ? `, ${fmtNum(bare)} with nothing written yet` : ''); };
})();
