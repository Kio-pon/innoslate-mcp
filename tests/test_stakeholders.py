"""The list of stakeholders: on a project that follows the standard one table in the text of SD.1, with no item for a stakeholder and no link to one."""
from __future__ import annotations

import samples
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_standard import APP


def texted(store):
    i = standard.clean(store)
    store.E[i["sd"]]["description"] = "<p>Checked with the sponsor.</p>"
    return i


def kept_as_items(store):
    i = texted(store)
    i["w1"] = store.add("Statement", "SD.1.1", "Night supervisor", "Decides what happens.", links=[("sourced by", i["sd"])])
    i["w2"] = store.add("Statement", "SD.1.2", "Cleaner", "Cleaner", links=[("sourced by", i["sd"])])
    store.link(i["n1"], "traced from", i["w1"])
    return i


async def add(f, who, what=""):
    await f.locator("#add").click()
    d = f.locator("dialog[open]")
    await d.get_by_label("Who is it?").fill(who)
    await d.get_by_label("What do they have to do with the project?").fill(what)
    await d.get_by_role("button", name="Add stakeholder").click()
    return d


async def test_rows_are_kept_in_the_document(pages):  # noqa: F811
    page, f, _ = await pages(texted, "people")
    before = len(page.store.E)
    await expect(f.locator("#view")).to_contain_text("No stakeholders yet")
    await add(f, "Night <supervisor>", "Decides what happens.")
    await add(f, "Cleaner")
    await expect(f.locator("#sh-list tbody tr")).to_have_count(2)
    await expect(f.locator("[data-page=people] .n")).to_have_text("2")   # the loader is drawn as a part, and that is no entry on the list
    d = await add(f, "cleaner")
    await expect(d).to_contain_text("Cleaner is on the list already.")
    await d.get_by_role("button", name="Cancel").click()
    await f.get_by_role("button", name="Edit Cleaner").click()
    await d.get_by_label("What do they have to do with the project?").fill("Works near the door.")
    await d.get_by_role("button", name="Save to draft").click()
    await f.get_by_role("button", name="Add several").click()
    await d.locator("textarea").fill("- Sponsor: pays for it\nCleaner\nGuard\tOpens the door")
    await expect(d).to_contain_text("1 line is on the list already.")
    await d.get_by_role("button", name="Add 2 stakeholders").click()
    await f.get_by_role("button", name="Remove Sponsor").click()
    await d.get_by_role("button", name="Keep it").click()
    await expect(f.locator("#sh-list tbody tr")).to_have_count(4)
    await f.get_by_role("button", name="Remove Sponsor").click()
    await d.get_by_role("button", name="Take off the list").click()
    await expect(f.locator("#sh-list tbody tr")).to_have_count(3)
    await save(f)
    text = page.store.E[page.ids["sd"]]["description"]
    assert text.startswith("<p>Checked with the sponsor.</p><table>") and "Sponsor" not in text
    assert "<td>Night &lt;supervisor&gt;</td><td>Decides what happens.</td>" in text and "<td>Cleaner</td><td>Works near the door.</td>" in text and "<td>Guard</td><td>Opens the door</td>" in text
    assert len(page.store.E) == before   # nothing stands for a stakeholder


async def test_the_category_column_comes_with_the_first_category(pages):  # noqa: F811
    def two(store):
        i = texted(store)
        store.E[i["sd"]]["description"] += "<table><tr><th>Stakeholder</th><th>What they have to do with the project</th></tr><tr><td>Cleaner</td><td>Works near the door.</td></tr><tr><td>Guard</td><td></td></tr></table>"
        return i
    page, f, _ = await pages(two, "people")
    head = f.locator("#sh-list thead th")
    await expect(head).to_have_count(2)
    await f.get_by_role("button", name="Edit Guard").click()
    d = f.locator("dialog[open]")
    assert await d.locator("datalist option").evaluate_all("l => l.map(o => o.value)") == ["User", "Beneficiary", "Maintainer", "Safety and compliance", "Owner or sponsor", "Integrator", "Affected non-user", "Lifecycle stakeholder"]
    await d.get_by_label("Category (optional)").fill("Night watch")   # an own word
    await d.get_by_role("button", name="Save to draft").click()
    await expect(head).to_have_text(["Stakeholder", "What they have to do with the project", "Category"])
    await f.get_by_role("button", name="Add several").click()
    await d.locator("textarea").fill("Sponsor\tPays for it.\tSponsor")
    await d.get_by_role("button", name="Add 1 stakeholder").click()
    await save(f)
    text = page.store.E[page.ids["sd"]]["description"]
    assert "<th>Category</th>" in text and "<td>Cleaner</td><td>Works near the door.</td><td></td>" in text and "<td>Guard</td><td></td><td>Night watch</td>" in text and "<td>Sponsor</td><td>Pays for it.</td><td>Sponsor</td>" in text
    await f.get_by_role("button", name="Edit Guard").click()
    await expect(d.get_by_label("Category (optional)")).to_have_value("Night watch")   # read back


async def test_the_usual_ones_are_kept_or_left_out(pages):  # noqa: F811
    page, f, _ = await pages(texted, "people")
    await f.get_by_role("button", name="Use a template").click()
    d = f.locator("dialog[open]")
    await expect(d.get_by_role("group")).to_have_count(8)   # the eight categories of the course, one ticked in each
    await expect(d.locator("input:checked")).to_have_count(8)
    await d.get_by_label("Recycler").uncheck()
    await d.get_by_label("Approving authority").check()
    await d.get_by_role("button", name="Add 8 stakeholders").click()
    await expect(f.locator("#sh-list tbody tr")).to_have_count(8)
    await f.get_by_role("button", name="Use a template").click()
    await expect(d.get_by_label("Operator")).to_have_count(0)   # on the list already
    await expect(d.locator("input:checked")).to_have_count(1)   # the one category nobody is in yet
    await d.get_by_role("button", name="Cancel").click()
    await save(f)
    assert "<td>Maintenance technician</td><td>Repairs the system and replaces its parts.</td><td>Maintainer</td>" in page.store.E[page.ids["sd"]]["description"]


async def test_the_document_is_made_when_there_is_none(pages):  # noqa: F811
    def fill(store):
        i = standard.clean(store)
        store.E[i["sd"]].update(number="ART.9", name="Site photos")
        return i
    page, f, _ = await pages(fill, "people")
    await add(f, "Sponsor", "Pays for it.")
    await expect(f.locator("#sh-list h2")).to_have_text("SD.1 List of Stakeholders")
    await save(f)
    made = [e for e in page.store.E.values() if e["number"] == "SD.1"]
    assert len(made) == 1 and "<td>Sponsor</td>" in made[0]["description"]


async def test_old_items_move_into_the_table(pages):  # noqa: F811
    page, f, _ = await pages(kept_as_items, "people")
    await expect(f.locator("#sh-out .row")).to_have_count(2)
    await expect(f.locator("#next-here")).to_have_count(0)
    await f.get_by_role("button", name="Move into the table").click()
    await expect(f.locator("#sh-list tbody tr")).to_have_count(2)
    await expect(f.locator("#sh-out")).to_have_count(0)
    await expect(f.locator("#sh-old")).to_contain_text("First link UN.1.1 to a note instead.")
    await expect(f.locator("[data-page=people] .n")).to_have_text("2")   # nobody is counted twice
    await save(f)
    text = page.store.E[page.ids["sd"]]["description"]
    assert "<td>Night supervisor</td><td>Decides what happens.</td>" in text and "<td>Cleaner</td><td></td>" in text
    assert page.ids["w1"] in page.store.E   # only Innoslate deletes


async def test_a_need_comes_from_a_note_and_not_from_a_person(pages):  # noqa: F811
    _, f, js = await pages(kept_as_items, "needs")
    await js.evaluate(APP)
    assert await js.evaluate("() => app.ctx.g.sources('notes').map(e => e.number)") == ["EX.1.1", "EX.1.2", "SD.1.1"]   # the one that is linked already still shows
    await js.evaluate("() => app.create('notes')")
    assert not [o for o in await f.locator("dialog[open] .hm-pick option, dialog[open] details option").all_text_contents() if "SD." in o]


async def test_a_table_from_innoslate_is_left_alone(pages):  # noqa: F811
    def own(store):
        i = texted(store)
        store.E[i["sd"]]["description"] = "<table><tr><th>Role</th><th>Category</th><th>Stake</th></tr><tr><td>Loader</td><td>User</td><td>Carries items</td></tr></table>"
        return i
    _, f, _ = await pages(own, "people")
    await expect(f.locator("#sh-list tbody tr")).to_contain_text("User. Carries items")
    await expect(f.locator("#sh-list")).to_contain_text("has its own columns")
    await expect(f.locator("#add")).to_have_count(0)
    await expect(f.get_by_role("button", name="Edit Loader")).to_have_count(0)


async def test_other_pages_count_the_rows(pages):  # noqa: F811
    def rows(store):
        i = texted(store)
        store.E[i["sd"]]["description"] += "<table><tr><th>Stakeholder</th><th>What they have to do with the project</th></tr><tr><td>Sponsor</td><td>Pays.</td></tr></table>"
        return i
    _, f, _ = await pages(rows, "docs")
    await expect(f.locator("[data-doc=people]")).to_contain_text("Yes, with 1 entry")
    await go(f, "documents")
    await expect(f.get_by_role("button", name="Show the list in SD.1")).to_be_visible()
    await go(f, "handin")
    await f.locator("#gate-2").click()
    await expect(f.locator("#view")).to_contain_text("1 stakeholder")


async def test_an_older_project_keeps_its_items(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "people")
    await f.locator("#add").click()
    await expect(f.locator("dialog.sheet[open]").get_by_role("heading", name="New stakeholder")).to_be_visible()
