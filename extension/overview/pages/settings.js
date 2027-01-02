// Settings: what this project does differently from the standard. A coach changes it here, and it waits in the draft like every other change. Everybody else reads it.
(() => {
const { el, plainBtn, count } = window.OverviewUI;
const { KINDS, CHECKS, wordsOf, ownLabel, own, std } = window.Chain;
const { pageHead, day, icon, select, field, title } = window.Kit;
const { Settings, Shapes } = window, upper = t => t[0].toUpperCase() + t.slice(1);

const coach = () => window.View.get() === 'instructor';
const headOf = n => /^[a-z]+/i.exec(n.trim())?.[0].toUpperCase();
/* Whether this account may rename a label in Innoslate. Asked when the page opens; null until the answer is there. */
let renames = null;
function askRights(app) { if (renames === null && coach()) connector.rights().then(may => { renames = may('write_schema'); }, () => { renames = false; }).then(() => { if (document.getElementById('view')?.dataset.view === 'settings') app.refresh(); }); }

/* One value: what it is for, what it is here, what the standard says when that is something else. wrong(v) gives why a value can't be used. */
function value(app, { part, id, name, was, now, wrong, note = '', none = '', edit = true }) {
  const key = `set-${part}-${id.replace(/\W+/g, '-')}`, say = el('p', { className: 'small', id: key + '-say' }), differs = now !== was;
  const tell = (bad = '') => { say.className = 'small ' + (bad ? 'bad' : 'quiet'); say.textContent = bad || note; };
  const set = v => { Settings.change(app, part, id, v === was ? undefined : v); app.announce(`${name}: ${v}. In your draft.`); };
  const box = edit ? el('input', { type: 'text', id: key, value: now, spellcheck: false, autocomplete: 'off', attrs: { 'aria-describedby': say.id } }) : el('span', { className: none ? 'quiet' : 'set-now', textContent: none || now });
  if (edit) box.onchange = () => { const v = part === 'prefixes' ? box.value.trim().toUpperCase() : box.value.trim(), bad = v === now ? '' : wrong(v); box.toggleAttribute('aria-invalid', !!bad); tell(bad); if (!bad) { box.value = v; if (v !== now) set(v); } };
  tell();
  return el('div', { className: 'set-row', attrs: { 'data-key': id } }, el(edit ? 'label' : 'span', { className: 'set-name', textContent: name, ...(edit && { htmlFor: key }) }), part === 'prefixes' ? el('span', { textContent: was }) : null, box, say, edit && differs ? plainBtn('Back to the standard', () => { set(was); document.getElementById(key)?.focus(); }, `Back to the standard: ${name}`) : el('span'));
}
/* What each column of values is. */
const heads = (...names) => el('div', { className: 'set-row set-heads', attrs: { 'aria-hidden': 'true' } }, ...names.map(n => el('span', { textContent: n })));
const section = (id, name, what, ...rest) => el('section', { className: 'panel', attrs: { 'aria-labelledby': id } }, el('div', {}, el('h2', { id, textContent: name }), el('p', { className: 'quiet', textContent: what })), ...rest);

/* Who changed the settings last, and what of them can't be used. Innoslate lets every collaborator edit the document, so this is told to everybody. */
function head(app) {
  const { doc, faults } = Settings.now(), saved = doc && typeof doc.id !== 'string' ? doc : null;
  return [pageHead('Settings', 'What this project does differently from the standard. It holds for everyone in the project.'),
    el('p', { className: 'quiet', id: 'set-who', textContent: saved ? `Changed last by ${saved.modifiedBy || 'somebody'}${saved.modified ? ` on ${day(saved.modified)}` : ''}.` : 'Nothing is set here yet, so the standard holds.' }),
    faults.length ? el('div', { className: 'panel', id: 'set-faults' }, el('p', { className: 'line warn' }, icon('alert'), el('span', { textContent: 'Left out, so the standard holds here:' })), el('ul', { className: 'set-list' }, ...faults.map(t => el('li', { textContent: t })))) : null].filter(Boolean);
}

/* ---------- the forms ---------- */
const FORMS = ['requirements', 'checks', 'tests', 'validation', 'scenarios', 'parts', 'connections', 'flows', 'decisions', 'risks', 'measures', 'documents'];
function forms(app, edit) {
  const gone = k => Settings.now().set.forms?.[k] ?? [];
  const block = (k, kinds = [k]) => el('fieldset', { className: 'set-form', attrs: { 'data-form': k } }, el('legend', { textContent: upper(k === 'requirements' ? 'requirements, all levels' : k === 'documents' ? 'notes documents' : wordsOf(k).many) }), el('div', { className: 'set-lines' }, ...Settings.lines(k).map(l => {
    const on = !gone(k).includes(l), name = Settings.sayLine(k, l);
    if (!edit) return el('p', { className: on ? '' : 'quiet', textContent: on ? name : `${name}: not asked` });
    return el('label', {}, el('input', { type: 'checkbox', id: `set-f-${k}-${l.replace(/\W+/g, '-')}`, checked: on, onchange: ev => {
      const now = ev.target.checked ? gone(k).filter(x => x !== l) : [...gone(k), l];
      Settings.changeAll(app, kinds.map(x => [`forms ${x}`, now.length ? now : undefined])); app.announce(`${name}: ${ev.target.checked ? 'asked' : 'not asked'}. In your draft.`);
    } }), name);
  })), edit && gone(k).length ? plainBtn('Back to the standard', () => Settings.changeAll(app, kinds.map(x => [`forms ${x}`])), `Back to the standard: ${wordsOf(k).many}`) : null);
  return [section('set-f-h', 'Forms', 'What the form of each kind asks. A line that is off is not asked, and no check misses it. What is written there already stays.', el('div', { className: 'set-forms' }, ...FORMS.filter(k => Settings.lines(k).length).map(k => block(k, k === 'requirements' ? ['requirements', 'system'] : [k]))))];
}

/* ---------- the checks of the standard ---------- */
function checks(app, edit) {
  const { set } = Settings.now(), row = c => {
    const was = STANDARD.checks[c.id], own = set.checks?.[c.id] ?? {}, links = was.list === 'links', several = Array.isArray(was.when), fixed = was.level === 1.5;
    const choices = links ? [...(several ? [['', 'By the gate of each item']] : []), ...Settings.WHEN] : fixed ? [['', 'On']] : Settings.LEVELS, std = several || fixed ? '' : links ? was.when : was.level, now = own.off ? 'off' : (links ? own.when : own.level) ?? std, name = Settings.nameOfCheck(c), sayOf = v => v === 'off' ? 'Off' : choices.find(x => String(x[0]) === String(v))[1];
    const put = v => { Settings.change(app, 'checks', c.id, v === String(std) ? undefined : v === 'off' ? { off: true } : { [links ? 'when' : 'level']: Number(v) }); app.announce(`${name}: ${sayOf(v)}. In your draft.`); }, key = 'set-c-' + c.id;
    const pick = edit ? select([...choices, ['off', 'Off']], String(now), { id: key, onchange: () => put(pick.value) }) : el('span', { className: now === 'off' ? 'quiet' : '', textContent: sayOf(now) }), differs = String(now) !== String(std);
    return el('div', { className: 'set-row', attrs: { 'data-check': c.id } }, el(edit ? 'label' : 'span', { className: 'set-name', textContent: name, ...(edit && { htmlFor: key }) }), pick, el('p', { className: 'small quiet', textContent: differs ? `The standard says ${sayOf(std).toLowerCase()}.` : '' }), edit && differs ? plainBtn('Back to the standard', () => { put(String(std)); document.getElementById(key)?.focus(); }, `Back to the standard: ${name}`) : el('span'));
  };
  const all = Object.values(CHECKS), list = (id, name, what, l) => section(id, name, what, el('div', { className: 'set-rows set-checks' }, ...l.map(row)));
  return [list('set-k-h', 'Missing links', 'When each link is due.', all.filter(c => c.list === 'links')), list('set-r-h', 'Check the project', 'How serious each finding is.', all.filter(c => c.list === 'review'))];
}

/* ---------- own checks ---------- */
const LISTED = 5, WAIT = Object.fromEntries(Settings.WHEN);
const sayRule = c => [Shapes.rule(c), ...(c.when ? [WAIT[c.when]] : []), Settings.LEVELS.find(l => l[0] === c.level)[1]].join('. ') + '.';
function found(app, c) {
  const x = window.Gaps.look(app.ctx.g, app.ctx.S), say = (bad, t) => el('p', { className: bad ? 'warn' : 'good', textContent: t });
  if (Shapes.counts(c)) { const t = Shapes.tally(c, x); return el('div', { className: 'set-found' }, say(t.hit || t.gone, `${t.hit ? 'Found' : 'Finds nothing'}: ${Shapes.now(c, t)}`)); }
  const list = Shapes.look(c, x);
  return el('div', { className: 'set-found' }, say(list.length, list.length ? `Finds ${count(list.length, 'item')} in this project.` : 'Finds nothing in this project.'), list.length ? el('ul', { className: 'set-list' }, ...list.slice(0, LISTED).map(e => el('li', {}, el('button', { type: 'button', className: 'open clamp', dir: 'auto', textContent: title(e), onclick: () => app.edit(e), attrs: { 'aria-label': `Open ${title(e)}` } }))), list.length > LISTED ? el('li', { className: 'quiet', textContent: `and ${list.length - LISTED} more` }) : null) : null);
}
/* The form of one check. It lives on the page, because what it finds is shown while it is being made. done(id, check): where it goes. back: what has the focus afterwards. */
function ownForm(app, st, { done = (id, c) => { Settings.change(app, 'own', id, c); app.announce('In your draft.'); }, back = 'own-add' } = {}) {
  const c = st.own, box = el('form', { className: 'set-own', noValidate: true }), say = el('p', { className: 'small bad', id: 'own-say', attrs: { role: 'alert' } }), out = el('div', {}), K = () => KINDS[window.Chain.kindOn(c.of)];
  const { g } = app.ctx, docs = g.lists.documents.map(d => [std(d.number).trim() || d.name.trim(), title(d)]), tell = () => { say.textContent = ''; const bad = Shapes.wrong({ ...c, say: c.say || 'x' }); out.replaceChildren(...(bad ? [] : [found(app, c)])); };
  const first = { no: 'files', empty: 'Text', words: [], many: 'files', fewer: 1, more: 1 };
  const redraw = id => { draw(); document.getElementById(id)?.focus(); };
  function draw() {
    const s = Shapes.shapeOf(c), counts = Shapes.counts(c), of = select(Shapes.ABOUT.map(a => [a[0], upper(a[2])]), c.of, { id: 'own-of', onchange: () => { c.of = of.value; delete c.label; if (s === 'empty' && !Shapes.fieldsOf(c.of).includes(c.empty)) c.empty = 'Text'; redraw('own-of'); } });
    const labels = K().labels ?? [], label = labels.length ? select([['', 'Any'], ...labels.map(l => [l, ownLabel(l)])], c.label ?? '', { id: 'own-label', onchange: () => { if (label.value) c.label = label.value; else delete c.label; tell(); } }) : null;
    const how = select(Object.entries(Shapes.SAID).map(([v, t]) => [v, Shapes.counts({ [v]: 1 }) ? `There are ${t}` : `It ${t}`]), s, { id: 'own-shape', onchange: () => { const was = c[s]; delete c[s]; c[how.value] = first[how.value]; if (!Shapes.counts(c)) delete c.in; else if (counts) c[how.value] = was; redraw('own-shape'); } });
    const what = s === 'words' ? el('input', { type: 'text', id: 'own-what', dir: 'auto', value: c.words.join(', '), placeholder: 'Example: maybe, later', oninput: () => { c.words = what.value.split(',').map(w => w.trim()).filter(Boolean); tell(); } })
      : counts ? el('input', { type: 'number', id: 'own-what', min: s === 'fewer' ? 1 : 0, step: 1, value: Number.isFinite(c[s]) ? c[s] : '', attrs: { 'aria-describedby': 'own-say' }, oninput: () => { c[s] = what.valueAsNumber; tell(); } })
      : select(s === 'empty' ? Shapes.fieldsOf(c.of).map(f => [f, Settings.sayLine('', f)]) : Shapes.TO.map(t => [t[0], upper(t[1])]), c[s], { id: 'own-what', onchange: () => { c[s] = what.value; tell(); } });
    const place = counts ? select([['', 'The whole project'], ...docs, ...(c.in && !docs.some(d => d[0] === c.in) ? [[c.in, c.in]] : [])], c.in ?? '', { id: 'own-in', onchange: () => { if (place.value) c.in = place.value; else delete c.in; tell(); } }) : null;
    const when = select(Settings.WHEN, c.when ?? 0, { id: 'own-when', onchange: () => { if (Number(when.value)) c.when = Number(when.value); else delete c.when; } });
    const words = el('input', { type: 'text', id: 'own-words', dir: 'auto', value: c.say, maxLength: 120, placeholder: counts ? 'Example: ask the people who will use it' : 'Example: no photo of it', attrs: { 'aria-describedby': 'own-say' }, oninput: () => { c.say = words.value; say.textContent = ''; } });
    const level = select(Settings.LEVELS, c.level, { id: 'own-level', onchange: () => { c.level = Number(level.value); } });
    box.replaceChildren(el('div', { className: 'set-fields' }, field('About', of), label ? field('With label', label) : null, field('Wrong when', how), field({ words: 'Words, with commas', empty: 'Field', fewer: 'Number', more: 'Number' }[s] ?? 'Kind', what), place ? field('Counted in', place) : null, field('What the page says', words), field('Due', when), field('How serious', level)), out, say,
      el('div', { className: 'set-acts' }, el('button', { type: 'submit', className: 'main', textContent: st.id ? 'Change check' : 'Add check' }), plainBtn('Cancel', () => { st.own = null; app.refresh(); document.getElementById(back)?.focus(); })));
    tell();
  }
  box.onsubmit = ev => { ev.preventDefault(); const made = { ...c, say: c.say.trim() }, bad = Shapes.wrong(made); if (bad) { say.textContent = bad; document.getElementById(made.say ? 'own-what' : 'own-words').focus(); return; } const id = st.id || 'c' + Date.now().toString(36); st.own = null; done(id, made); document.getElementById(back)?.focus(); };
  draw(); return box;
}
function ownChecks(app, edit) {
  const st = app.state.settings, all = Object.entries(Settings.now().set.own ?? {}), add = edit && !st.own ? el('button', { type: 'button', id: 'own-add', textContent: 'Add check', onclick: () => { st.id = ''; st.own = { of: 'requirements', no: 'files', say: '', level: 2 }; app.refresh(); document.getElementById('own-of')?.focus(); } }) : null;
  const one = ([id, c]) => st.own && st.id === id ? el('li', {}, ownForm(app, st)) : el('li', { attrs: { 'data-own': id } }, el('div', {}, el('h3', { dir: 'auto', textContent: c.say }), el('p', { className: 'quiet', dir: 'auto', textContent: sayRule(c) }), found(app, c)),
    edit && !st.own ? el('div', { className: 'set-acts' }, plainBtn('Edit', () => { st.id = id; st.own = structuredClone(c); app.refresh(); document.getElementById('own-of')?.focus(); }, `Edit check: ${c.say}`), plainBtn('Remove', () => window.Kit.sure(`Remove the check “${c.say}”?`, '', 'Remove check', () => { Settings.change(app, 'own', id, undefined); app.announce('Removed in your draft.'); document.getElementById('own-add')?.focus(); }), `Remove check: ${c.say}`)) : null);
  return [section('set-o-h', 'Own checks', 'What this project looks for besides the standard. They show on Check the project.', all.length ? el('ul', { className: 'set-owns' }, ...all.map(one)) : edit ? null : el('p', { className: 'quiet', textContent: 'No own checks.' }), st.own && !st.id ? ownForm(app, st) : null, add)];
}

/* ---------- as a file, and in other projects ---------- */
/* What a check of the standard finds now. One that is off is looked for as well, because the file may turn it on. */
function findsNow(app, id) {
  const { g, S } = app.ctx, c = CHECKS[id], links = c.list === 'links', x = window.Gaps.look(g, S);
  if (!c.off) return links ? window.Gaps.find(app).filter(f => f.rule === c).length : window.Kit.review.find(app).find(f => f.id === id).list.length;
  return (c.row ? Shapes.find(c.row, x, links ? c.older : undefined) : links ? c.find?.(x, app) : c.look(g, S))?.filter(e => !g.unfilled(Array.isArray(e) ? e[0] : e)).length;
}
/* A file that was loaded, before any of it counts: st.look = { name, lines: [{ at, was, now, on }], faults, kept }. Every line is ticked, except what this project has and the file has not: a file with one new check in it would take the others away. */
async function load(app, st, file) {
  const read = Settings.read(await file.text()), mine = Settings.now().set, owner = renames ?? await connector.rights().then(may => may('write_schema'), () => false);
  if (read.unread) return tell('bad', `${file.name} can't be read as settings. It needs the whole JSON of a file that was saved here.`);
  const set = owner ? read.set : Settings.sameNames(read.set, mine), kept = !owner && Settings.changed(Settings.sameNames(read.set, mine), read.set).some(([, , now]) => now !== undefined);
  const lines = Settings.changed(mine, set).filter(([at]) => !read.left.includes(at)).map(([at, was, now]) => ({ at, was, now, on: now !== undefined }));
  if (!lines.length && !read.faults.length && !kept) return tell('', 'These are the settings this project has.');
  st.look = { name: file.name, lines, faults: read.faults, kept }; app.refresh(); document.getElementById('set-look-h')?.focus();
}
function tell(tone, words) { document.getElementById('set-file-say')?.replaceChildren(el('p', { className: tone, textContent: words })); }
function looked(app, st) {
  const { look } = st, say = el('p', { className: 'bad', id: 'set-look-say', attrs: { role: 'alert' } }), go = el('button', { type: 'button', className: 'main', id: 'set-use', onclick: use });
  const leave = () => { st.look = st.own = null; app.refresh(); };
  const ticked = () => look.lines.filter(l => l.on), named = () => { const n = ticked().length; go.textContent = n ? `Put ${n} in draft` : 'Put in draft'; go.disabled = !n || !!st.own; say.textContent = ''; };
  /* One line left out can make another one wrong: a prefix that only gets free with it. */
  function use() {
    const set = Settings.withAll(ticked().map(l => [l.at, l.now])), { faults } = Settings.read(JSON.stringify(set)); if (faults.length) { say.textContent = faults.join(' '); return; }
    const n = ticked().length; leave(); Settings.put(app, set); tell('', `${count(n, 'setting')} in your draft.`); document.getElementById('set-load')?.focus();
  }
  const line = (l, i) => {
    const c = l.now ?? l.was, own = l.at.startsWith('own '), id = 'set-l-' + i, key = l.at.slice(l.at.indexOf(' ') + 1);
    if (st.own && st.id === l.at) return el('li', {}, ownForm(app, st, { back: id + '-edit', done: (_, made) => { l.now = made; l.on = true; app.refresh(); } }));
    const n = l.at.startsWith('checks ') ? findsNow(app, key) : undefined;
    return el('li', { attrs: { 'data-at': l.at } }, el('div', {}, el('label', { className: 'set-pick' }, el('input', { type: 'checkbox', id, checked: l.on, onchange: ev => { l.on = ev.target.checked; named(); } }), el('span', { dir: 'auto', textContent: own ? c.say : Settings.say([l.at, l.was, l.now]) })),
      el('div', { className: 'set-more' }, own ? el('p', { className: 'quiet', dir: 'auto', textContent: sayRule(c) }) : null, own && l.was && l.now ? el('p', { className: 'quiet', dir: 'auto', textContent: `Now in this project: ${l.was.say}. ${sayRule(l.was)}` }) : null, own ? found(app, c) : n === undefined ? null : el('p', { className: n ? 'warn' : 'good', textContent: n ? `Finds ${count(n, 'item')} in this project.` : 'Finds nothing in this project.' }))),
      own && l.now && !st.own ? el('div', { className: 'set-acts' }, Object.assign(plainBtn('Edit', () => { st.id = l.at; st.own = structuredClone(c); app.refresh(); document.getElementById('own-of')?.focus(); }, `Edit check: ${c.say}`), { id: id + '-edit' })) : null);
  };
  const part = (name, what, is) => { const l = look.lines.map((x, i) => [x, i]).filter(([x]) => is(x)); return l.length ? [el('div', {}, el('h3', { textContent: name }), what ? el('p', { className: 'quiet', textContent: what }) : null), el('ul', { className: 'set-owns' }, ...l.map(x => line(...x)))] : []; };
  const box = section('set-look-h', `What is in ${look.name}`, look.lines.some(l => l.now !== undefined) ? "Untick what you don't want." : 'Nothing new that can be used.',
    look.kept ? el('p', { className: 'warn', textContent: 'Prefixes and labels stay as they are. Only an owner of the project can change them.' }) : null,
    look.faults.length ? el('div', {}, el('h3', { textContent: "Can't be used" }), el('ul', { className: 'set-list warn', id: 'set-look-faults' }, ...look.faults.map(t => el('li', { dir: 'auto', textContent: t })))) : null,
    ...part('New', '', l => l.was === undefined), ...part('Changed', '', l => l.was !== undefined && l.now !== undefined), ...part('Not in the file', 'This project has them. Tick what should be removed.', l => l.now === undefined),
    say, el('div', { className: 'set-acts' }, go, plainBtn('Cancel', () => { leave(); document.getElementById('set-load')?.focus(); })));
  named(); box.querySelector('h2').tabIndex = -1; return box;
}
let list = null;   // the other projects: [{ id, name, on, now, bad, done }]. Kept while the page is open
function share(app) {
  const st = app.state.settings; if (st.look) return [looked(app, st)];
  const waits = Settings.waiting(app).length, pick = el('input', { type: 'file', accept: '.json,.txt,.md', hidden: true, id: 'set-file', attrs: { 'aria-label': 'Settings file' }, onchange: async () => { const file = pick.files[0]; pick.value = ''; if (file) await load(app, st, file); } });
  const file = section('set-d-h', 'As a file', 'You can give the file to an AI, say which check you want, and load what it gives back.', el('div', { className: 'set-acts' }, el('button', { type: 'button', textContent: 'Save as file', onclick: () => window.Kit.download(`Silsila settings of ${app.ctx.project}.json`, Settings.file(app), 'application/json') }), el('button', { type: 'button', id: 'set-load', textContent: 'Load file', onclick: () => pick.click() }), pick), el('div', { id: 'set-file-say', attrs: { role: 'status' } }));
  const box = el('div', { className: 'set-others' }), names = () => list.filter(p => p.on && p.now?.lines.length);
  const again = id => { draw(); document.getElementById(id)?.focus(); };
  async function look(p) { p.now = p.bad = null; p.done = ''; again('set-o-' + p.id); try { p.now = await Settings.there(p.id); } catch (e) { p.bad = connector.saying(e); } again('set-o-' + p.id); }
  async function go() {
    const all = names(); for (const b of box.querySelectorAll('input, button')) b.disabled = true;
    for (const p of all) { try { const kept = await Settings.give(p.id, p.now); p.done = p.now.names && !p.now.owner ? 'Changed, except prefixes and labels. Only an owner of that project can change those.' : kept.length ? `Changed, but ${window.Kit.andList(kept.map(k => `"${k}"`))} still ${kept.length === 1 ? 'has its old name' : 'have their old names'} in Innoslate. Only an owner there can rename a label.` : 'Changed.'; p.on = false; p.now = null; } catch (e) { p.bad = connector.saying(e); p.now = null; } draw(); }
    app.announce(`${count(all.filter(p => p.done).length, 'project')} changed.`); document.getElementById('set-others-h')?.focus();
  }
  function draw() {
    if (!list) return box.replaceChildren(el('button', { type: 'button', textContent: 'Show my other projects', disabled: !!waits, onclick: async ev => { ev.target.disabled = true; try { list = (await connector.otherProjects()).map(p => ({ ...p, on: false })); again('set-others-h'); } catch (e) { box.append(el('p', { className: 'bad', textContent: connector.saying(e) })); ev.target.disabled = false; } } }), waits ? el('p', { className: 'small quiet', textContent: 'Save the settings in your draft first.' }) : '');
    const n = names().length;
    box.replaceChildren(list.length ? el('ul', { className: 'set-owns' }, ...list.map(p => el('li', { attrs: { 'data-project': p.id } }, el('div', {}, el('label', { className: 'set-pick' }, el('input', { type: 'checkbox', id: 'set-o-' + p.id, checked: p.on, disabled: !!waits, onchange: ev => { p.on = ev.target.checked; if (p.on) look(p); else again('set-o-' + p.id); } }), el('span', { dir: 'auto', textContent: p.name })),
      p.bad ? el('p', { className: 'small bad', textContent: p.bad }) : p.done ? el('p', { className: p.done === 'Changed.' ? 'small good' : 'small warn', textContent: p.done }) : !p.on ? null : !p.now ? el('p', { className: 'small quiet', textContent: 'Reading...' }) : p.now.lines.length ? el('ul', { className: 'set-list small' }, ...p.now.lines.map(t => el('li', { dir: 'auto', textContent: t }))) : el('p', { className: 'small quiet', textContent: p.now.names && !p.now.owner ? 'Only its prefixes and labels differ. Only an owner of that project can change those.' : 'It has the same settings.' }))))) : el('p', { className: 'quiet', textContent: "There is no other project you can change." }),
      waits ? el('p', { className: 'small quiet', textContent: 'Save the settings in your draft first.' }) : '', list.length ? el('div', { className: 'set-acts' }, el('button', { type: 'button', className: 'main', id: 'set-go', textContent: n ? `Change ${count(n, 'project')}` : 'Change projects', disabled: !n, onclick: go })) : '');
  }
  draw(); const others = section('set-others-h', 'Use in other projects', 'The settings of this project replace those of the projects you tick. This is saved in Innoslate right away.', box); others.querySelector('h2').tabIndex = -1;
  return [file, others];
}

/* ---------- the page ---------- */
function names(app, edit) {
  const { set } = Settings.now(), raw = app.model.schema, may = edit && renames === true;
  const keeps = key => { const n = app.ctx.items.filter(e => headOf(std(e.number)) === key && headOf(e.number) !== own(key)).length; return n ? `${count(n, 'item keeps', 'items keep')} the old prefix.` : ''; };
  const prefixes = Object.entries(STANDARD.prefixes).map(([key, name]) => value(app, { part: 'prefixes', id: key, name, was: key, now: own(key), wrong: v => Settings.wrongPrefix(key, v, set.prefixes ?? {}), note: keeps(key), edit: may }));
  const late = Settings.waiting(app).length ? [] : Settings.renamesIn(raw), old = new Map(late.map(l => [l.name, l.was]));   // names that only an owner can give, and nobody has yet
  const labels = Object.entries(STANDARD.labels).map(([key, cls]) => {
    let classId = null; try { classId = raw.classId(cls); } catch { /* a project without that class has no such label either */ }
    const now = ownLabel(key), there = classId != null && (raw.label(now, classId) ?? raw.label(key, classId)) != null;
    return value(app, { part: 'labels', id: key, name: key, was: key, now, edit: may && (there || now !== key), none: !there && now === key ? 'No label with this name in Innoslate yet' : '', note: old.has(now) ? `Still "${old.get(now)}" in Innoslate.` : '',
      wrong: v => Settings.wrongLabel(key, v, set.labels ?? {}) || (v !== key && classId != null && raw.label(v, classId) != null ? 'Innoslate already has a label with this name.' : '') });
  });
  return [section('set-p-h', 'Prefixes', edit && renames === false ? 'How numbers start. Only an owner of the project can change them.' : 'How numbers start. A new prefix is for new items. The ones that are there keep their number.', el('div', { className: 'set-rows set-prefixes' }, heads('Used for', 'In the standard', 'In this project'), ...prefixes)),
    section('set-l-h', 'Labels', edit && renames === false ? 'Only an owner of the project can change them.' : 'A new name is given to the label in Innoslate, so every item that has it keeps it.', may && late.length ? el('button', { type: 'button', id: 'set-late', textContent: `Rename ${count(late.length, 'label')} in Innoslate`, onclick: async ev => { ev.target.disabled = true; const kept = await connector.renameLabels(late); await app.reload(); app.announce(kept.length ? "Innoslate didn't take the new names." : 'Renamed.'); } }) : null, el('div', { className: 'set-rows' }, heads('Name in the standard', 'Name in this project'), ...labels))];
}
const PARTS = [['names', 'Prefixes and labels', names], ['forms', 'Forms', forms], ['checks', 'Checks', checks], ['own', 'Own checks', ownChecks], ['share', 'Other projects', share]];
window.Views = Object.assign(window.Views ?? {}, { settings(host, app, params) {
  askRights(app);
  const st = app.state.settings ??= { part: 'names', own: null, id: '' }; if (PARTS.some(p => p[0] === params.filter)) { st.part = params.filter; delete params.filter; }
  const edit = coach(); if (!edit) { st.own = null; if (st.part === 'share') st.part = 'names'; }
  const tabs = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Parts of the settings' } }, ...PARTS.filter(p => edit || p[0] !== 'share').map(([id, name]) => el('button', { type: 'button', id: 'set-to-' + id, textContent: name, onclick: () => { st.part = id; st.own = st.look = null; app.refresh(); }, attrs: { 'aria-pressed': String(st.part === id) } })));
  host.append(...head(app), el('div', { className: 'bar' }, tabs), ...PARTS.find(p => p[0] === st.part)[2](app, edit));
} });
})();
