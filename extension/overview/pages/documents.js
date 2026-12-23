// Documents, files, and everything a student hands in: tables for Excel, a printable report and a full copy.
(() => {
const { el, plainBtn, count, fmtNum } = window.OverviewUI;
const { CHAIN, KINDS, rank } = window.Chain;
const { title, short, textOf, mark, pageHead, refs, csv, download, relId, andList } = window.Kit;

const known = new Map();   // file key -> what Innoslate says about it, for as long as the page is open
const sizeOf = n => n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} KB` : `${n} bytes`;

/* What a document holds, by stage: Map(document -> Map(kind -> number of items)) */
function contents(g) { const out = new Map(); for (const e of g.items) { const d = g.docOf(e); if (!d || d === e) continue; const m = out.get(d) ?? out.set(d, new Map()).get(d), k = g.kind(e); m.set(k, (m.get(k) ?? 0) + 1); } return out; }

function documents(host, app) {
  const { g, S } = app.ctx, fileProp = S.property('File', S.classId('Artifact')), inside = contents(g);
  host.append(pageHead('Documents and files', 'What the project is written down in, the evidence behind it, and copies to hand in.'));

  const main = d => [...(inside.get(d) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0], place = d => { const i = rank(main(d)); return i < 0 ? CHAIN.length : i; };
  const docs = el('section', { className: 'panel' }, el('div', { className: 'sechead' }, el('h2', { textContent: 'Documents' })), g.lists.documents.length
    ? el('div', { className: 'rows' }, ...[...g.lists.documents].sort((a, b) => place(a) - place(b)).map(d => {
      const m = [...(inside.get(d) ?? [])].sort((a, b) => b[1] - a[1]), kind = m[0]?.[0];
      return el('article', { className: 'row' }, el('div', { className: 'row-top' }, el('div', { className: 'row-id' }, el('button', { type: 'button', className: 'open', textContent: title(d), onclick: () => app.edit(d), attrs: { 'aria-label': `Open ${title(d)}` } }), mark(d)),
        el('div', { className: 'row-actions' }, kind && window.Views[kind] ? plainBtn('Show items', () => { app.state[kind] = { filter: 'all', query: '', doc: String(d.id) }; app.go(kind); }, `Show the items of ${title(d)}`) : null, window.Draft.isNew(d.id) ? null : plainBtn('Open in Innoslate', () => app.openIn(d), `Open ${title(d)} in Innoslate`))),
      el('p', { className: 'small quiet', textContent: m.length ? andList(m.map(([k, n]) => count(n, KINDS[k].one, KINDS[k].many))) : 'Empty' }));
    }))
    : el('p', { className: 'quiet', textContent: 'None yet. A document is made for you when you add the first item of a stage.' }),
    g.lists.documents.length ? el('p', { className: 'small quiet', textContent: 'Innoslate makes Word, Excel and ReqIF reports and keeps baselines. Open the document there and look under Reports and More.' }) : null);

  /* files */
  const pick = el('input', { type: 'file', multiple: true, hidden: true, id: 'pick-file' }), say = el('div', { className: 'small', attrs: { role: 'status' } }), add = el('button', { type: 'button', className: 'main', id: 'upload', textContent: 'Upload files', onclick: () => pick.click() });
  const files = el('section', { className: 'panel drop' }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { textContent: 'Files' }), el('p', { className: 'quiet', textContent: 'Drawings, photos, datasheets, test videos. Drop them here, then link each one to what it proves.' })), add), pick, say);
  const list = el('div', { className: 'rows' }), all = g.lists.files; files.append(list);
  const draw = () => list.replaceChildren(...all.map(e => {
    const key = e.attrs[fileProp], f = key && known.get(key), name = f?.name && f.name !== e.name ? f.name : '';
    return el('article', { className: 'row' }, el('div', { className: 'row-top' }, el('div', { className: 'row-id' }, el('button', { type: 'button', className: 'open', textContent: title(e), onclick: () => app.edit(e), attrs: { 'aria-label': `Open ${title(e)}` } }), mark(e)),
      el('div', { className: 'row-actions' }, key ? plainBtn('Download', () => connector.download(key, f?.name ?? e.name).catch(x => say.replaceChildren(el('p', { className: 'bad', textContent: x.message }))), `Download ${f?.name ?? title(e)}`) : el('span', { className: 'small quiet', textContent: 'No file attached' }), plainBtn(key ? 'Replace file' : 'Attach file', () => { const one = el('input', { type: 'file' }); one.onchange = () => one.files[0] && send([one.files[0]], e); one.click(); }, `${key ? 'Replace' : 'Attach'} the file of ${title(e)}`))),
      name || f?.size ? el('p', { className: 'small quiet', textContent: [name, f?.size ? sizeOf(f.size) : ''].filter(Boolean).join(', ') }) : null,
      textOf(e) ? el('p', { className: 'row-text', dir: 'auto', textContent: textOf(e) }) : null,
      refs(app, 'Evidence for', e.rels.filter(r => r.relationId === relId(S, 'referenced by')).map(r => g.byId.get(r.targetId)).filter(Boolean)));
  }), ...(all.length ? [] : [el('p', { className: 'quiet', textContent: 'No files yet.' })]));
  draw();
  const missing = all.map(e => e.attrs[fileProp]).filter(k => k && !known.has(k));
  if (missing.length) connector.fileInfo([...new Set(missing)]).then(m => { for (const [k, f] of m) known.set(k, f); if (list.isConnected) draw(); }).catch(() => {});   // the list still works without names and sizes

  async function send(chosen, onto) {
    const queue = [...chosen], bad = [], keys = []; add.disabled = true;
    for (const [i, f] of queue.entries()) {
      say.replaceChildren(el('p', { textContent: `Uploading ${queue.length > 1 ? `${i + 1} of ${queue.length}: ` : ''}${f.name}` }));
      try { const key = await connector.upload(f); known.set(key, { name: f.name, size: f.size }); keys.push([key, f]); } catch (e) { bad.push(e.message); }
    }
    add.disabled = false; pick.value = '';
    if (keys.length) window.Draft.batch(() => { for (const [key, f] of keys) onto ? window.Draft.edit(app.ctx.g.byId.get(onto.id) ?? onto, { attrs: { [fileProp]: key } }) : window.Draft.add({ classId: S.classId('Artifact'), number: next(), name: f.name.replace(/\.[^.]+$/, ''), attrs: { [fileProp]: key } }); });
    app.refresh();
    const now = document.querySelector('.drop [role=status]');
    now?.replaceChildren(...(keys.length ? [el('p', { textContent: `${count(keys.length, 'file')} uploaded. Save your changes to keep ${keys.length === 1 ? 'it' : 'them'} in the project.` })] : []), ...bad.map(m => el('p', { className: 'bad', textContent: m })));
  }
  /* Numbers for several new files in one go: the graph only knows the ones from before. */
  const next = () => { const n = [...app.ctx.items, ...window.Draft.data().create].map(e => /^ART\.(\d+)$/.exec(e.number ?? '')?.[1]).filter(Boolean).map(Number); return `ART.${Math.max(0, ...n) + 1}`; };
  pick.onchange = () => pick.files.length && send(pick.files);
  files.ondragover = ev => { if ([...ev.dataTransfer.types].includes('Files')) { ev.preventDefault(); files.classList.add('over'); } };
  files.ondragleave = ev => { if (!files.contains(ev.relatedTarget)) files.classList.remove('over'); };
  files.ondrop = ev => { ev.preventDefault(); files.classList.remove('over'); if (ev.dataTransfer.files.length) send(ev.dataTransfer.files); };

  const line = (name, what, button, fn) => el('div', { className: 'next-row' }, el('div', { className: 'next-copy' }, el('h3', { textContent: name }), el('p', { className: 'small quiet next-note', textContent: what })), el('button', { type: 'button', textContent: button, onclick: fn }));
  const copies = el('section', { className: 'panel' }, el('h2', { textContent: 'Copies to hand in' }),
    window.Draft.size() ? el('p', { className: 'small warn', textContent: 'These copies include the changes you have not saved yet.' }) : null,
    line('Project report', 'Every stage, the traceability table, tests, risks and studies on paper. Pick "Save as PDF" in the print window.', 'Print or save as PDF', () => print(app)),
    line('Traceability table', 'From each user need to its requirements, functions, parts, checks, tests and validation. Opens in Excel.', 'Download as CSV', () => download('Traceability table.csv', csv(traceTable(g)))),
    line('All items', 'Number, name, text, document, status and links of everything in the project. Opens in Excel.', 'Download as CSV', () => download('All items.csv', csv(itemTable(app.ctx)))),
    line('Full copy', 'Everything as Innoslate stores it, for a backup. It does not include the uploaded files.', 'Download as JSON', () => download('Project copy.json', JSON.stringify({ project: app.ctx.project, made: new Date().toISOString(), items: app.ctx.items.map(({ draft, ...e }) => e) }, null, 1), 'application/json')));
  host.append(docs, files, copies);
}

const HEADS = [...CHAIN.slice(0, 7).map(k => KINDS[k].title), 'Test result', 'Validation'];
const traceTable = g => [HEADS, ...g.traceRows().map(r => [...CHAIN.slice(0, 7).map(k => r[k].map(title).join('; ')), r.tests.map(g.status).join('; '), r.validation.map(e => `${title(e)}: ${g.status(e)}`).join('; ')])];
const itemTable = ({ g, S, items }) => [['Number', 'Name', 'Text', 'Stage or kind', 'Class', 'Types', 'Document', 'Status', 'Links'], ...[...items].sort(window.Graph.byNumber).map(e => [e.number, e.name, textOf(e), KINDS[g.kind(e)].title, S.className(e.classId), g.labels(e).join('; '), g.docOf(e) ? title(g.docOf(e)) : '', g.attr(e, 'Status') ?? '', e.rels.map(r => { const t = g.byId.get(r.targetId); return t ? `${S.relationName(r.relationId)} ${short(t)}` : ''; }).filter(Boolean).join('; ')])];

/* The report is a page of its own that only the printer sees. */
function print(app) {
  const { g, project } = app.ctx, table = (heads, rows) => el('table', {}, el('thead', {}, el('tr', {}, ...heads.map(h => el('th', { textContent: h })))), el('tbody', {}, ...rows.map(r => el('tr', {}, ...r.map(c => el('td', { textContent: c ?? '' }))))));
  const names = l => l.map(short).join(', '), out = el('article', { id: 'print' }, el('h1', { textContent: project }), el('p', { textContent: `Project report, ${new Date().toLocaleDateString(undefined, { dateStyle: 'long' })}` }));
  const part = (name, ...kids) => out.append(el('section', {}, el('h2', { textContent: name }), ...kids));
  part('Where the project stands', el('ul', {}, ...g.overall().map(s => el('li', { textContent: window.Chain.sayStep(s) }))));
  for (const k of CHAIN) if (g.lists[k].length) {
    const test = k === 'tests' || k === 'validation';
    part(KINDS[k].title, table(['Number', 'Text', ...(rank(k) ? ['Comes from'] : []), ...(test ? ['Result', 'What happened'] : [])], g.lists[k].map(e => [e.number, KINDS[k].nameExample ? `${e.name}. ${textOf(e)}` : textOf(e) || e.name, ...(rank(k) ? [names(g.comesFrom(e))] : []), ...(test ? [g.status(e), connector.plain(String(g.attr(e, 'Actual Result') ?? ''))] : [])])));
  }
  const rows = g.traceRows();
  if (rows.length) part('Traceability', table(HEADS, rows.map(r => [...CHAIN.slice(0, 7).map(k => names(r[k])), r.tests.map(g.status).join(', '), names(r.validation)])));
  if (g.lists.risks.length) part('Risks', table(['Number', 'Risk', 'Likely (%)', 'Harm (%)', 'Status'], g.lists.risks.map(e => [e.number, `${e.name}. ${textOf(e)}`, g.attr(e, 'Probability'), g.attr(e, 'Consequence'), g.attr(e, 'Status')])));
  if (g.lists.issues.length) part('Open questions', table(['Number', 'Question', 'Status'], g.lists.issues.map(e => [e.number, `${e.name}. ${textOf(e)}`, g.attr(e, 'Status')])));
  for (const e of g.lists.studies) { const body = el('div'); body.innerHTML = clean(e.html); part(`Trade study: ${title(e)}`, body); }
  if (g.lists.measures.length) part('Technical measures', table(['Measure', 'Limit', 'Goal', 'Now', 'Units'], g.lists.measures.map(e => [title(e), ...['Threshold Value', 'Objective Value', 'Projected Value', 'Units'].map(p => g.attr(e, p))])));
  document.getElementById('print')?.remove(); document.body.append(out);
  window.print();
}
/* Tables and text from a study, and nothing that could run or load. */
function clean(html) {
  const d = new DOMParser().parseFromString(html ?? '', 'text/html'), ok = new Set(['TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'P', 'UL', 'OL', 'LI', 'B', 'STRONG', 'I', 'EM', 'BR', 'H1', 'H2', 'H3', 'H4', 'CAPTION', 'SUP', 'SUB']);
  for (const n of [...d.body.querySelectorAll('*')]) { if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|TEMPLATE)$/i.test(n.tagName)) { n.remove(); continue; } if (!ok.has(n.tagName)) { n.replaceWith(...n.childNodes); continue; } for (const a of [...n.attributes]) if (!/^(colspan|rowspan)$/.test(a.name)) n.removeAttribute(a.name); }
  return d.body.innerHTML;
}
window.Views = Object.assign(window.Views ?? {}, { documents });
})();
