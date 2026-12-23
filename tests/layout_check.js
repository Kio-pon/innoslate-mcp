// Mechanical layout check of the page as it is now. Returns a list of sentences.
() => {
  const out = [], W = innerWidth, seen = new Set();
  const say = s => { if (!seen.has(s)) { seen.add(s); out.push(s); } };
  const name = e => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''}`;
  const words = e => (e.innerText || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const scrolls = (e, axis = 'X') => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p)['overflow' + axis]; if (o === 'auto' || o === 'scroll') return p; } return null; };
  const root = document.scrollingElement;
  if (root.scrollWidth > W + 1) say(`SIDEWAYS page is ${root.scrollWidth} wide in ${W}`);
  const all = [...document.body.querySelectorAll('*')].filter(e => !e.closest('svg, .sr-only, .skip-link, option, script, #print') && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  for (const e of all) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const cs = getComputedStyle(e), own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (e.matches('button, input, select, textarea, a, summary') && !scrolls(e) && (r.right > W + 1 || r.left < -1)) say(`OFFSCREEN ${name(e)} "${words(e)}" ${Math.round(r.left)}..${Math.round(r.right)}`);
    if (e.matches('button, a, select, input') && r.height < 24 && !e.matches('[type=radio],[type=checkbox],.ref')) say(`SMALL ${name(e)} "${words(e)}" ${Math.round(r.height)}px high`);
    if (own || e.matches('select')) {
      const hides = cs.overflowX !== 'visible';
      if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth && cs.display !== 'inline') say(`${hides ? 'CLIPPED' : 'SPILLS'} ${name(e)} "${words(e)}" ${e.scrollWidth} in ${e.clientWidth}`);
      if (cs.overflowY === 'hidden' && e.scrollHeight > e.clientHeight + 3 && cs.webkitLineClamp === 'none') say(`CUT ${name(e)} "${words(e)}" ${e.scrollHeight} in ${e.clientHeight} high`);
    }
    if (W > 340 && e.matches('select') && !e.multiple) { const c = document.createElement('canvas').getContext('2d'); c.font = cs.font; const t = c.measureText(e.selectedOptions[0]?.text ?? '').width; if (t > e.clientWidth - 24) say(`CLIPPED select "${words(e).slice(0, 30)}" text ${Math.round(t)} in ${e.clientWidth}`); }
  }
  // text over text
  const leaves = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    if (!n.textContent.trim()) continue; const p = n.parentElement; if (!p || p.closest('svg, .sr-only, .skip-link, option, textarea, #print, script, style') || !p.checkVisibility({ visibilityProperty: true })) continue;
    if (p.closest('#leave, #bar, #pages, .mx, .map')) continue;   // these stay put or scroll over the rest on purpose
    // what a box cuts off is not on the screen, so only the part of a line that shows can overlap anything
    const boxes = []; for (let b = p; b && b !== document.body; b = b.parentElement) { const s = getComputedStyle(b); if (s.overflowX !== 'visible' || s.overflowY !== 'visible') boxes.push(b.getBoundingClientRect()); }
    const g = document.createRange(); g.selectNodeContents(n); for (const o of g.getClientRects()) {
      const left = Math.max(o.left, ...boxes.map(b => b.left)), right = Math.min(o.right, ...boxes.map(b => b.right)), top = Math.max(o.top, ...boxes.map(b => b.top)), bottom = Math.min(o.bottom, ...boxes.map(b => b.bottom)), r = { left, right, top, bottom, width: right - left, height: bottom - top };
      if (r.width > 3 && r.height > 3 && r.bottom > 0 && r.top < innerHeight * 3) leaves.push([r, p]);
    }
  }
  leaves.sort((a, b) => a[0].top - b[0].top);
  for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length && leaves[j][0].top < leaves[i][0].bottom - 4; j++) {
    const [a, p] = leaves[i], [b, q] = leaves[j]; if (p === q || p.contains(q) || q.contains(p)) continue;
    const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (x > 3 && y > 5) say(`OVERLAP "${words(p)}" and "${words(q)}"`);
  }
  // wide windows: how much of the width is used
  const view = document.getElementById('view');
  if (view && W > 1100) {
    const box = document.querySelector('#page')?.getBoundingClientRect(), kids = [...view.children].map(e => e.getBoundingClientRect()).filter(r => r.width);
    const right = Math.max(...kids.map(r => r.right)), free = box ? box.right - right : 0;
    if (free > Math.max(64, W * .06)) say(`UNUSED ${Math.round(free)} of ${W} on the right`);
  }
  return out;
}
