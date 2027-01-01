// Settings: what this project does differently from the standard. A coach changes it here, and it waits in the draft like every other change. Everybody else reads it.
(() => {
const { el, plainBtn, count } = window.OverviewUI;
const { ownLabel, own, std } = window.Chain;
const { pageHead, day, icon } = window.Kit;
const { Settings } = window;

const coach = () => window.View.get() === 'instructor';
const headOf = n => /^[a-z]+/i.exec(n.trim())?.[0].toUpperCase();
/* Whether this account may rename a label in Innoslate. Asked when the page opens; null until the answer is there. */
let renames = null;
function askRights(app) { if (renames === null && coach()) connector.rights().then(may => { renames = may('write_schema'); }, () => { renames = false; }).then(() => { if (document.getElementById('view')?.dataset.view === 'settings') app.refresh(); }); }

/* One value: what it is for, what it is here, what the standard says when that is something else. wrong(v) gives why a value can't be used. */
function value(app, { part, id, name, was, now, wrong, note = '', edit = true }) {
  const key = `set-${part}-${id.replace(/\W+/g, '-')}`, say = el('p', { className: 'small', id: key + '-say' }), differs = now !== was;
  const tell = (bad = '') => { say.className = 'small ' + (bad ? 'bad' : 'quiet'); say.textContent = bad || [differs ? `The standard says ${was}.` : '', note].filter(Boolean).join(' '); };
  const set = v => { Settings.change(app, part, id, v === was ? undefined : v); app.announce(`${name}: ${v}. In your draft.`); };
  const box = edit ? el('input', { type: 'text', id: key, value: now, spellcheck: false, autocomplete: 'off', attrs: { 'aria-describedby': say.id } }) : el('span', { className: 'set-now', textContent: now });
  if (edit) box.onchange = () => { const v = part === 'prefixes' ? box.value.trim().toUpperCase() : box.value.trim(), bad = v === now ? '' : wrong(v); box.toggleAttribute('aria-invalid', !!bad); tell(bad); if (!bad) { box.value = v; if (v !== now) set(v); } };
  tell();
  return el('div', { className: 'set-row', attrs: { 'data-key': id } }, el(edit ? 'label' : 'span', { className: 'set-name', textContent: name, ...(edit && { htmlFor: key }) }), box, say, edit && differs ? plainBtn('Back to the standard', () => { set(was); document.getElementById(key)?.focus(); }, `Back to the standard: ${name}`) : el('span'));
}
const section = (id, name, what, ...rest) => el('section', { className: 'panel', attrs: { 'aria-labelledby': id } }, el('div', {}, el('h2', { id, textContent: name }), el('p', { className: 'quiet', textContent: what })), ...rest);

/* Who changed the settings last, and what of them can't be used. Innoslate lets every collaborator edit the document, so this is told to everybody. */
function head(app) {
  const { doc, faults } = Settings.now(), saved = doc && typeof doc.id !== 'string' ? doc : null;
  return [pageHead('Settings', 'What this project does differently from the standard. It holds for everyone in the project.'),
    el('p', { className: 'quiet', id: 'set-who', textContent: saved ? `Changed last by ${saved.modifiedBy || 'somebody'}${saved.modified ? ` on ${day(saved.modified)}` : ''}.` : 'This project follows the standard as it is.' }),
    faults.length ? el('div', { className: 'panel', id: 'set-faults' }, el('p', { className: 'line warn' }, icon('alert'), el('span', { textContent: 'Left out, so the standard holds here:' })), el('ul', { className: 'set-list' }, ...faults.map(t => el('li', { textContent: t })))) : null].filter(Boolean);
}

window.Views = Object.assign(window.Views ?? {}, { settings(host, app) {
  askRights(app);
  const { set } = Settings.now(), edit = coach(), raw = app.model.schema, may = edit && renames === true;
  const keeps = key => { const n = app.ctx.items.filter(e => headOf(std(e.number)) === key && headOf(e.number) !== own(key)).length; return n ? `${count(n, 'item keeps', 'items keep')} the old prefix.` : ''; };
  const prefixes = Object.entries(STANDARD.prefixes).map(([key, name]) => value(app, { part: 'prefixes', id: key, name, was: key, now: own(key), wrong: v => Settings.wrongPrefix(key, v, set.prefixes ?? {}), note: keeps(key), edit }));
  const labels = Object.entries(STANDARD.labels).map(([key, cls]) => {
    let classId = null; try { classId = raw.classId(cls); } catch { /* a project without that class has no such label either */ }
    const now = ownLabel(key), there = classId != null && (raw.label(now, classId) ?? raw.label(key, classId)) != null;
    return value(app, { part: 'labels', id: key, name: key, was: key, now, edit: may, note: there ? '' : 'Not in this project.',
      wrong: v => Settings.wrongLabel(key, v, set.labels ?? {}) || (v !== key && classId != null && raw.label(v, classId) != null ? 'Innoslate already has a label with this name.' : '') });
  });
  host.append(...head(app),
    section('set-p-h', 'Prefixes', 'How numbers start. A new prefix is for new items. The ones that are there keep their number.', el('div', { className: 'set-rows' }, ...prefixes)),
    section('set-l-h', 'Labels', edit && renames === false ? 'Only an owner of the project can rename a label in Innoslate.' : 'A new name is given to the label in Innoslate, so every item that has it keeps it.', el('div', { className: 'set-rows' }, ...labels)));
} });
})();
