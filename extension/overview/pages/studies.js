// Trade studies and decisions. A study is an Artifact whose text holds the comparison as a table, so anyone can read it in Innoslate too.
(() => {
/* ---------- the comparison: { method, question, baseline, options: [name], criteria: [{ name, weight }], scores: [criterion][option], notes }. null means not filled in ---------- */
const MINUS = '\u2212', BASE = 'baseline', PUGH = { '+': 1, 0: 0, [MINUS]: -1, [BASE]: 0 };
/* decode knows a study by its line, so changing one makes the studies already saved unreadable here. */
const METHODS = {
  pugh: { name: 'Pugh matrix', what: 'Pick a baseline and mark every other option as better, the same or worse. Good when you have no numbers yet.', foot: ['Better', 'Worse', 'Weighted net'],
    line: `Pugh matrix. Each option is compared with the baseline: + is better, 0 is the same, ${MINUS} is worse.`, choices: [['1', '+ better'], ['0', '0 same'], ['-1', MINUS + ' worse']] },
  weighted: { name: 'Weighted scores', what: 'Give every option 1 to 5 for each criterion. Good when you have facts to back each score.', foot: ['Weighted total'],
    line: 'Weighted scores. Each option gets 1 (poor) to 5 (very good) for each criterion.', choices: ['1', '2', '3', '4', '5'].map(n => [n, n]) },
};
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const heavy = w => w > 0 && w < Infinity;
const round = n => Number(n.toFixed(2)) + 0;   // what is compared is what is shown, so equal numbers on screen are always a tie
const signed = n => (n > 0 ? '+' : n < 0 ? MINUS : '') + Math.abs(n);

function totals(s) {
  const pugh = s.method === 'pugh', w = s.criteria.map(c => c.weight), sum = w.reduce((a, b) => a + b, 0), ready = w.every(heavy);
  const each = s.options.map((_, o) => {
    const col = s.scores.map(r => pugh && o === s.baseline ? 0 : r[o] ?? null), left = col.filter(v => v === null).length, all = col.reduce((a, v, i) => a + v * w[i], 0);
    return { left, plus: col.filter(v => v > 0).length, minus: col.filter(v => v < 0).length, done: ready && !left, total: ready && !left ? round(pugh ? all : all / sum) : null };
  });
  const done = each.filter(t => t.done), top = Math.max(...done.map(t => t.total));
  return { each, leaders: done.length > 1 ? each.flatMap((t, i) => t.done && t.total === top ? [i] : []) : [], complete: done.length === each.length };
}
const show = (s, t) => t.total === null ? '?' : s.method === 'pugh' ? signed(t.total) : t.total.toFixed(2);
const foot = (s, t) => s.method === 'pugh' ? [t.left ? '?' : String(t.plus), t.left ? '?' : String(t.minus), show(s, t)] : [show(s, t)];
/* The table as text, row by row. encode writes it and decode checks against it. */
function table(s) {
  const pugh = s.method === 'pugh', t = totals(s), cell = (v, o) => pugh && o === s.baseline ? BASE : v == null ? '?' : pugh ? ['0', '+', MINUS].at(v) : String(v);
  return [['Criterion', 'Weight', ...s.options], ...s.criteria.map((c, r) => [c.name, heavy(c.weight) ? String(c.weight) : '?', ...s.options.map((_, o) => cell(s.scores[r][o], o))]), ...METHODS[s.method].foot.map((name, i) => [name, '', ...t.each.map(x => foot(s, x)[i])])];
}
function encode(s) {
  const p = t => `<p>${esc(t)}</p>`, tr = (r, tag) => `<tr>${r.map(c => `<${tag}>${esc(c)}</${tag}>`).join('')}</tr>`, [top, ...rows] = table(s);
  return `${p(s.question)}${p(METHODS[s.method].line)}<table><thead>${tr(top, 'th')}</thead><tbody>${rows.map(r => tr(r, 'td')).join('')}</tbody></table>${s.notes ? s.notes.split('\n').map(p).join('') : ''}`;
}
/* The study in this text, or null when anything in it is not what encode would write: rewriting that would lose it. */
const OURS = 'p, table, thead, tbody, tr, th, td';
function decode(html) {
  if (!/<table/i.test(html ?? '')) return null;
  const body = new DOMParser().parseFromString(html, 'text/html').body, [q, how, grid, ...notes] = body.children, text = n => n.textContent.trim();
  if (grid?.tagName !== 'TABLE' || body.querySelector(`:not(${OURS}), table table, td p + p, th p + p`) || [q, how, ...notes].some(n => n.tagName !== 'P') || [...body.childNodes].some(n => n.nodeType === 3 && n.data.trim())) return null;
  const method = Object.keys(METHODS).find(m => METHODS[m].line === text(how)), rows = [...grid.rows].map(r => [...r.cells].map(text));
  if (!method) return null;
  const scored = rows.slice(1, -METHODS[method].foot.length), number = t => heavy(Number(t)) ? Number(t) : null;
  if (!scored.length || rows[0].length < 4) return null;
  const s = { method, question: text(q), baseline: method === 'pugh' ? Math.max(0, scored[0].slice(2).indexOf(BASE)) : 0, options: rows[0].slice(2), criteria: scored.map(r => ({ name: r[0], weight: number(r[1]) })),
    scores: scored.map(r => r.slice(2).map(t => method === 'pugh' ? PUGH[t] ?? null : /^[1-5]$/.test(t) ? Number(t) : null)), notes: notes.map(text).join('\n') };
  return JSON.stringify(table(s)) === JSON.stringify(rows) ? s : null;
}

/* ---------- the result in words ---------- */
const all = new Intl.ListFormat('en-GB'), any = new Intl.ListFormat('en-GB', { type: 'disjunction' });
/* A right-to-left name is set apart, or it pulls the numbers next to it out of place. */
const apart = t => /[\u0590-\u08ff\ufb1d-\ufefc]/.test(t) ? `\u2068${t}\u2069` : t;
const called = (s, o) => apart(s.options[o].trim()) || `Option ${o + 1}`;
function verdict(s, t = totals(s)) {
  if (!s.criteria.every(c => heavy(c.weight))) return 'Give every criterion a weight above 0 to see the totals.';
  if (!t.leaders.length) return 'Score at least two options on every criterion to see which one leads.';
  const lead = t.leaders.map(o => called(s, o)), left = t.each.flatMap((x, o) => x.done ? [] : [called(s, o)]), at = s.method === 'pugh' ? `a weighted net of ${show(s, t.each[t.leaders[0]])}` : `${show(s, t.each[t.leaders[0]])} out of 5`;
  return (lead.length > 1 ? `${all.format(lead)} tie at ${at}.` : `${lead[0]} leads with ${at}.`) + (left.length ? ` ${all.format(left)} ${left.length > 1 ? 'are' : 'is'} not finished, so ${left.length > 1 ? 'they are' : 'it is'} left out.` : '');
}
/* Would another option lead if one criterion mattered twice as much? */
function sensitivity(s) {
  const now = totals(s), by = new Map();
  if (!now.complete) return '';
  s.criteria.forEach((c, r) => {
    const l = String(totals({ ...s, criteria: s.criteria.map((x, i) => i === r ? { ...x, weight: x.weight * 2 } : x) }).leaders);
    if (l !== String(now.leaders)) by.set(l, [...by.get(l) ?? [], apart(c.name.trim()) || `Criterion ${r + 1}`]);
  });
  if (!by.size) return `${now.leaders.length > 1 ? 'The tie stays' : 'The winner stays the same'} if any one criterion counts double.`;
  return [...by].map(([l, names]) => { const who = l.split(',').map(o => called(s, o)); return `If ${any.format(names)} counted double, ${all.format(who)} would ${who.length > 1 ? 'tie' : 'lead'}.`; }).join(' ');
}
window.Study = { encode, decode, totals, verdict, sensitivity };

/* ---------- comparisons being worked on. Kept in the browser, like the draft, until they are added or thrown away ---------- */
const { $, el, plainBtn, count, renderPaged } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, short, textOf, mark, field, area, select, pageHead, linked, linkLine, openBtn, editBtn, linkGroups } = window.Kit;
const place = app => 'project-studies:' + app.ctx.home;
const works = app => app.state.comparing ??= (() => { try { return JSON.parse(localStorage.getItem(place(app))) ?? {}; } catch { return {}; } })();
function remember(app) { try { const w = Object.fromEntries(Object.entries(works(app)).filter(([, x]) => x.dirty)); Object.keys(w).length ? localStorage.setItem(place(app), JSON.stringify(w)) : localStorage.removeItem(place(app)); } catch { /* private window: it lives as long as the page */ } }
const row = (s, method) => s.options.map((_, o) => method === 'pugh' && o === s.baseline ? 0 : null);
/* other: the scores of the method that is not in use, so trying the other one loses nothing. */
const work = (s, e) => ({ s, other: s.criteria.map(() => row(s, s.method === 'pugh' ? 'weighted' : 'pugh')), name: e?.name ?? '', number: e?.number ?? '', from: e?.html ?? null, dirty: false });
const blank = () => { const s = { method: 'pugh', question: '', baseline: 0, options: ['', ''], criteria: [{ name: '', weight: 1 }], scores: [], notes: '' }; s.scores = [row(s, 'pugh')]; return work(s); };
/* Scores against a new baseline. Two options that both beat the old one, or both lost to it, have to be compared again. */
const rebase = (rows, to) => rows.forEach(r => { const b = r[to]; r.forEach((v, o) => { r[o] = o === to ? 0 : v === null || b === null || (v === b && v) ? null : Math.sign(v - b); }); });
const oneLine = t => t.replace(/\s+/g, ' ').trim();
const clean = s => ({ ...s, question: oneLine(s.question), baseline: s.method === 'pugh' ? s.baseline : 0, options: s.options.map(oneLine), criteria: s.criteria.map(c => ({ ...c, name: oneLine(c.name) })), notes: s.notes.split('\n').map(oneLine).filter(Boolean).join('\n') });
function problem(s) {
  const twice = l => l.findIndex((n, i) => l.findIndex(x => x.toLowerCase() === n.toLowerCase()) < i), names = s.criteria.map(c => c.name);
  if (!s.question) return ['Write what you are choosing first.', 'ts-q'];
  if (s.options.includes('')) return ['Name every option.', 'ts-o' + s.options.indexOf('')];
  if (names.includes('')) return ['Name every criterion, or remove the empty ones.', 'ts-c' + names.indexOf('')];
  if (twice(s.options) >= 0) return ['Two options have the same name.', 'ts-o' + twice(s.options)];
  if (twice(names) >= 0) return ['Two criteria have the same name.', 'ts-c' + twice(names)];
}

function editor(host, app, key, w) {
  const { g, S } = app.ctx, grid = el('table', { className: 'ts-grid' }), result = el('p', { className: 'ts-result', attrs: { role: 'status' } }), sense = el('p', { className: 'small quiet' }), hint = el('p', { className: 'small quiet' }), undo = el('p', { className: 'small', hidden: true }), err = el('p', { className: 'bad', attrs: { role: 'alert' } });
  const both = fn => [w.s.scores, w.other].forEach(fn), pughRows = () => w.s.method === 'pugh' ? w.s.scores : w.other;
  const touch = () => { w.dirty = true; undo.hidden = true; err.textContent = ''; live(); remember(app); };
  /* A change to the shape of the table. what: said next to a way back, for changes that lose scores. */
  function alter(fn, focus, what) {
    const before = JSON.stringify([w.s, w.other]);
    fn(w.s); draw(); touch();
    if (what) { undo.replaceChildren(what + ' ', plainBtn('Put it back', () => { [w.s, w.other] = JSON.parse(before); draw(); touch(); $('ts-add-c').focus(); })); undo.hidden = false; }
    $(focus)?.focus();
  }
  /* Everything that depends on names, weights or scores, without redrawing a field somebody is typing in. */
  function live() {
    const { s } = w, t = totals(s), text = verdict(s, t);
    for (const c of grid.querySelectorAll('[data-o]')) { const o = Number(c.dataset.o), r = c.dataset.r; c.dataset.option = called(s, o); if (r) c.querySelector('select')?.setAttribute('aria-label', `${s.criteria[r].name.trim() || `Criterion ${Number(r) + 1}`}, ${called(s, o)}`); }
    METHODS[s.method].foot.forEach((_, i, l) => s.options.forEach((_, o) => {
      const x = t.each[o], c = $(`ts-t${i}-${o}`), last = i === l.length - 1, lead = t.leaders.includes(o);
      c.replaceChildren(el('b', { textContent: foot(s, x)[i] }), ...(last ? [el('span', { className: 'small ' + (lead ? 'good' : x.done ? 'quiet' : 'warn'), textContent: x.left ? `${x.left} to score` : lead ? (t.leaders.length > 1 ? 'ties' : 'leads') : '' })] : []));
    }));
    for (const c of grid.querySelectorAll('[data-o]')) c.classList.toggle('lead', t.leaders.includes(Number(c.dataset.o)));
    s.criteria.forEach((c, r) => $('ts-w' + r).setAttribute('aria-invalid', String(!heavy(c.weight))));
    if (result.textContent !== text) result.textContent = text;
    sense.textContent = sensitivity(s);
  }
  const nameBox = (id, value, label, placeholder, set) => { const t = area(value, { id, rows: 1, maxLength: 120, placeholder, attrs: { 'aria-label': label } }); t.onkeydown = ev => { if (ev.key === 'Enter') ev.preventDefault(); }; t.addEventListener('input', () => { set(t.value); touch(); }); return t; };
  function score(r, o) {
    const { s } = w, choices = METHODS[s.method].choices, tone = () => { pick.className = pick.value === '' ? 'open-score' : s.method === 'pugh' ? { 1: 'good', '-1': 'bad' }[pick.value] ?? '' : ''; };
    const pick = select([['', 'Not scored'], ...choices], s.scores[r][o], { id: `ts-s${r}-${o}`, onchange: () => { s.scores[r][o] = pick.value === '' ? null : Number(pick.value); tone(); touch(); } });
    pick.onkeydown = ev => {   // one key per score, also the ones a list cannot find by its first letter
      const v = ev.ctrlKey || ev.metaKey || ev.altKey ? undefined : { Backspace: '', Delete: '', '=': '1', '+': '1', '-': '-1' }[ev.key] ?? (/^[0-5]$/.test(ev.key) ? ev.key : undefined);
      if (v === undefined || (v && !choices.some(c => c[0] === v)) || (ev.key === '1' && s.method === 'pugh')) return;
      ev.preventDefault(); pick.value = v; pick.onchange();
    };
    tone();
    return pick;
  }
  function draw() {
    const { s } = w, pugh = s.method === 'pugh', { foot: feet } = METHODS[s.method];
    const option = (name, o) => el('th', { scope: 'col', attrs: { 'data-o': o } }, nameBox('ts-o' + o, name, `Name of option ${o + 1}`, `Option ${o + 1}`, v => { s.options[o] = v; }),
      pugh ? el('label', { className: 'ts-base' }, el('input', { type: 'radio', name: 'ts-base', id: 'ts-b' + o, checked: o === s.baseline, onchange: () => alter(s => { rebase(s.scores, o); s.baseline = o; }, 'ts-b' + o, `${called(s, o)} is the baseline now. Scores that no longer follow are empty.`) }), 'Baseline') : null,
      s.options.length > 2 ? plainBtn('Remove', () => alter(s => { if (o === s.baseline) { s.baseline = o ? 0 : 1; rebase(pughRows(), s.baseline); } s.options.splice(o, 1); both(m => m.forEach(r => r.splice(o, 1))); if (o < s.baseline) s.baseline--; }, 'ts-add-o', `Removed ${called(s, o)}.`), `Remove ${called(s, o)}`) : null);
    const criterion = (c, r) => el('tr', {}, el('th', { scope: 'row' }, nameBox('ts-c' + r, c.name, `Name of criterion ${r + 1}`, r ? `Criterion ${r + 1}` : 'Such as cost', v => { c.name = v; })),
      el('td', { className: 'ts-weight' }, el('input', { type: 'number', id: 'ts-w' + r, min: 0, step: 'any', value: c.weight ?? '', attrs: { 'aria-label': `Weight of criterion ${r + 1}` }, oninput: ev => { c.weight = heavy(Number(ev.target.value)) ? Number(ev.target.value) : null; touch(); } })),
      ...s.options.map((_, o) => el('td', { attrs: { 'data-o': o, 'data-r': r } }, pugh && o === s.baseline ? el('span', { className: 'quiet', textContent: BASE }) : score(r, o))),
      el('td', { className: 'ts-cut' }, s.criteria.length > 1 ? plainBtn('Remove', () => alter(s => { s.criteria.splice(r, 1); both(m => m.splice(r, 1)); }, 'ts-add-c', `Removed ${c.name.trim() || `criterion ${r + 1}`}.`), `Remove ${c.name.trim() || `criterion ${r + 1}`}`) : null));
    grid.replaceChildren(el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: 'Criterion' }), el('th', { scope: 'col', className: 'ts-weight', textContent: 'Weight' }), ...s.options.map(option), el('td', { className: 'ts-cut' }))),
      el('tbody', {}, ...s.criteria.map(criterion)),
      el('tfoot', {}, ...feet.map((name, i) => el('tr', {}, el('th', { scope: 'row', colSpan: 2, textContent: name }), ...s.options.map((_, o) => el('td', { id: `ts-t${i}-${o}`, attrs: { 'data-o': o } })), el('td', { className: 'ts-cut' })))));
    hint.textContent = (pugh ? `Is each option better or worse than the baseline? Pick a score or type +, 0 or ${MINUS}.` : 'Pick a score or type 1 to 5. 1 is poor and 5 is very good.') + ' A weight of 2 makes a criterion count twice.';
  }

  function keep() {
    const s = clean(w.s), bad = problem(s);
    if (bad) { err.textContent = bad[0]; $(bad[1]).focus(); return; }
    // a new study gets another id when it is saved to Innoslate, so fall back to its number
    const old = g.items.find(e => String(e.id) === key) ?? (w.number ? g.lists.studies.find(e => e.number === w.number) : null), was = old && decode(old.html), name = oneLine(w.name) || connector.shortName(s.question);
    if (old && !was) { err.textContent = 'Somebody rewrote this study while you had it open, and this page cannot read it any more. Nothing was replaced.'; return; }
    if (old && old.html !== w.from) { w.from = old.html; err.textContent = 'Somebody changed this study while you had it open. Press the button again to replace their version with yours.'; return; }
    const set = { ...(old?.name !== name ? { name } : {}), ...(JSON.stringify(was) !== JSON.stringify(s) ? { html: encode(s) } : {}) }, classId = S.classId(KINDS.studies.cls);
    if (!old) Draft.batch(() => Draft.add({ classId, number: g.nextNumber('studies'), name, html: encode(s), labelIds: [S.label('Trade Study', classId)].filter(Boolean) }));
    else if (Object.keys(set).length) Draft.batch(() => Draft.edit(old, set));
    app.refresh(); delete works(app)[key]; remember(app); app.go('studies');
    app.announce(old ? 'Kept your changes. Not saved yet.' : 'Added the trade study. Not saved yet.');
  }

  const old = w.number || w.name, set = (o, k) => ev => { o()[k] = ev.target.value; touch(); };
  const q = area(w.s.question, { id: 'ts-q', maxLength: 500, placeholder: 'Example: Which sensor should detect a machine stop?' }), name = el('input', { type: 'text', id: 'ts-name', dir: 'auto', value: w.name, maxLength: 200 }), notes = area(w.s.notes, { id: 'ts-notes' });
  q.addEventListener('input', set(() => w.s, 'question')); name.addEventListener('input', set(() => w, 'name')); notes.addEventListener('input', set(() => w.s, 'notes'));
  host.append(pageHead(old ? [w.number, w.name].filter(Boolean).join(' ') : 'New trade study', KINDS.studies.what, el('button', { type: 'button', textContent: 'Back to trade studies', onclick: () => app.go('studies') })),
    el('div', { className: 'panel ts-editor' },
      el('div', { className: 'ts-names' }, field('What are you choosing?', q), field('Short name', name, 'Leave this empty to use the first words of the question.')),
      el('fieldset', { className: 'choices ts-methods' }, el('legend', { textContent: 'How do you want to compare?' }), ...Object.entries(METHODS).map(([m, x]) => el('label', {}, el('input', { type: 'radio', name: 'ts-method', id: 'ts-m-' + m, checked: w.s.method === m, onchange: () => alter(s => { [s.scores, w.other] = [w.other, s.scores]; s.method = m; }, 'ts-m-' + m) }), el('span', {}, el('b', { textContent: x.name }), el('span', { className: 'small quiet', textContent: x.what }))))),
      hint, el('div', { className: 'ts-scroll' }, grid),
      el('div', { className: 'ts-adds' }, el('button', { type: 'button', id: 'ts-add-c', textContent: 'Add criterion', onclick: () => alter(s => { s.criteria.push({ name: '', weight: 1 }); s.scores.push(row(s, s.method)); w.other.push(row(s, s.method === 'pugh' ? 'weighted' : 'pugh')); }, 'ts-c' + w.s.criteria.length) }),
        el('button', { type: 'button', id: 'ts-add-o', textContent: 'Add option', onclick: () => alter(s => { s.options.push(''); both(m => m.forEach(r => r.push(null))); }, 'ts-o' + w.s.options.length) }), undo),
      el('div', { className: 'ts-say' }, result, sense), field('Notes (optional)', notes, 'Where the scores come from, such as a datasheet or a quick test.'),
      err, el('div', { className: 'ts-adds' }, el('button', { type: 'button', className: 'main', id: 'ts-keep', textContent: old ? 'Keep changes' : 'Add trade study', onclick: keep }), el('p', { className: 'small quiet', textContent: 'If you leave now, your work waits for you on the trade studies page.' }))));
  draw(); live();
}

/* ---------- the page ---------- */
function decide(app, e, s) {
  const { S } = app.ctx, t = s && totals(s), who = t?.leaders.length === 1 ? s.options[t.leaders[0]] : '';
  app.create('decisions', [e], { name: e.name, ...(who ? { text: `We chose ${who}.`, attrs: { [S.property('Justification', S.classId('Decision'))]: `${verdict(s, t).replace(/[\u2068\u2069]/g, '')} See ${short(e)}.` } } : {}) });
}
/* Work that was started and not added yet, with a way to go on or drop it. */
function waiting(app, key, words) {
  const box = el('p', { className: 'small warn' }), ask = () => { box.replaceChildren('Throw away what you typed? ', plainBtn('Throw away', () => { delete works(app)[key]; remember(app); app.refresh(); app.announce('Thrown away.'); }), plainBtn('Keep it', start)); box.querySelector('button').focus(); };
  const start = () => box.replaceChildren(words + ' ', plainBtn('Continue', () => app.go('studies', { item: key })), plainBtn('Throw away', ask));
  start();
  return box;
}
function studyRow(app, e) {
  const { g } = app.ctx, s = decode(e.html), t = s && totals(s), key = String(e.id), compare = () => app.go('studies', { item: key });
  return el('article', { className: 'row', attrs: { 'data-id': key } },
    el('div', { className: 'row-top' }, el('div', { className: 'row-id' }, openBtn(app, e, s ? compare : undefined), mark(e)),
      el('div', { className: 'row-actions' }, s ? plainBtn('Edit comparison', compare, `Edit the comparison in ${title(e)}`) : plainBtn('Edit text', () => app.edit(e), `Edit the text of ${title(e)}`), plainBtn('Add decision for this', () => decide(app, e, s), `Add a decision for ${title(e)}`),
        s ? plainBtn('Details', () => app.edit(e), `Number, links and comments of ${title(e)}`) : null, Draft.isNew(e.id) ? null : plainBtn('Open in Innoslate', () => app.openIn(e), `Open ${title(e)} in Innoslate`))),
    ...(s ? [s.question === e.name ? null : el('p', { className: 'row-text', dir: 'auto', textContent: s.question }), el('p', { className: 'status ' + (!t.complete ? 'warn' : t.leaders.length > 1 ? 'quiet' : 'good'), textContent: verdict(s, t) }),
      el('p', { className: 'small quiet', textContent: `${METHODS[s.method].name}, ${count(s.criteria.length, 'criterion', 'criteria')}. Options: ${s.options.map((_, i) => `${called(s, i)} (${t.each[i].done ? show(s, t.each[i]) : 'not finished'})`).join(', ')}` })]
      : [textOf(e) ? el('p', { className: 'row-text ts-foreign', dir: 'auto', textContent: textOf(e) }) : null, el('p', { className: 'small quiet', textContent: textOf(e) ? 'This page cannot read a comparison in this text, so it can only be edited as text.' : 'This study has no text yet.' })]),
    works(app)[key] ? waiting(app, key, 'You have changes to this comparison that are not kept yet.') : null,
    linkLine(app, 'Decided in', g.lists.decisions.filter(d => linked(app, d, 'result of').includes(e)), 'No decision linked yet'));
}
function decisionRow(app, e) {
  const { g } = app.ctx, why = connector.plain(String(g.attr(e, 'Justification') ?? ''));
  // the links come from the registry in chain.js, so this row and the form always ask for the same ones
  const lines = linkGroups('decisions').map(x => ({ ...x, list: linked(app, e, x.rel).filter(y => x.kinds.includes(g.kind(y))) })), used = lines.some(x => !x.kinds.includes('studies') && x.list.length);
  return el('article', { className: 'row', attrs: { 'data-id': String(e.id) } },
    el('div', { className: 'row-top' }, el('div', { className: 'row-id' }, openBtn(app, e), mark(e)), el('div', { className: 'row-actions' }, editBtn(app, e))),
    textOf(e) && textOf(e) !== e.name ? el('p', { className: 'row-text', dir: 'auto', textContent: textOf(e) }) : null,
    why ? el('p', { className: 'row-text', dir: 'auto' }, el('span', { className: 'quiet', textContent: 'Why: ' }), why) : el('p', { className: 'small warn', textContent: 'No reason written yet' }),
    ...lines.map(x => linkLine(app, x.word, x.list)), used ? null : el('p', { className: 'small warn', textContent: 'Not linked to a requirement or part yet' }));
}

window.Views.studies = (host, app, params) => {
  const { g } = app.ctx, open = works(app), key = String(params.item ?? ''), here = g.lists.studies.find(e => String(e.id) === key), s = here && !open[key]?.dirty ? decode(here.html) : null;
  if (s) open[key] = work(s, here);
  if (open[key]) return editor(host, app, key, open[key]);
  for (const k in open) if (!open[k].dirty) delete open[k];

  const start = () => { open.new ??= blank(); app.go('studies', { item: 'new' }); }, K = KINDS.studies, D = KINDS.decisions;
  host.append(pageHead('Trade studies and decisions', 'Compare your options fairly, then write down what you decided and why.', el('button', { type: 'button', className: 'main', id: 'add', textContent: 'Add trade study', onclick: start })));
  const loose = Object.keys(open).filter(k => !g.lists.studies.some(e => String(e.id) === k)), studies = el('div', { className: 'rows' }), decisions = el('div', { className: 'rows' });
  const part = (id, name, what, action, ...kids) => el('section', { className: 'panel', attrs: { 'aria-labelledby': id } }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { id, textContent: name }), what ? el('p', { className: 'small quiet', textContent: what }) : null), action), ...kids);
  host.append(part('ts-h', g.lists.studies.length ? `${K.title} (${g.lists.studies.length})` : 'No trade studies yet', '', null, ...loose.map(k => waiting(app, k, `Not added yet: ${open[k].s.question.trim() || 'a comparison without a question'}`)), studies),
    part('dec-h', g.lists.decisions.length ? `${D.title} (${g.lists.decisions.length})` : 'No decisions yet', D.what, el('button', { type: 'button', id: 'add-decision', textContent: 'Add decision', onclick: () => app.create('decisions') }), decisions));
  renderPaged(studies, g.lists.studies, el('p', { textContent: 'Example: Which sensor should detect a machine stop? Compare a vibration sensor, a camera and a microphone on cost, accuracy and time to set up.' }), e => studyRow(app, e), { onAnnounce: app.announce });
  renderPaged(decisions, g.lists.decisions, el('p', { textContent: `Example: ${D.example}` }), e => decisionRow(app, e), { onAnnounce: app.announce });
};
})();
