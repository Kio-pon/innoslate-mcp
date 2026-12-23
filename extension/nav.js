// Shared top-bar page switcher + deep-link handoff between Project overview and Write requirements.
// Lives here so src/innoslate_mcp/demo/page.html does not need to grow.
(() => {
  if (!window.connector) return;
  const leave = document.getElementById('leave');
  if (!leave) return;
  const isOverview = location.pathname.endsWith('/overview.html');
  if (isOverview) return;   // the project pages have their own list of pages

  // Inject minimal top-bar navigation styling (plain text tabs, no pills/chips/badges).
  const style = document.createElement('style');
  style.textContent = `
    #leave { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 24px; }
    .ext-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 20px; }
    .ext-nav button { border: 0; border-bottom: 3px solid transparent; border-radius: 0; padding: 6px 2px; min-height: 36px;
      background: transparent; color: var(--quiet); font-weight: 600; transition: color .14s var(--out), border-color .14s var(--out); }
    @media (hover: hover) {
      .ext-nav button:not([aria-current="page"]):hover { background: transparent; color: var(--thread); }
    }
    .ext-nav button[aria-current="page"] { border-bottom-color: var(--thread); color: var(--ink); cursor: default; }
    .ext-nav button[aria-current="page"]:active { transform: none; }
  `;
  document.head.append(style);

  const nav = document.createElement('nav');
  nav.className = 'ext-nav';
  nav.setAttribute('aria-label', 'Pages');

  const mk = (label, page, current) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (current) b.setAttribute('aria-current', 'page');
    else b.onclick = () => {
      // Flush draft/session caches via pagehide before switching pages in the same overlay.
      window.dispatchEvent(new Event('pagehide'));
      connector.switchTo(page);
    };
    return b;
  };
  nav.append(mk('Project overview', 'overview.html'), mk('Write requirements', 'page.html', true));
  leave.append(nav);

  // If overview.html linked directly to an action on page.html (e.g. add a need, or write a requirement for a specific need),
  // apply it once #work finishes loading without modifying page.html itself.
  const params = new URLSearchParams(location.search);
  const action = params.get('action');
  if (!action) return;

  const work = document.getElementById('work');
  if (!work) return;
  const applyAction = () => {
    if (work.hidden) return false;
    const undoc = params.get('undoc'), srdoc = params.get('srdoc'), needId = params.get('need');
    const setSel = (id, val) => {
      const sel = document.getElementById(id);
      if (!sel || !val) return;
      if ([...sel.options].some(o => o.value === val) && sel.value !== val) {
        sel.value = val;
        sel.dispatchEvent(new Event('change'));
      }
    };
    setSel('undoc', undoc);
    setSel('srdoc', srdoc);
    if (action === 'addneed') {
      document.getElementById('vneeds')?.click();
      document.getElementById('addneed')?.click();
    } else if (action === 'addreq') {
      document.getElementById('vreqs')?.click();
      document.getElementById('addreq')?.click();
      if (needId) {
        const selects = document.querySelectorAll('#reqs select[id^="n-"]');
        const lastSel = selects[selects.length - 1];
        if (lastSel && [...lastSel.options].some(o => o.value === needId)) {
          lastSel.value = needId;
          lastSel.dispatchEvent(new Event('change'));
        }
        const texts = document.querySelectorAll('#reqs textarea');
        texts[texts.length - 1]?.focus();
      }
    }
    return true;
  };
  if (!applyAction()) {
    const obs = new MutationObserver(() => { if (applyAction()) obs.disconnect(); });
    obs.observe(work, { attributes: true, attributeFilter: ['hidden'] });
  }
})();
