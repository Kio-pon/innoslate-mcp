// The list of stakeholders. On a project that follows the standard it is one table in the text of SD.1, and nothing stands for a stakeholder or links to one.
(() => {
const { el, plainBtn, count } = window.OverviewUI;
const { dialog, field, area, wordBtn, iconBtn, title, short, nameOf, textOf, row, pageHead } = window.Kit;

const HEAD = ['Stakeholder', 'What they have to do with the project'], ROLE = 'Write a role, not the name of a person.';
const page = html => new DOMParser().parseFromString(html ?? '', 'text/html').body, cells = tr => [...tr.cells].map(c => c.textContent.trim()), key = t => t.trim().toLowerCase().replace(/\s+/g, ' ');
const gridIn = body => body.querySelector('table');
/* { rows: [{ who, what }], own }. null: no table. own: a table with columns of its own, which only Innoslate can change. */
function read(html) {
  const grid = gridIn(page(html)); if (!grid?.rows.length) return null;
  const [top, ...rest] = [...grid.rows].map(cells);
  return { own: top.join() !== HEAD.join(), rows: rest.filter(r => r.some(Boolean)).map(([who, ...more]) => ({ who, what: more.filter(Boolean).join('. ') })) };
}
/* The rest of the document's text stays as it is. */
function write(html, rows) {
  const body = page(html), doc = body.ownerDocument, old = gridIn(body), grid = doc.createElement('table'), line = (list, tag) => { const tr = doc.createElement('tr'); for (const t of list) { const c = doc.createElement(tag); c.textContent = t; tr.append(c); } return tr; };
  const thead = doc.createElement('thead'), tbody = doc.createElement('tbody'); thead.append(line(HEAD, 'th')); tbody.append(...rows.map(r => line([r.who, r.what], 'td'))); grid.append(thead, tbody);
  if (!rows.length) old?.remove(); else old ? old.replaceWith(grid) : body.append(grid);
  return body.innerHTML;
}

const homes = g => g.lists.documents.filter(g.namesPeople), listed = g => homes(g).flatMap(doc => (read(doc.html)?.rows ?? []).map(r => ({ ...r, doc })));
const about = e => textOf(e) === nameOf(e) ? '' : textOf(e);
/* Everybody on the list, also those an older project keeps as items: [{ number, who, what }] */
function all(g) {
  const rows = g.strict ? listed(g) : [], has = new Set(rows.map(r => key(r.who)));
  return [...rows.map(r => ({ number: r.doc.number, who: r.who, what: r.what })), ...g.on('people').filter(e => !has.has(key(nameOf(e)))).map(e => ({ number: e.number, who: nameOf(e), what: about(e) }))];
}

/* The document that takes new rows, and its rows. */
function at(g) { const all = homes(g), home = all.find(d => !read(d.html)?.own) ?? null; return { home, rows: home ? read(home.html)?.rows ?? [] : [], stuck: !home && all[0] }; }
function keep(app, home, rows, say, also) {
  window.Draft.batch(() => {
    if (home) window.Draft.edit(home, { html: write(home.html, rows) });
    else window.Homes.make(app, 'notes', { number: app.newDocNumber('notes', 'doc:SD'), name: app.newDoc('notes', 'doc:SD').name, html: write('', rows) });
    also?.();
  });
  app.refresh(); app.announce(say);
}
/* Somebody laid the table out in their own way. */
const locked = (app, doc) => { const d = dialog('', 'Stakeholders'); d.append(el('h2', { textContent: 'Stakeholders' }), el('p', { textContent: `The table in ${title(doc)} has its own columns. Change it in Innoslate.` }), el('div', { className: 'acts' }, el('button', { type: 'button', className: 'main', textContent: 'Open in Innoslate', onclick: () => { d.close(); app.openIn(doc); } }), el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() }))); d.showModal(); };

/* One row: a new one, or the one to change. */
function form(app, was) {
  const { g } = app.ctx, to = was ? { home: was.doc } : at(g); if (to.stuck) return locked(app, to.stuck);
  const d = dialog('', was ? `Edit ${was.who}` : 'New stakeholder'), who = el('input', { type: 'text', dir: 'auto', maxLength: 200, value: was?.who ?? '', placeholder: 'Example: Night supervisor' }), what = area(was?.what ?? '', { placeholder: 'Example: Decides what happens when a machine stops.' }), err = el('p', { className: 'bad', attrs: { role: 'alert' } });
  const save = () => {
    const name = who.value.trim(), rows = read(to.home?.html)?.rows ?? [], twin = all(g).find(r => key(r.who) === key(name) && key(name) !== key(was?.who ?? ''));
    err.textContent = !name ? 'Write who it is.' : twin ? `${twin.who} is on the list already.` : ''; if (err.textContent) return who.focus();
    const one = { who: name, what: what.value.trim() }, i = was ? rows.findIndex(r => key(r.who) === key(was.who)) : -1;
    d.close(); keep(app, to.home, i < 0 ? [...rows, one] : rows.with(i, one), i < 0 ? `${name} is on the list. It is in your draft.` : `${name} changed in draft.`);
  };
  d.append(el('h2', { textContent: was ? 'Edit stakeholder' : 'New stakeholder' }), field('Who is it?', who, ROLE), field('What do they have to do with the project?', what), err,
    el('div', { className: 'acts' }, el('button', { type: 'button', className: 'main', textContent: was ? 'Save to draft' : 'Add stakeholder', onclick: save }), el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() })));
  who.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); what.focus(); } });
  d.showModal(); who.focus();
}
/* A whole list at once, also pasted from a spreadsheet. */
function several(app) {
  const { g } = app.ctx, to = at(g); if (to.stuck) return locked(app, to.stuck);
  const d = dialog('several', 'List stakeholders'), text = area('', { rows: 8, placeholder: 'Night supervisor: decides what happens when a machine stops\nMaintenance crew: repairs the machines' }), sum = el('p', { className: 'small quiet', attrs: { role: 'status' } }), go = wordBtn('check', 'Add stakeholders', () => add(), { className: 'main' });
  const parse = () => { const seen = new Set(all(g).map(r => key(r.who))); let again = 0; const rows = []; for (const raw of text.value.split('\n')) { const [, who, what = ''] = /^(.*?)(?:\s*[:\t]\s*(.*))?$/.exec(raw.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '')); if (!who) continue; if (seen.has(key(who))) { again++; continue; } seen.add(key(who)); rows.push({ who, what: what.replace(/\t+/g, '. ') }); } return { rows, again }; };
  const draw = () => { const { rows, again } = parse(); go.lastChild.textContent = rows.length ? `Add ${count(rows.length, 'stakeholder')}` : 'Add stakeholders'; sum.textContent = again ? `${count(again, 'line is', 'lines are')} on the list already.` : ''; };
  const add = () => { const { rows } = parse(); if (!rows.length) { sum.textContent = 'Write at least one stakeholder.'; return text.focus(); } d.close(); keep(app, to.home, [...to.rows, ...rows], `${count(rows.length, 'stakeholder')} added. They are in your draft.`); };
  text.addEventListener('input', draw);
  d.append(el('h2', { textContent: 'List stakeholders' }), el('div', { className: 'several-body' }, field('One per line: the role, a colon, then what they have to do with the project', text, 'You can also paste two columns from a spreadsheet.'), sum), el('div', { className: 'acts' }, go, el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() })));
  d.showModal(); text.focus();
}

/* Items from before the list was one table. Moving copies their words. Only Innoslate can delete what is saved there. */
function older(app) {
  const { g } = app.ctx, items = g.on('people'); if (!items.length) return [];
  const has = new Set(listed(g).map(r => key(r.who))), out = items.filter(e => !has.has(key(nameOf(e)))), old = items.filter(e => !out.includes(e)), to = at(g);
  const move = () => { const names = new Set(), rows = []; for (const e of out) if (!names.has(key(nameOf(e)))) { names.add(key(nameOf(e))); rows.push({ who: nameOf(e), what: about(e) }); } keep(app, to.home, [...to.rows, ...rows], `${count(rows.length, 'stakeholder')} moved into the table. It is in your draft.`, () => { for (const e of out) if (window.Draft.isNew(e.id)) window.Draft.drop(e.id); }); };
  const part = (id, head, words, list, act) => list.length ? [el('section', { className: 'panel', id }, el('div', { className: 'sechead' }, el('div', {}, el('h2', { textContent: head }), el('p', { className: 'quiet', textContent: words })), act), el('div', { className: 'rows' }, ...list))] : [];
  return [...part('sh-out', 'Not in the table yet', 'These are items of their own. The standard keeps stakeholders as rows of one table.', out.map(e => row({ id: e.id, name: [el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.open(e) })], text: about(e) })), to.stuck ? null : wordBtn('plus', 'Move into the table', move, { className: 'main' })),
    ...part('sh-old', 'Delete these in Innoslate', 'They are in the table now.', old.map(e => { const from = g.lists.needs.filter(n => n.rels.some(r => r.targetId === e.id)); return row({ id: e.id, name: [el('button', { type: 'button', className: 'open', dir: 'auto', textContent: title(e), onclick: () => app.open(e) })], main: from.length ? [el('p', { className: 'small warn', textContent: `First link ${from.map(short).join(', ')} to a note instead.` })] : [], acts: [plainBtn('Open in Innoslate', () => app.openIn(e), `Open ${title(e)} in Innoslate`)] }); }))];
}

/* next and beside are made by the page that shows this one. */
function view(host, app, { next, beside }) {
  const { g, project } = app.ctx, rows = listed(g), own = homes(g).filter(d => read(d.html)?.own), empty = !rows.length && !g.on('people').length, to = at(g);
  const copy = () => ({ name: 'Stakeholders', project, sections: [{ title: 'Stakeholders', head: HEAD, rows: rows.map(r => [r.who, r.what]) }] });
  const off = r => { const left = read(r.doc.html).rows.filter(x => key(x.who) !== key(r.who)); keep(app, r.doc, left, `${r.who} taken off the list. It is in your draft.`); document.getElementById('add')?.focus(); };
  host.append(pageHead('Stakeholders', 'Everybody the project affects, by role.', rows.length ? window.Office.menu(copy) : null, to.stuck ? null : wordBtn('several', 'Add several', () => several(app)), to.stuck ? null : wordBtn('plus', 'Add stakeholder', () => form(app), { className: empty ? '' : 'main', id: 'add' })));
  if (empty) host.append(el('div', { className: 'panel' }, el('div', { className: 'first' }, window.Kit.icon('notes'), el('h2', { textContent: 'No stakeholders yet' }), el('p', { textContent: 'Example: Night supervisor. Decides what happens when a machine stops.' }), to.stuck ? null : wordBtn('plus', 'Add first stakeholder', () => form(app), { className: 'main' }))));
  else if (all(g).length === rows.length) host.append(...[next].filter(Boolean));   // otherwise somebody still has to go into the table
  if (rows.length) host.append(el('section', { className: 'panel', id: 'sh-list' }, el('div', { className: 'sechead' }, el('h2', { dir: 'auto', textContent: [...new Set(rows.map(r => title(r.doc)))].join(', ') })),
    el('table', { className: 'gp-docs' }, el('thead', {}, el('tr', {}, ...HEAD.map(h => el('th', { scope: 'col', textContent: h })), el('td'))), el('tbody', {}, ...rows.map(r => el('tr', {}, el('th', { scope: 'row', dir: 'auto', textContent: r.who }), el('td', { dir: 'auto', textContent: r.what, attrs: { 'data-label': HEAD[1] } }),
      el('td', { className: 'gp-act' }, own.includes(r.doc) ? null : el('div', { className: 'sh-acts' }, iconBtn('edit', `Edit ${r.who}`, () => form(app, r), { tip: 'Edit' }), plainBtn('Remove', () => off(r), `Remove ${r.who}`))))))),
    ...own.map(d => el('p', { className: 'small quiet' }, `The table in ${short(d)} has its own columns. `, plainBtn('Change it in Innoslate', () => app.openIn(d))))));
  host.append(...older(app), ...[beside].filter(Boolean));
}
window.Stakeholders = { HEAD, read, write, listed, all, form, several, view };
})();
