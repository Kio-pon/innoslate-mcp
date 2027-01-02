// Adding files. What a file is decides its name, its number, its label and what it is linked to, so the student says that once and types little else.
(() => {
const { el, plainBtn, count } = window.OverviewUI;
const { title, short, select, field, dialog, wordBtn } = window.Kit, { Draft } = window;

const OWN = /^(INT|MIN|ACK|REF|DAT|IMG|VID|AUD)_(.+?)(?:_(\d{4}-\d\d-\d\d))?$/;
/* The eight kinds of evidence, in the order the standard picks them, then the files that are no evidence. cited: the model points at it, so it has a number. */
const SORTS = {
  INT: ['Interview', 'Who was interviewed? Their role', 'Forklift operator'], MIN: ['Meeting minutes', 'Who was the meeting with?', 'Factory manager'], ACK: ['Confirmation by email', 'Who confirmed it?', 'Factory manager'],
  REF: ['Reference document', 'Short title', 'Forklift safety manual'], DAT: ['Measurement data', 'What was measured?', 'Crossing times'],
  IMG: ['Photo or drawing', 'What does it show?', 'Loading dock'], VID: ['Video', 'What does it show?', 'Loading dock at night'], AUD: ['Sound recording', 'Who or what is on it?', 'Night supervisor'],
  study: ['Trade study', 'What is being chosen?', 'Vibration sensor'], report: ['Report or analysis', 'What does it work out?', 'Sizing of the battery'], standard: ['Standard or rule book', 'Its number and edition', 'ISO 18000-63:2021'],
  run: ['Evidence of a test run', null], design: ['Design file of a part', 'What is it?', 'Schematic'],
  other: ['Something else, such as the proposal', 'Name', 'Project plan'],
};
const LABEL = { study: 'Trade Study', report: 'Report', standard: 'Standard' }, isEvidence = s => /^[A-Z]{3}$/.test(s), isCited = s => isEvidence(s) || s in LABEL;
const iso = t => { const d = new Date(t); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
const bare = name => name.replace(/\.[^.]{1,8}$/, ''), plain = name => bare(name).replace(/[_\s]+/g, ' ').trim();

/* What a file most likely is, from its name and type. */
function guess(f, on, g) {
  const kind = on && g.kind(on); if (kind === 'tests' || kind === 'validation') return 'run'; if (kind === 'parts') return 'design';
  if (!f) return 'REF';
  const own = OWN.exec(bare(f.name)), n = f.name.toLowerCase(); if (own) return own[1];
  const hit = [[/\binterview|transcript/, 'INT'], [/\bminutes\b|\bmeeting\b/, 'MIN'], [/trade.?study|^choice of/, 'study'], [/\b(iso|iec|ieee|astm|en)[ _-]?\d{3,}/, 'standard'], [/proposal|project.?plan/, 'other'], [/\.(sch|kicad_\w+|brd|step|stp|stl|dwg|dxf|f3d|sldprt|sldasm|ino)$/, g.lists.parts.length ? 'design' : 'REF'], [/\.(csv|xlsx?|mat|log)$/, 'DAT'], [/\.eml$|\.msg$/, 'ACK'], [/\breport\b|\banalysis\b|\bsizing\b/, 'report']].find(([re]) => re.test(n.replace(/_/g, ' ')));
  return hit?.[1] ?? { image: 'IMG', video: 'VID', audio: 'AUD' }[f.type?.split('/')[0]] ?? (/\.(txt|md|vtt|srt)$/.test(n) ? 'INT' : 'REF');
}

/* on: the test, part or other item the files belong to. as: { sort, name }, when it is known what the file is. Without files the window asks for one, or for a web address. */
function open(app, { files = [], on = null, as = null } = {}) {
  const { g, S } = app.ctx, artifact = S.classId('Artifact'), fileProp = S.property('File', artifact), rows = [], d = dialog('several fl', on ? `Add file for ${title(on)}` : 'Add files');
  const pick = el('input', { type: 'file', multiple: true, hidden: true, onchange: () => { for (const f of pick.files) put(f); pick.value = ''; draw(); } }), body = el('div', { className: 'several-body' }), err = el('p', { className: 'bad', attrs: { role: 'alert' } }), say = el('p', { className: 'small quiet', attrs: { role: 'status' } });
  const go = el('button', { type: 'button', className: 'main', onclick: () => send() }), runs = [...g.lists.tests, ...g.lists.validation].filter(e => !g.isGroup(e)), parts = g.lists.parts.filter(e => !g.isOutside(e));
  const sorts = Object.keys(SORTS).filter(s => (s !== 'run' || runs.length) && (s !== 'design' || parts.length));

  function put(f) {
    const own = f && OWN.exec(bare(f.name)), sort = as?.sort ?? guess(f, on, g), text = (value, example) => el('input', { type: 'text', dir: 'auto', maxLength: 160, value, placeholder: example ? `Example: ${example}` : '' }), date = el('input', { type: 'date', max: iso(Date.now()), value: own?.[3] ?? iso(f?.lastModified ?? Date.now()) });
    const what = select(sorts.map(s => [s, SORTS[s][0]]), sort), about = text(as?.name ?? (f && !(on && sort === 'run') ? (own ? own[2].replace(/_/g, ' ') : plain(f.name)) : '')), address = f ? null : text('', 'https://github.com/team/firmware'), version = text('', '3');
    const test = select(runs.map(e => [e.id, title(e)]), runs.includes(on) ? on.id : runs[0]?.id), part = select(parts.map(e => [e.id, title(e)]), parts.includes(on) ? on.id : (parts.find(e => !g.isSystem(e)) ?? parts[0])?.id), result = el('p', { className: 'small quiet fl-name' }), asks = el('div', { className: 'jira-asks' });
    const r = { f, get sort() { return what.value; }, about, date, version, address, test, part, result };
    const show = () => {
      const s = what.value, [, ask, example] = SORTS[s]; if (ask) about.placeholder = `Example: ${example}`;
      asks.replaceChildren(...[s === 'run' ? field('Which test?', test) : null, s === 'design' ? field('Which part?', part) : null, ask ? field(ask, about) : null, s === 'design' ? field('Version', version) : null, isEvidence(s) || s === 'run' ? field(s === 'run' ? 'Date of the run' : 'Date', date) : null, address ? field('Web address', address) : null].filter(Boolean)); names();
    };
    about.addEventListener('focus', () => what.value === 'report' ? about.setAttribute('list', 'fl-reports') : about.removeAttribute('list'));   // the reports the course asks for by name
    what.onchange = show; asks.addEventListener('input', ev => { err.textContent = ''; ev.target.removeAttribute('aria-invalid'); names(); }); asks.addEventListener('change', names);
    r.box = el('fieldset', { className: 'fl-row' }, el('legend', { dir: 'auto', textContent: f?.name ?? 'Web address' }), field('What kind of file is it?', what), asks, el('div', { className: 'sechead' }, result, plainBtn('Leave it out', () => { rows.splice(rows.indexOf(r), 1); err.textContent = ''; draw(); }, `Leave out ${f?.name ?? 'the web address'}`)));
    rows.push(r); show();
  }
  /* The name the standard gives each file, and a number only for one that the model cites. */
  function named(r) {
    const s = r.sort, t = r.about.value.trim(), at = k => app.ctx.g.byId.get(/^new:/.test(k) ? k : Number(k));
    if (isEvidence(s)) return [s, t.replace(/[\s_]+/g, '_'), r.date.value].join('_');
    if (s === 'run') return `${at(r.test.value)?.number ?? ''} ${r.date.value}`.trim();
    if (s === 'design') { const v = r.version.value.trim().replace(/^v(?=\d)/i, ''); return `${at(r.part.value)?.number ?? ''} ${t}${v ? ` v${v}` : ''}`.trim(); }
    return s === 'study' && t && !/^choice of /i.test(t) ? `Choice of ${t[0].toLowerCase() + t.slice(1)}` : t;
  }
  function names() {
    const taken = new Set(app.ctx.items.filter(e => e.classId === artifact).map(e => e.name.toLowerCase())), given = Draft.data().create.map(e => /^ART\.(\d+)$/.exec(window.Chain.std(e.number))?.[1]).filter(Boolean).map(Number);   // the graph only knows the numbers from before. It also knows those of files that are deleted by now
    let next = Math.max(app.ctx.g.count('ART'), 1 + Math.max(0, ...given));
    for (const r of rows) {
      const base = named(r); let name = base; for (let n = 2; taken.has(name.toLowerCase()); n++) name = isEvidence(r.sort) ? base.replace(/(?=_[\d-]*$)/, `_${n}`) : `${base} (${n})`;
      taken.add(name.toLowerCase()); r.name = name; r.number = isCited(r.sort) ? window.Chain.own(`ART.${next++}`) : '';
      r.result.textContent = lacks(r) ? '' : `Saved as ${[r.number, r.name].filter(Boolean).join(' ')}`;
    }
  }
  const noAddress = r => r.address && !/^https?:\/\/\S+$/i.test(r.address.value.trim()) ? [r.address, 'Write a web address that starts with https://.'] : null;
  const refuse = ([input, why]) => { err.textContent = why; input.setAttribute('aria-invalid', 'true'); input.focus(); };
  const lacks = r => noAddress(r) ?? (SORTS[r.sort][1] && !r.about.value.trim() ? [r.about, `Fill in "${SORTS[r.sort][1]}" first.`] : (isEvidence(r.sort) || r.sort === 'run') && !r.date.value ? [r.date, 'Pick the date first.'] : null);
  function draw() {
    names(); go.disabled = !rows.length; go.textContent = rows.length && rows.every(r => r.address) ? 'Add' : rows.length > 1 ? `Upload ${count(rows.length, 'file')}` : 'Upload file';
    body.replaceChildren(...rows.map(r => r.box), el('div', { className: 'line' }, wordBtn('files', rows.length ? 'Choose more files' : 'Choose files', () => pick.click()), wordBtn('link', rows.length ? 'Add a web address' : 'Add a web address instead', () => { const open = rows.find(noAddress); if (open) return refuse(noAddress(open)); put(null); draw(); rows.at(-1).box.querySelector('select').focus(); })));
  }
  async function send() {
    for (const r of rows) { const no = lacks(r); if (no) return refuse(no); }
    const shut = [...d.querySelectorAll('input, select, button')].filter(x => !x.disabled), done = [], bad = []; for (const x of shut) x.disabled = true;
    for (const [i, r] of rows.entries()) {
      if (r.f) say.textContent = `Uploading ${rows.length > 1 ? `${i + 1} of ${rows.length}: ` : ''}${r.f.name}`;
      const ext = r.f && /\.[^.]{1,8}$/.exec(r.f.name)?.[0] || '', file = r.f && (isEvidence(r.sort) ? new File([r.f], r.name + ext, { type: r.f.type }) : r.f);   // the file goes by the same name as its item
      try { r.key = file ? await connector.upload(file) : null; done.push(r); } catch (e) { bad.push(connector.saying(e, `Couldn't upload ${r.f.name}.`)); }
    }
    const rel = S.relation('sourced by').id, back = S.back(rel), id = v => /^new:/.test(v) ? v : Number(v);
    if (done.length) Draft.batch(() => { for (const r of done) {
      const made = Draft.add({ classId: artifact, number: r.number, name: r.name, labelIds: [LABEL[r.sort] && S.label(LABEL[r.sort], artifact)].filter(Boolean), ...(r.key ? { attrs: { [fileProp]: r.key } } : {}), ...(r.address ? { html: connector.toHtml(r.address.value.trim()) } : {}) });
      const to = r.sort === 'run' ? id(r.test.value) : r.sort === 'design' ? id(r.part.value) : on?.id; if (to != null) Draft.link(to, rel, made, back);
    } });
    for (const x of shut) x.disabled = false; say.textContent = '';
    for (const r of done) rows.splice(rows.indexOf(r), 1);
    if (done.length) app.refresh();
    const files = done.filter(r => r.f).length, words = done.length ? `${files === done.length ? `${count(files, 'file')} uploaded` : `${count(done.length, 'item')} added`}. Press "Preview and save" to add ${done.length === 1 ? 'it' : 'them'} to the project.` : '';
    if (bad.length) { err.textContent = bad.join(' '); say.textContent = words; draw(); return; }   // what didn't work stays here, to try again
    d.close(); const at = document.querySelector('.drop [role=status]'); at ? at.replaceChildren(el('p', { textContent: words })) : app.announce(words);
  }
  for (const f of files) put(f);
  d.append(el('h2', { dir: 'auto', textContent: on ? `Add file for ${short(on)}` : 'Add files' }), el('p', { className: 'quiet', textContent: 'The name and the number follow from what each file is.' }), body, el('div', {}, err, say, el('div', { className: 'acts' }, go, el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() }))), pick);
  d.append(el('datalist', { id: 'fl-reports' }, ...['Red-team critique', 'Design analysis report', 'Bill of materials'].map(t => new Option('', t))));
  draw(); d.showModal(); (rows[0]?.box.querySelector('select') ?? body.querySelector('button')).focus();
}

window.Files = { open };
})();
