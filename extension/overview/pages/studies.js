// Trade studies and decisions. A study is an Artifact whose text holds the comparison as a table, so anyone can read it in Innoslate too.
(() => {
/* ---------- the comparison: { method, question, baseline, options: [name], criteria: [{ name, weight }], scores: [criterion][option], notes }. null means not filled in ---------- */
const MINUS = '\u2212', BASE = 'baseline', PUGH = { '+': 1, 0: 0, [MINUS]: -1, [BASE]: 0 };
/* decode knows a study by its line, so changing one makes the studies already saved unreadable here. */
const METHODS = {
  pugh: { name: 'Pugh matrix', what: 'Mark each option as better (+), the same (0) or worse than a baseline. Good before you have exact numbers.', foot: ['Better', 'Worse', 'Weighted net'],
    line: `Pugh matrix. Each option is scored against the baseline: + is better, 0 is the same, ${MINUS} is worse.`,
    was: `Pugh matrix. Each option is compared with the baseline: + is better, 0 is the same, ${MINUS} is worse.`,   // studies saved before the wording changed
    choices: [['1', '+ better'], ['0', '0 same'], ['-1', MINUS + ' worse']] },
  weighted: { name: 'Weighted scores', what: 'Score each option 1 to 5 on every criterion. Good when you have measurements or datasheets.', foot: ['Weighted total'],
    line: 'Weighted scores. Each option is rated from 1 (poor) to 5 (strong) on every criterion.',
    was: 'Weighted scores. Each option gets 1 (poor) to 5 (very good) for each criterion.', choices: ['1', '2', '3', '4', '5'].map(n => [n, n]) },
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
  const method = Object.keys(METHODS).find(m => [METHODS[m].line, METHODS[m].was].includes(text(how))), rows = [...grid.rows].map(r => [...r.cells].map(text));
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
  return (lead.length > 1 ? `${all.format(lead)} tie at ${at}.` : `${lead[0]} leads with ${at}.`) + (left.length ? ` ${all.format(left)} ${left.length > 1 ? 'are' : 'is'} incomplete, so ${left.length > 1 ? 'they are' : 'it is'} left out.` : '');
}
/* Would another option lead if one criterion mattered twice as much? */
function sensitivity(s) {
  const now = totals(s), by = new Map();
  if (!now.complete) return '';
  s.criteria.forEach((c, r) => {
    const l = String(totals({ ...s, criteria: s.criteria.map((x, i) => i === r ? { ...x, weight: x.weight * 2 } : x) }).leaders);
    if (l !== String(now.leaders)) by.set(l, [...by.get(l) ?? [], apart(c.name.trim()) || `Criterion ${r + 1}`]);
  });
  if (!by.size) return `${now.leaders.length > 1 ? 'The tie stays' : 'The winner stays the same'} if you double the weight of any criterion.`;
  return [...by].map(([l, names]) => { const who = l.split(',').map(o => called(s, o)); return `Doubling the weight of ${any.format(names)} changes the result: ${all.format(who)} would ${who.length > 1 ? 'tie' : 'lead'}.`; }).join(' ');
}
/* A study written in Innoslate, or anywhere else: what can be read out of it. A table of criteria against options, or the usual sentences
   "Criteria (weight): cost (0.3); size (0.2). Totals: A 4.5; B 3.1." Nothing is guessed: a score that is not there stays empty. */
const flat = t => t.replace(/\s+/g, ' ').trim();
function glean(html, name = '') {
  if (!html || decode(html)) return null;
  const body = new DOMParser().parseFromString(html, 'text/html').body, words = connector.plain(html), out = { options: [], criteria: [], scores: null, given: null, pictures: !!body.querySelector('img'), text: words };
  for (const grid of body.querySelectorAll('table')) {
    const rows = [...grid.rows].map(r => [...r.cells].map(c => flat(c.textContent))), top = rows[0] ?? [], weigh = top.findIndex((c, i) => i && /weight/i.test(c)), first = weigh > 0 ? weigh + 1 : 1;
    if (rows.length < 3 || top.length - first < 2 || rows.some(r => r.length !== top.length) || !/criteri|factor|attribute|metric/i.test(top[0])) continue;
    const isFoot = r => /^(weighted )?(total|sum|net|score|better|worse|rank)/i.test(r[0]), lines = rows.slice(1).filter(r => r[0] && !isFoot(r)), value = c => PUGH[c.replace('-', MINUS)] ?? (/^same|^s$/i.test(c) ? 0 : /^(datum|baseline|reference)$/i.test(c) ? 0 : /^[1-5]$/.test(c) ? Number(c) : null);
    const cells = lines.flatMap(r => r.slice(first)), pugh = cells.some(c => /^[+\-\u2212]$|^(datum|baseline)$/i.test(c));
    Object.assign(out, { method: pugh ? 'pugh' : 'weighted', options: top.slice(first), criteria: lines.map(r => ({ name: r[0], weight: weigh > 0 && heavy(parseFloat(r[weigh])) ? parseFloat(r[weigh]) : weigh > 0 ? null : 1 })), scores: lines.map(r => r.slice(first).map(c => { const v = value(c); return v !== null && (pugh ? Math.abs(v) <= 1 : v >= 1) ? v : null; })) });
    if (pugh) out.baseline = Math.max(0, top.slice(first).findIndex((_, o) => lines.every(r => /^(datum|baseline|reference|0|s|same)$/i.test(r[first + o]))));
    return out;
  }
  const line = /criteria[^:]{0,30}:\s*(.+?\((?:\d*\.)?\d+%?\))\s*(?:\.|\n|$)/is.exec(words), sums = /totals?\s*:\s*([\s\S]+?)(?:\.(?=\s|$)|\n|$)/i.exec(words);
  if (line) out.criteria = line[1].split(/;\s*/).map(x => /^([\s\S]*?)\s*\(((?:\d*\.)?\d+)%?\)$/.exec(x.trim())).filter(Boolean).map(m => ({ name: flat(m[1]), weight: Number(m[2]) }));
  if (sums) { const list = sums[1].split(/;\s*/).map(x => /^([\s\S]*?)\s*[:=]?\s+((?:\d*\.)?\d+)$/.exec(x.trim())); if (list.length > 1 && list.every(Boolean)) { out.options = list.map(m => flat(m[1])); out.given = list.map(m => Number(m[2])); } }
  if (out.criteria.length || out.options.length) out.method = 'weighted';
  return out;
}
const leading = f => { const top = Math.max(...f.given), who = f.options.filter((_, i) => f.given[i] === top); return who.length > 1 ? `${all.format(who.map(apart))} tie at ${top}.` : `${apart(who[0])} leads with ${top}.`; };

window.Study = { glean, encode, decode, totals, verdict, sensitivity };

/* ---------- comparisons being worked on. Kept in the browser, like the draft, until they are added or thrown away ---------- */
const { $, el, plainBtn, count, renderPaged } = window.OverviewUI;
const { KINDS } = window.Chain;
const { title, short, textOf, nameOf, row: itemRow, mark, field, area, select, pageHead, linked, linkLine, openBtn, itemActs, linkGroups } = window.Kit;
const place = app => 'project-studies:' + app.ctx.home;
/* Only comparisons in the shape this version works with; one kept by another version is left out instead of breaking the page. */
const whole = w => w?.s && Array.isArray(w.other) && [w.s.options, w.s.criteria, w.s.scores].every(Array.isArray) && w.s.scores.length === w.s.criteria.length && w.other.length === w.s.criteria.length && [...w.s.scores, ...w.other].every(r => Array.isArray(r) && r.length === w.s.options.length);
const works = app => app.state.comparing ??= (() => { try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(place(app))) ?? {}).filter(([, w]) => whole(w))); } catch { return {}; } })();
function remember(app) { try { const w = Object.fromEntries(Object.entries(works(app)).filter(([, x]) => x.dirty)); Object.keys(w).length ? localStorage.setItem(place(app), JSON.stringify(w)) : localStorage.removeItem(place(app)); } catch { /* private window: it lives as long as the page */ } }
const row = (s, method) => s.options.map((_, o) => method === 'pugh' && o === s.baseline ? 0 : null);
/* other: the scores of the method that is not in use, so trying the other one loses nothing. */
const work = (s, e) => ({ s, other: s.criteria.map(() => row(s, s.method === 'pugh' ? 'weighted' : 'pugh')), name: e?.name ?? '', number: e?.number ?? '', from: e?.html ?? null, dirty: false });
/* Somebody else's study in the editor: what was read is filled in, and every word of the original goes along in the notes. */
const adopt = (e, f) => { const s = { method: f.method ?? 'weighted', question: nameOf(e), baseline: f.baseline ?? 0, options: f.options.length > 1 ? f.options : ['', ''], criteria: f.criteria.length ? f.criteria.map(c => ({ ...c })) : [{ name: '', weight: 1 }], scores: null, notes: f.text }; s.scores = f.scores ?? s.criteria.map(() => row(s, s.method)); return { ...work(s, e), adopted: true }; };
const blank = () => { const s = { method: 'pugh', question: '', baseline: 0, options: ['', ''], criteria: [{ name: '', weight: 1 }], scores: [], notes: '' }; s.scores = [row(s, 'pugh')]; return work(s); };
/* Scores against a new baseline. Two options that both beat the old one, or both lost to it, have to be compared again. */
const rebase = (rows, to) => rows.forEach(r => { const b = r[to]; r.forEach((v, o) => { r[o] = o === to ? 0 : v === null || b === null || (v === b && v) ? null : Math.sign(v - b); }); });
const oneLine = t => t.replace(/\s+/g, ' ').trim();
const clean = s => ({ ...s, question: oneLine(s.question), baseline: s.method === 'pugh' ? s.baseline : 0, options: s.options.map(oneLine), criteria: s.criteria.map(c => ({ ...c, name: oneLine(c.name) })), notes: s.notes.split('\n').map(oneLine).filter(Boolean).join('\n') });
function problem(s) {
  const twice = l => l.findIndex((n, i) => l.findIndex(x => x.toLowerCase() === n.toLowerCase()) < i), names = s.criteria.map(c => c.name);
  if (!s.question) return ['Write the decision question first.', 'ts-q'];
  if (s.options.includes('')) return ['Give every option a name.', 'ts-o' + s.options.indexOf('')];
  if (names.includes('')) return ['Name every criterion, or remove blank ones.', 'ts-c' + names.indexOf('')];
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
    if (what) { undo.replaceChildren(what + ' ', plainBtn('Undo', () => { [w.s, w.other] = JSON.parse(before); draw(); touch(); $('ts-add-c').focus(); })); undo.hidden = false; }
    $(focus)?.focus();
  }
  /* Everything that depends on names, weights or scores, without redrawing a field somebody is typing in. */
  function live() {
    const { s } = w, t = totals(s), text = verdict(s, t);
    for (const c of grid.querySelectorAll('[data-o]')) { const o = Number(c.dataset.o), r = c.dataset.r; c.dataset.option = called(s, o); if (r) c.querySelector('select')?.setAttribute('aria-label', `${s.criteria[r].name.trim() || `Criterion ${Number(r) + 1}`}, ${called(s, o)}`); }
    METHODS[s.method].foot.forEach((_, i, l) => s.options.forEach((_, o) => {
      const x = t.each[o], c = $(`ts-t${i}-${o}`), last = i === l.length - 1, lead = t.leaders.includes(o);
      c.replaceChildren(el('b', { textContent: foot(s, x)[i] }), ...(last ? [el('span', { className: 'small ' + (lead ? 'good' : x.done ? 'quiet' : 'warn'), textContent: x.left ? `${x.left} left to score` : lead ? (t.leaders.length > 1 ? 'ties' : 'leads') : '' })] : []));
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
    const option = (name, o) => el('th', { scope: 'col', attrs: { 'data-o': o } }, nameBox('ts-o' + o, name, `Option ${o + 1} name`, `Option ${o + 1}`, v => { s.options[o] = v; }),
      pugh ? el('label', { className: 'ts-base' }, el('input', { type: 'radio', name: 'ts-base', id: 'ts-b' + o, checked: o === s.baseline, onchange: () => alter(s => { rebase(s.scores, o); s.baseline = o; }, 'ts-b' + o, `${called(s, o)} is now the baseline. Scores that could be converted were kept, the rest were cleared.`) }), 'Baseline') : null,
      s.options.length > 2 ? plainBtn('Remove', () => alter(s => { if (o === s.baseline) { s.baseline = o ? 0 : 1; rebase(pughRows(), s.baseline); } s.options.splice(o, 1); both(m => m.forEach(r => r.splice(o, 1))); if (o < s.baseline) s.baseline--; }, 'ts-add-o', `Removed ${called(s, o)}.`), `Remove ${called(s, o)}`) : null);
    const criterion = (c, r) => el('tr', {}, el('th', { scope: 'row' }, nameBox('ts-c' + r, c.name, `Criterion ${r + 1} name`, r ? `Criterion ${r + 1}` : 'Example: cost', v => { c.name = v; })),
      el('td', { className: 'ts-weight' }, el('input', { type: 'number', id: 'ts-w' + r, min: 0, step: 'any', value: c.weight ?? '', attrs: { 'aria-label': `Criterion ${r + 1} weight` }, oninput: ev => { c.weight = heavy(Number(ev.target.value)) ? Number(ev.target.value) : null; touch(); } })),
      ...s.options.map((_, o) => el('td', { attrs: { 'data-o': o, 'data-r': r } }, pugh && o === s.baseline ? el('span', { className: 'quiet', textContent: BASE }) : score(r, o))),
      el('td', { className: 'ts-cut' }, s.criteria.length > 1 ? plainBtn('Remove', () => alter(s => { s.criteria.splice(r, 1); both(m => m.splice(r, 1)); }, 'ts-add-c', `Removed ${c.name.trim() || `criterion ${r + 1}`}.`), `Remove ${c.name.trim() || `criterion ${r + 1}`}`) : null));
    grid.replaceChildren(el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: 'Criterion' }), el('th', { scope: 'col', className: 'ts-weight', textContent: 'Weight' }), ...s.options.map(option), el('td', { className: 'ts-cut' }))),
      el('tbody', {}, ...s.criteria.map(criterion)),
      el('tfoot', {}, ...feet.map((name, i) => el('tr', {}, el('th', { scope: 'row', colSpan: 2, textContent: name }), ...s.options.map((_, o) => el('td', { id: `ts-t${i}-${o}`, attrs: { 'data-o': o } })), el('td', { className: 'ts-cut' })))));
    hint.textContent = (pugh ? `Compare each option to the baseline. Pick a score, or type +, 0 or ${MINUS}.` : 'Pick a score, or type 1 to 5 (1 = poor, 5 = strong).') + ' A weight of 2 counts a criterion twice.';
  }

  function keep() {
    const s = clean(w.s), bad = problem(s);
    if (bad) { err.textContent = bad[0]; $(bad[1]).focus(); return; }
    // a new study gets another id when it is saved to Innoslate, so fall back to its number
    const old = g.items.find(e => String(e.id) === key) ?? (w.number ? g.lists.studies.find(e => e.number === w.number) : null), was = old && decode(old.html), name = oneLine(w.name) || connector.shortName(s.question);
    if (old && !was && !w.adopted) { err.textContent = "Somebody rewrote this study in a way this page can't read. Nothing was overwritten."; return; }
    if (old && old.html !== w.from) { w.from = old.html; err.textContent = 'Somebody changed this study while you had it open. Press the button again to replace their version with yours.'; return; }
    const set = { ...(old?.name !== name ? { name } : {}), ...(JSON.stringify(was) !== JSON.stringify(s) ? { html: encode(s) } : {}) }, classId = S.classId(KINDS.studies.cls);
    if (!old) Draft.batch(() => Draft.add({ classId, number: g.nextNumber('studies'), name, html: encode(s), labelIds: [S.label('Trade Study', classId)].filter(Boolean) }));
    else if (Object.keys(set).length) Draft.batch(() => Draft.edit(old, set));
    app.refresh(); delete works(app)[key]; remember(app); app.go(from(app));
    app.announce(old ? 'Saved to draft.' : 'Added trade study to draft.');
  }

  const old = w.number || w.name, set = (o, k) => ev => { o()[k] = ev.target.value; touch(); };
  const q = area(w.s.question, { id: 'ts-q', maxLength: 500, placeholder: 'Example: Which sensor should detect a machine stop?' }), name = el('input', { type: 'text', id: 'ts-name', dir: 'auto', value: w.name, maxLength: 200 }), notes = area(w.s.notes, { id: 'ts-notes' });
  q.addEventListener('input', set(() => w.s, 'question')); name.addEventListener('input', set(() => w, 'name')); notes.addEventListener('input', set(() => w.s, 'notes'));
  host.append(pageHead(old ? [w.number, w.name].filter(Boolean).join(' ') : 'New trade study', KINDS.studies.what, window.Kit.wordBtn('back', 'Trade studies', () => app.go(from(app)))),
    el('div', { className: 'panel ts-editor' },
      el('div', { className: 'ts-names' }, field('Decision question', q), field('Short name', name, 'Leave it empty to use the first few words of the question.')),
      el('fieldset', { className: 'choices ts-methods' }, el('legend', { textContent: 'Comparison method' }), ...Object.entries(METHODS).map(([m, x]) => el('label', {}, el('input', { type: 'radio', name: 'ts-method', id: 'ts-m-' + m, checked: w.s.method === m, onchange: () => alter(s => { [s.scores, w.other] = [w.other, s.scores]; s.method = m; }, 'ts-m-' + m) }), el('span', {}, el('b', { textContent: x.name }), el('span', { className: 'small quiet', textContent: x.what }))))),
      hint, el('div', { className: 'ts-scroll' }, grid),
      el('div', { className: 'ts-adds' }, el('button', { type: 'button', id: 'ts-add-c', textContent: 'Add criterion', onclick: () => alter(s => { s.criteria.push({ name: '', weight: 1 }); s.scores.push(row(s, s.method)); w.other.push(row(s, s.method === 'pugh' ? 'weighted' : 'pugh')); }, 'ts-c' + w.s.criteria.length) }),
        el('button', { type: 'button', id: 'ts-add-o', textContent: 'Add option', onclick: () => alter(s => { s.options.push(''); both(m => m.forEach(r => r.push(null))); }, 'ts-o' + w.s.options.length) }), undo),
      el('div', { className: 'ts-say' }, result, sense), field('Notes (optional)', notes, 'Note where your scores come from, like a datasheet or a quick test.'),
      err, el('div', { className: 'ts-adds' }, el('button', { type: 'button', className: 'main', id: 'ts-keep', textContent: old ? 'Save to draft' : 'Add trade study', onclick: keep }), el('p', { className: 'small quiet', textContent: 'If you leave now, this comparison stays on the Trade studies page.' }))));
  draw(); live();
}

/* ---------- the page ---------- */
function decide(app, e, s) {
  const { S } = app.ctx, t = s && totals(s), who = t?.leaders.length === 1 ? s.options[t.leaders[0]] : '';
  app.create('decisions', [e], { name: e.name, ...(who ? { text: `We chose ${who}.`, attrs: { [S.property('Justification', S.classId('Decision'))]: `${verdict(s, t).replace(/[\u2068\u2069]/g, '')} See ${short(e)}.` } } : {}) });
}
/* Work that was started and not added yet, with a way to go on or drop it. */
function waiting(app, key, words) {
  const box = el('p', { className: 'small warn' }), ask = () => { box.replaceChildren('Drop these changes? ', plainBtn('Drop changes', () => { delete works(app)[key]; remember(app); app.refresh(); app.announce('Changes dropped.'); }), plainBtn('Keep editing', start)); box.querySelector('button').focus(); };
  const start = () => box.replaceChildren(words + ' ', plainBtn('Continue', () => app.go(from(app), { item: key })), plainBtn('Drop changes', ask));
  start();
  return box;
}
/* What an option got, best first, so the result reads at a glance. */
const ranked = f => el('ul', { className: 'ts-rank' }, ...f.options.map((o, i) => [o, f.given[i]]).sort((a, b) => b[1] - a[1]).map(([o, n], i, l) => el('li', { className: n === l[0][1] ? 'top' : '' }, el('span', { dir: 'auto', textContent: o }), el('span', { className: 'ts-bar', attrs: { 'aria-hidden': 'true' } }, Object.assign(el('span'), { style: `width:${Math.max(2, n / Math.max(5, l[0][1]) * 100)}%` })), el('b', { className: 'tabular', textContent: String(n) }))));
function studyRow(app, e) {
  const { g } = app.ctx, s = decode(e.html), f = s ? null : glean(e.html), t = s && totals(s), key = String(e.id), look = () => app.go(from(app), { item: key });
  return itemRow({ id: key, name: [openBtn(app, e, look), mark(e)],
    acts: [s ? plainBtn('Edit comparison', look, `Edit comparison in ${title(e)}`) : null, s || f?.pictures ? null : plainBtn('Score it here', () => score(app, e, f), `Score the options of ${title(e)} here`), plainBtn('Add decision', () => decide(app, e, s), `Add decision for ${title(e)}`),
      s ? plainBtn('Details', () => app.open(e), `View details, links, and comments for ${title(e)}`) : null, ...itemActs(app, e)],
    main: [...(s ? [s.question === e.name ? null : el('p', { className: 'row-text', dir: 'auto', textContent: s.question }), el('p', { className: 'status ' + (!t.complete ? 'warn' : t.leaders.length > 1 ? 'quiet' : 'good'), textContent: verdict(s, t) }),
      el('p', { className: 'small quiet', textContent: `${METHODS[s.method].name}, ${count(s.criteria.length, 'criterion', 'criteria')}. Options: ${s.options.map((_, i) => `${called(s, i)} (${t.each[i].done ? show(s, t.each[i]) : 'incomplete'})`).join(', ')}` })]
      : [f?.given ? el('p', { className: 'status good', textContent: leading(f) }) : null, f?.options.length ? el('p', { className: 'small quiet', textContent: `${f.criteria.length ? count(f.criteria.length, 'criterion', 'criteria') + '. ' : ''}Options: ${f.options.map((o, i) => f.given ? `${o} (${f.given[i]})` : o).join(', ')}` })
        : textOf(e) ? el('p', { className: 'row-text clamp', dir: 'auto', textContent: textOf(e) }) : el('p', { className: 'small warn', textContent: fileOf(app, e) ? 'Only a file so far. Open it to see the file.' : 'Nothing written yet.' })]),
    works(app)[key] ? waiting(app, key, "This comparison has changes that aren't in your draft yet.") : null],
    side: [linkLine(app, 'Decided in', decided(app, e), 'No decision yet')] });
}
/* Innoslate joins a study and its decision in more than one way. */
/* The page with studies somebody came from, and goes back to. */
const from = app => app.state.studiesOn ?? 'studies';
const decided = (app, e) => app.ctx.g.lists.decisions.filter(d => d.rels.some(r => r.targetId === e.id));
const fileOf = (app, e) => { const { S, g } = app.ctx, id = S.property('File', e.classId); return id != null && typeof e.attrs?.[id] === 'string' ? e.attrs[id] : null; };
function score(app, e, f) { works(app)[String(e.id)] ??= adopt(e, f ?? { options: [], criteria: [], text: textOf(e) }); app.go(from(app), { item: String(e.id) }); }
/* A study that is not in our table shape, read on our page: the result, the criteria, the words as written and the file that came with it. */
function reader(host, app, e) {
  const { g } = app.ctx, f = glean(e.html) ?? { options: [], criteria: [], text: '' }, file = fileOf(app, e);
  host.append(pageHead(title(e), 'Written in Innoslate. You can edit it here.', window.Kit.wordBtn('back', 'Trade studies', () => app.go(from(app))), window.Kit.iconBtn('edit', `Edit ${title(e)}`, () => app.edit(e), { className: 'box', tip: 'Edit' }),
    f.pictures ? null : window.Kit.wordBtn('studies', 'Score it here', () => score(app, e, f), { className: 'main', id: 'ts-adopt' })));
  const part = (icon, name, ...kids) => el('section', { className: 'panel' }, el('h2', {}, window.Kit.icon(icon), name), ...kids), sum = f.criteria.reduce((a, c) => a + (c.weight ?? 0), 0), facts = [];
  if (f.given) facts.push(part('done', 'Result', el('p', { className: 'status good', textContent: leading(f) }), ranked(f)));
  if (f.criteria.length) facts.push(part('studies', 'What counted', el('div', { className: 'table' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: 'Criterion' }), el('th', { scope: 'col', textContent: 'Weight' }))), el('tbody', {}, ...f.criteria.map(c => el('tr', {}, el('th', { scope: 'row', dir: 'auto', textContent: c.name }), el('td', { className: 'tabular', textContent: c.weight == null ? '?' : sum > .99 && sum < 1.01 ? `${Math.round(c.weight * 100)}%` : String(c.weight) }))))))));
  if (facts.length) host.append(el('div', { className: 'halves' }, ...facts));
  host.append(part('documents', 'As written', f.text ? window.Kit.rich(e.html) : el('p', { className: 'quiet', textContent: 'Nothing written yet. Score it here, or edit the text.' })));
  if (file) { const box = part('files', 'File', el('p', { className: 'small quiet', textContent: 'Reading the file...' })); host.append(box); connector.fileInfo([file]).then(async info => {
    const it = info.get(file), name = it?.name ?? 'File', shown = /^image\//.test(it?.contentType ?? it?.type ?? '') || /\.(png|jpe?g|gif|webp|svg)$/i.test(name) ? await connector.picture(file).catch(() => null) : null;
    box.lastChild.replaceWith(el('div', { className: 'ts-file' }, shown ? el('img', { src: shown, alt: name }) : null, el('p', { className: 'line' }, el('span', { textContent: name }), plainBtn('Download', () => connector.download(file, name), `Download ${name}`))));
  }).catch(() => box.lastChild.replaceWith(plainBtn('Download', () => connector.download(file, nameOf(e))))); }
  const links = [linkLine(app, 'Decided in', decided(app, e), 'No decision yet'), linkLine(app, 'Used for', [...new Set(e.rels.map(r => g.byId.get(r.targetId)).filter(x => x && ['requirements', 'system', 'functions', 'parts'].includes(g.kind(x))))])].filter(Boolean);
  host.append(part('link', 'Linked to', ...links, el('div', {}, window.Kit.wordBtn('decisions', 'Add decision', () => decide(app, e, null)))));
}
function decisionRow(app, e) {
  const { g } = app.ctx, why = connector.plain(String(g.attr(e, 'Justification') ?? ''));
  // the links come from the registry in chain.js, so this row and the form always ask for the same ones. Older decisions carry other names for them.
  const lines = linkGroups('decisions').map(x => ({ ...x, list: [...new Set(e.rels.map(r => g.byId.get(r.targetId)).filter(y => y && x.kinds.includes(g.kind(y))))].sort(window.Graph.byNumber) })), used = lines.some(x => (g.strict || !x.kinds.includes('studies')) && x.list.length);   // on the standard a decision is the result of its study, and needs no other link
  return itemRow({ id: e.id, name: [openBtn(app, e), mark(e)], acts: itemActs(app, e), text: textOf(e) === nameOf(e) ? '' : textOf(e),
    main: [why ? el('p', { className: 'row-text', dir: 'auto' }, el('span', { className: 'quiet', textContent: 'Reason: ' }), why) : el('p', { className: 'small warn', textContent: 'No reason written yet' })],
    side: [...lines.map(x => linkLine(app, x.word, x.list)), used ? null : el('p', { className: 'small warn', textContent: g.strict ? 'Not linked to what it is about yet' : 'Not linked to a requirement or part yet' })] });
}
/* A report or a standard with a number taken from it. */
const fileRow = (app, e) => itemRow({ id: e.id, name: [openBtn(app, e), mark(e)], acts: itemActs(app, e), text: textOf(e) === nameOf(e) ? '' : textOf(e), side: [linkLine(app, 'Number for', window.Linked.sourcesOf(app.ctx.g, e, ['system']))] });

/* The page of every study, and one page for each purpose a study has on the process map. strict: what it says on a project that follows the standard. */
const PART = {
  concept: { what: 'Compare whole designs, then write down the one you picked and why.', none: 'No trade studies for the concept yet', example: 'Example: How should a machine stop be noticed? Compare a sensor on each machine, one camera for the hall, and a button for the operator.' },
  sizing: { what: 'Studies that set a number for a subsystem. A study is listed here once it is linked to a subsystem requirement.', none: 'No study is linked to a subsystem requirement yet', example: 'Example: How fast does the alert have to arrive? Compare 1, 5 and 30 seconds on lost output and cost.',
    strict: { title: 'Documents', what: 'What stands behind the numbers of the subsystem requirements: a trade study, a report or a standard. Link it on the requirement, under "Number from".', none: 'No number of a subsystem requirement has a document behind it yet' } },
  choosing: { what: 'Studies that picked a component. A study is listed here once its decision is linked to the selected component.', none: 'No study is linked to a selected component yet', example: 'Example: Which sensor should detect a machine stop? Compare a vibration sensor, camera, and microphone on cost, accuracy, and setup time.',
    strict: { what: 'Compare components for a subsystem, then write down the one you picked and why. Name the component in the decision.', none: 'No trade studies for components yet' } },
};
const view = on => (host, app, params) => {
  app.state.studiesOn = on;
  const { g } = app.ctx, open = works(app), key = String(params.item ?? ''), here = g.lists.studies.find(e => String(e.id) === key), s = here && !open[key]?.dirty ? decode(here.html) : null;
  if (s) open[key] = work(s, here);
  if (open[key]) return editor(host, app, key, open[key]);
  if (here) return reader(host, app, here);
  for (const k in open) if (!open[k].dirty) delete open[k];

  const start = () => { open.new ??= blank(); app.go(on, { item: 'new' }); }, K = KINDS.studies, D = KINDS.decisions;
  const P = PART[on] && { ...PART[on], ...(g.strict && PART[on].strict) }, mine = P ? window.ProcessMap.studiesFor(g, app.ctx.S)[on] : g.lists.studies, chose = P ? [...new Set(mine.flatMap(s => window.Kit.review.decisionsOf(g, s)))] : g.lists.decisions;
  host.append(pageHead(P ? window.Flow.titleOf(on) : 'Trade studies and decisions', P?.what ?? 'Weigh your options side by side, then write down what you picked and why.', g.strict && on === 'sizing' ? window.Kit.wordBtn('files', 'Add report or standard', () => window.Files.open(app, { as: { sort: 'report' } })) : null, window.Kit.wordBtn('plus', 'Add trade study', start, { className: 'main', id: 'add' })));
  const loose = Object.keys(open).filter(k => !g.lists.studies.some(e => String(e.id) === k)), studies = el('div', { className: 'rows' }), decisions = el('div', { className: 'rows' });
  const part = (id, name, what, action, ...kids) => el('section', { className: 'panel', attrs: { 'aria-labelledby': id } }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { id, textContent: name }), what ? el('p', { className: 'small quiet', textContent: what }) : null), action), ...kids);
  host.append(part('ts-h', mine.length ? `${P?.title ?? K.title} (${mine.length})` : P?.none ?? 'No trade studies yet', '', null, ...loose.map(k => waiting(app, k, `Not in your draft yet: ${open[k].s.question.trim() || 'a comparison without a question'}`)), studies),
    part('dec-h', chose.length ? `${D.title} (${chose.length})` : 'No decisions yet', D.what, el('div', { className: 'head-acts' }, ...window.Kit.fileIcons(app, 'decisions', () => chose), window.Kit.wordBtn('plus', 'Add decision', () => app.create('decisions'), { id: 'add-decision' })), decisions));
  renderPaged(studies, mine, el('p', { textContent: P?.example ?? 'Example: Which sensor should detect a machine stop? Compare a vibration sensor, camera, and microphone on cost, accuracy, and setup time.' }), e => g.kind(e) === 'studies' ? studyRow(app, e) : fileRow(app, e), { onAnnounce: app.announce });
  renderPaged(decisions, chose, el('p', { textContent: `Example: ${D.example}` }), e => decisionRow(app, e), { onAnnounce: app.announce });
};
for (const on of ['studies', ...Object.keys(PART)]) window.Views[on] = view(on);
})();
