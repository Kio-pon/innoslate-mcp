// Pieces the project pages share: item titles, the link picker, the item form, the result form and the save dialog.
(() => {
const { el, plainBtn, count } = window.OverviewUI;
const { KINDS, LINKS } = window.Chain;
const { byNumber } = window.Graph;

/* An item in a list of links: its text, or its name when the text is long, such as the table in a trade study. */
const inShort = e => { const t = textOf(e); return e.name && t.length > 200 ? e.name : t || e.name; };

const texts = new WeakMap();
const textOf = e => { let t = texts.get(e); if (t === undefined) texts.set(e, t = connector.plain(e.html)); return t; };
const title = e => [e.number, e.name].filter(Boolean).join(' ') || 'Untitled item';
const short = e => e.number || e.name || 'Untitled item';
/* The name only when it says something the text does not. */
const ownName = e => { const t = textOf(e).toLowerCase(), n = e.name.trim(); return n && !t.startsWith(n.toLowerCase()) && !t.includes(n.toLowerCase().slice(0, 40)) ? n : ''; };
const MARKS = { new: 'New, not saved yet', changed: 'Changed, not saved yet', linked: 'Link not saved yet' };
const mark = e => e.draft ? el('span', { className: 'small warn', textContent: MARKS[e.draft] }) : null;
const TONE = { Passed: 'good', Failed: 'bad', Blocked: 'bad', 'In Progress': 'warn', 'Not Run': 'quiet' };
const statusText = s => el('span', { className: 'status ' + (TONE[s] ?? 'quiet'), textContent: s });
const field = (label, input, hint) => { const id = input.id ||= 'f' + Math.random().toString(36).slice(2, 9); return el('div', { className: 'field' }, el('label', { htmlFor: id, textContent: label }), input, hint ? el('p', { className: 'small quiet', id: id + '-h', textContent: hint }) : null); };
const select = (choices, value, props = {}) => { const s = el('select', props, ...choices.map(c => new Option(c[1], c[0]))); s.value = String(value ?? ''); if (s.selectedIndex < 0) s.selectedIndex = 0; return s; };
const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
function area(value, props = {}) { const t = el('textarea', { value, rows: 2, dir: 'auto', ...props }); t.addEventListener('input', () => grow(t)); requestAnimationFrame(() => t.isConnected && grow(t)); return t; }

/* Type to find an item, then pick it with the mouse or the arrow keys. */
function picker({ label, items, onPick, hint = 'Type a number or a word' }) {
  const id = 'p' + Math.random().toString(36).slice(2, 9);
  const input = el('input', { type: 'text', autocomplete: 'off', placeholder: hint, attrs: { role: 'combobox', 'aria-label': label, 'aria-expanded': 'false', 'aria-controls': id, 'aria-autocomplete': 'list' } });
  const list = el('ul', { id, className: 'pick-list', hidden: true, attrs: { role: 'listbox', 'aria-label': label } });
  let found = [], active = -1;
  const close = () => { list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const pick = e => { input.value = ''; close(); onPick(e); };
  const light = i => {
    active = i;
    [...list.children].forEach((li, n) => li.setAttribute('aria-selected', String(n === i)));
    if (i >= 0) { input.setAttribute('aria-activedescendant', list.children[i].id); list.children[i].scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
  };
  const show = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean), all = items();
    found = all.filter(e => { const hay = (title(e) + ' ' + textOf(e)).toLowerCase(); return words.every(w => hay.includes(w)); });
    const shown = found.slice(0, 40);
    list.replaceChildren(...shown.map((e, i) => el('li', { id: `${id}-${i}`, attrs: { role: 'option', 'aria-selected': 'false' }, onpointerdown: ev => { ev.preventDefault(); pick(e); } },
      el('span', { className: 'num', textContent: short(e) }), el('span', { dir: 'auto', textContent: ' ' + (textOf(e) || e.name) }))));
    if (!shown.length) list.append(el('li', { className: 'quiet', textContent: all.length ? 'Nothing matches.' : 'Nothing to pick yet.' }));
    else if (found.length > shown.length) list.append(el('li', { className: 'quiet', textContent: `${found.length - shown.length} more. Keep typing to narrow it down.` }));
    list.hidden = false; input.setAttribute('aria-expanded', 'true'); active = -1;
    found = shown;
  };
  input.oninput = show; input.onfocus = show; input.onclick = () => { if (list.hidden) show(); }; input.onblur = close;
  input.onkeydown = ev => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (list.hidden) show(); if (found.length) light((active + (ev.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length); }
    else if (ev.key === 'Enter' && !list.hidden && found.length) { ev.preventDefault(); pick(found[Math.max(0, active)]); }
    else if (ev.key === 'Escape' && !list.hidden) { ev.preventDefault(); ev.stopPropagation(); close(); }
  };
  return el('div', { className: 'pick' }, input, list);
}

function dialog(className, label) {
  const d = el('dialog', { className, attrs: { 'aria-label': label } });
  d.addEventListener('close', () => setTimeout(() => d.remove(), 200));
  document.body.append(d);
  return d;
}

/* ---------- fields that come from Innoslate's schema ---------- */
const EDITABLE = new Set(['TEXT', 'BIG_TEXT', 'NUMBER', 'PERCENT', 'ENUMERATION', 'BOOLEAN', 'URI', 'DURATION']);
const FIELD_WORDS = { 'Set Up': 'What has to be ready first?', 'Expected Result': 'What should happen?', 'Actual Result': 'What did happen?', Rationale: 'Why? Where does the value come from?', Probability: 'How likely, in percent?', Consequence: 'How bad would it be, in percent?', 'Consequence Description': 'What would happen?', Justification: 'Why this choice?', Assumptions: 'What are you taking for granted?', 'Threshold Value': 'Must reach at least', 'Objective Value': 'Would like to reach', 'Projected Value': 'Where you are now' };
function propInput(p, value) {
  let input, read;
  if (p.type === 'ENUMERATION') { input = select([['', 'Not set'], ...(p.typeParameters?.choices ?? []).map(c => [c, c])], value ?? ''); read = () => input.value || null; }
  else if (p.type === 'BOOLEAN') { input = select([['', 'Not set'], ['true', 'Yes'], ['false', 'No']], value ?? ''); read = () => input.value === '' ? null : input.value === 'true'; }
  else if (p.type === 'NUMBER' || p.type === 'PERCENT') { input = el('input', { type: 'number', step: 'any', value: value ?? '' }); if (p.type === 'PERCENT') Object.assign(input, { min: 0, max: 100 }); read = () => input.value === '' ? null : Number(input.value); }
  else if (p.type === 'DURATION') {
    const n = el('input', { type: 'number', step: 'any', min: 0, value: value?.value ?? '', attrs: { 'aria-label': p.name } }), u = select([['SECONDS', 'seconds'], ['MINUTES', 'minutes'], ['HOURS', 'hours']], value?.units ?? 'HOURS', { attrs: { 'aria-label': 'Unit' } });
    input = el('div', { className: 'duo' }, n, u); read = () => n.value === '' ? null : { units: u.value, value: Number(n.value) };
  }
  else if (p.type === 'BIG_TEXT') { input = area(connector.plain(String(value ?? ''))); read = () => input.value.trim(); }
  else { input = el('input', { type: 'text', dir: 'auto', value: value ?? '' }); read = () => input.value.trim(); }
  const before = JSON.stringify(read());
  return { p, input, read, changed: () => JSON.stringify(read()) !== before };
}

/* ---------- the item form ---------- */
const RICH = /<(table|img|ul|ol|a|b|strong|i|em|u|h\d|code|sup|sub|figure)\b/i;
/* Groups of links a kind of item starts from, one group per question: [{ word, rel, kinds }] */
function linkGroups(kind) {
  const out = [];
  for (const [from, to, rel, word] of LINKS) if (from === kind) { const g = out.find(g => g.word === word && g.rel === rel); g ? g.kinds.push(to) : out.push({ word, rel, kinds: [to] }); }
  return out;
}
function form(app, { kind, item = null, links = [], preset = {}, focus }) {
  const { g, S } = app.ctx, classId = item?.classId ?? preset.classId ?? S.classId(KINDS[kind].cls), isNew = !item, K = preset.classId ? { ...KINDS[kind], one: S.className(classId).toLowerCase(), nameExample: 'Something short' } : KINDS[kind];
  const d = dialog('sheet', isNew ? `New ${K.one}` : title(item)), body = el('div', { className: 'sheet-body' }), was = item ?? { number: '', name: '', html: '', labelIds: [], attrs: {}, ...preset };
  const err = el('p', { className: 'bad', attrs: { role: 'alert' } });
  let dirty = false; const touched = () => { dirty = true; err.textContent = ''; };

  // where it goes
  let docPick = null;
  const docs = isNew && K.doc ? g.docsFor(kind) : [];
  if (isNew && K.doc) {
    docPick = select([...docs.map(x => [x.id, title(x)]), ['new', `A new document: ${app.newDocNumber(kind)} ${K.doc.name}`]], docs.at(-1)?.id ?? 'new');
    docPick.onchange = () => { number.value = app.numberIn(kind, docPick.value); };
  }
  const number = el('input', { type: 'text', value: isNew ? app.numberIn(kind, docPick?.value) : was.number });
  const name = el('input', { type: 'text', dir: 'auto', value: was.name, maxLength: 200 });

  // what it is linked to
  const chosen = links.map(l => ({ ...l })), dropped = new Set(), linkBox = el('div', { className: 'links' });
  const existing = item ? item.rels.map(r => ({ rel: r.relationId, to: r.targetId, e: g.byId.get(r.targetId) })).filter(l => l.e) : [];
  const groups = linkGroups(kind).map(x => ({ ...x, id: relId(S, x.rel) })).filter(x => x.id);
  const filed = new Set(['sourced by', 'references'].map(n => relId(S, n)));
  function drawLinks() {
    const row = (e, words, off) => el('li', {}, el('span', { dir: 'auto' }, el('b', { textContent: short(e) }), ' ' + inShort(e)), words ? el('span', { className: 'small quiet', textContent: words }) : null, plainBtn('Remove', () => { off(); touched(); drawLinks(); }, `Remove the link to ${short(e)}`));
    const mine = groups.map(x => {
      const have = [...existing.filter(l => l.rel === x.id && x.kinds.includes(g.kind(l.e)) && !dropped.has(l)).map(l => row(l.e, '', () => dropped.add(l))), ...chosen.filter(l => l.rel === x.id).map(l => row(g.byId.get(l.to), '', () => chosen.splice(chosen.indexOf(l), 1)))];
      const optional = x !== groups[0] || kind === 'needs';
      if (optional && !have.length && !x.kinds.some(k => g.lists[k].length)) return null;   // nothing to pick yet
      return el('div', { className: 'field' }, el('span', { className: 'flabel', textContent: x.word + (optional ? ' (optional)' : '') }), have.length ? el('ul', { className: 'linked' }, ...have) : null,
        picker({ label: `${x.word}: find ${x.kinds.map(k => KINDS[k].one).join(' or ')}`, items: () => x.kinds.flatMap(k => g.lists[k]).filter(e => e !== item && !chosen.some(l => l.rel === x.id && l.to === e.id) && !existing.some(l => l.rel === x.id && l.to === e.id && !dropped.has(l))), onPick: e => { chosen.push({ rel: x.id, to: e.id }); touched(); drawLinks(); linkBox.querySelector(`[aria-label^="${x.word}:"]`)?.focus(); } }));
    });
    linkBox.replaceChildren(...mine.filter(Boolean)); linkBox.hidden = !linkBox.childElementCount;
  }
  // every other link, both ways, with Innoslate's own names
  const restBox = el('div', { className: 'links' });
  function drawRest() {
    const rest = existing.filter(l => !groups.some(x => x.id === l.rel && x.kinds.includes(g.kind(l.e))) && !filed.has(l.rel) && l.rel !== g.REL.inside && !dropped.has(l)), extra = chosen.filter(l => !groups.some(x => x.id === l.rel));
    const row = (e, rel, off) => el('li', {}, el('span', { className: 'small quiet', textContent: S.relationName(rel) }), el('span', { dir: 'auto' }, el('b', { textContent: short(e) }), ' ' + (e.name || textOf(e))), plainBtn('Remove', () => { off(); touched(); drawRest(); }, `Remove the link ${S.relationName(rel)} ${short(e)}`));
    const words = select([['', 'Pick a kind of link'], ...S.relationsFrom(classId).map(r => [r.id, r.name])], '', { attrs: { 'aria-label': 'Kind of link' } });
    restBox.replaceChildren(rest.length + extra.length ? el('ul', { className: 'linked' }, ...rest.map(l => row(l.e, l.rel, () => dropped.add(l))), ...extra.map(l => row(g.byId.get(l.to), l.rel, () => chosen.splice(chosen.indexOf(l), 1)))) : el('p', { className: 'small quiet', textContent: 'No other links.' }),
      el('div', { className: 'duo wide' }, words, picker({ label: 'Find an item to link to', items: () => words.value ? g.items.filter(e => e !== item && S.allowed(classId, e.classId)?.includes(Number(words.value)) !== false) : [], onPick: e => { chosen.push({ rel: Number(words.value), to: e.id }); touched(); drawRest(); } })));
  }

  // the text, with wording help for requirements
  const rich = !isNew && RICH.test(was.html), text = area(isNew ? was.text ?? '' : textOf(was), { placeholder: K.example ? 'Example: ' + K.example : '', className: 'main-text' }), notes = el('ul', { className: 'issues', attrs: { 'aria-live': 'polite' } });
  let rewrite = !rich, timer;
  const props = (K.fields ?? []).map(n => S.property(n, classId)).filter(id => id != null).map(id => propInput(S.propertyById(id), was.attrs[id] ?? null));
  const why = props.find(x => x.p.name === 'Rationale');
  async function checkWording() {
    if (!K.wording || !text.value.trim()) return notes.replaceChildren();
    const { rows } = await connector.check({ rows: [{ text: text.value, rationale: why?.input.value, need: '1' }] });
    notes.replaceChildren(...rows[0].map(f => el('li', { className: f.level === 'error' ? 'bad' : 'warn', textContent: (f.level === 'error' ? 'Fix: ' : 'Check: ') + f.text })));
  }
  text.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(checkWording, 300); if (!nameTouched) name.placeholder = connector.shortName(text.value); });
  why?.input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(checkWording, 300); });
  let nameTouched = !!was.name; name.addEventListener('input', () => { nameTouched = !!name.value; });
  checkWording();
  const richNote = rich ? el('div', { className: 'field' }, el('p', { className: 'small warn', textContent: 'This text has a table, a list or other formatting. Edit it in Innoslate to keep that.' }), plainBtn('Replace it with plain text here', ev => { rewrite = true; text.readOnly = false; ev.target.parentNode.remove(); touched(); text.focus(); })) : null;
  if (rich) text.readOnly = true;

  // type and fields
  const labelIds = (K.labels ?? []).map(n => [S.label(n, classId), n]).filter(l => l[0] != null), now = labelIds.find(l => was.labelIds.includes(l[0]))?.[0] ?? '';
  const type = labelIds.length ? select([['', 'Not set'], ...labelIds], isNew && kind === 'requirements' && !now ? labelIds[0][0] : now) : null, typeWas = now;
  const more = S.properties(classId).filter(p => EDITABLE.has(p.type) && !props.some(x => x.p.id === p.id)).map(p => propInput(p, was.attrs[p.id] ?? null));

  const nameField = field(K.nameExample ? 'Name' : 'Short name', name, K.nameExample ? 'Example: ' + K.nameExample : 'Leave this empty to use the first words of the text.');
  const textField = el('div', { className: 'field' }, field(K.ask ?? 'Text', text), richNote, notes);
  const fields = props.map(x => field(FIELD_WORDS[x.p.name] ?? x.p.name, x.input));
  drawLinks(); drawRest();
  body.append(
    ...(docPick && docs.length > 1 ? [field('Goes into', docPick)] : []),
    ...(K.nameExample ? [nameField, textField] : [textField, nameField]),
    linkBox,
    ...(type ? [field(K.labelTitle ?? 'Type', type)] : []),
    ...fields,
    el('details', {}, el('summary', { textContent: 'More' }), ...(docPick && docs.length < 2 ? [field('Goes into', docPick)] : []), field('Number', number), ...more.map(x => field(x.p.name, x.input)), el('div', { className: 'field' }, el('span', { className: 'flabel', textContent: 'Other links' }), restBox)),
  );
  /* What answers this item, and the ways to add the next one. */
  if (item && window.Chain.rank(kind) >= 0) {
    const next = window.Chain.CHAIN.filter(k => window.Chain.linkFor(k, kind)), then = fn => () => { if (dirty) keep(false); else d.close(); if (!d.open) fn(app.ctx.g.byId.get(item.id) ?? item); };
    const step = kind === 'functions' ? el('button', { type: 'button', textContent: 'Add step inside', onclick: then(e => form(app, { kind, links: [{ rel: S.relation('decomposes').id, to: e.id }], preset: { number: e.number ? `${e.number}.${g.children(e).length + 1}` : '' } })) }) : null;
    if (next.length || step) body.append(el('div', { className: 'answers' }, el('span', { className: 'flabel', textContent: 'Answered by' }), refs(app, '', g.follows(item)) ?? el('p', { className: 'small quiet', textContent: 'Nothing yet.' }), el('div', {}, ...next.map(k => el('button', { type: 'button', textContent: `Add ${KINDS[k].one}`, onclick: then(e => app.create(k, [e])) })), step)));
  }
  if (item && !Draft.isNew(item.id)) { const box = app.kit.commentsBox(app, item); body.append(box); if (focus === 'comments') requestAnimationFrame(() => { box.scrollIntoView({ block: 'start' }); box.querySelector('textarea').focus({ preventScroll: true }); }); }

  const discard = el('div', { className: 'discard', hidden: true }, el('span', { textContent: 'Throw away what you typed here?' }), el('button', { type: 'button', textContent: 'Throw away', onclick: () => d.close() }), plainBtn('Keep writing', () => { discard.hidden = true; }));
  const leave = () => { if (dirty) { discard.hidden = false; discard.querySelector('button').focus(); } else d.close(); };
  d.addEventListener('cancel', ev => { if (dirty) { ev.preventDefault(); leave(); } });
  body.addEventListener('input', touched);

  function keep(again) {
    const words = text.value.trim(), called = name.value.trim() || connector.shortName(words);
    if (!called) { err.textContent = `Write ${K.nameExample ? 'a name' : 'the text'} first.`; (K.nameExample ? name : text).focus(); return; }
    if ([...props, ...more].some(x => x.input.validity && !x.input.validity.valid)) { err.textContent = 'One of the numbers is outside its range.'; return; }
    const attrs = Object.fromEntries([...props, ...more].filter(x => x.changed() || (isNew && x.read() != null && x.read() !== '')).map(x => [x.p.id, x.read()]));
    const typed = type ? [...was.labelIds.filter(l => !labelIds.some(x => x[0] === l)), ...(type.value ? [Number(type.value)] : [])] : was.labelIds;
    let id = item?.id;
    Draft.batch(() => {
      if (isNew) {
        id = Draft.add({ classId, number: number.value.trim(), name: called, html: connector.toHtml(words), labelIds: [...new Set([...typed, ...(K.newLabels ?? []).map(n => S.label(n, classId)).filter(Boolean)])], attrs });
        if (K.doc) Draft.link(id, relId(S, K.doc.link), app.ensureDoc(kind, docPick.value), S.back(relId(S, K.doc.link)), true);
      } else {
        const set = {};
        if (number.value.trim() !== was.number) set.number = number.value.trim();
        if (called !== was.name) set.name = called;
        if (rewrite && words !== textOf(was)) set.html = connector.toHtml(words);
        if (type && String(type.value) !== String(typeWas)) set.labelIds = typed;
        if (Object.keys(attrs).length) set.attrs = attrs;
        if (Object.keys(set).length) Draft.edit(item, set);
      }
      for (const l of dropped) Draft.unlink(item.id, l.rel, l.to, S.back(l.rel));
      for (const l of chosen) Draft.link(id, l.rel, l.to, S.back(l.rel));
    });
    dirty = false; d.close(); app.refresh();
    app.announce(isNew ? `Added ${number.value}. Not saved yet.` : 'Kept your changes. Not saved yet.');
    if (again) form(app, { kind, links });
  }
  d.append(
    el('div', { className: 'sheet-head' }, el('div', {}, el('h2', { textContent: isNew ? `New ${K.one}` : title(item), dir: 'auto' }), el('p', { className: 'small quiet', textContent: isNew ? K.what : [K.title, g.docOf(item) ? 'in ' + title(g.docOf(item)) : ''].filter(Boolean).join(', ') })), plainBtn('Close', leave)),
    body,
    el('div', { className: 'sheet-foot' }, err, discard,
      el('button', { type: 'button', className: 'main', textContent: isNew ? `Add ${K.one}` : 'Keep changes', onclick: () => keep(false) }),
      isNew ? el('button', { type: 'button', textContent: 'Add and write another', onclick: () => keep(true) }) : null,
      !isNew && window.Chain.rank(kind) >= 0 ? plainBtn('See its story', () => { d.close(); app.go('story', { item: item.id }); }) : null,
      !isNew && Draft.isNew(item.id) ? plainBtn('Remove', () => { Draft.drop(item.id); d.close(); app.refresh(); }) : null,
      !isNew && !Draft.isNew(item.id) ? plainBtn('Open in Innoslate', () => app.openIn(item)) : null));
  d.showModal();
  (focus === 'result' ? props.find(x => x.p.name === 'Actual Result')?.input : rich ? null : K.nameExample ? name : text)?.focus();
  return d;
}
const relId = (S, name) => { try { return S.relation(name).id; } catch { return null; } };

function commentsBox(app, item) {
  const box = el('div', { className: 'field' }), draw = () => {
    const list = app.ctx.comments.filter(c => c.entityId === item.id).sort((a, b) => a.date - b.date);
    const words = area('', { attrs: { 'aria-label': 'New comment' } }), say = el('p', { className: 'small bad' });
    const run = async (btn, fn) => { btn.disabled = true; try { await fn(); await app.reload(); draw(); } catch (e) { say.textContent = e.message; btn.disabled = false; } };
    words.addEventListener('input', ev => ev.stopPropagation());
    box.replaceChildren(el('span', { className: 'flabel', textContent: 'Comments' }),
      ...list.map(c => el('div', { className: 'comment' }, el('p', { className: 'small quiet', textContent: `${c.by}, ${new Date(c.date).toLocaleDateString()}${c.resolved ? ', resolved' : ''}` }), el('p', { dir: 'auto', textContent: c.text }), c.resolved ? null : plainBtn('Mark as resolved', ev => run(ev.target, () => connector.resolveComment(c.id))))),
      words, say, el('div', {}, el('button', { type: 'button', textContent: 'Post comment', onclick: ev => { if (words.value.trim()) run(ev.target, () => connector.comment(item.id, words.value)); } }), el('span', { className: 'small quiet after', textContent: 'Everyone in the project sees it right away.' })));
  };
  draw();
  return box;
}

/* What happened when a test was run. */
function record(app, test) {
  const { g, S } = app.ctx, d = dialog('', 'Record a result'), p = n => S.property(n, test.classId);
  const status = p('Status'), choices = S.propertyById(status)?.typeParameters?.choices ?? [], actual = area(String(g.attr(test, 'Actual Result') ?? '')), err = el('p', { className: 'bad', attrs: { role: 'alert' } });
  let now = g.status(test);
  const radios = el('fieldset', { className: 'choices' }, el('legend', { textContent: 'How did it go?' }), ...choices.map(c => el('label', {}, el('input', { type: 'radio', name: 'st', value: c, checked: c === now, onchange: () => { now = c; } }), statusText(c))));
  d.append(el('h2', { textContent: title(test), dir: 'auto' }), textOf(test) ? el('p', { className: 'quiet', dir: 'auto', textContent: textOf(test) }) : null, g.attr(test, 'Expected Result') ? el('p', { dir: 'auto', textContent: 'Should happen: ' + connector.plain(String(g.attr(test, 'Expected Result'))) }) : null,
    radios, field('What did happen?', actual), err, el('div', { className: 'acts' }, el('button', { type: 'button', className: 'main', textContent: 'Keep result', onclick: () => {
      if (/Passed|Failed/.test(now) && !actual.value.trim()) { err.textContent = 'Write what happened, so the result can be checked later.'; actual.focus(); return; }
      Draft.edit(test, { attrs: { [status]: now, [p('Actual Result')]: actual.value.trim() } }); d.close(); app.refresh(); app.announce('Kept the result. Not saved yet.');
    } }), el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() })));
  d.showModal();
}

/* ---------- preview and save ---------- */
function changesList(app) {
  const { g, S, base } = app.ctx, d = Draft.data(), old = new Map(base.map(e => [e.id, e])), get = id => g.byId.get(id) ?? old.get(id), rows = [];
  const row = (what, e, ...lines) => rows.push(el('li', {}, el('span', { className: 'num', textContent: what }), el('div', {}, el('p', { dir: 'auto', textContent: title(e) }), ...lines.filter(Boolean).map(l => el('p', { className: 'small quiet', dir: 'auto', textContent: l })))));
  const say = v => v == null || v === '' ? 'empty' : typeof v === 'object' ? `${v.value} ${String(v.units ?? '').toLowerCase()}` : String(v);
  const names = ids => ids.map(l => S.labelNames.get(l)).join(', ') || 'none';
  for (const c of d.create) { const e = get(c.key); if (e) row('Add', e, textOf(e) !== e.name ? textOf(e) : '', ...Object.entries(c.attrs).map(([k, v]) => `${S.propertyName(k)}: ${S.propertyById(Number(k))?.type === 'FILE' ? 'attached' : say(v)}`)); }
  for (const u of d.update) {
    const o = old.get(u.id); if (!o) continue;
    row('Change', o, ...['number', 'name'].filter(k => k in u.set).map(k => `${k === 'name' ? 'Name' : 'Number'}: "${o[k]}" becomes "${u.set[k]}"`), 'html' in u.set ? `Text: "${textOf(o)}" becomes "${connector.plain(u.set.html)}"` : '', u.set.labelIds ? `Labels: ${names(o.labelIds)} becomes ${names(u.set.labelIds)}` : '', ...Object.entries(u.set.attrs ?? {}).map(([k, v]) => `${S.propertyName(k)}: "${say(o.attrs[k])}" becomes "${say(v)}"`));
  }
  for (const [list, what] of [[d.link.filter(l => !l.quiet), 'Link'], [d.unlink, 'Unlink']]) for (const l of list) { const a = get(l.a), b = get(l.b); if (a && b) rows.push(el('li', {}, el('span', { className: 'num', textContent: what }), el('p', { dir: 'auto', textContent: `${short(a)} ${S.relationName(l.rel)} ${title(b)}` }))); }
  return rows;
}
async function save(app) {
  const d = dialog('wide', 'Preview and save'), head = el('h2', { textContent: 'Check before you save', tabIndex: -1 }), say = el('p', { attrs: { role: 'status' } }), bad = el('ul', { className: 'issues bad' }), list = el('ul', { className: 'list' });
  const go = el('button', { type: 'button', className: 'main', textContent: 'Save to Innoslate' }), back = el('button', { type: 'button', textContent: 'Keep working', onclick: () => d.close() });
  d.append(head, say, bad, list, el('div', { className: 'acts' }, go, back));
  let token = null, busy = false;
  d.addEventListener('cancel', ev => { if (busy) ev.preventDefault(); });
  const show = async () => {
    const rows = changesList(app);
    list.replaceChildren(...rows); go.disabled = true; bad.replaceChildren();
    say.className = 'quiet'; say.textContent = `${count(rows.length, 'change')}. Nothing is in Innoslate until you save.`;
    try { ({ token } = await connector.previewChanges(Draft.forSave())); go.disabled = false; }
    catch (e) {
      if (e.stale && !show.again) { show.again = true; await app.reload(true); Draft.rebase(app.ctx.base); app.refresh(); await show(); say.className = 'warn'; say.textContent = 'Somebody changed the project while you were working. This is your work on top of their version. Check it again.'; return; }
      say.className = 'bad'; say.textContent = e.details?.length ? 'Fix this first:' : e.message; bad.replaceChildren(...(e.details ?? []).map(t => el('li', { textContent: t })));
    }
  };
  go.onclick = async () => {
    busy = go.disabled = back.disabled = true; say.className = 'quiet'; say.textContent = 'Saving, then reading everything back.';
    try {
      const r = await connector.saveChanges(Draft.forSave(), token);
      Draft.clear(); await app.reload();
      head.textContent = r.ok ? 'Saved' : 'Saved, but something is different'; list.replaceChildren(); go.hidden = true;
      say.className = r.ok ? 'good' : 'bad'; say.textContent = r.ok ? 'It is in Innoslate, and what was read back matches what you wrote.' : 'Innoslate has these differences. Look at them there:';
      bad.replaceChildren(...r.problems.map(t => el('li', { textContent: t }))); back.textContent = 'Done'; back.className = 'main';
    } catch (e) {
      if (e.stale) { show.again = false; busy = back.disabled = false; return show(); }
      say.className = 'bad'; say.textContent = e.message; bad.replaceChildren(...(e.details ?? []).map(t => el('li', { textContent: t }))); go.disabled = false;
    }
    busy = back.disabled = false; (go.hidden ? back : go).focus();
  };
  d.showModal(); head.focus();
  await show();
}

const andList = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`;

function pageHead(name, what, ...actions) {
  return el('header', {}, el('div', {}, el('h1', { textContent: name, tabIndex: -1 }), el('p', { className: 'quiet lead', textContent: what })), ...actions.filter(Boolean));
}

/* Numbers of linked items that open when pressed. */
function refs(app, word, list, none) {
  if (!list.length) return none ? el('p', { className: 'small warn', textContent: none }) : null;
  const shown = list.slice(0, 6);
  return el('p', { className: 'small refs' }, word ? el('span', { className: 'quiet', textContent: word + ' ' }) : null, ...shown.flatMap((e, i) => [i ? ', ' : null, el('button', { type: 'button', className: 'ref', title: textOf(e) || e.name, textContent: short(e), onclick: () => app.edit(e) })]), list.length > 6 ? ` and ${list.length - 6} more` : null);
}

/* A file made in the page. Excel runs a cell that starts with = + - or @ as a formula, so those get a quote in front. */
const csv = rows => '\ufeff' + rows.map(r => r.map(v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; }).join(',')).join('\r\n');
function download(name, body, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([body], { type: type + ';charset=utf-8' }));
  el('a', { href: url, download: name.replace(/[\\/:*?"<>|]+/g, ' ') }).click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}

window.Kit = { pageHead, refs, andList, csv, download, textOf, title, short, ownName, mark, statusText, field, select, area, picker, dialog, form, record, save, commentsBox, linkGroups, relId, byNumber, TONE };
})();
