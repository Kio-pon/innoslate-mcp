// Pure project analysis for the overview dashboard (zero DOM access).
(() => {
async function computeWording(view, checkFn) {
  const allReqs = [];
  for (const d of view.requirements.docs) {
    for (const r of d.items) {
      // Pass need/rationale placeholders so wording checks never double-report missing links or unfetched rationale.
      allReqs.push({ id: r.id, number: r.number, text: r.text, rationale: '1', need: '1' });
    }
  }
  const map = new Map();
  if (!allReqs.length) return map;
  const { rows } = await checkFn({ rows: allReqs });
  for (let i = 0; i < allReqs.length; i++) map.set(allReqs[i].id, rows[i] || []);
  return map;
}

function analyzeProject(view, wordingMap, scope = { unDoc: 'all', srDoc: 'all' }) {
  const unDocs = scope.unDoc === 'all' ? view.needs.docs : view.needs.docs.filter(d => String(d.id) === String(scope.unDoc));
  const inScope = d => scope.srDoc === 'all' || String(d.id) === String(scope.srDoc);

  // Known need IDs across the whole project so links to another UN document stay counted as linked.
  const allNeedIds = new Set();
  for (const d of view.needs.docs) for (const n of d.items) allNeedIds.add(n.id);

  const needs = [], needMap = new Map();
  for (const d of unDocs) {
    for (const n of d.items) {
      const entry = { ...n, docId: d.id, docNumber: d.number, docName: d.name, reqs: [] };
      needs.push(entry);
      needMap.set(n.id, entry);
    }
  }

  const reqs = [], unlinked = [], failing = [];
  for (const d of view.requirements.docs) {
    for (const r of d.items) {
      const notes = wordingMap.get(r.id) || [];
      const errors = notes.filter(f => f.level === 'error');
      const warnings = notes.filter(f => f.level === 'warning');
      const linkedAny = (r.from || []).some(id => allNeedIds.has(id));
      const entry = { ...r, docId: d.id, docNumber: d.number, docName: d.name, errors, warnings, linkedAny };
      if (inScope(d)) {
        reqs.push(entry);
        if (!linkedAny) unlinked.push(entry);
        if (errors.length) failing.push(entry);
      }
      // A need is covered whichever document its requirement is in, so the filter never makes it look uncovered.
      for (const id of r.from || []) {
        const target = needMap.get(id);
        if (target) target.reqs.push(entry);
      }
    }
  }

  const covered = [], uncovered = [];
  for (const n of needs) (n.reqs.length ? covered : uncovered).push(n);
  return {
    view,
    needs,
    reqs,
    covered,
    uncovered,
    unlinked,
    failing,
    coveredCount: covered.length,
    multiUn: view.needs.docs.length > 1,
    multiSr: view.requirements.docs.length > 1,
  };
}

function groupByDoc(items) {
  const map = new Map();
  for (const it of items) {
    let g = map.get(it.docId);
    if (!g) map.set(it.docId, g = { docId: it.docId, docNumber: it.docNumber, docName: it.docName, items: [] });
    g.items.push(it);
  }
  return [...map.values()];
}

window.OverviewModel = { computeWording, analyzeProject, groupByDoc };
})();
