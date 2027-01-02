// Check the project: everything a reviewer would circle, worst first, each with the button that fixes it.
(() => {
const { $, el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { checksOf, CHAIN, KINDS, LINKS, METHODS, linkFor, rank } = window.Chain;
const { title, short, nameOf, textOf, pageHead, mark, csv, download, form, relId, andList, select, icon, iconBtn, wordBtn, dialog, field } = window.Kit;
const { Naming, Draft } = window;

const said = (g, e, name) => connector.plain(String(g.attr(e, name) ?? '')).trim();

/* ---------- what a check has to say ---------- */
/* The method is a type in Innoslate. Some teams write it in the text instead. */
const methodOf = (g, e) => g.labels(e).filter(l => METHODS.includes(l)).join(', ') || /\bmethod\s*:\s*([a-z][a-z &]*)/i.exec(`${said(g, e, 'Rationale')}\n${textOf(e)}`)?.[1].trim() || '';
/* What counts as a pass: the sentence that says so, or the whole text when it names a result that can be seen or measured. */
function passOf(e) {
  const t = textOf(e), told = t.split(/(?<=[.!?])\s+/).filter(s => /\b(pass(es|ed)?|accept\w*|criteri\w+|succe(ss|eds?)\w*)\b/i.test(s)).join(' ');
  return told || (/\b(shall|must|should|at least|at most|within|(no )?(more|less|longer|fewer) than)\b|[≤≥<>±]|\d\s*%/i.test(t) ? t : '');
}
/* The same steps and limit as the risk matrix. */
const step = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.min(4, Math.floor(v / 20)));
function riskOf(g, e) { const p = step(g.attr(e, 'Probability')), c = step(g.attr(e, 'Consequence')), rated = p != null && c != null; return { open: g.isOpen(e), rated, level: rated ? p + c >= 6 ? 'High' : p + c >= 3 ? 'Medium' : 'Low' : '' }; }

const UNDECIDED = /\b(tbd|tbc|to be (decided|determined|confirmed|defined|specified))\b/i;

/* The wording of a text never changes, so it is checked once while the page is open. */
const wording = new Map();
const worded = g => ['requirements', 'system'].flatMap(k => g.lists[k]);
async function learn(g) {
  const fresh = [...new Set(worded(g).map(textOf))].filter(t => t && !wording.has(t));
  if (!fresh.length) return false;
  const { rows } = await connector.check({ rows: fresh.map(text => ({ text, rationale: '1', need: '1' })) });
  fresh.forEach((t, i) => wording.set(t, window.Kit.faults(rows[i]).map(f => f.text)));
  return true;
}

/* ---------- the form, opened at the field that has to change ---------- */
function editAt(app, e, where, value) {
  const d = form(app, { kind: app.ctx.g.kind(e), item: e }), box = where === 'links' ? d.querySelector('.links [role=combobox]') : [...d.querySelectorAll('label')].find(l => l.textContent === where)?.control ?? d.querySelector(`.links [aria-label^="${where}:"]`);
  if (!box) return;
  const more = box.closest('details'); if (more) more.open = true;
  if (value) { box.value = value; box.dispatchEvent(new Event('input', { bubbles: true })); }
  box.focus(); box.select?.(); box.scrollIntoView({ block: 'center' });
}
const edit = where => (app, e) => editAt(app, e, where), add = kind => (app, e) => app.create(kind, [e]);
/* A need stands on a note. With no notes yet, the first one is written here and linked straight away. */
const source = (app, e) => app.ctx.g.sources('notes').length ? editAt(app, e, 'links') : form(app, { kind: 'notes', links: [{ rel: app.ctx.S.back(relId(app.ctx.S, 'traced from')), to: e.id }], what: `Where ${title(e)} comes from: what somebody said, or what you saw. The link is made for you.` });

/* A check that is for several requirements keeps the first one. Each other requirement gets a check of its own with the same words, closed by the same tests. */
const provedBy = (g, S, e) => uniq(e.rels.filter(r => r.relationId === relId(S, 'verifies')).map(r => g.byId.get(r.targetId)).filter(Boolean)).sort(window.Kit.byNumber);
function splitCheck(app, e) {
  const { g, S } = app.ctx, [stays, ...rest] = provedBy(g, S, e), verifies = relId(S, 'verifies'), tie = S.back(verifies), tests = uniq(e.rels.filter(r => r.relationId === tie).map(r => g.byId.get(r.targetId)).filter(Boolean));
  window.Kit.sure(`Split ${title(e)}?`, `${short(e)} stays for ${short(stays)}. ${andList(rest.map(short))} ${rest.length === 1 ? 'gets a check of its own' : 'get a check each'} with the same words${tests.length ? `, closed by the same ${tests.length === 1 ? 'test' : 'tests'}` : ''}. Then change the words where they differ.`, 'Split it', () => {
    Draft.batch(() => {
      for (const r of rest) {
        Draft.unlink(e.id, verifies, r.id, tie);
        const { ids: [id] } = window.Kit.addRows(app, { kind: 'checks', rows: [{ name: e.name, words: textOf(e), from: [r.id] }] });
        Draft.edit({ id }, { html: e.html, labelIds: e.labelIds, attrs: { ...e.attrs } }); for (const t of tests) Draft.link(t.id, verifies, id, tie);
      }
    });
    app.refresh(); app.announce(`${count(rest.length, 'check')} added to your draft.`);
  });
}

/* ---------- what is looked for ----------
   What standard.json cannot say of each. look: g => items, or [item, note, own button], for one that is no row there (shapes.js). note: what the page adds to an item of a row. fix: what the button does. */
const uniq = l => [...new Set(l)];
const tested = g => ['tests', 'validation'].flatMap(k => g.leaves(g.lists[k]));   // a test that only holds others has their result, not one of its own
const missing = (kind, next, by) => g => next.some(k => g.lists[k].length) ? g.coverage(kind, by).missing : [];   // only once the next stage has been started
/* What stands behind a test or a part: the file it is sourced by. */
const sourced = (g, S, e) => { const by = relId(S, 'sourced by'); return e.rels.some(r => r.relationId === by && g.kind(g.byId.get(r.targetId) ?? {}) === 'files'); };
const TECH = /\b(app|website|web|cloud|ai|ml|iot|wi-?fi|bluetooth|ble|rfid|nfc|gps|lora|gsm|arduino|esp32|raspberry|stm32|fpga|camera|sensor|lidar|radar|robot|drone|blockchain)\b/i;
const FINDINGS = checksOf({
  failed: { fix: (app, e) => app.record(e),
    look: g => tested(g).filter(e => g.result(e).status === 'Failed').map(e => [e, `${g.result(e).round ? `In ${g.result(e).round}. ` : ''}${g.result(e).actual}`.trim()]) },
  risk: { fix: (app, e) => app.edit(e),
    look: (g, S) => { const less = [relId(S, 'mitigated by')]; return g.lists.risks.filter(e => { const r = riskOf(g, e); return r.open && r.level === 'High' && !e.rels.some(l => less.includes(l.relationId)); }); } },
  empty: { fix: (app, e) => app.edit(e),
    look: g => worded(g).filter(e => e.name.trim() && !textOf(e) && !g.children(e).length) },
  blank: { fix: (app, e) => app.edit(e),
    look: g => worded(g).filter(g.unfilled) },
  source: { fix: source,
    look: g => g.leaves(g.lists.needs).filter(e => !g.grounded(e)) },
  origin: { fix: edit('links'),
    look: g => g.leaves(worded(g)).filter(e => g.alone(e)) },
  check: { fix: add('checks'),
    look: g => ['requirements', 'system', 'subsystem'].flatMap(k => g.coverage(k, g.CHECKED).missing) },

  need: { fix: add('requirements'),
    look: missing('needs', ['requirements'], ['requirements']) },
  target: { fix: add('system'),
    look: missing('requirements', ['system'], ['system']) },
  doer: { fix: add('functions'), name: n => `${count(n, 'system requirement has', 'system requirements have')} no ${window.Kit.now()?.strict ? 'subsystem' : 'function or part'}`,
    look: g => ['system', 'subsystem'].flatMap(k => missing(k, ['functions', 'parts'], ['functions', 'parts'])(g)).map(e => [e, '', g.strict ? ['Pick a subsystem', edit('Met by')] : null]) },
  part: { fix: add('parts'),
    look: g => missing('functions', ['parts'], ['parts'])(g).map(e => [e, '', g.strict ? ['Open action diagram', add('parts')] : null]) },
  test: { fix: add('tests'),
    look: missing('checks', ['tests'], ['tests', 'validation']) },
  how: { fix: (app, e) => methodOf(app.ctx.g, e) ? app.edit(e) : editAt(app, e, KINDS.checks.labelTitle),
    look: g => g.leaves(g.lists.checks).map(e => [e, [methodOf(g, e) ? '' : 'No method.', passOf(e) ? '' : 'Does not say what counts as a pass.'].filter(Boolean).join(' ')]).filter(x => x[1]) },
  expected: { fix: edit('Expected result') },
  bare: { fix: (app, e) => app.record(e),
    look: g => tested(g).filter(e => ['Passed', 'Failed'].includes(g.status(e)) && !said(g, e, 'Actual Result')) },
  setup: { fix: edit('Setup') },
  phase: { fix: edit('Phase it is first due in (test plan group)'),
    look: g => g.strict && (g.plan() || !g.documents.some(g.isSuite)) ? tested(g).filter(e => !g.groupOf(e)) : [] },   // without a test plan there is no group to pick
  proof: { fix: add('files'),
    look: (g, S) => g.strict ? tested(g).filter(e => g.result(e).status === 'Passed' && !sourced(g, S, e)) : [] },
  unasked: { fix: add('issues'),
    look: g => g.strict ? tested(g).filter(e => ['Failed', 'Blocked'].includes(g.result(e).status) && !e.rels.some(r => g.kind(g.byId.get(r.targetId) ?? {}) === 'issues')) : [] },
  idle: { fix: edit('links'),
    look: g => ['checks', 'tests', 'validation'].flatMap(k => g.leaves(g.lists[k]).filter(e => g.alone(e))) },
  borrowed: { fix: splitCheck, note: (g, S, e) => `For ${andList(uniq(e.rels.filter(r => r.relationId === relId(S, 'verifies')).map(r => g.byId.get(r.targetId)).filter(Boolean)).map(short))}.` },
  backwards: { look: backwards },
  named: { fix: edit('links'), look: misnamed },
  decision: { fix: add('decisions'),
    look: g => g.lists.studies.filter(e => !decisionsOf(g, e).length) },
  unrated: { fix: edit('Probability (%)'),
    look: g => g.lists.risks.filter(e => { const r = riskOf(g, e); return r.open && !r.rated; }) },
  tbd: { fix: add('issues'),
    look: g => g.shown.filter(e => !['issues', 'files', 'documents'].includes(g.kind(e)) && UNDECIDED.test(`${e.name}\n${textOf(e)}`) && !e.rels.some(r => g.kind(g.byId.get(r.targetId) ?? {}) === 'issues'))
      .map(e => [e, around(UNDECIDED.test(textOf(e)) ? textOf(e) : ''), linkFor('issues', g.kind(e)) ? null : ['Edit', (app, x) => app.edit(x)]]) },
  vague: { fix: edit(KINDS.issues.ask),
    look: g => g.strict ? g.lists.issues.filter(e => g.isOpen(e) && !window.Jira.wordsOf(e) && e.rels.some(r => { const t = g.byId.get(r.targetId); return t && KINDS[g.kind(t)].wording && UNDECIDED.test(textOf(t)); })) : [] },
  wording: { fix: (app, e) => app.edit(e),
    look: g => worded(g).filter(e => wording.get(textOf(e))?.length).map(e => [e, wording.get(textOf(e)).map(t => t[0].toUpperCase() + t.slice(1) + '.').join(' ')]) },
  amount: { fix: (app, e) => app.edit(e),
    look: g => worded(g).filter(e => textOf(e) && !g.unfilled(e) && window.Kit.unmeasured(g, e)) },
  whence: { fix: edit('Why? (or where this number comes from)'),
    look: g => worded(g).filter(e => g.levelOf(e) === 1 && /\d/.test(textOf(e)) && !said(g, e, 'Rationale')).map(e => [e, textOf(e)]) },
  worst: { fix: edit('Why? (or where this number comes from)'),
    look: g => g.strict ? worded(g).filter(e => g.levelOf(e) === 3 && g.labels(e).includes('Performance Requirement') && !(/worst/i.test(said(g, e, 'Rationale')) && /margin/i.test(said(g, e, 'Rationale')))) : [] },
  called: { fix: edit('Name'),
    look: g => g.strict ? g.lists.parts.filter(g.isSystem).map(e => [e, [nameOf(e).split(/\s+/).length > 3 ? 'More than three words.' : '', TECH.exec(nameOf(e))?.[0] ? `Names a technology: "${TECH.exec(nameOf(e))[0]}".` : ''].filter(Boolean).join(' ')]).filter(x => x[1]) : [] },
  unlabelled: { fix: (app, e) => { const { S } = app.ctx; window.Draft.edit(e, { labelIds: [...e.labelIds, S.label('Scenario', e.classId)] }); app.refresh(); app.announce(`${short(e)} is a scenario now.`); },
    look: (g, S) => g.strict && S.label('Scenario', S.classId('Action')) != null ? g.lists.functions.filter(e => g.parents(e).some(g.isTop) && !g.labels(e).includes('Scenario')) : [] },
  opening: { fix: (app, e) => app.edit(e),
    look: (g, S) => g.strict ? [...g.lists.scenarios.filter(e => !g.isTop(e)), ...g.lists.checks, ...g.lists.parts, ...g.lists.documents].map(e => { const { said, rest, prose } = window.Kit.opening(g.kind(e), textOf(e)), gone = window.Kit.leadOf(g, S, e).filter(l => !said[l[0]] && !(prose ? l[4].test(prose) : l[4].test(rest) && !Object.keys(said).length)).map(l => l[0].toLowerCase()); return gone.length ? [e, `Missing: ${gone.join(', ')}.`] : null; }).filter(Boolean) : [] },
  assumed: { fix: edit('Assumptions') },
  harm: { fix: edit('What happens if it goes wrong') },
  loose: { fix: edit('links'),
    look: g => ['functions', 'parts', 'connections', 'flows', 'scenarios', 'risks', 'issues', 'studies', 'decisions', 'measures', 'files'].flatMap(k => g.lists[k].filter(e => !g.isTop(e) && e.rels.every(r => { const t = g.byId.get(r.targetId); return !t || k !== 'files' && g.kind(t) === 'documents'; }))).map(e => [e, '', g.strict && ['connections', 'flows'].includes(g.kind(e)) ? [window.Diagrams.drawnWord(g.kind(e), g.kind(e) === 'flows' ? 'functions' : 'parts'), (app, x) => window.Diagrams.drawFor(app, g.kind(x) === 'flows' ? 'functions' : 'connections', x)] : null]) },   // a source document is cited by the notes taken from it
  untold: { fix: (app, e) => editAt(app, e, KINDS.scenarios.ask),
    look: g => g.lists.scenarios.filter(e => !textOf(e) && !g.children(e).length && !g.parents(e).some(p => g.kind(p) === 'scenarios')) },
  reason: { fix: edit('Why did you pick this?'),
    look: g => g.lists.decisions.filter(e => !said(g, e, 'Justification') && (g.strict || !textOf(e))) },

  /* A number is given once. What the baselines hold is read by past.js. */
  renumbered: { look: g => g.strict ? Naming.moved(g).changed.map(({ item: e, was, in: at }) => [e, `${was} in ${at}, ${e.number.trim() || 'no number'} now.`, g.items.some(x => x !== e && x.number.trim() === was) ? ['Edit', edit('Number')] : ['Put it back', app => { Draft.edit(e, { number: was }); app.refresh(); app.announce(`${was} again, in your draft.`); }]]) : [] },
  reused: { look: g => g.strict ? Naming.moved(g).again.map(({ item: e, other, in: at }) => [e, `In ${at}, ${e.number} is ${other.name ? `"${other.name}"` : 'another item'}.`, ['Give a new number', app => toDraft(app, Naming.changes(app.ctx.g, [{ item: e, number: Naming.free(app.ctx.g, e) }]))]]) : [] },

  /* Numbers and names, from naming.js. Each line can carry the new number or name it suggests. */
  ...Object.fromEntries(Object.entries({ twice: ['taken'], shared: ['shared'], parent: ['parent'], odd: ['odd'], number: ['missing'], copy: ['twin', false], near: ['twin', true], leftover: ['leftover'], binds: ['binds'], nameless: ['noname'], cut: ['cut'], filename: ['filename'], verb: ['verb'], noun: ['noun'], case: ['case'], long: ['long'] }).map(([id, [code, near]]) => [id, { look: g => Naming.study(g).findings.filter(f => f.code === code && !f.keeps && (near == null || !!f.near === near)).map(f => [f.item, f.say + '.', null, f]) }])),
});
/* More of them, from a page that works out its own. Gives back their names. */
const also = does => { const more = checksOf(does); FINDINGS.push(...more); return more.map(f => f.id); };

function around(t) {
  const m = UNDECIDED.exec(t); if (!m) return '';
  const from = Math.max(0, m.index - 60), to = m.index + m[0].length + 60;
  return `${from ? '...' : ''}${t.slice(from, to).replace(/\s+/g, ' ')}${to < t.length ? '...' : ''}`;
}
const decisionsOf = (g, study) => g.lists.decisions.filter(d => [[d, study], [study, d]].some(([a, b]) => a.rels.some(r => r.targetId === b.id)));

/* For the form of a need: what its sentence has that belongs in a requirement, in words, or ''. */
function needSays(text) { const binds = window.Naming.bindsIn(text); return binds ? `Says "${binds}". Say what the person can do. What the system shall do, and how much, goes in the requirement.` : ''; }
/* For the form and the page of a requirement: what Innoslate's quality check gave it when that is under 78, in words, or ''. It is not for checks. */
function underBar(g, S, e) { const score = worded(g).includes(e) ? window.Docs.scoreOf(S, e) : null; return score != null && score < window.Docs.BAR ? `Innoslate's quality check gave it ${Math.round(score)}. It should be 78 or more.` : ''; }

/* A requirement that "verifies" its own check. "Traced" links are left alone, because courses use them in both directions. */
function backwards(g, S) {
  const out = [];
  for (const [from, to, name] of LINKS) {
    if (name === 'traced from' || rank(from) < 0 || rank(to) < 0 || from === to) continue;
    const right = relId(S, name), wrong = S.back(right);
    if (wrong == null) continue;
    for (const e of g.lists[from]) for (const r of e.rels) {
      const t = g.byId.get(r.targetId);
      if (r.relationId !== wrong || !t || g.kind(t) !== to || e.rels.some(x => x.relationId === right && x.targetId === t.id)) continue;
      out.push([e, `Now it says: ${short(t)} ${name} ${short(e)}`, ['Turn it round', app => { Draft.batch(() => { Draft.unlink(e.id, wrong, t.id, right); Draft.link(e.id, right, t.id, wrong); }); app.refresh(); app.announce(`Now ${short(e)} ${name} ${short(t)}.`); }]]);
    }
  }
  return out;
}

/* Everything found, worst first: [{ id, tier, name, why, button, fix, list: [[item, note, own button]] }]. Worked out once for each state of the project. */
const cache = new WeakMap();
const NUMBERS = new Set(['renumbered', 'reused', 'twice', 'shared', 'parent', 'odd', 'number']);
/* A link with a name the standard has another one for. It is told once, at the first of its two ends. */
function misnamed(g) {
  const told = new Set(), out = [];
  for (const e of g.shown) { const bad = g.misnamed(e).filter(x => !told.has(`${x.t.id} ${e.id}`)); for (const x of bad) told.add(`${e.id} ${x.t.id}`); if (bad.length) out.push([e, bad.slice(0, 3).map(x => `"${x.is}" ${short(x.t)}${x.want.length ? ` should be ${x.want.map(w => `"${w}"`).join(' or ')}` : ' is a name the standard does not use'}.`).join(' ')]); }
  return out;
}
function find(app) {
  const { g, S } = app.ctx, was = cache.get(g);
  if (was?.wording === wording.size) return was.all;
  const { Shapes, Settings } = window, x = window.Gaps.look(g, S), look = f => f.row ? Shapes.find(f.row, x).map(e => [e, f.note?.(g, S, e) ?? '']) : f.look(g, S), own = Object.entries(Settings.now().set.own ?? {}).map(([id, c]) => Shapes.own(id, c));
  const all = [...FINDINGS.filter(f => !f.off), ...own].map(f => ({ ...f, list: was && f.id !== 'wording' ? was.all.find(x => x.id === f.id).list : look(f).map(x => Array.isArray(x) ? x : [x, '']).filter(([e]) => Shapes.asked(f.id, e, g)).filter(([e]) => f.id === 'blank' || NUMBERS.has(f.id) || !g.unfilled(e)) }));   // a sentence nobody filled in is one problem, not five
  cache.set(g, { wording: wording.size, all });
  return all;
}

/* ---------- findings the student wants to leave as they are, kept on this computer for each project ---------- */
/* A list of "check:item", or of ["check:item", why] for a Must fix. One that was left before a reason was asked has none. */
const kept = app => 'project-left:' + app.ctx.home, keyOf = (f, e) => `${f.id}:${e.id}`;
function leftAlone(app) { try { const l = JSON.parse(localStorage.getItem(kept(app))); return new Map(Array.isArray(l) ? l.map(x => Array.isArray(x) ? x : [x, '']) : []); } catch { return new Map(); } }
function leave(app, left) { try { left.size ? localStorage.setItem(kept(app), JSON.stringify([...left].map(([k, why]) => why ? [k, why] : k))) : localStorage.removeItem(kept(app)); } catch { /* private window: nothing is kept */ } }
const mustFix = f => f.level === 1;
/* Takes one finding off the list. A Must fix only with a reason. */
function leaveOne(app, f, e, redraw) {
  const go = why => { const l = leftAlone(app); l.set(keyOf(f, e), why); leave(app, l); redraw(f.id); app.announce('Left as it is.'); };
  if (!mustFix(f)) return go('');
  const d = dialog('', `Leave ${title(e)} as it is`), say = el('p', { className: 'small bad', id: 'why-say', attrs: { role: 'alert' } }), why = el('textarea', { id: 'why', rows: 2, maxLength: 200, dir: 'auto', attrs: { 'aria-describedby': 'why-say' }, oninput: () => { say.textContent = ''; } });
  d.append(el('form', { className: 'ck-ask', noValidate: true, onsubmit: ev => { ev.preventDefault(); const t = why.value.trim(); if (!t) { say.textContent = 'Write why it can stay.'; return why.focus(); } d.close(); go(t); } },
    el('h2', { dir: 'auto', textContent: e === window.Shapes.WHOLE ? 'Leave this as it is?' : `Leave ${short(e)} as it is?` }), el('p', { className: 'quiet', dir: 'auto', textContent: sayOne(f) }), field('Why it can stay', why), say,
    el('div', { className: 'acts' }, el('button', { type: 'submit', className: 'main', textContent: 'Leave it' }), el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() }))));
  d.showModal(); why.focus();
}
const sayOne = f => f.name(1).replace(/^1 /, '').replace(/^./, c => c.toUpperCase());
/* Every Must fix that was left, with why. It stands above the findings, so that a clean page never hides one. */
function leftPanel(app, list, st, redraw) {
  const again = (f, e) => { const l = leftAlone(app); l.delete(keyOf(f, e)); leave(app, l); redraw(f.id); app.announce('Back on the list.'); };
  return el('details', { className: 'ck-left', id: 'ck-left', open: !!st.seeLeft, ontoggle: ev => { st.seeLeft = ev.target.open; } }, el('summary', { className: 'warn', id: 'ck-left-h', textContent: `You left ${fmtNum(list.length)} Must fix as ${list.length === 1 ? 'it is' : 'they are'}` }),
    el('ul', { className: 'ck-items' }, ...list.map(([f, e, why]) => el('li', { className: 'ck-item' },
      el('div', {}, e === window.Shapes.WHOLE ? null : el('button', { type: 'button', className: 'open clamp', dir: 'auto', textContent: title(e), onclick: () => app.open(e), attrs: { 'aria-label': `Open ${title(e)}` } }), el('p', { className: 'small quiet', dir: 'auto', textContent: sayOne(f) }), el('p', { className: 'small', dir: 'auto', textContent: why ? `Why: ${why}` : 'No reason written.' })),
      el('div', { className: 'ck-acts' }, el('button', { type: 'button', textContent: 'Show again', onclick: () => again(f, e), attrs: { 'aria-label': `Show again: ${title(e)}` } }))))));
}

/* ---------- the page ---------- */
const land = id => { $('ck-' + id)?.scrollIntoView({ block: 'start' }); $(`ck-${id}-h`)?.focus({ preventScroll: true }); };
/* An own check can be due at a gate. Until the team has passed that gate it is work that is left, and no fault. */
const dueWord = f => window.Settings.WHEN.find(w => w[0] === f.when)[1].toLowerCase();
const TIERS = [[1, 'Must fix'], [1.5, 'Numbers and names'], [2, 'Should fix'], [3, 'Worth a look']], FEW = 3;

function item(app, f, [e, note, own], redraw) {
  const [button, fix] = own ?? [f.button, f.fix], id = `${f.id}-${e.id}`;
  const skip = Draft.isNew(e.id) ? null : plainBtn('Leave it', () => leaveOne(app, f, e, redraw), `Leave ${title(e)} as it is`);
  if (skip) skip.title = 'Stop showing this here';
  const whole = e === window.Shapes.WHOLE;   // a check that counts is about no single item
  return el('li', { className: 'ck-item' }, el('div', {}, whole ? null : el('button', { type: 'button', className: 'open clamp', dir: 'auto', textContent: title(e), onclick: () => app.open(e), attrs: { 'aria-label': `Open ${title(e)}` } }), note ? el('p', { className: 'small quiet clamp', dir: 'auto', textContent: note, title: note }) : null, whole ? null : mark(e)),
    el('div', { className: 'ck-acts' }, el('button', { type: 'button', id: 'fix-' + id, textContent: button, onclick: () => { app.state.check.last = f.id; fix(app, e); }, attrs: { 'aria-label': `${button}: ${title(e)}` } }),
      skip));
}
/* ---------- numbers and names ----------
   Nothing changes by itself: a line is ticked, or its own button is pressed, and the change waits in the draft like any other. */
const newOf = f => f?.fix?.number ?? f?.fix?.name, nameField = (g, e) => KINDS[g.kind(e)].nameExample ? 'Name' : 'Short name';
function apply(app, rows, st) {
  const { g } = app.ctx, numbers = Naming.changes(g, rows.filter(x => x[3].fix.number).map(x => ({ item: x[0], number: x[3].fix.number }))), names = rows.filter(x => x[3].fix.name);
  toDraft(app, numbers, names.map(x => [x[0], x[3].fix.name])); for (const [e, , , f] of rows) st.ticks.delete(f.code + e.id);
}
function toDraft(app, numbers, names = []) {
  Draft.batch(() => { for (const c of numbers) Draft.edit(c.item, { number: c.to }); for (const [e, name] of names) Draft.edit(e, { name }); });
  app.refresh(); app.announce(`${count(numbers.length + names.length, 'change')} in the draft. Undo takes ${numbers.length + names.length === 1 ? 'it' : 'them'} back in one step.`);
}
const textsWith = (g, changes) => { const l = Naming.mentions(g, changes), n = l.length, old = changes.length === 1 ? 'the old number' : 'old numbers'; return n ? `${andList([...l.slice(0, 3).map(([e]) => short(e)), ...(n > 3 ? [count(n - 3, 'other item')] : [])])} ${n === 1 ? `mentions ${old} in its text. Check that text too.` : `mention ${old} in their text. Check those texts too.`}` : ''; };
function nameRow(app, f, [e, note, , found], st, redraw) {
  const { g } = app.ctx, to = newOf(found), number = found.fix?.number, key = found.code + e.id, own = numberish(found.code) ? 'Number' : nameField(g, e), all = number ? Naming.renumber(g, e, number) : [], inside = all.length - 1;
  const said = [note, inside > 0 ? `${count(inside, 'number')} inside ${inside === 1 ? 'moves' : 'move'} along.` : '', number ? textsWith(g, all) : ''].filter(Boolean).join(' ');
  const box = to ? el('input', { type: 'checkbox', id: 'tick-' + key, checked: st.ticks.has(key), onchange: () => { st.ticks[box.checked ? 'add' : 'delete'](key); st.total(); }, attrs: { 'aria-label': `Change ${title(e)} to ${to}` } }) : el('span');
  return el('li', { className: 'nm-row' }, box,
    el('div', {}, el('button', { type: 'button', className: 'open clamp', dir: 'auto', textContent: title(e), onclick: () => app.open(e), attrs: { 'aria-label': `Open ${title(e)}` } }), el('p', { className: 'small quiet', dir: 'auto', textContent: said }), mark(e)),
    to ? el('div', { className: 'nm-to' }, ...(number && e.number ? [el('span', { className: 'quiet', textContent: e.number })] : []), icon('next'), el('span', { className: 'sr-only', textContent: 'to' }), el('strong', { dir: 'auto', textContent: to })) : el('span'),
    el('div', { className: 'ck-acts' }, to ? el('button', { type: 'button', id: `fix-${f.id}-${e.id}`, textContent: number ? 'Use number' : 'Use name', onclick: () => { st.last = f.id; apply(app, [[e, note, , found]], st); }, attrs: { 'aria-label': `Use ${to} for ${title(e)}` } }) : null,
      found.other ? iconBtn('open', `Open the other one: ${title(found.other)}`, () => app.open(found.other), { tip: 'Open the other one' }) : null,
      iconBtn('edit', `Change ${numberish(found.code) ? 'number' : 'name'}: ${title(e)}`, () => { st.last = f.id; editAt(app, e, own, to); }, { tip: to ? 'Write your own' : 'Write a name' }),
      Draft.isNew(e.id) ? null : iconBtn('eye-off', `Leave ${title(e)} as it is`, () => leaveOne(app, f, e, redraw), { tip: 'Leave it' })));
}
const numberish = code => ['taken', 'shared', 'parent', 'odd', 'missing'].includes(code);
/* One bar for everything that is ticked, in all groups. It stays in view while the list scrolls. */
function tickBar(app, st, groups) {
  const bar = el('div', { className: 'nm-bar', hidden: true, attrs: { role: 'group', 'aria-label': 'Ticked changes' } }), rows = groups.flatMap(f => f.list).filter(x => newOf(x[3])), chosen = () => rows.filter(x => st.ticks.has(x[3].code + x[0].id));
  st.total = () => {
    const on = chosen(), n = on.length;
    bar.hidden = !n;
    if (n) bar.replaceChildren(wordBtn('check', `Change ${fmtNum(n)} in draft`, () => apply(app, on, st), { id: 'nm-go' }), plainBtn('Untick all', () => { st.ticks.clear(); for (const b of document.querySelectorAll('.nm-row input, .nm-all input')) b.checked = false; st.total(); app.announce('Nothing is ticked.'); }));
    for (const f of groups) { const all = $('all-' + f.id); if (all) { const can = f.list.filter(x => newOf(x[3])), some = can.filter(x => st.ticks.has(x[3].code + x[0].id)).length; all.checked = some === can.length; all.indeterminate = !!some && some < can.length; } }
  };
  return bar;
}
/* Tick the whole group. Lines further down the list are ticked too, so the label says how many. */
function tickAll(f, st) {
  const can = f.list.filter(x => newOf(x[3])); if (can.length < 2) return null;
  const box = el('input', { type: 'checkbox', id: 'all-' + f.id, onchange: () => { for (const [e, , , x] of can) { const key = x.code + e.id; st.ticks[box.checked ? 'add' : 'delete'](key); const b = $('tick-' + key); if (b) b.checked = box.checked; } st.total(); } });
  return el('label', { className: 'nm-all' }, box, `Tick all ${count(can.length, 'suggestion')}`);
}

/* A document or a stage numbered again from 1, in the order it has now. */
function orderPanel(app, st) {
  const { g } = app.ctx, all = Naming.places(g); if (!all.length) return null;
  const out = el('div', { className: 'nm-order' }), pick = select([['', 'Pick a document or a stage'], ...all.map(p => [p.id, `${p.name} (${[`${fmtNum(p.change)} of ${fmtNum(p.count)} change`, p.repeated ? `${fmtNum(p.repeated)} repeated` : '', p.missing ? `${fmtNum(p.missing)} without a number` : ''].filter(Boolean).join(', ')})`])], st.place, { id: 'nm-place', onchange: () => { st.place = pick.value; draw(); }, attrs: { 'aria-label': 'What to number again' } });
  function draw() {
    const p = all.find(p => String(p.id) === pick.value); if (!p) return out.replaceChildren();
    const rows = Naming.order(g, p.id).filter(c => c.from !== c.to), list = el('ul', { className: 'nm-list' }), told = textsWith(g, rows);
    renderPaged(list, rows, null, c => el('li', {}, el('span', { className: 'quiet', textContent: c.from || 'No number' }), icon('next'), el('span', { className: 'sr-only', textContent: 'to' }), el('strong', { textContent: c.to }), el('span', { className: 'clamp', dir: 'auto', textContent: nameOf(c.item) || 'No name' })), { pageSize: 40, onAnnounce: app.announce });
    out.replaceChildren(el('p', { className: 'quiet', textContent: `The order stays the same. ${count(rows.length, 'number')} ${rows.length === 1 ? 'changes' : 'change'}. Links keep working.${told ? ' ' + told : ''}` }), wordBtn('check', `Change ${count(rows.length, 'number')} in draft`, () => { st.place = ''; st.last = 'order'; toDraft(app, rows); }, { id: 'nm-order-go' }), list);
  }
  draw();
  return el('section', { className: 'panel nm', id: 'nm-again', attrs: { 'aria-labelledby': 'ck-order-h' } }, el('div', {}, el('h3', { id: 'ck-order-h', tabIndex: -1, textContent: 'Number a document again from 1' }), el('p', { className: 'quiet ck-why', textContent: 'For a list with gaps, repeats or items in the wrong place. You see the old and new numbers first.' })), pick, out);
}

function panel(app, f, st, redraw) {
  const open = st.open.has(f.id), all = f.list, only = st.only?.id === f.id ? all.filter(([e]) => st.only.ids.has(e.id)) : null, items = only ?? all, list = el('ul', { className: 'ck-items' }), n = items.length, names = f.level === 1.5, draw = x => names ? nameRow(app, f, x, st, redraw) : item(app, f, x, redraw);
  if (open) renderPaged(list, items, el('li', { className: 'quiet', textContent: 'These are all fixed.' }), draw, { pageSize: 60, onAnnounce: app.announce }); else list.append(...items.slice(0, FEW).map(draw));
  const wide = !open || (only && n < all.length), say = wide ? `Show all ${fmtNum(all.length)}` : 'Show fewer';
  const more = all.length > FEW ? plainBtn(say, () => { wide ? st.open.add(f.id) : st.open.delete(f.id); st.only = null; redraw(f.id); land(f.id); }, `${say}: ${f.name(all.length)}`) : null;
  if (more) more.id = 'more-' + f.id;
  return el('section', { className: 'panel ck' + (names ? ' nm' : open ? ' all' : ''), id: 'ck-' + f.id, attrs: { 'aria-labelledby': `ck-${f.id}-h` } }, el('div', {}, el('h3', { id: `ck-${f.id}-h`, tabIndex: -1, className: f.soon ? '' : f.id === 'failed' ? 'bad' : f.level === 1 || f.id === 'twice' ? 'warn' : '', textContent: f.name(n) }), el('p', { className: 'quiet ck-why', textContent: f.why }), names ? tickAll(f, st) : null), list, more);
}

/* Work that is left, not a mistake: on the standard it is counted at its gate, on Missing links. The hand-in page can still ask for one of them here. */
const WAITS = new Set(['need', 'target', 'doer', 'part', 'test', 'check']);
window.Views.check = (host, app, params) => {
  const { g } = app.ctx, st = app.state.check ??= {}, box = el('div', { className: 'ck-page' });
  if (!g.shown.length) return host.append(pageHead('Check the project', 'Finds what a reviewer would circle, before they do.'), el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h2', { textContent: 'Nothing to check yet' }), el('p', { textContent: 'This page checks every item you add.' }), el('button', { type: 'button', className: 'main', textContent: 'Add first user need', onclick: () => app.create('needs') }))));
  st.open ??= new Set(); st.ticks ??= new Set(); st.place ??= ''; st.total = () => {}; if (params.filter) st.open.add(params.filter);
  if (st.only?.id !== params.filter) st.only = null;   // the hand-in page can ask for some items of one finding
  let groups = [], must = [];   // must: every Must fix that was left, [finding, item, why]
  /* One table to sort in Excel. On paper one table for each problem, with why it matters above it. */
  const save = window.Office.menu(format => {
    const name = 'Things to fix', project = app.ctx.project, better = found => found?.fix?.number ?? found?.fix?.name ?? '', some = groups.filter(f => f.list.length && !f.far);
    const stays = must.length ? [{ title: 'Must fix, left as it is', head: ['Number', 'Name or text', 'Problem', 'Why it can stay'], rows: must.map(([f, e, why]) => [e.number, nameOf(e), sayOne(f), why]) }] : [];
    if (['docx', 'pdf'].includes(format)) return { name, project, landscape: false, sections: some.map(f => {
      const all = f.list.map(([e, note, , found]) => [e.number, nameOf(e), String(note ?? '').replace(/\s*\n\s*/g, ' '), better(found)]), keep = [0, 1, 2, 3].filter(i => i < 2 || all.some(r => r[i]));
      return { title: f.name(f.list.length), text: f.why, head: keep.map(i => ['Number', 'Name or text', 'Note', 'Suggestion'][i]), rows: all.map(r => keep.map(i => r[i])) };
    }).concat(stays) };
    return { name, project, sections: [{ title: name, head: ['How serious', 'Problem', 'Number', 'Name or text', 'Type', 'Document', 'Note', 'Suggestion'],
      rows: some.flatMap(f => f.list.map(([e, note, , found]) => [`${TIERS.find(t => t[0] === f.level)[1]}${f.soon ? `, ${dueWord(f)}` : ''}`, f.name(1).replace(/^1 /, ''), e.number, nameOf(e), KINDS[g.kind(e)]?.one ?? '', g.docOf(e) ? title(g.docOf(e)) : '', note, better(found)])) }, ...stays] };
  });
  function draw() {
    const left = leftAlone(app), everything = find(app), found = everything.filter(f => !app.ctx.g.strict || !WAITS.has(f.id) || st.open.has(f.id)), later = everything.some(f => !found.includes(f) && f.list.length);
    const gate = found.some(f => f.when) ? window.Progress.now(app) + 1 : 0;   // the gate the team works towards
    must = found.filter(mustFix).flatMap(f => f.list.filter(([e]) => left.has(keyOf(f, e))).map(([e]) => [f, e, left.get(keyOf(f, e))]));
    groups = found.map(f => ({ ...f, all: f.list.length, soon: !!f.when && f.when === gate, far: f.when > gate, list: f.list.filter(([e]) => !left.has(keyOf(f, e))) }));
    const some = groups.filter(f => f.list.length && !f.far), soon = some.filter(f => f.soon), far = groups.filter(f => f.far && f.list.length), clean = groups.filter(f => !f.all), size = l => l.reduce((n, f) => n + f.list.length, 0), hidden = size(found) - size(groups) - must.length, at = box.contains(document.activeElement) ? document.activeElement.id : '';
    save.hidden = !some.length && !must.length;
    const redraw = id => { const y = scrollY; draw(); scrollTo(0, y); if (!box.contains(document.activeElement)) $(`ck-${id}-h`)?.focus({ preventScroll: true }); };
    box.replaceChildren(...(must.length ? [leftPanel(app, must, st, redraw)] : []), ...TIERS.flatMap(([tier, name]) => { const l = some.filter(f => f.level === tier && !f.soon); return l.length ? [el('section', { className: 'ck-tier' }, el('h2', { textContent: name }), tier === 1.5 ? el('div', { className: 'nm-groups' }, el('p', { className: 'quiet ck-why', textContent: 'Tick the suggestions you agree with, then change them in one go. They wait in your draft until you save.' }), ...l.map(f => panel(app, f, st, redraw)), orderPanel(app, st), tickBar(app, st, l)) : el('div', { className: 'ck-grid' }, ...l.map(f => panel(app, f, st, redraw))))] : []; }),
      ...(soon.length ? [el('section', { className: 'ck-tier' }, el('h2', { textContent: dueWord(soon[0]).replace(/^./, c => c.toUpperCase()) }), el('div', { className: 'ck-grid' }, ...soon.map(f => panel(app, f, st, redraw))))] : []),
      ...(some.length ? [] : [el('div', { className: 'panel' }, el('div', { className: 'first' }, must.length || hidden || far.length ? el('h2', { textContent: 'Nothing else to fix now' }) : el('h2', { className: 'good', textContent: 'No problems found' }), el('p', { textContent: must.length || hidden || far.length ? "This page can't tell if an idea is good, so ask somebody outside your team to read it too." : `This page looked for ${everything.length} kinds of mistakes and found none. It can't tell if an idea is good, so ask somebody outside your team to read it too.` })))]),
      ...(some.length && clean.length ? [el('details', { className: 'ck-clean' }, el('summary', { textContent: `${count(clean.length, 'other check')} found nothing` }), el('ul', {}, ...clean.map(f => el('li', { className: 'quiet', textContent: f.name(0) }))))] : []),
      ...(far.length ? [el('p', { className: 'quiet', textContent: `${count(far.length, 'own check is', 'own checks are')} due at a later gate.` })] : []),
      ...(later ? [el('p', { className: 'quiet' }, 'What has no link yet is counted gate by gate. ', plainBtn('Open Missing links', () => app.go('gaps')))] : []),
      ...(hidden ? [el('p', { className: 'quiet' }, `You left ${count(hidden, 'finding')} as ${hidden === 1 ? 'it is' : 'they are'}. `, plainBtn('Show again', () => { leave(app, new Map([...leftAlone(app)].filter(([k]) => found.some(f => mustFix(f) && k.startsWith(`${f.id}:`))))); redraw(some[0]?.id); app.announce('Showing everything again.'); }))] : []));
    st.total();
    if (at) $(at)?.focus({ preventScroll: true });
  }
  host.append(pageHead('Check the project', 'What a reviewer would circle, most serious first. Fix it here, then save.', save), box);
  draw();
  learn(g).then(more => {
    if (!box.isConnected) return;
    if (more) draw();
    const id = params.landed ? '' : params.filter; params.landed = true;
    if (id) land(id);
    else if (st.last && document.activeElement === document.body) $(`ck-${st.last}-h`)?.focus({ preventScroll: true });   // what was fixed left the list, and its button with it
    st.last = '';
  });
};
window.Kit.review = { also, needSays, underBar, editAt, source, around, find, methodOf, passOf, riskOf, decisionsOf, said };
})();
