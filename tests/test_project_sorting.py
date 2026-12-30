"""How items are sorted into kinds, looking at one part of a project, and moving or labelling an item."""
from __future__ import annotations

import samples
from playwright.async_api import expect
from page_list import go
from project_pages import pages, save  # noqa: F401


def linked(store, a, rel):
    return [r["targetId"] for r in store.E[a]["rels"] if r["relationId"] == store.rel[rel]]


def imported(store) -> dict:
    """The machine-alert system, a second team's needs document, and a Word file somebody imported."""
    i, a = samples.chain(store), store.add
    i["un2"], i["sr2"] = a("Artifact", "UN.2", "Needs of the night shift", labels=["Requirements Document"]), a("Artifact", "SR.2", "Night shift requirements", labels=["Requirements Document"])
    i["night"] = a("Statement", "UN.2.1", "Quiet alerts", "Night staff need alerts that do not wake the ward.", links=[("sourced by", i["un2"])])
    i["dim"] = a("Requirement", "SR.2.1", "Dim the screen", "The system shall dim the screen after 22:00.", links=[("sourced by", i["sr2"]), ("traced from", i["night"])])
    i["loose"] = a("Asset", "C.9", "Spare battery", "Not linked to anything.")
    i["word"] = a("Artifact", "", "Report from the first visit", labels=["Requirements Document"])
    i["said"] = a("Requirement", "1.1", "", "We walked along line 2 and spoke to the operators.", links=[("sourced by", i["word"])])
    i["must"] = a("Requirement", "1.2", "Log each visit", "The system shall log each visit.", links=[("sourced by", i["word"])])
    i["who"] = a("Artifact", "SD.1", "Extracts from the list of stakeholders", labels=["Requirements Document"])
    i["boss"] = a("Statement", "SD.1.1", "Shift supervisor", "Looks after two lines.", links=[("sourced by", i["who"])])
    i["story"] = a("Action", "9", "A stop at night", "The sensor notices and the supervisor confirms.", ["Use Case"])
    i["step"] = a("Action", "9.1", "Confirm the alert", "", links=[("decomposes", i["story"])])
    return i


async def test_items_are_sorted_by_what_they_are(pages):  # noqa: F811
    page, f, js = await pages(imported, "overview")
    kinds = await js.evaluate("ids => connector.model().then(m => { const g = Graph.build(m.items, m.schema); return Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, g.kind(g.byId.get(id))])); })", page.ids)
    want = {"said": "notes", "boss": "notes", "must": "system", "story": "scenarios", "step": "scenarios", "f1": "functions", "night": "needs", "dim": "requirements", "v1": "checks"}
    assert {k: kinds[k] for k in want} == want
    # an item without a name goes by its text
    await go(f, "notes")
    await expect(f.locator(f"[data-id='{page.ids['said']}']")).to_contain_text("We walked along line 2")


async def test_steps_follow_the_diagram_in_innoslate(pages):  # noqa: F811
    def fill(store):
        i, a = imported(store), store.add
        i["ask"], i["yes"] = a("Action", "", "Ask the supervisor", links=[("decomposes", i["story"])]), a("Action", "", "Call for help", links=[("decomposes", i["story"])])
        node = lambda k, then=None, **branch: {"entityGlobalId": store.E[i[k]]["globalId"], "successor": then, "branches": branch or None}  # noqa: E731
        store.E[i["story"]]["controlStep"] = {"entityGlobalId": None, "successor": node("ask", node("step"), yes=node("yes"), no=None), "branches": None}
        for k in ("ask", "yes", "step"):
            store.E[i[k]]["controlStep"] = {"entityGlobalId": None, "successor": None}
        return i
    page, f, js = await pages(fill, "scenarios")
    names = await js.evaluate("id => connector.model().then(m => { const g = Graph.build(m.items, m.schema); return g.children(g.byId.get(id)).map(e => e.name); })", page.ids["story"])
    assert names == ["Ask the supervisor", "Call for help", "Confirm the alert"]


async def test_look_at_one_part_of_the_project(pages):  # noqa: F811
    page, f, js = await pages(imported, "needs")
    rows, count = f.locator("#view :is(.it:not(.brief), .tr)[data-id]"), lambda n: f.locator(f"[data-page={n}] .n")  # noqa: E731
    await expect(rows).to_have_count(5)
    await f.get_by_label("Show").select_option(label="UN.2 Needs of the night shift")
    await expect(rows).to_have_count(1)
    await expect(count("requirements")).to_have_text("1")
    await expect(count("parts")).to_have_text("0")

    # it is remembered, and what is new in the draft always shows
    page, f, js = await (lambda: _again(page, pages, "parts"))()
    await expect(f.get_by_label("Show")).to_have_value(str(page.ids["un2"]))
    await f.locator("#add").click()
    await f.locator("dialog.sheet[open]").get_by_label("Name").first.fill("Dimmer")
    await f.locator("dialog.sheet[open]").get_by_role("button", name="Add part", exact=True).click()
    await expect(f.locator("#view [data-id]")).to_have_count(1)

    await f.get_by_label("Show").select_option(label="Items linked to none of these")
    await expect(f.locator(f"#view [data-id='{page.ids['loose']}']")).to_be_visible()
    assert await f.locator(f"#view [data-id='{page.ids['p1']}']").count() == 0
    await f.get_by_label("Show").select_option(label="Whole project")
    await expect(f.locator(f"#view [data-id='{page.ids['p1']}']")).to_be_visible()


async def _again(page, start, to):
    await page.reload()
    return await start.again(to)


async def test_move_an_item_and_tick_a_label(pages):  # noqa: F811
    page, f, js = await pages(imported, "requirements")
    sheet, item = f.locator("dialog.sheet[open]"), page.ids["r3"]
    await f.locator(f"[data-id='{item}']").get_by_role("button", name="Edit").first.click()
    await sheet.locator("summary", has_text="More").click()
    await sheet.get_by_label("Document").select_option(label="SR.2 Night shift requirements")
    await sheet.get_by_role("checkbox", name="Constraint").check()
    await sheet.get_by_role("button", name="Save to draft").click()
    await save(f)
    assert linked(page.store, item, "sourced by") == [page.ids["sr2"]]
    names = {x["id"]: x["name"] for x in page.store.schema["labels"]}
    assert {names[x] for x in page.store.E[item]["labelIds"]} == {"Functional Requirement", "Constraint"}


async def test_a_sentence_nobody_filled_in_is_one_problem(pages):  # noqa: F811
    def seed(store):
        ids = samples.chain(store)
        for n, text in (("SYS.1.7", "The electrical power shall Type ."), ("SYS.1.8", "The electrical power shall have a size of no more than 0."), ("SYS.1.9", "The horn shall make no more than 0.5 dB of noise.")):
            ids[n] = store.add("Requirement", n, n + " size", text, links=[("decomposes", ids["sys"])])
        return ids
    page, f, _ = await pages(seed, "system")
    await f.get_by_role("button", name="Never filled in (2)").click()
    await expect(f.locator("#view")).to_contain_text("the real value is still missing")
    await f.get_by_role("navigation", name="Project pages").get_by_role("button", name="Check the project").click()
    await expect(f.locator("#ck-blank")).to_contain_text("2 requirements were never filled in")
    for other in ("origin", "check", "doer"):
        await expect(f.locator(f"#ck-{other}")).not_to_contain_text("SYS.1.7")
        await expect(f.locator(f"#ck-{other}")).to_contain_text("SYS.1.9")
