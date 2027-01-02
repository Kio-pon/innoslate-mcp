// Shared DOM, formatting, and pagination helpers for dashboard widgets.
(() => {
const nf = new Intl.NumberFormat();
const fmtNum = n => nf.format(n);
const count = (n, one, many = one + 's') => `${fmtNum(n)} ${n === 1 ? one : many}`;
const $ = id => document.getElementById(id);

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'attrs') for (const [ak, av] of Object.entries(v)) n.setAttribute(ak, String(av));
    else n[k] = v;
  }
  if (kids.length) n.append(...kids.filter(k => k != null));
  return n;
}

/* Actions that repeat on rows are icons, and one action has the same icon on every page. The words stay as the label and for a screen reader. */
const ICON_OF = {
  Edit: 'edit', 'Edit text': 'edit', 'Edit comparison': 'edit', Story: 'story', Diagram: 'diagrams', Matrix: 'matrix', Details: 'info', 'Open in Innoslate': 'open', Download: 'download',
  'Attach file': 'files', 'Replace file': 'upload', Remove: 'close', Close: 'close', 'Show items': 'list', 'Add decision': 'decisions', 'Score it here': 'studies', 'Leave it': 'eye-off', Copy: 'copy',
};
/* What only takes you somewhere, or leaves things as they are, is blue underlined words. What changes, adds or sends something is a button with a border. The first word tells which. */
const GOES = /^($|Show(?! again)|Open|All |From |What |Check the |SDG mapping|Continue|Keep|Not now|Skip|Cancel|Change it in Innoslate|View|See )/;
/* words: true where the button stands in a sentence or alone, and an icon would say too little. */
function plainBtn(text, onclick, ariaLabel, words) {
  const name = !words && ICON_OF[text], b = el('button', { type: 'button', className: name ? 'icon-btn' : GOES.test(text) ? 'plain' : 'does', textContent: name ? '' : text, onclick, attrs: name ? { 'aria-label': ariaLabel ?? text, 'data-tip': text } : ariaLabel ? { 'aria-label': ariaLabel } : undefined });
  if (name) b.append(window.Kit.icon(name));
  return b;
}

// Renders large lists in batches so 1,000+ requirements open instantly without stalling the tab.
/* counts: which of the lines are items. A heading between them is shown, but not counted. */
function renderPaged(container, items, emptyNode, buildRow, { pageSize = 50, onAnnounce, counts = () => true } = {}) {
  if (!items.length) { container.replaceChildren(emptyNode); return; }
  const total = items.filter(counts).length;
  let shown = 0, at = 0;   // items shown, and the line they end at
  const moreWrap = el('div', { className: 'more-row' });
  const moreBtn = el('button', { type: 'button', onclick: () => appendBatch(pageSize, true) });
  const allBtn = plainBtn('Show all', () => appendBatch(total - shown, true));
  moreWrap.append(moreBtn, allBtn);

  function appendBatch(n, userTriggered) {
    const end = shown + n, frag = document.createDocumentFragment();
    for (; at < items.length && (shown < end || total === shown); at++) { frag.append(buildRow(items[at])); if (counts(items[at])) shown++; }
    if (moreWrap.parentNode === container) container.insertBefore(frag, moreWrap);
    else container.append(frag);
    const left = total - shown;
    if (left > 0) {
      moreBtn.textContent = `Show ${fmtNum(Math.min(pageSize, left))} more (${fmtNum(left)} left)`;
      if (moreWrap.parentNode !== container) container.append(moreWrap);
    } else if (moreWrap.parentNode === container) {
      moreWrap.remove();
    }
    if (userTriggered && onAnnounce) onAnnounce(`Showing ${fmtNum(shown)} of ${fmtNum(total)} items.`);
  }
  container.replaceChildren();
  appendBatch(pageSize, false);
}

window.OverviewUI = { $, el, plainBtn, fmtNum, count, renderPaged };
})();
