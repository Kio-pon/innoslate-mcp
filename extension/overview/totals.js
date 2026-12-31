// Reads what each part weighs and costs, and adds it up for a part and for the whole product. No DOM access.
// A weight is a Characteristic that specifies the part, a cost is a Cost the part incurs. Nothing is guessed: what cannot be read is named, and is in no total.
(() => {
/* ---------- one number with its unit ---------- */
const GRAMS = { mg: .001, g: 1, kg: 1000, lb: 453.59237, oz: 28.349523125 };
const MASS = { mg: 'mg', g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg', lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb', oz: 'oz', ounce: 'oz', ounces: 'oz' };
const MONEY = { rs: 'Rs', pkr: 'Rs', rupee: 'Rs', rupees: 'Rs', '\u20a8': 'Rs', $: 'USD', us$: 'USD', dollar: 'USD', dollars: 'USD', '\u20ac': 'EUR', euro: 'EUR', euros: 'EUR', '\u00a3': 'GBP' };
const CODES = new Set(Intl.supportedValuesOf('currency'));
const unitOf = (what, t) => { const u = t.trim().replace(/\.$/, '').toLowerCase(); return what === 'weight' ? MASS[u] ?? null : MONEY[u] ?? (CODES.has(u.toUpperCase()) ? u.toUpperCase() : null); };

/* "2,5" is two and a half, "1,200" and "1,20,000" are thousands. null: not a number. */
function number(t) {
  t = String(t ?? '').trim().replace(/^\u2212/, '-');
  if (/^-?(\d+,\d{1,2}|0,\d+)$/.test(t)) t = t.replace(',', '.');
  else if (/^-?\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(t)) t = t.replaceAll(',', '');
  return /^-?(\d{1,15}\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
}
/* "2,5 kg", "Rs. 4,500/-" or "500 USD per hour", with the unit from a field of its own when the text has none.
   -> { n, unit, per } or { wrong }: number, unit (none given), unknown (with said), below (zero) */
function read(what, text, units = '') {
  let t = String(text ?? '').trim(), per = false;
  if (what === 'cost') t = t.replace(/\s*(\/|\bper\b|\ban\b)\s*(h|hr|hour)\.?$/i, () => { per = true; return ''; }).replace(/\s*\/-$/, '').replace(/(\p{L})\.(?=\s*\d)/u, '$1 ');
  const m = /^([^\d\u2212-]*?)\s*([\u2212-]?\s*\.?\d[\d.,]*)\s*([\p{L}\p{Sc}. ]*)$/u.exec(t), n = m && number(m[2].replace(/\s/g, ''));
  if (n == null || m[1] && (what === 'weight' || m[3])) return { wrong: 'number' };
  const own = m[1] || m[3], field = String(units ?? '').trim(), said = own || field;
  if (own && !unitOf(what, own) && m[1]) return { wrong: 'number' };   // "about 3"
  if (!said) return { wrong: 'unit' };
  const unit = unitOf(what, said);
  if (!unit || own && field && unitOf(what, field) !== unit) return { wrong: 'unknown', said: own && field ? `${own}, ${field}` : said };
  return n < 0 ? { wrong: 'below' } : { n: n + 0, unit, per };
}

/* ---------- in words ---------- */
const digits = max => new Intl.NumberFormat('en', { maximumFractionDigits: max }), WEIGHT = digits(3), EXACT = digits(9), CENTS = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const price = n => Number.isInteger(Math.round(n * 100) / 100) ? EXACT.format(Math.round(n)) : CENTS.format(n);
/* What goes in a box: every digit that was given, in a form that read() takes back. */
const exact = v => /^[A-Z]/.test(v.unit) ? `${v.unit} ${EXACT.format(v.n)}${v.per ? ' per hour' : ''}` : `${EXACT.format(v.n)} ${v.unit}`;
/* One sum. A weight is in grams, and is said in the unit asked for, or in kg from 1 kg up. */
function amount(what, key, n, unit) {
  if (what === 'cost') return `${key.replace(' per hour', '')} ${price(n)}${key.endsWith(' per hour') ? ' per hour' : ''}`;
  unit ??= n >= 1000 ? 'kg' : 'g'; return `${WEIGHT.format(n / GRAMS[unit])} ${unit}`;
}
const sums = (what, t, unit) => [...t.sums].sort((a, b) => a[0].endsWith(' per hour') - b[0].endsWith(' per hour') || b[1] - a[1]).map(([k, n]) => amount(what, k, n, unit));
/* '' when no part has a value. "At least" as long as something is missing from it. */
function say(what, t, unit) { const l = sums(what, t, unit); return l.length ? (t.missing.length || t.bad.length ? 'At least ' : '') + (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]) : ''; }

/* ---------- what a name says ---------- */
/* "Weight of the frame" and "Total mass" are weights. "Payload weight" and "Weight capacity" say what it can carry. */
const HEAVY = [/^(weight|mass)\b(?!\s+(capacity|it|that|to|per|on|carried|lifted)\b)/i, /(?<!\b(load|payload|lift\w*|carr\w+|pull\w*|push\w*|user|rider|person)\s+)\b(weight|mass)$/i], PRICE = [/^(costs?|price|budget)\b/i, /\b(costs?|price|budget)$/i];
const LIMIT = /\b(limit|max(imum)?|min(imum)?|target|goal|budget|allowed)\b/i;
const FILL = /\b(total|overall|whole|full|complete|entire|all|up|parts?|product|system|device|prototype|project|final|max|maximum|limit|target|unit|weight|mass|costs?|price|budget|of|the|for|our)\b/gi;
const about = name => { const t = name.trim().replace(/\s*\(.*\)$/, '').replace(/\s+(limit|budget)$/i, ''); return HEAVY.some(r => r.test(t)) ? 'weight' : PRICE.some(r => r.test(name.trim())) ? 'cost' : null; };
/* A Characteristic that says what something weighs, and not what it may weigh. */
const isWeight = name => about(name) === 'weight' && (/^(weight|mass) of /i.test(name.trim()) || !LIMIT.test(name));

/* ---------- the project ---------- */
const WHAT = {
  weight: { cls: 'Characteristic', rel: 'specifies', value: 'Value', word: 'weight', many: 'weights', title: 'Weight' },
  cost: { cls: 'Cost', rel: 'incurred by', value: 'Amount', word: 'cost', many: 'costs', title: 'Cost' },
};
const made = new WeakMap();
function of({ g, S }) { if (!made.has(g)) made.set(g, build(g, S)); return made.get(g); }
function build(g, S) {
  const rel = Object.fromEntries(Object.keys(WHAT).map(w => { try { S.classId(WHAT[w].cls); return [w, S.relation(WHAT[w].rel)]; } catch { return [w, null]; } }));
  const isPart = e => g.kind(e) === 'parts' && !g.isOutside(e), parts = g.lists.parts.filter(isPart), root = parts.find(g.isSystem);
  const inside = new Map(parts.map(p => [p, g.children(p).filter(isPart)])), above = p => g.parents(p).filter(isPart);
  const loose = parts.filter(p => p !== root && !above(p).length);
  const kids = p => { const own = inside.get(p) ?? g.children(p).filter(isPart); return p === root ? [...own, ...loose] : own; };   // the system holds every part that is not placed yet

  /* The value of the part itself: { state: none, ok or bad, items, values, wrong, raw }. An item that was left empty counts as none. */
  const known = { weight: new Map(), cost: new Map() };
  function own(p, what) {
    if (known[what].has(p)) return known[what].get(p);
    const items = !rel[what] ? [] : [...new Set(p.rels.filter(r => r.relationId === rel[what].back).map(r => g.byId.get(r.targetId)).filter(e => e && g.kind(e) === 'amounts'))];
    const raw = e => String(g.attr(e, WHAT[what].value) ?? '').trim(), full = items.filter(raw), values = full.map(e => { const v = read(what, raw(e), g.attr(e, 'Units')); return { item: e, raw: `${raw(e)} ${g.attr(e, 'Units') ?? ''}`.trim(), ...v, per: v.per || g.attr(e, 'Rate') === 'Per Hour' }; });
    const wrong = what === 'weight' && full.length > 1 ? 'twice' : values.find(v => v.wrong)?.wrong ?? null;
    const out = { state: !full.length ? 'none' : wrong ? 'bad' : 'ok', items, values, wrong };
    known[what].set(p, out); return out;
  }
  const has = (p, what) => own(p, what).state !== 'none';

  /* The parts whose own value counts for this one. The parts inside win over the number on the assembly, so nothing is counted twice.
     An assembly bought as a whole, with nothing written on the parts inside, counts as itself. A part in two places is there once. */
  const sets = { weight: new Map(), cost: new Map() }, loops = new Set();
  function counted(p, what, busy = new Set()) {
    if (sets[what].has(p)) return { set: sets[what].get(p) };
    busy.add(p); let looped = false; const set = new Set();
    for (const c of kids(p)) { if (busy.has(c)) { looped = true; loops.add(c); continue; } const r = counted(c, what, busy); r.set.forEach(x => set.add(x)); looped ||= !!r.looped; }
    busy.delete(p);
    const out = !set.size || has(p, what) && ![...set].some(x => has(x, what)) ? new Set([p]) : set;
    if (!looped) sets[what].set(p, out);
    return { set: out, looped };
  }
  function add(set, what) {
    const out = { sums: new Map(), given: [], missing: [], bad: [] }, used = new Set();
    for (const p of [...set].sort(window.Graph.byNumber)) {
      const o = own(p, what); (o.state === 'none' ? out.missing : o.state === 'bad' ? out.bad : out.given).push(p);
      if (o.wrong !== 'twice') for (const v of o.values) if (!v.wrong && !(what === 'cost' && used.has(v.item))) { used.add(v.item); const k = what === 'weight' ? 'g' : v.unit + (v.per ? ' per hour' : ''); out.sums.set(k, (out.sums.get(k) ?? 0) + v.n * (what === 'weight' ? GRAMS[v.unit] : 1)); }
    }
    return out;
  }
  const totals = new Map(), total = (p, what) => { const k = `${what} ${p.id}`; if (!totals.has(k)) totals.set(k, add(counted(p, what).set, what)); return totals.get(k); };
  /* Everything, each part once. Parts that are only inside each other have no top, so what the tops do not reach is added after them. */
  function order() {
    const seen = new Set(), rows = [], put = (p, depth) => { if (seen.has(p) || !inside.has(p)) return; seen.add(p); rows.push({ p, depth }); kids(p).forEach(c => put(c, depth + 1)); };
    if (root) put(root, 0); loose.forEach(p => put(p, 0)); parts.forEach(p => put(p, 0)); return rows;
  }
  const rows = order(), tops = rows.filter(r => !r.depth).map(r => r.p);
  const whole = what => { const k = what; if (!totals.has(k)) totals.set(k, add(new Set(tops.flatMap(p => [...counted(p, what).set])), what)); return totals.get(k); };
  Object.keys(WHAT).forEach(whole); parts.forEach(p => counted(p, 'weight'));   // finds every part that is inside itself

  /* The limits: a Measure named after weight or cost. One that is linked to a part is about that part, one with a general name is about the whole product, and any other is left alone. */
  const plain = t => t.toLowerCase().replace(FILL, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), names = new Set(['', ...(root ? [plain(root.name)] : [])]);
  const limits = g.lists.measures.filter(e => S.property('Threshold Value', e.classId) != null).map(e => {
    const what = about(e.name); if (!what || !rel[what]) return null;
    const part = e.rels.map(r => g.byId.get(r.targetId)).find(x => x && inside.has(x)) ?? null, unit = g.attr(e, 'Units') ?? '', raw = String(g.attr(e, 'Threshold Value') ?? '').trim();
    return { item: e, what, part, whole: !part && names.has(plain(e.name.replace(/\s*\(.*\)$/, ''))), unit, raw, value: raw ? read(what, raw, unit) : null };
  }).filter(Boolean);
  const limitsOf = (what, part = null) => limits.filter(l => l.what === what && (part ? l.part === part || part === root && l.whole : l.whole || root && l.part === root));

  return { can: Object.keys(WHAT).filter(w => rel[w]), rel, root, parts, rows, outside: g.lists.parts.filter(p => g.isOutside(p)), own, total, whole, kids, limits, limitsOf,
    ignored: (p, what) => has(p, what) && !counted(p, what).set.has(p), loops, twice: p => above(p).length > 1 ? above(p) : [] };
}

/* A total against a limit: { tone, words, left } or null when there is nothing to compare. Per hour is never mixed with a price. */
function against(what, t, limit) {
  const v = limit.value; if (!v) return { tone: 'quiet', words: 'No limit set yet.' };
  if (v.wrong) return { tone: 'warn', words: `The limit "${limit.raw}${limit.unit && !limit.raw.includes(limit.unit) ? ' ' + limit.unit : ''}" can't be compared. Write ${what === 'weight' ? 'a number, and g or kg as the unit' : 'a number, and the currency as the unit'}.` };
  const key = what === 'weight' ? 'g' : v.unit + (v.per ? ' per hour' : ''), unit = what === 'weight' ? v.unit : undefined, max = v.n * (what === 'weight' ? GRAMS[v.unit] : 1);
  const said = amount(what, key, max, unit), have = t.sums.get(key);
  if (have == null) return t.sums.size ? { tone: 'warn', words: `The limit is ${said}. No ${WHAT[what].word} is in that currency.` } : { tone: 'quiet', words: `The limit is ${said}.` };
  const left = Math.round((max - have) * 1e6) / 1e6, open = t.missing.length || t.bad.length || [...t.sums.keys()].some(k => k !== key && !k.endsWith(' per hour')), by = amount(what, key, Math.abs(left), unit);
  if (left < 0) return { tone: 'bad', words: `${by} over the limit of ${said}.`, left };
  return { tone: open ? 'quiet' : 'good', words: left ? `${by} left under the limit of ${said}${open ? ', so far' : ''}.` : `Exactly at the limit of ${said}${open ? ', so far' : ''}.`, left };
}
/* A total as the number a Measure can hold, in its unit: { n, unit } or null. */
function fit(what, t, limit) {
  const u = limit.unit ? unitOf(what, limit.unit) : null; if (limit.unit && !u) return null;
  if (what === 'weight') { const g = t.sums.get('g'); if (g == null) return null; const unit = u ?? limit.value?.unit ?? (g >= 1000 ? 'kg' : 'g'); return { n: Number((g / GRAMS[unit]).toFixed(3)), unit }; }
  const unit = u ?? limit.value?.unit ?? [...t.sums.keys()].find(k => !k.endsWith(' per hour')), n = t.sums.get(unit);
  return n == null ? null : { n: Number(n.toFixed(2)), unit };
}

window.Totals = { WHAT, GRAMS, number, read, exact, amount, say, about, isWeight, of, against, fit };
})();
