"""The standard's own searches, word for word, beside the rules of the extension."""
import samples_standard as standard
from project_pages import pages  # noqa: F401
from test_standard import APP

LIT = r"""() => { const { g, S } = app.ctx, I = app.ctx.items, id = n => Kit.relId(S, n);
const rel = (e, n) => e.rels.some(r => r.relationId === id(n)), lab = (e, l) => g.labels(e).includes(l), cls = (e, c) => S.className(e.classId) === c;
const to = (e, n, f) => e.rels.some(r => r.relationId === id(n) && g.byId.get(r.targetId) && f(g.byId.get(r.targetId)));
const num = (e, p) => e.number.startsWith(p), R = e => cls(e, 'Requirement'), V = e => lab(e, 'Verification Requirement'), tbd = e => /\btbd\b/i.test(e.name + ' ' + e.html), leaf = e => !rel(e, 'decomposed by');
const subs = e => cls(e, 'Asset') && /^AST\.1\.\d+$/.test(e.number) && !lab(e, 'Selected Component'), block = e => /\?\s*$/.test(e.name), lane = e => cls(e, 'Action') && /^ACT\.1\.\d+\.\d+\.\d+/.test(e.number) && !block(e);
const L = {
A1: e => R(e) && !V(e) && !rel(e, 'traced from'), A2: e => V(e) && !rel(e, 'verifies'), A3: e => cls(e, 'Test Case') && leaf(e) && !rel(e, 'verifies'),
A4: e => cls(e, 'Statement') && num(e, 'UN.1.') && !rel(e, 'traced from'), A5: e => R(e) && num(e, 'SUBSYS.1.') && !rel(e, 'satisfied by'),
A6: e => cls(e, 'Risk') && !rel(e, 'caused by'), A7: e => cls(e, 'Issue') && !rel(e, 'caused by'), A8: e => cls(e, 'Decision') && !rel(e, 'result of'),
A9: e => R(e) && tbd(e) && !rel(e, 'causes'), A10: e => lab(e, 'Selected Component') && !rel(e, 'satisfies'), A13: e => !e.rels.length, A14: e => lab(e, 'Selected Component') && !rel(e, 'decomposes'),
A15: e => lab(e, 'Functional Requirement') && num(e, 'SR.1.') && !rel(e, 'satisfied by'), A16: e => R(e) && !/^(SR\.1|SYS\.1|SUBSYS\.1|VR\.)/.test(e.number),
A17: e => cls(e, 'Issue') && !rel(e, 'results in') && !/atlassian\.net/.test(e.html), A18: e => cls(e, 'Risk') && !rel(e, 'results in') && !/atlassian\.net/.test(e.html),
B1: e => cls(e, 'Statement') && num(e, 'UN.1.') && !rel(e, 'traced to'), B3: e => lab(e, 'Scenario') && !rel(e, 'satisfies'), B4: e => R(e) && /^(SR|SYS|SUBSYS)\.1\./.test(e.number) && !rel(e, 'verified by'),
B5: e => R(e) && num(e, 'SR.1.') && !rel(e, 'traced to'), B6: e => cls(e, 'Conduit') && !rel(e, 'satisfies'), B7: e => lab(e, 'Trade Study') && !rel(e, 'results in'), B8: e => R(e) && num(e, 'SYS.1.') && !rel(e, 'satisfied by'),
B9: e => R(e) && num(e, 'SYS.1.') && !rel(e, 'traced to'), B10: e => (lab(e, 'Performance Requirement') || lab(e, 'Interface Requirement')) && !rel(e, 'sourced by') , B11: e => V(e) && !rel(e, 'verified by'), B12: e => R(e) && tbd(e),
C9: e => cls(e, 'Action') && !lab(e, 'Scenario') && !rel(e, 'performed by') && e.number !== 'ACT.1',
M7: e => subs(e) && !to(e, 'satisfies', t => num(t, 'SYS.1.')), M9: e => subs(e) && !to(e, 'satisfies', t => num(t, 'SUBSYS.1.')), M12: e => lab(e, 'Performance Requirement') && num(e, 'SUBSYS.1.') && !to(e, 'satisfied by', t => lab(t, 'Selected Component')), M15: e => lane(e) && !to(e, 'satisfies', t => num(t, 'SUBSYS.1.')) };
const ours = {}; for (const x of Gaps.find(app)) (ours[x.rule.id] ??= new Set()).add(x.e.id);
const out = []; for (const [k, f] of Object.entries(L)) { const a = new Set(I.filter(f).map(e => e.id)), b = ours[k] ?? new Set(), t = i => { const e = g.byId.get(i); return e.number + ' ' + e.name; };
 out.push([k, [...a].filter(i => !b.has(i)).map(t), [...b].filter(i => !a.has(i)).map(t)]); } return out; }"""


def awkward(store):
    i, a = standard.clean(store), store.add
    F, P = "Functional Requirement", "Performance Requirement"
    T = "The system shall work."
    # nested under a requirement, with no link of its own
    a("Requirement", "SUBSYS.1.1.1", "Nested sub", T, [F], links=[("decomposes", i["b1"])])
    a("Requirement", "SYS.1.2.1", "Nested sys", T, [F], links=[("decomposes", i["s2"])])
    a("Requirement", "SR.1.1.1", "Nested sr", T, [F], links=[("decomposes", i["r1"])])
    a("Statement", "UN.1.1.1", "Loader: nested need", "The loader can rest.", links=[("decomposes", i["n1"])])
    a("Requirement", "VR.1.1.1", "Nested check", "Look. Pass if ok.", ["Verification Requirement"], links=[("decomposes", i["vr1"])])
    a("Action", "ACT.1.1.2.1.1", "Nested lane action", links=[("decomposes", i["la1"])])
    # joined under a name the standard does not use
    a("Requirement", "SR.1.50", "Wrong name up", T, [F], links=[("sourced by", i["sr"]), ("related to", i["n1"])])
    a("Statement", "UN.1.51", "Clerk: wrong name", "The clerk can read.", links=[("sourced by", i["un"]), ("related to", i["x1"])])
    a("Risk", "RSK.52", "Wrong name risk", f"{standard.TICKET}5", links=[("related to", i["part"])])
    a("Issue", "ISS.53", "Wrong name issue?", f"{standard.TICKET}6", links=[("related to", i["part"])])
    a("Decision", "DEC.54", "Wrong name decision", links=[("related to", i["part"])])
    a("Requirement", "VR.1.55", "Wrong name check", "Look. Pass if ok.", ["Verification Requirement"], links=[("sourced by", i["plan1"]), ("related to", i["r1"])])
    a("Test Case", "TS.1.1.56", "Wrong name test", links=[("decomposes", i["g1"]), ("related to", i["vs1"])])
    # closed by its status, no decision, no ticket
    a("Issue", "ISS.57", "Closed by status?", attrs={"Status": "Closed"}, links=[("caused by", i["part"])])
    a("Risk", "RSK.58", "Closed by status", attrs={"Status": "Closed"}, links=[("caused by", i["part"])])
    # a step opened into lanes that nobody performs; no number in a technical requirement
    s = a("Action", "ACT.1.2.59", "Step nobody does", links=[("decomposes", i["sc2"])])
    a("Action", "ACT.1.2.59.1", "Lane under it", links=[("decomposes", s), ("performed by", i["read"])])
    a("Requirement", "SUBSYS.1.60", "No number", "The reader shall be light.", [P], links=[("sourced by", i["sub"]), ("traced from", i["s1"]), ("satisfied by", i["read"]), ("satisfied by", i["part"])])
    return i


# What we leave out or add on purpose. A13: an empty document of the template is no fault, and a risk about nothing is told by its own row.
# B10: a requirement is always sourced by its own document in Innoslate, so the search as written cannot see a missing study. Ours looks for a study or a file.
# M15: an action nobody performs is on C9. The faulty samples say their checks by number only, so their label does not put them on A1 or B11.
ON_PURPOSE = {"faulty": {"A1", "A2", "A13", "B10", "B11"}, "awkward": {"A13", "B10", "M15"}}


async def differs(pages, fill):
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    return {k: (miss, extra) for k, miss, extra in await js.evaluate(LIT) if miss or extra}


async def test_one_fault_for_each_row(pages):  # noqa: F811
    assert set(await differs(pages, standard.faulty)) == ON_PURPOSE["faulty"]


async def test_links_with_the_wrong_name_and_work_inside_other_work(pages):  # noqa: F811
    assert set(await differs(pages, awkward)) == ON_PURPOSE["awkward"]
