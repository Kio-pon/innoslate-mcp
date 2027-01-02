// What Innoslate's own checker ("Intelligence") still flags in this project, and which of its settings differ from the standard's table "The checker, set once".
// It is only read. A setting is changed, and a finding ignored, in Innoslate.
(() => {
const { el, plainBtn, count, fmtNum, renderPaged } = window.OverviewUI;
const { title, pageHead, wordBtn, mark } = window.Kit;

const LEVEL = { error: ['bad', 'Error'], warning: ['warn', 'Warning'], ignore: ['quiet', 'Ignore'], off: ['quiet', 'Not run'] }, FEW = 3;
/* What each check finds: one item, several. The words are ours, the numbers are Innoslate's. Three of its checks have no words there either. */
const KIND = { Action: 'action', Asset: 'asset', Conduit: 'conduit', IO: 'input or output', Requirement: 'requirement', Global: 'item' }, MANY = { IO: 'inputs or outputs' };
const have = what => ['has ' + what, 'have ' + what], SMALL = ['begins with a small letter', 'begin with a small letter'];
const FINDS = {
  'Action.1': ["doesn't begin with a verb", "don't begin with a verb"], 'Action.2': SMALL, 'Action.3': have('no name'), 'Action.4': have('no number'), 'Action.5': have('no description'), 'Action.6': have('no parent and nothing inside'), 'Action.7': have('only one step inside'),
  'Action.9': have('more than 12 steps inside'), 'Action.10': have('more than one parent'), 'Action.11': ['is done by no asset', 'are done by no asset'], 'Action.12': ['gives no output', 'give no output'], 'Action.13': ['takes no input', 'take no input'], 'Action.14': have('no input and no output'),
  'Action.15': ['gives an output but takes no input', 'give an output but take no input'], 'Action.16': ['takes an input but gives no output', 'take an input but give no output'], 'Action.17': ['waits for something that comes later', 'wait for something that comes later'], 'Action.18': have('no requirement'),
  'Asset.1': ["isn't named with a noun", "aren't named with a noun"], 'Asset.2': SMALL, 'Asset.3': have('no name'), 'Asset.4': have('no number'), 'Asset.5': have('no description'), 'Asset.6': have('no parent and no parts'), 'Asset.7': have('only one part'), 'Asset.9': have('more than 12 parts'),
  'Asset.10': have('more than one parent'), 'Asset.11': ['does no action', 'do no action'], 'Asset.12': have('no conduit'), 'Asset.13': ['exchanges something but shares no conduit', 'exchange something but share no conduit'], 'Asset.14': ['shares no standard with its conduit', 'share no standard with their conduit'],
  'Asset.15': ['exchanges nothing with another asset', 'exchange nothing with another asset'],
  'Conduit.1': ["doesn't begin with a noun", "don't begin with a noun"], 'Conduit.2': have('no name'), 'Conduit.3': have('no number'), 'Conduit.4': have('no description'), 'Conduit.5': ['joins more than two assets', 'join more than two assets'], 'Conduit.6': ['joins fewer than two assets', 'join fewer than two assets'],
  'Conduit.7': ['shares no standard with its assets', 'share no standard with their assets'], 'Conduit.8': ['carries nothing', 'carry nothing'], 'Conduit.9': have('no requirement'),
  'Global.1': have('nearly the same name as another'), 'Global.2': SMALL, 'Global.4': have('a number that is used twice'), 'Global.5': have('a word with more than one meaning'), 'Global.6': ['is linked to nothing', 'are linked to nothing'],
  'IO.1': have('no name'), 'IO.2': have('no number'), 'IO.3': have('no description'), 'IO.4': have('more than one parent'), 'IO.5': ['comes from no action', 'come from no action'], 'IO.6': ['goes to no action', 'go to no action'], 'IO.7': ['comes from no action and goes to none', 'come from no action and go to none'],
  'IO.8': ['goes back to the action it came from', 'go back to the action they came from'], 'IO.9': ['shares no standard with its conduit', 'share no standard with their conduit'], 'IO.10': have('no requirement'),
  'Requirement.1': ["names an item it isn't linked to", "name an item they aren't linked to"], 'Requirement.2': ["doesn't say \"shall\"", "don't say \"shall\""], 'Requirement.3': have('no name'), 'Requirement.4': have('no number'), 'Requirement.5': have('no description'), 'Requirement.6': have('no parent and nothing inside'),
  'Requirement.7': have('more than one parent'), 'Requirement.8': ['is met by nothing', 'are met by nothing'], 'Requirement.9': ['is met by more than one input or output', 'are met by more than one input or output'],
};
const nouns = no => { const k = no.split('.')[0], one = KIND[k] ?? 'item'; return [one, MANY[k] ?? one + 's']; };
const finds = (no, n) => FINDS[no] ? `${count(n, ...nouns(no))} ${FINDS[no][n === 1 ? 0 : 1]}` : `Innoslate's check ${no}: ${count(n, ...nouns(no))}`;
const rule = no => FINDS[no] ? `${nouns(no)[1]} that ${FINDS[no][1]}`.replace(/^./, c => c.toUpperCase()) : `Innoslate's check ${no}`;
/* The standard's table: these checks at this severity. What is not here stays as Innoslate ships it. */
const SET = [
  ['error', ['Global.6', 'Asset.13', 'Conduit.5', 'Conduit.6', 'Conduit.8']],
  ['warning', ['IO.5', 'IO.6', 'IO.7', 'Conduit.9', 'Requirement.1']],
  ['ignore', ['Action.9', 'Action.10', 'Action.11', 'Action.12', 'Action.13', 'Action.14', 'Action.15', 'Action.16', 'Action.18', 'Asset.11', 'Asset.12', 'Asset.14', 'Conduit.7', 'IO.9', 'IO.10', 'Requirement.2', 'Requirement.8']],
];
/* A check that is not run shows nothing, so it is as good as ignored. */
const differs = levelOf => SET.flatMap(([to, list]) => list.map(no => ({ no, now: levelOf(no), to })).filter(x => x.now !== to && !(to === 'ignore' && x.now === 'off')));
const tally = r => ({ error: r.found.filter(f => f.level === 'error').length, warning: r.found.filter(f => f.level === 'warning').length });
const toneOf = n => n.error ? 'bad' : n.warning ? 'warn' : 'good';
const sayTally = n => [n.error && count(n.error, 'error'), n.warning && count(n.warning, 'warning')].filter(Boolean).join(', ') || 'Nothing flagged';

window.Views.checker = (host, app) => {
  const { g } = app.ctx, st = app.state.checker ??= { open: new Set() };
  const there = () => app.under('intelligence', 'To change a setting, press the gear on a box, pick it, then press Set and Save Dashboard Layout.').then(() => addEventListener('focus', () => read(), { once: true })).catch(e => app.announce(connector.saying(e, "Innoslate didn't open its checker. Try again.")));
  const again = wordBtn('reload', 'Run again', () => read(), { id: 'ic-again' }), box = el('div', { className: 'ck-page' });
  host.append(pageHead("Innoslate's checker", 'What it flags in the saved project.', again, wordBtn('open', 'Open in Innoslate', there, { id: 'ic-there', className: 'plain' })), box);

  const settings = r => {
    if (!g.strict || window.View.get() !== 'instructor') return null;
    const rows = differs(r.levelOf), level = l => el('span', { className: LEVEL[l][0], textContent: LEVEL[l][1] }), cell = (label, ...kids) => el('td', { attrs: { 'data-label': label } }, ...kids);
    const table = () => el('table', { className: 'gp-docs' }, el('thead', {}, el('tr', {}, ...['Check', 'In this project', 'The standard recommends'].map(h => el('th', { scope: 'col', textContent: h })))),
      el('tbody', {}, ...rows.map(x => el('tr', { attrs: { 'data-check': x.no } }, el('th', { scope: 'row', textContent: rule(x.no) }), cell('In this project', level(x.now)), cell('The standard recommends', level(x.to))))));
    if (!rows.length) return null;
    return el('section', { className: 'panel', id: 'ic-set', attrs: { 'aria-labelledby': 'ic-set-h' } }, el('h2', { id: 'ic-set-h', textContent: 'Settings of this checker' }),
      el('p', { className: 'quiet ck-why', textContent: `Innoslate has its own settings for what it flags here. ${count(rows.length, 'setting')} ${rows.length === 1 ? 'is' : 'are'} not what the standard recommends. Change them in Innoslate, for everybody in this project.` }),
      el('details', { open: !!st.set, ontoggle: ev => { st.set = ev.target.open; } }, el('summary', { textContent: 'Show the settings' }), table()));
  };
  const group = (no, list) => {
    const open = st.open.has(no), items = el('ul', { className: 'ck-items' }), words = open ? 'Show fewer' : `Show all ${fmtNum(list.length)}`, item = f => {
      const e = g.byId.get(f.id), name = e ? title(e) : [f.number, f.name].filter(Boolean).join(' ') || 'No name', others = f.related.map(id => g.byId.get(id)).filter(Boolean).map(title).join(', ') || f.info;
      return el('li', { className: 'ck-item' }, el('div', {}, el('button', { type: 'button', className: 'open clamp', dir: 'auto', textContent: name, onclick: () => e ? app.open(e) : app.screen(`database/entity/${f.id}`), attrs: { 'aria-label': `Open ${name}` } }), others ? el('p', { className: 'small quiet clamp', dir: 'auto', textContent: others }) : null, e ? mark(e) : null));
    };
    if (open) renderPaged(items, list, null, item, { pageSize: 60, onAnnounce: app.announce }); else items.append(...list.slice(0, FEW).map(item));
    return el('section', { className: `panel ck${open ? ' all' : ''}`, attrs: { 'data-check': no, 'aria-labelledby': `ic-${no}` } }, el('h3', { id: `ic-${no}`, tabIndex: -1, textContent: finds(no, list.length) }), items,
      list.length > FEW ? plainBtn(words, () => { open ? st.open.delete(no) : st.open.add(no); draw(st.read); document.getElementById(`ic-${no}`)?.focus(); }, `${words}: ${finds(no, list.length)}`) : null);
  };
  function draw(r) {
    const by = new Map(); for (const f of r.found) (by.get(f.no) ?? by.set(f.no, []).get(f.no)).push(f);
    const tier = l => { const some = [...by].filter(([, list]) => list[0].level === l).sort((a, b) => b[1].length - a[1].length); return some.length ? el('section', { className: 'ck-tier' }, el('h2', { className: LEVEL[l][0], textContent: count(some.reduce((n, x) => n + x[1].length, 0), l) }), el('div', { className: 'ck-grid' }, ...some.map(x => group(...x)))) : null; };
    box.replaceChildren(...[window.Draft.size() ? el('p', { className: 'small warn', textContent: 'Your draft is not checked until you save it.' }) : null, tier('error'), tier('warning'),
      r.found.length ? el('p', { className: 'small quiet', textContent: 'If an item is right as it is, press Ignore beside it in Innoslate.' }) : el('div', { className: 'panel' }, el('div', { className: 'first' }, el('h2', { className: 'good', textContent: 'Nothing flagged' }))), settings(r)].filter(Boolean));
  }
  async function read() {
    again.disabled = true; if (!st.read) box.replaceChildren(el('p', { className: 'quiet', textContent: 'Running the checker...', attrs: { role: 'status' } }));
    try { st.read = await connector.checker(); st.of = app.model.items; if (box.isConnected) { draw(st.read); app.announce(`${sayTally(tally(st.read))}.`); } }
    catch (e) { st.read = null; if (box.isConnected) box.replaceChildren(el('div', { className: 'panel' }, el('p', { className: 'bad', textContent: connector.saying(e, "Innoslate's checker didn't answer. Try again.") }))); }
    again.disabled = false;
  }
  if (st.read && st.of === app.model.items) draw(st.read); else read();
};
window.Checker = { differs, tally, toneOf, sayTally, finds };
})();
