"""New items get the numbers, labels and links of the standard v1.1. Older projects are read, and continued, the way they are."""
from __future__ import annotations

import samples
import samples_standard as standard
from playwright.async_api import expect
from page_list import GO
from project_pages import pages, save  # noqa: F401
from test_project_pages import by_number, linked

APP = """() => { const was = Views.guide; Views.guide = (h, a, p) => { window.app = a; return was(h, a, p); }; document.querySelector('[data-page=guide]').click(); }"""
MAKE = """([kind, from, words, choose]) => {
  app.create(kind, from.map(id => app.ctx.g.byId.get(id)));
  const d = document.querySelector('dialog.sheet[open]'), named = !!Chain.KINDS[kind].nameExample, at = l => [...d.querySelectorAll('label')].find(x => x.textContent === l)?.control;
  const box = named ? at('Name') : d.querySelector('.main-text'); box.value = words; box.dispatchEvent(new Event('input', { bubbles: true }));
  for (const [l, text] of Object.entries(choose ?? {})) { const s = at(l); s.value = [...s.options].find(o => o.textContent.startsWith(text)).value; s.dispatchEvent(new Event('change', { bubbles: true })); }
  const n = at('Number').value; d.querySelector('.sheet-foot .main').click(); return n; }"""


async def ready(pages, fill):  # noqa: F811
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)

    async def make(kind, *sources, words="Something new", **choose):
        return await js.evaluate(MAKE, [kind, [page.ids[s] if isinstance(s, str) else s for s in sources], words, choose])
    return page, f, js, make


def labels(store, e):
    return {x["name"] for x in store.schema["labels"] if x["id"] in e["labelIds"]}


async def test_a_project_on_the_standard(pages):  # noqa: F811
    page, f, js, make = await ready(pages, standard.clean)
    i = page.ids
    kinds = await js.evaluate("() => Object.fromEntries(app.ctx.items.map(e => [e.id, app.ctx.g.kind(e)]))")
    kind = {k: kinds[str(v)] for k, v in i.items()}
    assert {k for k, v in kind.items() if v == "scenarios"} == {"sc1", "sc2"} and all(kind[k] == "functions" for k in ("top", "st1", "la1"))
    assert kind["g1"] == kind["g2"] == "headings" and (kind["t1"], kind["t2"]) == ("tests", "validation")
    assert (kind["src"], kind["std"], kind["report"], kind["study"]) == ("files", "files", "files", "studies"), "a document something is sourced by is not where it lives"
    assert kind["b1"] == "system" and await js.evaluate("ids => ids.map(id => app.ctx.g.levelOf(app.ctx.g.byId.get(id)))", [i["r1"], i["s1"], i["b1"], i["b2"]]) == [1, 2, 3, 3]
    assert await js.evaluate("id => app.ctx.g.docOf(app.ctx.g.byId.get(id)).number", i["s1"]) == "SYS.1"
    assert await js.evaluate("() => app.ctx.g.leaves(app.ctx.g.lists.needs).every(n => !app.ctx.g.story(n).missing && app.ctx.g.reaches(n, ['validation']))"), "validation is the stakeholder level of the chain"

    quiet = await js.evaluate("() => [Naming.places(app.ctx.g), Kit.review.find(app).filter(f => f.list.length && f.id !== 'copy').map(f => f.name(f.list.length))]")
    assert quiet == [[], []], "work that follows the standard is not circled on Check the project"

    got = {}
    for name, args in {
        "scenario": ("scenarios",), "stakeholder check": ("checks", "r1"), "system check": ("checks", "s1"), "subsystem check": ("checks", "b1"),
        "part": ("parts",), "risk": ("risks", "s1"), "issue": ("issues", "vs1"), "decision": ("decisions", "issue"), "test": ("tests", "vs1"), "validation": ("validation", "n1"), "loose step": ("functions",),
    }.items():
        got[name] = await make(*args, words=f"New {name}")
    got["person"] = await make("parts", words="New person", Type="Personnel")
    assert got == {"scenario": "ACT.1.3", "stakeholder check": "VR.1.3", "system check": "VR.2.4", "subsystem check": "VR.3.5", "part": "AST.1.3", "risk": "RSK.2", "issue": "ISS.2",
                   "decision": "DEC.2", "test": "TS.1.1.2", "validation": "TS.1.2.2", "loose step": "", "person": "EXT.2"}

    # what is inside something else is numbered under it, and a requirement for a subsystem is traced from the one above it
    for key, words in (("sc2", "New step"), ("s1", "The record keeping shall keep a year of crossings.")):
        await js.evaluate("([id, words]) => { Kit.addInside(app, app.ctx.g.byId.get(id)); const d = document.querySelector('dialog.sheet[open]'), box = Chain.KINDS[app.ctx.g.kind(app.ctx.g.byId.get(id))].nameExample ? [...d.querySelectorAll('label')].find(l => l.textContent === 'Name').control : d.querySelector('.main-text'); box.value = words; box.dispatchEvent(new Event('input', { bubbles: true })); d.querySelector('.sheet-foot .main').click(); }", [i[key], words])
    await save(f)
    s, n = page.store, by_number(page.store)
    assert labels(s, n["ACT.1.3"]) == {"Scenario"} and linked(s, n["ACT.1.3"]["id"], "decomposes", i["top"])
    assert labels(s, n["ACT.1.2.2"]) == set() and linked(s, n["ACT.1.2.2"]["id"], "decomposes", i["sc2"])
    assert linked(s, n["AST.1.3"]["id"], "decomposes", i["ast"]) and not n["EXT.2"]["rels"]
    assert "Verification Requirement" in labels(s, n["VR.2.4"]) and linked(s, n["VR.2.4"]["id"], "sourced by", i["plan2"])
    assert linked(s, n["TS.1.1.2"]["id"], "decomposes", i["g1"]) and linked(s, n["TS.1.1.2"]["id"], "verifies", i["vs1"]) and len(n["TS.1.1.2"]["rels"]) == 2
    assert linked(s, n["TS.1.2.2"]["id"], "decomposes", i["g2"]) and linked(s, n["TS.1.2.2"]["id"], "verifies", i["vr1"]) and not linked(s, n["TS.1.2.2"]["id"], "traced from", i["n1"])
    assert linked(s, n["DEC.2"]["id"], "result of", i["issue"]) and linked(s, n["ISS.2"]["id"], "caused by", i["vs1"])
    assert linked(s, n["SUBSYS.1.5"]["id"], "traced from", i["s1"]) and linked(s, n["SUBSYS.1.5"]["id"], "sourced by", i["sub"]) and not linked(s, n["SUBSYS.1.5"]["id"], "decomposes", i["s1"])


async def test_steps_are_written_beside_their_scenario(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "functions")
    i, s = page.ids, page.store
    await expect(f.locator("#lk-from")).to_have_value("scenarios")   # most of them come from there
    await expect(f.locator("#view")).not_to_contain_text("Not linked")
    await f.locator(f"[data-add='{i['sc2']}']").click()
    box = f.locator(".it.write")
    await expect(box.locator(".num")).to_have_text("ACT.1.2.2")
    await box.get_by_label("What does this function do?").fill("Ring the bell: Loud enough for the yard.\nPrint the list: One page.")
    await box.get_by_role("button", name="Add 2 functions").click()
    await save(f)
    n = by_number(s)
    assert (n["ACT.1.2.2"]["name"], n["ACT.1.2.3"]["name"]) == ("Ring the bell", "Print the list") and linked(s, n["ACT.1.2.3"]["id"], "decomposes", i["sc2"])


async def test_an_empty_project_starts_on_the_standard(pages):  # noqa: F811
    page, f, js, make = await ready(pages, standard.empty)
    assert [await make(k, words=f"First {k}") for k in ("scenarios", "parts", "validation", "tests", "tests", "decisions", "connections", "flows", "measures")] == ["ACT.1.1", "AST.1.1", "TS.1.1.1", "TS.1.2.1", "TS.1.2.2", "DEC.1", "", "", ""]
    assert [await make("parts", words="The system itself", Type="System"), await make("parts", words="One more")] == ["AST.1", "AST.1.2"]
    await js.evaluate("() => Kit.addRows(app, { kind: 'checks', doc: 'doc:VR.3', rows: [{ name: '', words: 'Weigh it. Pass under 3 kg.' }] })")
    await js.evaluate("() => app.refresh()")
    await save(f)
    s, n = page.store, by_number(page.store)
    assert (n["TS.1"]["name"], n["TS.1.1"]["name"], n["TS.1.2"]["name"]) == ("Test Plan", "System Validation", "Development, Integration, Verification")
    assert linked(s, n["TS.1.1"]["id"], "references", n["TS.1"]["id"]) and linked(s, n["TS.1.1.1"]["id"], "decomposes", n["TS.1.1"]["id"])
    assert linked(s, n["AST.1.2"]["id"], "decomposes", n["AST.1"]["id"])
    assert n["VR.3"]["name"] == "Subsystem Verification Requirements" and linked(s, n["VR.3.1"]["id"], "sourced by", n["VR.3"]["id"])


async def test_an_older_project_goes_on_the_way_it_began(pages):  # noqa: F811
    page, f, js, make = await ready(pages, samples.chain)
    i = page.ids
    assert [await make(*x) for x in (("functions", "s1"), ("parts",), ("tests", "v1"), ("validation", "n1"), ("risks",), ("checks", "s1"), ("scenarios",))] == ["F.4", "C.3", "TC.3", "VAL.2", "R.2", "VR.1.3", "ACT.1.1"]
    assert await js.evaluate("() => [app.ctx.g.reaches(app.ctx.g.lists.needs[0], ['validation']), Chain.fromOf(app.ctx.g, 'validation')]") == [True, ["checks", "needs"]]
    await save(f)
    s, n = page.store, by_number(page.store)
    assert linked(s, n["VR.1.3"]["id"], "sourced by", i["vr"]), "one plan for all levels stays one plan"
    assert linked(s, n["TC.3"]["id"], "references", i["suite"]) and linked(s, n["VAL.2"]["id"], "references", i["users"])
    assert labels(s, n["ACT.1.1"]) == {"Use Case"}, "this project has no label Scenario"


async def test_an_older_project_without_suites_is_read_the_same(pages):  # noqa: F811
    def flat(store):
        i, a = samples.chain(store), store.add
        for k in ("t1", "t2", "u1", "suite", "users"):
            store.E.pop(i[k])
        for e in store.E.values():
            e["rels"] = [r for r in e["rels"] if r["targetId"] in store.E]
        store.E[i["vr"]]["name"] = "Stakeholder Verification Requirements"
        for n in (1, 2, 3):
            i[f"q{n}"] = a("Test Case", f"TS.{n}", f"Run {n}", "Do it.", links=[("verifies", i["v1"])])
        for n in range(1, 5):   # more steps than functions
            a("Action", f"F.1.{n}", f"Step {n}", links=[("decomposes", i["f1"])])
        i["cited"] = a("Requirement", "SYS.1.9", "Cited", "The system shall cite.", links=[("sourced by", a("Artifact", "ART.6", "Trade Study for the horn")), ("sourced by", i["sys"])])
        return i
    page, f, js, make = await ready(pages, flat)
    i = page.ids
    assert await js.evaluate("ids => ids.map(id => app.ctx.g.kind(app.ctx.g.byId.get(id)))", [i["q1"], i["q3"]]) == ["tests", "tests"], "a test of a stakeholder check is only validation in a test plan"
    assert await js.evaluate("id => app.ctx.g.docOf(app.ctx.g.byId.get(id)).number", i["cited"]) == "SYS.1"
    assert [await make("functions"), await make("tests", "v1")] == ["F.4", "TS.5"]
    await save(f)
    n = by_number(page.store)
    assert n["TS.4"]["name"] == "Verification Tests" and linked(page.store, n["TS.5"]["id"], "references", n["TS.4"]["id"])


async def test_a_number_is_given_once(pages):  # noqa: F811
    page, f, js, make = await ready(pages, standard.clean)
    s, gone = page.store, page.ids["risk"]
    await js.evaluate("() => app.refresh()")
    for e in s.E.values():   # a teammate deletes the last risk in Innoslate
        e["rels"] = [r for r in e["rels"] if r["targetId"] != gone]
    del s.E[gone]
    await page.reload()
    page, f, js = await pages.again("guide")
    await js.evaluate(APP)
    await js.evaluate("() => app.load(true)")
    await expect(f.locator("#ov-status")).to_have_text("Project reloaded.")
    assert await js.evaluate("() => app.ctx.g.lists.risks.length") == 0
    assert await js.evaluate(MAKE, ["risks", [], "Another risk", {}]) == "RSK.2"


async def test_open_until_a_decision_settles_it(pages):  # noqa: F811
    page, f, js, make = await ready(pages, standard.clean)
    await js.evaluate(GO, "risks")
    await expect(f.locator("[aria-labelledby=iss-h]")).to_contain_text("1 of 1 question open")
    await f.get_by_role("button", name="Edit ISS.1").click()
    sheet = f.locator("dialog.sheet[open]")
    for name in ("Status", "Priority"):
        assert await sheet.get_by_label(name, exact=True).count() == 0, f"{name} is kept in Jira"
    await sheet.get_by_role("button", name="Close").click()
    await make("decisions", "issue", words="The door is 3 m wide")
    await make("decisions", "risk", words="We accept the risk")
    await expect(f.locator("[aria-labelledby=iss-h]")).to_contain_text("0 of 1 question open")
    await expect(f.locator("[aria-labelledby=iss-h]")).to_contain_text("Settled by DEC.2")
    await expect(f.locator("[aria-labelledby=rk-h]")).to_contain_text("Settled by DEC.3")
