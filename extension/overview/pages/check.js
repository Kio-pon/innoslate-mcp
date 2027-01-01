// Check the project: everything a reviewer would circle, worst first, each with the button that fixes it.
(() => {
const { $, el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { CHAIN, KINDS, LINKS, METHODS, linkFor, rank } = window.Chain;
const { title, short, nameOf, textOf, pageHead, mark, csv, download, form, relId, andList, select, icon, iconBtn, wordBtn } = window.Kit;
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

/* ---------- what is looked for ----------
   id, how serious (1 to 3), title for n of them, why it matters, the button, what it does, and find: g => items, or [item, note, own button] */
const uniq = l => [...new Set(l)];
const have = (n, one, many, rest) => `${count(n, one + ' has', many + ' have')} ${rest}`;
const tested = g => ['tests', 'validation'].flatMap(k => g.leaves(g.lists[k]));   // a test that only holds others has their result, not one of its own
const missing = (kind, next, by) => g => next.some(k => g.lists[k].length) ? g.coverage(kind, by).missing : [];   // only once the next stage has been started
/* What stands behind a test or a part: the file it is sourced by. */
const sourced = (g, S, e) => { const by = relId(S, 'sourced by'); return e.rels.some(r => r.relationId === by && g.kind(g.byId.get(r.targetId) ?? {}) === 'files'); };
const TECH = /\b(app|website|web|cloud|ai|ml|iot|wi-?fi|bluetooth|ble|rfid|nfc|gps|lora|gsm|arduino|esp32|raspberry|stm32|fpga|camera|sensor|lidar|radar|robot|drone|blockchain)\b/i;
const asFinding = ([id, tier, name, why, button, fix, look]) => ({ id, tier, name, why, button, fix, look });
const FINDINGS = [
  ['failed', 1, n => `${count(n, 'test')} failed`, 'Reviewers ask about these first. Fix the cause, run the test again and record the new result.', 'Record result', (app, e) => app.record(e),
    g => tested(g).filter(e => g.result(e).status === 'Failed').map(e => [e, `${g.result(e).round ? `In ${g.result(e).round}. ` : ''}${g.result(e).actual}`.trim()])],
  ['risk', 1, n => `${count(n, 'high risk has', 'high risks have')} nothing reducing ${n === 1 ? 'it' : 'them'}`, 'Link each one to the requirement, function or part that makes it less likely or less harmful.', 'Open risk', (app, e) => app.edit(e),
    (g, S) => { const less = [relId(S, 'mitigated by')]; return g.lists.risks.filter(e => { const r = riskOf(g, e); return r.open && r.level === 'High' && !e.rels.some(l => less.includes(l.relationId)); }); }],
  ['empty', 1, n => have(n, 'requirement', 'requirements', 'no text'), 'Nobody can build or test something from a name alone.', 'Write text', (app, e) => app.edit(e),
    g => worded(g).filter(e => e.name.trim() && !textOf(e) && !g.children(e).length)],
  ['blank', 1, n => n === 1 ? '1 requirement was never filled in' : `${fmtNum(n)} requirements were never filled in`, 'Innoslate wrote these sentences, and the real value is still missing. Fill it in, or delete the item in Innoslate.', 'Write text', (app, e) => app.edit(e),
    g => worded(g).filter(g.unfilled)],
  ['source', 1, n => have(n, 'user need', 'user needs', 'no source'), 'Link each one to what somebody said or what you saw.', 'Link a source', source,
    g => g.leaves(g.lists.needs).filter(e => !g.grounded(e))],
  ['origin', 1, n => n === 1 ? '1 requirement does not say where it comes from' : `${fmtNum(n)} requirements do not say where they come from`, "Link each one to the user need or requirement it answers. If there's none, ask yourselves why you need it.", 'Link it', edit('links'),
    g => g.leaves(worded(g)).filter(e => g.alone(e))],
  ['check', 1, n => have(n, 'requirement', 'requirements', 'no check'), "Without a check, you can't show that the requirement was met.", 'Add check', add('checks'),
    g => ['requirements', 'system', 'subsystem'].flatMap(k => g.coverage(k, g.CHECKED).missing)],

  ['need', 2, n => have(n, 'user need', 'user needs', 'no requirement'), 'Nothing in the design answers these yet.', 'Add requirement', add('requirements'), missing('needs', ['requirements'], ['requirements'])],
  ['target', 2, n => have(n, 'stakeholder requirement', 'stakeholder requirements', 'no system requirement'), 'Engineers need a target they can design to and measure.', 'Add system requirement', add('system'), missing('requirements', ['system'], ['system'])],
  ['doer', 2, n => have(n, 'system requirement', 'system requirements', 'no function or part'), 'Nothing in the design does this yet.', 'Add function', add('functions'), g => ['system', 'subsystem'].flatMap(k => missing(k, ['functions', 'parts'], ['functions', 'parts'])(g)).map(e => [e, '', g.strict ? ['Pick a subsystem', edit('Met by')] : null])],
  ['part', 2, n => have(n, 'function', 'functions', 'no part'), 'Say which part does the job.', 'Add part', add('parts'), g => missing('functions', ['parts'], ['parts'])(g).map(e => [e, '', g.strict ? ['Open action diagram', add('parts')] : null])],
  ['test', 2, n => have(n, 'check', 'checks', 'no test'), 'Link it to the run that closes it. One run can close many checks.', 'Add test', add('tests'), missing('checks', ['tests'], ['tests', 'validation'])],
  ['how', 2, n => `${count(n, 'check does', 'checks do')} not say how to check or what counts as a pass`, 'Two people should run the same check and agree on the result.', 'Edit check', (app, e) => methodOf(app.ctx.g, e) ? app.edit(e) : editAt(app, e, KINDS.checks.labelTitle),
    g => g.leaves(g.lists.checks).map(e => [e, [methodOf(g, e) ? '' : 'No method.', passOf(e) ? '' : 'Does not say what counts as a pass.'].filter(Boolean).join(' ')]).filter(x => x[1])],
  ['expected', 2, n => have(n, 'test', 'tests', 'no expected result'), 'Write it before the test, so you know what counts as a pass.', 'Add expected result', edit('Expected result'),
    g => [...g.lists.tests, ...g.lists.validation].filter(e => !said(g, e, 'Expected Result'))],
  ['bare', 2, n => have(n, 'test', 'tests', 'a result but no record of what happened'), 'Write down what you saw or measured.', 'Record result', (app, e) => app.record(e),
    g => tested(g).filter(e => ['Passed', 'Failed'].includes(g.status(e)) && !said(g, e, 'Actual Result'))],
  ['setup', 2, n => have(n, 'test', 'tests', 'no setup'), 'Write what has to be ready before the run, so somebody else can repeat it.', 'Add setup', edit('Setup'),
    g => g.strict ? tested(g).filter(e => !said(g, e, 'Set Up')) : []],
  ['phase', 2, n => `${count(n, 'test is', 'tests are')} in no group of the test plan`, 'Each group is a phase, so the plan shows what is run when.', 'Pick a group', edit('Phase it is first due in (test plan group)'),
    g => g.strict ? tested(g).filter(e => !g.groupOf(e)) : []],
  ['proof', 2, n => `${count(n, 'test')} passed with no evidence`, 'Upload the log, photo or signed sheet of the run and link it.', 'Add evidence', add('files'),
    (g, S) => g.strict ? tested(g).filter(e => g.result(e).status === 'Passed' && !sourced(g, S, e)) : []],
  ['unasked', 2, n => `${count(n, 'failed or blocked test has', 'failed or blocked tests have')} no open question`, 'Add one the same day, so somebody finds out why.', 'Add question', add('issues'),
    g => g.strict ? tested(g).filter(e => ['Failed', 'Blocked'].includes(g.result(e).status) && !e.rels.some(r => g.kind(g.byId.get(r.targetId) ?? {}) === 'issues')) : []],
  ['idle', 2, n => `${count(n, 'check or test is', 'checks and tests are')} not linked to a requirement or need`, 'Nobody can tell what these prove.', 'Link it', edit('links'),
    g => ['checks', 'tests', 'validation'].flatMap(k => g.leaves(g.lists[k]).filter(e => g.alone(e)))],
  ['borrowed', 2, n => `${count(n, 'check is', 'checks are')} for more than one requirement`, 'A check belongs to one requirement. Write one for each, and let one test close them all.', 'Split it', edit('links'),
    (g, S) => g.strict ? g.lists.checks.map(e => [e, uniq(e.rels.filter(r => r.relationId === relId(S, 'verifies')).map(r => g.byId.get(r.targetId)).filter(Boolean))]).filter(x => x[1].length > 1).map(([e, l]) => [e, `For ${andList(l.map(short))}.`]) : []],
  ['backwards', 2, n => `${count(n, 'link points', 'links point')} the wrong way`, 'Innoslate reads a link in one direction, so its own reports get these wrong.', 'Turn it round', null, backwards],
  ['decision', 2, n => have(n, 'trade study', 'trade studies', 'no decision'), 'Write down which option you picked and why.', 'Add decision', add('decisions'),
    g => g.lists.studies.filter(e => !decisionsOf(g, e).length)],
  ['unrated', 2, n => have(n, 'risk', 'risks', 'no rating'), 'Set how likely it is and how hard it would hit.', 'Set rating', edit('Probability (%)'),
    g => g.lists.risks.filter(e => { const r = riskOf(g, e); return r.open && !r.rated; })],
  ['tbd', 2, n => `${count(n, 'item still says', 'items still say')} TBD or "to be decided"`, 'Add an open question for each one, so somebody goes and finds the answer.', 'Add question', add('issues'),
    g => g.shown.filter(e => !['issues', 'files', 'documents'].includes(g.kind(e)) && UNDECIDED.test(`${e.name}\n${textOf(e)}`) && !e.rels.some(r => g.kind(g.byId.get(r.targetId) ?? {}) === 'issues'))
      .map(e => [e, around(UNDECIDED.test(textOf(e)) ? textOf(e) : ''), linkFor('issues', g.kind(e)) ? null : ['Edit', (app, x) => app.edit(x)]])],
  ['vague', 2, n => `${count(n, 'open question does', 'open questions do')} not say what is missing`, 'Write what is missing from the number, and what goes wrong if the guess is off.', 'Write it', edit(KINDS.issues.ask),
    g => g.strict ? g.lists.issues.filter(e => g.isOpen(e) && !window.Jira.wordsOf(e) && e.rels.some(r => { const t = g.byId.get(r.targetId); return t && KINDS[g.kind(t)].wording && UNDECIDED.test(textOf(t)); })) : []],
  ['wording', 2, n => have(n, 'requirement', 'requirements', 'a wording problem'), 'If a requirement is vague or asks for two things, nobody can test it.', 'Fix wording', (app, e) => app.edit(e),
    g => worded(g).filter(e => wording.get(textOf(e))?.length).map(e => [e, wording.get(textOf(e)).map(t => t[0].toUpperCase() + t.slice(1) + '.').join(' ')])],
  ['amount', 2, n => have(n, 'technical requirement', 'technical requirements', 'no number'), 'Give the number with its unit, or write TBD and ask for it.', 'Write it', (app, e) => app.edit(e),
    g => worded(g).filter(e => textOf(e) && !g.unfilled(e) && window.Kit.unmeasured(g, e))],
  ['whence', 2, n => `${count(n, 'number has', 'numbers have')} no reason beside ${n === 1 ? 'it' : 'them'}`, 'If the evidence did not give the number, write one line on where it came from.', 'Add reason', edit('Why? (or where this number comes from)'),
    g => worded(g).filter(e => g.levelOf(e) === 1 && /\d/.test(textOf(e)) && !said(g, e, 'Rationale')).map(e => [e, textOf(e)])],
  ['worst', 2, n => `${count(n, 'technical requirement does', 'technical requirements do')} not say the worst case and the margin`, 'One line: the worst case the number was sized for, and how much room is left.', 'Add it', edit('Why? (or where this number comes from)'),
    g => g.strict ? worded(g).filter(e => g.levelOf(e) === 3 && g.labels(e).includes('Performance Requirement') && !(/worst/i.test(said(g, e, 'Rationale')) && /margin/i.test(said(g, e, 'Rationale')))) : []],
  ['called', 2, () => 'The name of the system says too much', 'Name what it achieves, in three words or fewer, without a technology.', 'Edit name', edit('Name'),
    g => g.strict ? g.lists.parts.filter(g.isSystem).map(e => [e, [nameOf(e).split(/\s+/).length > 3 ? 'More than three words.' : '', TECH.exec(nameOf(e))?.[0] ? `Names a technology: "${TECH.exec(nameOf(e))[0]}".` : ''].filter(Boolean).join(' ')]).filter(x => x[1]) : []],
  ['unlabelled', 2, n => `${count(n, 'action stands', 'actions stand')} directly under ACT.1 and ${n === 1 ? 'is' : 'are'} not marked as a scenario`, 'Everything directly under ACT.1 is a scenario. Steps go inside one.', 'Mark as scenario', (app, e) => { const { S } = app.ctx; window.Draft.edit(e, { labelIds: [...e.labelIds, S.label('Scenario', e.classId)] }); app.refresh(); app.announce(`${short(e)} is a scenario now.`); },
    (g, S) => g.strict && S.label('Scenario', S.classId('Action')) != null ? g.lists.functions.filter(e => g.parents(e).some(g.isTop) && !g.labels(e).includes('Scenario')) : []],
  ['opening', 2, n => have(n, 'item', 'items', 'an opening line missing'), 'The reviewer reads these lines first.', 'Fill in', (app, e) => app.edit(e),
    (g, S) => g.strict ? [...g.lists.scenarios.filter(e => !g.isTop(e)), ...g.lists.checks, ...g.lists.parts, ...g.lists.documents].map(e => { const { said, rest } = window.Kit.opening(g.kind(e), textOf(e)), gone = window.Kit.leadOf(g, S, e).filter(l => !said[l[0]] && !(l[4].test(rest) && !Object.keys(said).length)).map(l => l[0].toLowerCase()); return gone.length ? [e, `Missing: ${gone.join(', ')}.`] : null; }).filter(Boolean) : []],
  ['assumed', 2, n => have(n, 'decision', 'decisions', 'no assumptions'), 'Name the one that would change the decision if it turned out wrong.', 'Add assumptions', edit('Assumptions'),
    g => g.strict ? g.lists.decisions.filter(e => !said(g, e, 'Assumptions')) : []],
  ['harm', 2, n => `${count(n, 'risk does', 'risks do')} not say what happens then`, 'Write what goes wrong if the event happens.', 'Write it', edit('What happens if it goes wrong'),
    g => g.strict ? g.lists.risks.filter(e => !said(g, e, 'Consequence Description')) : []],
  ['loose', 3, n => `${count(n, 'item is', 'items are')} not linked to anything`, 'Link each one to the item it belongs with. If you no longer need it, delete it in Innoslate.', 'Link it', edit('links'),
    g => ['functions', 'parts', 'connections', 'flows', 'scenarios', 'risks', 'issues', 'studies', 'decisions', 'measures', 'files'].flatMap(k => g.lists[k].filter(e => !g.isTop(e) && e.rels.every(r => { const t = g.byId.get(r.targetId); return !t || k !== 'files' && g.kind(t) === 'documents'; })))],   // a source document is cited by the notes taken from it
  ['untold', 3, n => `${count(n, 'scenario does', 'scenarios do')} not say what happens`, 'Write what happens step by step, and who is there.', 'Write it', (app, e) => editAt(app, e, KINDS.scenarios.ask),
    g => g.lists.scenarios.filter(e => !textOf(e) && !g.children(e).length && !g.parents(e).some(p => g.kind(p) === 'scenarios'))],
  ['reason', 3, n => have(n, 'decision', 'decisions', 'no reason'), 'A reviewer will ask why you picked it.', 'Add reason', edit('Why did you pick this?'),
    g => g.lists.decisions.filter(e => !said(g, e, 'Justification') && (g.strict || !textOf(e)))],

  /* A number is given once. What the baselines hold is read by past.js. */
  ['renumbered', 1, n => `${count(n, 'number')} changed after a baseline`, 'Every sentence that cites the old number is wrong now.', 'Put it back', null,
    g => g.strict ? Naming.moved(g).changed.map(({ item: e, was, in: at }) => [e, `${was} in ${at}, ${e.number.trim() || 'no number'} now.`, g.items.some(x => x !== e && x.number.trim() === was) ? ['Edit', edit('Number')] : ['Put it back', app => { Draft.edit(e, { number: was }); app.refresh(); app.announce(`${was} again, in your draft.`); }]]) : []],
  ['reused', 1, n => `${count(n, 'number')} used again after a baseline`, 'A reader of the approved document looks for the item that had it before.', 'Give a new number', null,
    g => g.strict ? Naming.moved(g).again.map(({ item: e, other, in: at }) => [e, `In ${at}, ${e.number} is ${other.name ? `"${other.name}"` : 'another item'}.`, ['Give a new number', app => toDraft(app, Naming.changes(app.ctx.g, [{ item: e, number: Naming.free(app.ctx.g, e) }]))]]) : []],

  /* Numbers and names, from naming.js. Each line can carry the new number or name it suggests. */
  ...[
    ['twice', 'taken', n => `${count(n, 'item has', 'items have')} a number that is already taken`, 'Nobody can tell which one you mean. The older item keeps the number.'],
    ['shared', 'shared', n => `${count(n, 'document has', 'documents have')} the same number as another document`, 'The numbers inside repeat too. Give one document a new number, and everything inside gets one as well.'],
    ['parent', 'parent', n => `${count(n, 'number does', 'numbers do')} not match the item ${n === 1 ? 'it is' : 'they are'} inside`, 'People look for SR.1.2.1 under SR.1.2.'],
    ['odd', 'odd', n => `${count(n, 'number looks', 'numbers look')} different from the ones around ${n === 1 ? 'it' : 'them'}`, 'One pattern makes an item easy to find in a report.'],
    ['number', 'missing', n => have(n, 'item', 'items', 'no number'), 'Reviewers point at items by number, and so do your tables.'],
    ['copy', 'twin', n => `${count(n, 'item repeats', 'items repeat')} another one word for word`, 'Keep one and link to it. Two copies soon say different things.', false],
    ['near', 'twin', n => `${count(n, 'item says', 'items say')} almost the same as another one`, 'Read both. If they mean the same thing, keep one and link to it.', true],
    ['leftover', 'leftover', n => `${count(n, 'item was', 'items were')} never given a real name`, 'Names like "New Action" or "Test 1" tell the reader nothing.'],
    ['binds', 'binds', n => `${count(n, 'user need is', 'user needs are')} written like a requirement`, 'Say what the person can do, without must, should, shall or a number.'],
    ['nameless', 'noname', n => have(n, 'item', 'items', 'no name'), 'Diagrams and tables show these as blanks.'],
    ['cut', 'cut', n => `${count(n, 'name is', 'names are')} cut off`, 'The end went missing when it was copied or saved.'],
    ['filename', 'filename', n => `${count(n, 'name is', 'names are')} still the name of a file`, 'Say what it shows, who it was with and the date.'],
    ['verb', 'verb', n => `${count(n, 'function is', 'functions are')} not named after what ${n === 1 ? 'it does' : 'they do'}`, 'Start with the verb, for example "Detect a machine stop".'],
    ['noun', 'noun', n => `${count(n, 'part or connection is', 'parts and connections are')} named like a function`, 'Name the thing, not what it does.'],
    ['case', 'case', n => `${count(n, 'name starts', 'names start')} with a small letter`, 'Most of the names beside them start with a capital.'],
    ['long', 'long', n => `${count(n, 'name is', 'names are')} too long for a diagram`, 'Keep a few words and move the rest to the text.'],
  ].map(([id, code, name, why, near]) => [id, 1.5, name, why, 'Edit', null, g => Naming.study(g).findings.filter(f => f.code === code && !f.keeps && (near == null || !!f.near === near)).map(f => [f.item, f.say + '.', null, f])]),
].map(asFinding);
/* More of them, from a page that works out its own. Gives back their names. */
const also = rows => { FINDINGS.push(...rows.map(asFinding)); return rows.map(r => r[0]); };

function around(t) {
  const m = UNDECIDED.exec(t); if (!m) return '';
  const from = Math.max(0, m.index - 60), to = m.index + m[0].length + 60;
  return `${from ? '...' : ''}${t.slice(from, to).replace(/\s+/g, ' ')}${to < t.length ? '...' : ''}`;
}
const decisionsOf = (g, study) => g.lists.decisions.filter(d => [[d, study], [study, d]].some(([a, b]) => a.rels.some(r => r.targetId === b.id)));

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
function find(app) {
  const { g, S } = app.ctx, was = cache.get(g);
  if (was?.wording === wording.size) return was.all;
  const all = FINDINGS.map(f => ({ ...f, list: was && f.id !== 'wording' ? was.all.find(x => x.id === f.id).list : f.look(g, S).map(x => Array.isArray(x) ? x : [x, '']).filter(([e]) => f.id === 'blank' || NUMBERS.has(f.id) || !g.unfilled(e)) }));   // a sentence nobody filled in is one problem, not five
  cache.set(g, { wording: wording.size, all });
  return all;
}

/* ---------- findings the student wants to leave as they are, kept on this computer for each project ---------- */
const kept = app => 'project-left:' + app.ctx.home, keyOf = (f, e) => `${f.id}:${e.id}`;
function leftAlone(app) { try { const l = JSON.parse(localStorage.getItem(kept(app))); return new Set(Array.isArray(l) ? l : []); } catch { return new Set(); } }
function leave(app, keys) { try { keys.size ? localStorage.setItem(kept(app), JSON.stringify([...keys])) : localStorage.removeItem(kept(app)); } catch { /* private window: nothing is kept */ } }

/* ---------- the page ---------- */
const land = id => { $('ck-' + id)?.scrollIntoView({ block: 'start' }); $(`ck-${id}-h`)?.focus({ preventScroll: true }); };
const TIERS = [[1, 'Fix these first'], [1.5, 'Numbers and names'], [2, 'Then fix these'], [3, 'Worth a look']], FEW = 3;

function item(app, f, [e, note, own], redraw) {
  const [words, fix] = own ?? [f.button, f.fix], button = words === 'Record result' ? window.Kit.recordWord(app.ctx.g) : words, id = `${f.id}-${e.id}`;
  const skip = Draft.isNew(e.id) ? null : plainBtn('Leave it', () => { const l = leftAlone(app); l.add(keyOf(f, e)); leave(app, l); redraw(f.id); app.announce('Left as it is.'); }, `Leave ${title(e)} as it is`);
  if (skip) skip.title = 'Stop showing this here';
  return el('li', { className: 'ck-item' }, el('div', {}, el('button', { type: 'button', className: 'open clamp', dir: 'auto', textContent: title(e), onclick: () => app.open(e), attrs: { 'aria-label': `Open ${title(e)}` } }), note ? el('p', { className: 'small quiet clamp', dir: 'auto', textContent: note, title: note }) : null, mark(e)),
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
      Draft.isNew(e.id) ? null : iconBtn('eye-off', `Leave ${title(e)} as it is`, () => { const l = leftAlone(app); l.add(keyOf(f, e)); leave(app, l); redraw(f.id); app.announce('Left as it is.'); }, { tip: 'Leave it' })));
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
  const open = st.open.has(f.id), all = f.list, only = st.only?.id === f.id ? all.filter(([e]) => st.only.ids.has(e.id)) : null, items = only ?? all, list = el('ul', { className: 'ck-items' }), n = items.length, names = f.tier === 1.5, draw = x => names ? nameRow(app, f, x, st, redraw) : item(app, f, x, redraw);
  if (open) renderPaged(list, items, el('li', { className: 'quiet', textContent: 'These are all fixed.' }), draw, { pageSize: 60, onAnnounce: app.announce }); else list.append(...items.slice(0, FEW).map(draw));
  const wide = !open || (only && n < all.length), say = wide ? `Show all ${fmtNum(all.length)}` : 'Show fewer';
  const more = all.length > FEW ? plainBtn(say, () => { wide ? st.open.add(f.id) : st.open.delete(f.id); st.only = null; redraw(f.id); land(f.id); }, `${say}: ${f.name(all.length)}`) : null;
  if (more) more.id = 'more-' + f.id;
  return el('section', { className: 'panel ck' + (names ? ' nm' : open ? ' all' : ''), id: 'ck-' + f.id, attrs: { 'aria-labelledby': `ck-${f.id}-h` } }, el('div', {}, el('h3', { id: `ck-${f.id}-h`, tabIndex: -1, className: f.id === 'failed' ? 'bad' : f.tier === 1 || f.id === 'twice' ? 'warn' : '', textContent: f.name(n) }), el('p', { className: 'quiet ck-why', textContent: f.why }), names ? tickAll(f, st) : null), list, more);
}

/* Work that is left, not a mistake: on the standard it is counted at its gate, on Missing links. The hand-in page can still ask for one of them here. */
const WAITS = new Set(['need', 'target', 'doer', 'part', 'test', 'check']);
window.Views.check = (host, app, params) => {
  const { g } = app.ctx, st = app.state.check ??= {}, box = el('div', { className: 'ck-page' });
  if (!g.shown.length) return host.append(pageHead('Check the project', 'Finds what a reviewer would circle, before they do.'), el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h2', { textContent: 'Nothing to check yet' }), el('p', { textContent: 'This page checks every item you add.' }), el('button', { type: 'button', className: 'main', textContent: 'Add first user need', onclick: () => app.create('needs') }))));
  st.open ??= new Set(); st.ticks ??= new Set(); st.place ??= ''; st.total = () => {}; if (params.filter) st.open.add(params.filter);
  if (st.only?.id !== params.filter) st.only = null;   // the hand-in page can ask for some items of one finding
  let groups = [];
  /* One table to sort in Excel. On paper one table for each problem, with why it matters above it. */
  const save = window.Office.menu(format => {
    const name = 'Things to fix', project = app.ctx.project, better = found => found?.fix?.number ?? found?.fix?.name ?? '', some = groups.filter(f => f.list.length);
    if (['docx', 'pdf'].includes(format)) return { name, project, landscape: false, sections: some.map(f => {
      const all = f.list.map(([e, note, , found]) => [e.number, nameOf(e), String(note ?? '').replace(/\s*\n\s*/g, ' '), better(found)]), keep = [0, 1, 2, 3].filter(i => i < 2 || all.some(r => r[i]));
      return { title: f.name(f.list.length), text: f.why, head: keep.map(i => ['Number', 'Name or text', 'Note', 'Suggestion'][i]), rows: all.map(r => keep.map(i => r[i])) };
    }) };
    return { name, project, sections: [{ title: name, head: ['How serious', 'Problem', 'Number', 'Name or text', 'Type', 'Document', 'Note', 'Suggestion'],
      rows: some.flatMap(f => f.list.map(([e, note, , found]) => [TIERS.find(t => t[0] === f.tier)[1], f.name(1).replace(/^1 /, ''), e.number, nameOf(e), KINDS[g.kind(e)].one, g.docOf(e) ? title(g.docOf(e)) : '', note, better(found)])) }] };
  });
  function draw() {
    const left = leftAlone(app), everything = find(app), found = everything.filter(f => !app.ctx.g.strict || !WAITS.has(f.id) || st.open.has(f.id)), later = everything.some(f => !found.includes(f) && f.list.length);
    groups = found.map(f => ({ ...f, list: f.list.filter(([e]) => !left.has(keyOf(f, e))) }));
    const some = groups.filter(f => f.list.length), clean = groups.filter(f => !f.list.length), size = l => l.reduce((n, f) => n + f.list.length, 0), hidden = size(found) - size(groups), at = box.contains(document.activeElement) ? document.activeElement.id : '';
    save.hidden = !some.length;
    const redraw = id => { const y = scrollY; draw(); scrollTo(0, y); if (!box.contains(document.activeElement)) $(`ck-${id}-h`)?.focus({ preventScroll: true }); };
    box.replaceChildren(...TIERS.flatMap(([tier, name]) => { const l = some.filter(f => f.tier === tier); return l.length ? [el('section', { className: 'ck-tier' }, el('h2', { textContent: name }), tier === 1.5 ? el('div', { className: 'nm-groups' }, el('p', { className: 'quiet ck-why', textContent: 'Tick the suggestions you agree with, then change them in one go. They wait in your draft until you save.' }), ...l.map(f => panel(app, f, st, redraw)), orderPanel(app, st), tickBar(app, st, l)) : el('div', { className: 'ck-grid' }, ...l.map(f => panel(app, f, st, redraw))))] : []; }),
      ...(some.length ? [] : [el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h2', { className: 'good', textContent: 'No problems found' }), el('p', { textContent: `This page looked for ${FINDINGS.length} kinds of mistakes and found none. It can't tell if an idea is good, so ask somebody outside your team to read it too.` })))]),
      ...(some.length && clean.length ? [el('details', { className: 'ck-clean' }, el('summary', { textContent: `${count(clean.length, 'other check')} found nothing` }), el('ul', {}, ...clean.map(f => el('li', { className: 'quiet', textContent: f.name(0) }))))] : []),
      ...(later ? [el('p', { className: 'quiet' }, 'What has no link yet is counted gate by gate. ', plainBtn('Open Missing links', () => app.go('gaps')))] : []),
      ...(hidden ? [el('p', { className: 'quiet' }, `You left ${count(hidden, 'finding')} as ${hidden === 1 ? 'it is' : 'they are'}. `, plainBtn('Show again', () => { leave(app, new Set()); redraw(some[0]?.id); app.announce('Showing everything again.'); }))] : []));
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
window.Kit.review = { also, editAt, source, around, find, methodOf, passOf, riskOf, decisionsOf, said };
})();
