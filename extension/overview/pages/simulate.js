// The window before one of Innoslate's two simulators: what the simulator would not see, times that nobody chose, and which of the two to take.
(() => {
const { el, count } = window.OverviewUI, { dialog, icon, title, propInput, wordBtn } = window.Kit;

/* Every step inside an action, at every depth, once. */
function inside(g, root) {
  const seen = new Set([root]);
  for (const e of seen) for (const c of g.children(e)) if (g.byId.get(c.id) && ['functions', 'scenarios'].includes(g.kind(c))) seen.add(c);
  return [...seen].slice(1);
}
const line = (tone, words) => el('p', { className: 'line ' + tone }, icon(tone === 'good' ? 'done' : 'alert'), el('span', { textContent: words }));
const isHour = v => Number(v?.value) === 1 && v.units === 'HOURS';   // what Innoslate gives every step that is made there

function ask(app, id) {
  app.wrote(true);   // the drawing page leaves the project behind the draft until somebody needs it
  const d = dialog('wide sm', 'Simulate'), { Draft } = window; let typed = false;
  d.addEventListener('close', () => { if (typed) app.refresh(); });   // the drawing page begins again from the draft, with these times in it
  const draw = () => {
    const now = () => app.ctx.items.find(e => e.id === Draft.real(id)), root = now(); if (!root) return d.close();
    const { g, S } = app.ctx, all = inside(g, g.byId.get(root.id) ?? root), steps = all.filter(e => !g.children(e).some(c => all.includes(c))), key = S.property('Duration', root.classId);
    const head = el('h2', { textContent: `Simulate ${title(root)}`, dir: 'auto', tabIndex: -1 }), shut = el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() }), acts = el('div', { className: 'acts' }, shut);
    if (!steps.length) return void d.replaceChildren(head, el('p', { textContent: 'There are no steps in this diagram yet. Draw them first. Then you can simulate them.' }), acts);

    /* ---------- the times ---------- */
    const p = S.propertyById(key), timeOf = e => e.attrs?.[key], none = steps.filter(e => timeOf(e)?.value == null), hour = steps.filter(e => isHour(timeOf(e))), rest = steps.filter(e => !none.includes(e) && !hour.includes(e));
    const row = e => {
      const f = propInput(p, timeOf(e)), [n, u] = f.input.children, bad = el('p', { className: 'bad small', id: `sm-${e.id}`, hidden: true, textContent: 'Type a number, 0 or more.' });
      n.setAttribute('aria-label', `Duration of ${title(e)}`); u.setAttribute('aria-label', `Unit for ${title(e)}`); n.setAttribute('aria-describedby', bad.id);
      f.input.addEventListener('change', () => {
        bad.hidden = n.validity.valid; n.setAttribute('aria-invalid', String(!n.validity.valid)); if (!n.validity.valid) return;
        const is = app.ctx.items.find(x => x.id === e.id); if (JSON.stringify(f.read()) === JSON.stringify(timeOf(is) ?? null)) return;
        Draft.edit(is, { attrs: { [key]: f.read() } }); typed = true; app.wrote(true); state();
      });
      return el('li', {}, el('span', { textContent: title(e), dir: 'auto' }), f.input, bad);
    };
    const group = (name, why, list) => list.length ? el('section', {}, el('h3', { textContent: name }), why ? el('p', { className: 'small quiet', textContent: why }) : null, el('ul', { className: 'sm-steps' }, ...list.map(row))) : null;
    const times = !p ? null : el('div', { className: 'sm-times', attrs: { role: 'group', 'aria-label': 'How long each step takes' } },
      none.length || hour.length ? null : line('good', steps.length === 1 ? 'The step has a duration.' : `All ${count(steps.length, 'step')} have a duration.`),
      group(`${count(none.length, 'step')} without a duration`, 'Say how long each one takes, or the total will be wrong.', none),
      group(`${count(hour.length, 'step')} at exactly 1 hour`, 'Check these. Innoslate fills in 1 hour by itself, so maybe nobody chose it.', hour),
      rest.length ? el('details', {}, el('summary', { textContent: none.length || hour.length ? `${count(rest.length, 'other step')} with a duration` : 'See or change the durations' }), el('ul', { className: 'sm-steps' }, ...rest.map(row))) : null);

    /* ---------- the two simulators ---------- */
    const open = all.some(e => ['OR', 'LOOP'].includes(e.controlType)), said = el('p', { className: 'bad', attrs: { role: 'alert' } });
    const go = (way, words) => async () => {
      once.disabled = many.disabled = true; said.className = 'quiet'; said.textContent = 'Opening Innoslate...';
      try { await app.under(`${way}/action/${now().id}`, `Press the triangle on the left to start. ${words} ${title(now())}.`, draw); said.textContent = ''; }
      catch (e) { said.className = 'bad'; said.textContent = connector.saying(e, 'Innoslate did not open its simulator. Try again.'); }
      state();
    };
    const once = el('button', { type: 'button', textContent: 'Run it once', onclick: go('discrete', 'One run of') }), many = el('button', { type: 'button', textContent: 'Run it 100 times', onclick: go('montecarlo', '100 runs of') });
    const ways = el('div', { className: 'sm-ways' },
      el('section', {}, el('h3', { textContent: 'One run' }), el('p', { textContent: 'Take this to check the order of the steps and to see the total time. At every choice it stops and asks you which path to take.' }), once),
      el('section', {}, el('h3', { textContent: 'Many runs' }), el('p', { textContent: `Take this when a choice or a repeat changes how long it takes. Innoslate picks the paths itself and shows the average time, and how much the runs differ.${open ? '' : ' This diagram has no choice or repeat, so one run is usually enough.'}` }), many));

    /* ---------- what the simulator would not see ---------- */
    const save = el('button', { type: 'button', textContent: 'Preview and save', onclick: () => app.save(() => { draw(); d.querySelector('h2')?.focus(); }) }), unsaved = el('div', { className: 'sm-unsaved' });
    const state = () => {
      const root = now(), isNew = Draft.isNew(root.id), ids = new Set([root, ...all].map(e => e.id)), io = app.ctx.items.filter(e => g.kind(e) === 'flows' && e.rels.some(r => ids.has(r.targetId))).map(e => e.id), waits = app.ctx.items.some(e => e.draft && (ids.has(e.id) || io.includes(e.id)));
      unsaved.hidden = !waits; unsaved.replaceChildren(line('warn', isNew ? 'This diagram is only in your draft. Save it first, because the simulator reads what is saved in Innoslate.' : 'Your draft has changes to this diagram. The simulator reads what is saved in Innoslate, so it does not see them. Save first, or run it without them.'), save);
      once.disabled = many.disabled = isNew; save.className = waits ? 'main' : ''; once.className = !waits && !open ? 'main' : ''; many.className = !waits && open ? 'main' : '';
    };
    state();
    d.replaceChildren(...[head, unsaved, times, ways, el('p', { className: 'small quiet', textContent: 'Innoslate opens with a bar on top that brings you back here. A simulation changes nothing in your project.' }), said, acts].filter(Boolean));
  };
  draw(); if (!d.isConnected) return; d.showModal(); d.querySelector('h2')?.focus();
}
window.Simulate = { ask, button: (app, id) => { const e = app.ctx.items.find(e => e.id === id); return wordBtn('play', 'Simulate', () => ask(app, id), { className: 'sm-go', attrs: e ? { 'aria-label': `Simulate ${title(e)}` } : {} }); } };
})();
