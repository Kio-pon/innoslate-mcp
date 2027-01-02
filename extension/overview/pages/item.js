// The page of one item: what it says, what it is linked to both ways, what is missing and the button that puts it right, its files and its comments.
// Everything here is for reading. "Edit" and "Link" open the window in the middle (Kit.form), and a press on a linked item goes to its page.
(() => {
const { el, plainBtn, fmtNum } = window.OverviewUI;
const { KINDS, CHAIN, rank } = window.Chain;
const { title, short, textOf, rich, mark, pageHead, statusText, facts, commentsBox, growInside, FIELD_WORDS, icon, wordBtn } = window.Kit;
const { Draft } = window, FEW = 8;

/* The page somebody came from, as its name in the list or the number of the item. */
function called(app, at) {
  if (at.view === 'item') { const e = find(app, at.params?.item); return e ? short(e) : 'the item before'; }
  const { TABS, list } = window.Flow; return list().flatMap(x => x.pages).find(p => p.id === at.view)?.title ?? Object.values(TABS).flat().find(t => t[0] === at.view)?.[1] ?? window.View.pages().find(p => p[0] === at.view)?.[1] ?? 'the page before';
}
/* An item keeps its address after the save gave it a real id. */
const find = (app, id) => app.ctx.g.byId.get(/^new:/.test(id) ? Draft.real(id) : Number(id));
/* Every filled-in field with the words the window has over it. A result stands on its own, with the round it is from. */
function fieldsOf(app, e) {
  const { S } = app.ctx, first = KINDS[app.ctx.g.kind(e)].fields ?? [], at = p => { const i = first.indexOf(p.name); return i < 0 ? 99 : i; };
  return S.properties(e.classId).filter(p => !['Status', 'Actual Result'].includes(p.name) && window.Kit.EDITABLE.has(p.type) && ![null, undefined, ''].includes(e.attrs[p.id])).sort((a, b) => at(a) - at(b))
    .map(p => { const v = e.attrs[p.id]; return [FIELD_WORDS[p.name] ?? p.name, p.type === 'BOOLEAN' ? v === true || v === 'true' ? 'Yes' : 'No' : window.Kit.sayValue(v)]; });
}

window.Views.item = (host, app, params) => {
  const { g, S } = app.ctx, e = find(app, params.item), from = history.state?.from, st = app.state.item ??= { all: new Set() };
  const home = e ? g.pageOf(e) : 'overview', to = from ?? { view: window.Views[home] ? home : 'all' }, back = wordBtn('back', `Back to ${called(app, to)}`, () => from ? history.back() : app.go(to.view), { id: 'item-back', className: 'item-back' });
  if (!e) return void host.append(back, pageHead('This item is gone', 'Somebody deleted it, or it was removed from your draft.'));
  if (st.id !== e.id) { st.id = e.id; st.all.clear(); }

  /* ---------- what it is ---------- */
  const isNew = Draft.isNew(e.id), doc = g.docOf(e), go = x => app.open(x), is = g.labels(e).join(', '), open = (x, words = title(x)) => el('button', { type: 'button', className: 'open', dir: 'auto', textContent: words, title: textOf(x), onclick: () => go(x), attrs: { 'aria-label': `Open ${title(x)}` } });
  const what = el('p', { className: 'quiet lead' }, window.Chain.wordsOf(home).one.replace(/^./, c => c.toUpperCase()), is ? `, ${is}` : '', doc && doc !== e ? ', in ' : '', doc && doc !== e ? el('button', { type: 'button', className: 'ref', dir: 'auto', textContent: title(doc), onclick: () => go(doc) }) : '', e.draft ? ' ' : '', mark(e) ?? '');
  const head = pageHead(title(e), '', isNew ? plainBtn('Remove from draft', () => window.Kit.sure(`Remove ${title(e)} from your draft?`, 'It is not saved in Innoslate yet.', 'Remove from draft', () => { Draft.drop(e.id); app.wrote(true); from ? history.back() : app.go(to.view); })) : wordBtn('open', 'Open in Innoslate', () => app.openIn(e), { className: 'plain' }), rank(g.kind(e)) >= 0 || g.strict && !isNew && window.Story.storiesOf(g, e).ends.length ? wordBtn('story', 'Story', () => app.go('story', { item: e.id }), { attrs: { 'aria-label': `View story of ${title(e)}` } }) : null, wordBtn('edit', 'Edit', () => app.edit(e), { className: 'main', id: 'item-edit' }));
  head.querySelector('h1').dir = 'auto'; head.firstChild.append(what);

  /* ---------- what is missing ---------- */
  const say = (rule, n = 1) => rule.name(n).replace(/^./, c => c.toUpperCase());
  const line = (words, note, button, fix, id) => el('li', { className: 'ck-item', attrs: { 'data-rule': id } }, el('div', {}, el('p', { textContent: words }), note ? el('p', { className: 'small quiet', dir: 'auto', textContent: note }) : null), el('div', { className: 'ck-acts' }, el('button', { type: 'button', textContent: button, onclick: fix })));
  const owed = window.Gaps.find(app).filter(f => f.e === e).map(({ rule }) => line(say(rule), rule.why, window.Gaps.buttonOf(rule, g, e), () => rule.fix(app, e), rule.id)), low = g.strict && window.Kit.review.underBar(g, S, e);
  if (low) owed.push(line(low, '', 'Edit', () => app.edit(e), 'quality'));
  const lacks = owed.length ? el('section', { className: 'panel', id: 'item-missing' }, el('h2', {}, icon('alert'), 'Missing'), el('ul', { className: 'ck-items' }, ...owed)) : null;

  /* ---------- what it says ---------- */
  const text = textOf(e), fields = [...fieldsOf(app, e), ...(g.kind(e) === 'parts' ? window.Amounts.said(app, e) : [])], run = ['tests', 'validation'].includes(g.kind(e)) && g.leaves([e]).length ? g.result(e) : null, box = (...kids) => el('section', { className: 'panel' }, ...kids.filter(Boolean)), part = (name, ...kids) => el('div', { className: 'field' }, el('h3', { className: 'flabel', textContent: name }), ...kids.filter(Boolean));
  const jira = ['risks', 'issues'].includes(g.kind(e)) && g.isOpen(e) && (g.strict || window.Jira.ticketOf(e)) ? window.Jira.line(app, e) ?? el('p', { className: 'small warn', textContent: 'No Jira ticket yet, so nobody owns it.' }) : window.Jira.subsystems(app).includes(e) ? window.Jira.leadLine(app, e) : null;
  const says = box(el('h2', { textContent: 'Text' }), text ? rich(e.html) : el('p', { className: 'quiet', textContent: 'No text yet.' }),
    run ? part('Result', el('p', {}, statusText(run.status), run.round ? ` in ${run.round}` : ''), run.actual ? el('p', { dir: 'auto', textContent: connector.plain(String(run.actual)) }) : null,
      el('div', { className: 'row-acts' }, wordBtn('record', 'Record result', () => app.record(e), { id: 'item-record' }))) : null,
    fields.length ? el('dl', { className: 'item-fields' }, ...fields.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { dir: 'auto', textContent: v })))) : null,
    jira, window.Rounds.tries(app, e), facts(app, e));

  /* ---------- what it is linked to ---------- */
  const word = x => (window.Kit.linkGroups(g.kind(e)).find(l => window.Kit.relId(S, l.rel) != null && S.relationName(window.Kit.relId(S, l.rel)) === x.words && l.kinds.includes(x.kind))?.word ?? x.words).replace(/^./, c => c.toUpperCase());
  const groups = window.Spider.linksOf(app, e), group = x => {
    const all = st.all.has(x.key) || x.items.length <= FEW + 1, list = all ? x.items : x.items.slice(0, FEW);
    return el('div', { className: 'item-group', attrs: { 'data-group': x.key } }, el('h3', { className: 'flabel', textContent: word(x) }), el('ul', { className: 'linked' }, ...list.map(t => el('li', { attrs: { 'data-id': String(t.id) } }, icon(window.Kit.pageIconOf(g.pageOf(t))), open(t), ['tests', 'validation'].includes(x.kind) && g.leaves([t]).length ? statusText(g.result(t).status) : null, mark(t)))),
      all ? null : plainBtn(`Show all ${fmtNum(x.items.length)}`, () => { st.all.add(x.key); app.refresh(); }, `Show all ${fmtNum(x.items.length)}, ${word(x)}`));
  };
  const links = box(el('div', { className: 'sechead' }, el('h2', { textContent: 'Links' }), wordBtn('link', 'Link', () => window.Kit.review.editAt(app, e, 'links'), { attrs: { 'aria-label': `Link ${title(e)}` } })),
    groups.length ? el('div', { className: 'item-groups' }, ...groups.map(group)) : el('p', { className: 'quiet', textContent: 'Linked to nothing yet.' }));
  links.id = 'item-links';

  /* ---------- what starts from it. The link is made with the new item ---------- */
  const kind = g.kind(e), plain = k => el('button', { type: 'button', textContent: window.Chain.isDrawn(g, k, kind) ? window.Diagrams.drawnWord(k, kind) : `Add ${KINDS[k].one}`, onclick: () => app.create(k, [e]) });
  const next = rank(kind) >= 0 ? CHAIN.filter(k => rank(k) > rank(kind) && window.Chain.linkFor(k, kind) && !window.Chain.isOff(g, k, kind, undefined, e)) : [], raised = ['issues', 'risks', 'decisions'].filter(k => window.Chain.linkFor(k, kind));
  const holds = !g.strict || kind !== 'parts' || g.isSystem(e) || window.Gaps.look(g, S).subsystem(e);   // a chosen part sits in a subsystem, never in another chosen part or in something outside
  const files = ['tests', 'validation', 'parts'].includes(kind) && !g.isOutside(e) && !g.isGroup(e), adds = [...next.map(plain), ...(holds ? growInside(app, e) : []), ...(files ? [el('button', { type: 'button', textContent: 'Add file', onclick: () => app.create('files', [e]) })] : []), ...raised.map(plain)];
  const grow = adds.length ? box(el('h2', { textContent: 'Add to it' }), el('div', { className: 'item-adds' }, ...adds)) : null; if (grow) grow.id = 'item-add';

  const talk = isNew ? null : box(commentsBox(app, e)); if (talk) talk.id = 'item-comments';
  host.append(...[back, head, lacks, el('div', { className: 'item-cols' }, el('div', {}, says, talk), el('div', {}, links, grow))].filter(Boolean));
};
})();
