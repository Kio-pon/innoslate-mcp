// Modular dashboard widgets. Reorder, add, or remove sections in WIDGETS without touching main.js.
(() => {
const { el, plainBtn, fmtNum, count, docLabel, emptyNote, renderPaged } = window.OverviewUI;
const STAGES = window.OverviewStages;

function makeIdSpan(item, multiDoc) {
  const num = item.number || item.name || 'Item';
  return el('div', { className: 'row-id' },
    el('span', { className: 'num' }, el('bdi', { textContent: num })),
    multiDoc ? el('span', { className: 'small quiet' }, el('bdi', { textContent: docLabel(item.docNumber, item.docName) })) : null);
}

/* ---------- 1. Stage summary strip ---------- */
const stagesWidget = {
  id: 'stages',
  render(host, ctx, app) {
    const grid = el('div', { id: 'stages', className: 'stages' });
    for (const stage of STAGES) {
      const info = stage.assess(ctx);
      const fill = document.createElement('span');
      const clamped = Math.max(0, Math.min(1, info.ratio));
      fill.style.transform = `scaleX(${clamped})`;
      const bar = el('div', { className: 'stage-bar' + (clamped >= 1 ? ' done' : ''), attrs: { 'aria-hidden': 'true' } }, fill);
      const card = el('div', { className: 'stage', attrs: { 'data-stage': stage.id } },
        el('button', { type: 'button', className: 'stage-name', textContent: stage.title, onclick: () => app.go(stage.id) }),
        el('p', { className: 'stage-stat', textContent: info.stat }),
        el('p', { className: 'small ' + info.statusClass, textContent: info.detail }),
        bar);
      grid.append(card);
    }
    host.setAttribute('aria-label', 'Project stages');
    host.replaceChildren(grid);
  },
};

/* ---------- 2. What should I do next? ---------- */
const nextStepsWidget = {
  id: 'next',
  render(host, ctx, app) {
    const steps = [];
    for (const stage of STAGES) {
      if (typeof stage.nextSteps === 'function') steps.push(...stage.nextSteps(ctx, app));
    }
    const list = el('ol', { id: 'next-list', className: 'next-list' });
    if (!steps.length) {
      const msg = ctx.needs.length === 1
        ? `Your user need is covered and all ${count(ctx.reqs.length, 'requirement')} pass wording checks.`
        : `All ${count(ctx.needs.length, 'user need')} are covered and all ${count(ctx.reqs.length, 'requirement')} pass wording checks.`;
      list.append(el('li', {}, el('div', { className: 'next-row' },
        el('div', { className: 'next-copy' }, el('p', { className: 'good', textContent: msg })),
        plainBtn('Write more requirements', () => app.openWrite()))));
    } else {
      for (const s of steps.slice(0, 6)) {
        const btn = el('button', {
          type: 'button',
          className: s.primary ? 'main' : '',
          textContent: s.btnLabel,
          onclick: s.action,
          attrs: s.ariaLabel ? { 'aria-label': s.ariaLabel } : undefined,
        });
        list.append(el('li', {}, el('div', { className: 'next-row' },
          el('div', { className: 'next-copy' },
            el('p', { textContent: s.title }),
            s.note ? el('p', { className: 'small quiet next-note', dir: 'auto', textContent: s.note }) : null),
          btn)));
      }
    }
    host.className = 'panel';
    host.setAttribute('aria-labelledby', 'h-next');
    host.replaceChildren(
      el('div', { className: 'sechead' }, el('h2', { id: 'h-next', textContent: 'What should I do next?' })),
      list);
  },
};

/* ---------- 3. What is missing? ---------- */
const missingWidget = {
  id: 'missing',
  render(host, ctx, app) {
    const empty = !ctx.needs.length && !ctx.reqs.length;
    const totalMissing = ctx.uncovered.length + ctx.unlinked.length + ctx.failing.length;
    const summaryText = empty
      ? 'No items yet'
      : totalMissing
        ? count(totalMissing, 'item needs attention', 'items need attention')
        : 'Nothing missing';
    const summaryCls = empty ? 'quiet' : (totalMissing ? 'warn' : 'good');

    const mkSubgroup = (id, title, cntId, cntText, cntCls, listId, items, emptyText, emptyTone, buildRow) => {
      const list = el('div', { id: listId, className: 'rows' });
      renderPaged(list, items, emptyNote(emptyText, emptyTone), buildRow, { onAnnounce: app.announce });
      return el('div', { className: 'subgroup', id },
        el('div', { className: 'subhead' },
          el('h3', { textContent: title }),
          el('span', { id: cntId, className: 'small tabular ' + cntCls, textContent: cntText })),
        list);
    };

    const gUncovered = mkSubgroup(
      'grp-uncovered', 'User needs with no requirement', 'cnt-uncovered',
      ctx.uncovered.length ? `${fmtNum(ctx.uncovered.length)} missing` : (ctx.needs.length ? 'All covered' : 'None yet'),
      ctx.uncovered.length ? 'warn' : (ctx.needs.length ? 'good' : 'quiet'),
      'list-uncovered', ctx.uncovered,
      ctx.needs.length ? 'Every user need has at least one requirement.' : 'No user needs in this project yet.',
      ctx.needs.length ? 'good' : 'quiet',
      n => el('div', { className: 'row' },
        el('div', { className: 'row-top' },
          makeIdSpan(n, ctx.multiUn),
          el('div', { className: 'row-actions' }, plainBtn('Write requirement', () => app.writeForNeed(n), `Write requirement for ${n.number || n.name || 'user need'}`))),
        el('p', { className: 'row-text', dir: 'auto', textContent: n.text })));

    const gUnlinked = mkSubgroup(
      'grp-unlinked', 'Requirements with no user need', 'cnt-unlinked',
      ctx.unlinked.length ? `${fmtNum(ctx.unlinked.length)} missing` : (ctx.reqs.length ? 'All linked' : 'None yet'),
      ctx.unlinked.length ? 'warn' : (ctx.reqs.length ? 'good' : 'quiet'),
      'list-unlinked', ctx.unlinked,
      ctx.reqs.length ? 'Every requirement is linked to a user need.' : 'No requirements in this project yet.',
      ctx.reqs.length ? 'good' : 'quiet',
      r => el('div', { className: 'row' },
        el('div', { className: 'row-top' },
          makeIdSpan(r, ctx.multiSr),
          el('div', { className: 'row-actions' }, plainBtn(`Open ${r.docNumber} in Innoslate`, () => app.openDoc(r.docId), `Open ${r.docNumber} in Innoslate for ${r.number || r.name || 'requirement'}`))),
        el('p', { className: 'row-text', dir: 'auto', textContent: r.text })));

    const gWording = mkSubgroup(
      'grp-wording', 'Requirements that fail wording checks', 'cnt-wording',
      ctx.failing.length ? `${fmtNum(ctx.failing.length)} to fix` : (ctx.reqs.length ? 'All pass' : 'None yet'),
      ctx.failing.length ? 'bad' : (ctx.reqs.length ? 'good' : 'quiet'),
      'list-wording', ctx.failing,
      ctx.reqs.length ? 'Every requirement passes the wording checks.' : 'No requirements in this project yet.',
      ctx.reqs.length ? 'good' : 'quiet',
      r => el('div', { className: 'row' },
        el('div', { className: 'row-top' },
          makeIdSpan(r, ctx.multiSr),
          el('div', { className: 'row-actions' }, plainBtn(`Open ${r.docNumber} in Innoslate`, () => app.openDoc(r.docId), `Open ${r.docNumber} in Innoslate to fix ${r.number || r.name || 'requirement'}`))),
        el('p', { className: 'row-text', dir: 'auto', textContent: r.text }),
        el('ul', { className: 'issues' },
          ...r.errors.map(f => el('li', { className: 'bad', textContent: 'Fix: ' + f.text })))));

    host.className = 'panel';
    host.setAttribute('aria-labelledby', 'h-missing');
    host.replaceChildren(
      el('div', { className: 'sechead' },
        el('h2', { id: 'h-missing', textContent: 'What is missing?' }),
        el('p', { id: 'missing-summary', className: 'small tabular ' + summaryCls, textContent: summaryText })),
      el('div', { className: 'missing-groups' }, gUncovered, gUnlinked, gWording));
  },
};

/* ---------- 4. What is covered? ---------- */
const coverageWidget = {
  id: 'coverage',
  state: { filter: 'all', query: '' },
  render(host, ctx, app) {
    const state = this.state;
    const total = ctx.needs.length, cov = ctx.coveredCount, miss = ctx.uncovered.length;
    const headline = el('p', {
      id: 'cov-headline',
      className: 'cov-headline tabular ' + (!total ? 'quiet' : miss ? 'warn' : 'good'),
      textContent: total
        ? `${fmtNum(cov)} of ${fmtNum(total)} ${total === 1 ? 'need has' : 'needs have'} a requirement`
        : 'No user needs in this project yet.',
    });

    const listEl = el('div', { id: 'list-coverage', className: 'rows' });
    const tabsWrap = el('div', { className: 'filter-tabs', attrs: { role: 'group', 'aria-label': 'Filter user needs' } });
    const searchInput = el('input', {
      type: 'search',
      id: 'cov-search',
      value: state.query,
      placeholder: 'UN.1.2 or camera',
      attrs: { 'aria-label': 'Filter user needs and requirements' },
    });
    const searchWrap = el('label', { className: 'search-wrap small quiet', hidden: total <= 12 },
      el('span', { className: 'sr-only', textContent: 'Filter user needs and requirements' }),
      searchInput);

    const buildReqLi = r => el('li', {},
      el('div', { className: 'req-subtop' },
        el('div', { className: 'row-id' },
          el('span', { className: 'num' }, el('bdi', { textContent: r.number || r.name || 'Requirement' })),
          r.errors.length ? el('span', { className: 'small tabular bad', textContent: count(r.errors.length, 'wording fix', 'wording fixes') }) : null),
        plainBtn(`Open ${r.docNumber}`, () => app.openDoc(r.docId), `Open ${r.docNumber} in Innoslate for ${r.number || r.name || 'requirement'}`)),
      el('p', { className: 'row-text small', dir: 'auto', textContent: r.text }));

    const drawRows = announceChange => {
      for (const b of tabsWrap.querySelectorAll('button')) {
        b.setAttribute('aria-pressed', String(b.dataset.filter === state.filter));
      }
      let list = state.filter === 'covered' ? ctx.covered : state.filter === 'missing' ? ctx.uncovered : ctx.needs;
      const q = state.query.trim().toLowerCase();
      if (q) {
        list = list.filter(n =>
          (n.number || '').toLowerCase().includes(q) || (n.text || '').toLowerCase().includes(q) ||
          n.reqs.some(r => (r.number || '').toLowerCase().includes(q) || (r.text || '').toLowerCase().includes(q)));
      }
      const emptyEl = q
        ? emptyNote(`No user needs match “${state.query.trim()}”.`, 'quiet', 'Clear filter', () => {
            state.query = ''; state.filter = 'all'; searchInput.value = ''; drawRows(true); searchInput.focus();
          })
        : total
          ? emptyNote('No user needs in this filter.', 'quiet', 'Show all', () => { state.filter = 'all'; drawRows(true); })
          : emptyNote('Add user needs to see coverage here.', 'quiet', 'Write user needs', () => app.openWrite({ action: 'addneed', undoc: ctx.view.needs.docs.at(-1)?.id ?? 'new' }));

      renderPaged(listEl, list, emptyEl, n => {
        const coveredNeed = n.reqs.length > 0;
        const box = el('div', { className: 'row' },
          el('div', { className: 'row-top' },
            makeIdSpan(n, ctx.multiUn),
            el('div', { className: 'row-actions' },
              el('span', { className: 'small tabular ' + (coveredNeed ? 'good' : 'warn'), textContent: coveredNeed ? count(n.reqs.length, 'requirement') : 'No requirement yet' }),
              plainBtn('Write requirement', () => app.writeForNeed(n), `Write requirement for ${n.number || n.name || 'user need'}`))),
          el('p', { className: 'row-text', dir: 'auto', textContent: n.text }));

        if (coveredNeed) {
          const ul = el('ul', { className: 'req-sublist' });
          const limit = n.reqs.length > 10 ? 5 : n.reqs.length;
          for (let i = 0; i < limit; i++) ul.append(buildReqLi(n.reqs[i]));
          if (limit < n.reqs.length) {
            const moreLi = el('li', {});
            moreLi.append(plainBtn(`Show all ${fmtNum(n.reqs.length)} requirements`, () => {
              const frag = document.createDocumentFragment();
              for (let i = limit; i < n.reqs.length; i++) frag.append(buildReqLi(n.reqs[i]));
              moreLi.replaceWith(frag);
            }));
            ul.append(moreLi);
          }
          box.append(ul);
        }
        return box;
      }, { onAnnounce: app.announce });
      if (announceChange) app.announce(`Showing ${count(list.length, 'user need')}.`);
    };

    for (const [key, label] of [['all', `All (${fmtNum(total)})`], ['covered', `Covered (${fmtNum(cov)})`], ['missing', `Missing (${fmtNum(miss)})`]]) {
      const b = el('button', { type: 'button', className: 'tabular', textContent: label, attrs: { 'data-filter': key, 'aria-pressed': String(key === state.filter) } });
      b.onclick = () => { state.filter = key; drawRows(true); };
      tabsWrap.append(b);
    }
    let timer = null;
    searchInput.oninput = ev => {
      state.query = ev.target.value;
      clearTimeout(timer);
      timer = setTimeout(() => drawRows(true), 120);
    };

    host.className = 'panel';
    host.setAttribute('aria-labelledby', 'h-coverage');
    host.replaceChildren(
      el('div', { className: 'sechead' },
        el('div', {}, el('h2', { id: 'h-coverage', textContent: 'What is covered?' }), headline),
        el('div', { className: 'cov-controls' }, tabsWrap, searchWrap)),
      listEl);
    drawRows(false);
  },
};

/* ---------- comments from teachers and teammates ---------- */
const commentsWidget = {
  id: 'comments',
  render(host, ctx, app) {
    const open = app.ctx.comments.filter(c => !c.resolved && ctx.g.byId.has(c.entityId)).sort((a, b) => b.date - a.date);
    host.hidden = !open.length;
    if (host.hidden) return;
    const list = el('div', { className: 'rows' });
    renderPaged(list, open, null, c => {
      const e = ctx.g.byId.get(c.entityId);
      return el('article', { className: 'row' }, el('div', { className: 'row-top' }, el('p', { className: 'small quiet', textContent: `${c.by} on ${window.Kit.short(e)}, ${new Date(c.date).toLocaleDateString()}` }),
        el('div', { className: 'row-actions' }, plainBtn('Answer', () => app.edit(e, { focus: 'comments' }), `Answer the comment on ${window.Kit.title(e)}`))), el('p', { className: 'row-text', dir: 'auto', textContent: c.text }));
    }, { pageSize: 5, onAnnounce: app.announce });
    host.append(el('div', { className: 'panel' }, el('div', { className: 'sechead' }, el('h2', { textContent: 'Comments to answer' }), el('p', { className: 'small quiet tabular', textContent: count(open.length, 'open comment') })), list));
  },
};

window.OverviewWidgets = [stagesWidget, nextStepsWidget, commentsWidget, missingWidget, coverageWidget];
})();
