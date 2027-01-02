"""What people ran into when they used the dashboard for a whole project."""
from __future__ import annotations

import samples
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_standard import APP

EDIT = "id => void app.edit(app.ctx.g.byId.get(id))"


async def ready(f, js, page: str) -> None:
    """The page's own hands, for what has no button of its own on it."""
    await js.evaluate(APP)
    await go(f, page)


def rels(page, key: str) -> set:
    return {(r["relationId"], r["targetId"]) for r in page.store.E[page.ids[key]]["rels"]}


async def test_a_link_that_was_typed_and_not_picked_is_kept_or_told(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "risks")
    await ready(f, js, "risks")
    i, caused = page.ids, page.store.rel["caused by"]
    await js.evaluate(EDIT, i["risk"])
    sheet = f.locator("dialog.sheet[open]")
    find, go_on = sheet.get_by_role("combobox", name="Find an item to link to"), sheet.get_by_role("button", name="Save to draft", exact=True)
    await find.fill("DEC.1")   # no link type yet
    await go_on.click()
    await expect(sheet.get_by_role("alert")).to_contain_text("Select a link type first")
    await sheet.get_by_label("Link type").select_option(label="caused by")
    await find.fill("no such thing")
    await go_on.click()
    await expect(sheet.get_by_role("alert")).to_contain_text("is not linked yet")
    await find.fill("DEC.1")   # it is there, but not for this link
    await go_on.click()
    await expect(sheet.get_by_role("alert")).to_contain_text('Innoslate has no "caused by" link from a risk to a decision like DEC.1')
    await find.fill("art.2")   # the whole number, and then straight to the button
    await go_on.click()
    await expect(f.locator("dialog")).to_have_count(0)
    await save(f)
    assert (caused, i["study"]) in rels(page, "risk")


async def test_a_scenario_written_in_one_sentence_fills_its_form_and_stays_as_it_is(pages):  # noqa: F811
    def fill(store):
        i = standard.clean(store)
        store.E[i["sc1"]]["description"] = "<p>Abnormal but expected, H. Who: monitor, nurse. Starts: no reply after 30 minutes. Ends: the nurse replies. Source: EX.1.</p>"
        return i
    page, f, js = await pages(fill, "scenarios")
    await ready(f, js, "scenarios")
    i, before = page.ids, page.store.E[page.ids["sc1"]]["description"]
    await js.evaluate(EDIT, i["sc1"])
    sheet = f.locator("dialog.sheet[open]")
    for label, value in [("What kind of scenario is it?", "Abnormal but expected"), ("Priority", "H"), ("Who is involved?", "monitor, nurse"), ("What starts it?", "no reply after 30 minutes"), ("How does it end?", "the nurse replies")]:
        await expect(sheet.get_by_label(label, exact=True)).to_have_value(value)
    await sheet.get_by_label("Name", exact=True).fill("Escalate an alarm")
    await sheet.get_by_role("button", name="Save to draft", exact=True).click()
    await save(f)
    now = page.store.E[i["sc1"]]
    assert now["name"] == "Escalate an alarm" and now["description"] == before   # only the name was touched


async def test_a_step_of_an_older_scenario_is_a_function(pages):  # noqa: F811
    def fill(store):
        i = samples.chain(store)
        standard.template(store)
        i["sc"] = store.add("Action", "SC.1", "A stop at night", "A machine stops.", ["Scenario"])
        i["step"] = store.add("Action", "SC.1.1", "Send the alert", "Send it.", links=[("decomposes", i["sc"])])
        i["sub"] = store.add("Action", "SC.1.2", "A stop on Sunday", "Nobody is there.", ["Scenario"], links=[("decomposes", i["sc"])])
        return i
    page, f, js = await pages(fill, "scenarios")
    await ready(f, js, "scenarios")
    assert await js.evaluate("ids => ids.map(id => app.ctx.g.kind(app.ctx.g.byId.get(id)))", [page.ids[k] for k in ("sc", "step", "sub")]) == ["scenarios", "functions", "scenarios"]


async def test_add_note_never_starts_on_the_list_of_stakeholders(pages):  # noqa: F811
    def fill(store):
        i = samples.chain(store)
        i["ex"] = store.add("Artifact", "EX.1", "Extracts from an interview", labels=["Requirements Document"])
        i["sd"] = store.add("Artifact", "SD.2", "Stakeholder list", labels=["Requirements Document"])
        i["who"] = store.add("Statement", "SD.2.1", "Supervisor", "Decides what happens.", links=[("sourced by", i["sd"])])
        return i
    _, f, _ = await pages(fill, "notes")
    await f.locator("#view").get_by_role("button", name="Add note", exact=True).first.click()
    sheet = f.locator("dialog.sheet[open]")
    assert await sheet.get_by_label("Document", exact=True).evaluate("s => s.selectedOptions[0].text") == "EX.1 Extracts from an interview"
    await sheet.get_by_label("Document", exact=True).select_option(label="SD.2 Stakeholder list")
    await expect(sheet).to_contain_text("One person or group the project affects")


async def test_looking_at_one_part_hides_no_place_to_save_in_and_says_so(pages):  # noqa: F811
    def fill(store):
        i = standard.clean(store)
        for k in ("vb1", "vb2", "vb3", "vb4"):   # VR.3 is still empty
            store.E.pop(i[k])
        for e in store.E.values():
            e["rels"] = [r for r in e["rels"] if r["targetId"] in store.E]
        i["un2"] = store.add("Artifact", "UN.2", "Needs of the guard", labels=["Requirements Document"])
        i["n9"] = store.add("Statement", "UN.2.1", "Guard: see who came", "The guard can see who came.", links=[("sourced by", i["un2"])])
        return i
    _, f, js = await pages(fill, "checks")
    await ready(f, js, "checks")
    await expect(f.locator("#only")).to_have_count(0)
    await f.locator("#look").select_option(label="UN.2 Needs of the guard")
    await expect(f.locator("#only")).to_contain_text("Only UN.2 Needs of the guard and what is linked to it is shown")
    await js.evaluate("() => void app.create('checks')")
    sheet = f.locator("dialog.sheet[open]")
    offered = await sheet.get_by_label("Document", exact=True).evaluate("s => [...s.options].map(o => o.text)")
    assert [o for o in offered if o.startswith("VR.")] == [f"VR.{n} {w} Verification Requirements" for n, w in enumerate(["Stakeholder", "System", "Subsystem"], 1)], offered
    await sheet.get_by_role("button", name="Close", exact=True).click()
    await go(f, "people")
    await expect(f.locator("#view")).to_contain_text("Carries the items.")   # the list of stakeholders is one for the whole project
    await f.get_by_role("button", name="Show the whole project").click()
    await expect(f.locator("#only")).to_have_count(0)


async def test_something_that_goes_wrong_is_said_in_the_window(pages):  # noqa: F811
    _, f, js = await pages(standard.clean, "risks")
    await ready(f, js, "risks")
    await js.evaluate("() => { Draft.add = () => { throw new Error('no room'); }; void app.create('risks'); }")
    sheet = f.locator("dialog.sheet[open]")
    await sheet.get_by_label("Name", exact=True).fill("Rain on the reader")
    await sheet.get_by_role("button", name="Add risk", exact=True).click()
    await expect(sheet.get_by_role("alert")).to_contain_text("What you wrote is still here")
    await expect(sheet.get_by_label("Name", exact=True)).to_have_value("Rain on the reader")


async def test_what_is_not_saved_says_so_and_a_step_nobody_does_says_how(pages):  # noqa: F811
    def fill(store):
        i = standard.clean(store)
        i["lost"] = store.add("Action", "ACT.1.1.3", "Close the door", links=[("decomposes", i["sc1"])])
        return i
    page, f, js = await pages(fill, "risks")
    await ready(f, js, "risks")
    await js.evaluate("id => { Draft.edit(app.ctx.g.byId.get(id), { name: 'Tag hidden by metal' }); app.refresh(); }", page.ids["risk"])
    await expect(f.locator("#view")).to_contain_text("Not saved yet (edited)")
    await js.evaluate("id => void app.go('diagrams', { item: id })", page.ids["sc1"])
    how = f.get_by_text("How to say who does a step")
    await how.click()
    await expect(f.locator("details", has=how)).to_contain_text("Branch Asset")
    await go(f, "risks")
