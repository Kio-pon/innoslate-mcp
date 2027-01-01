"""What a team takes as given: labelled statements beside the stakeholder requirements."""
from __future__ import annotations

import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_project_pages import linked
from test_standard import APP


async def test_assumptions_stand_beside_the_requirements(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "requirements")
    sheet, given = f.locator("dialog.sheet[open]"), f.locator("#given")
    await given.get_by_role("button", name="Add constraint").click()
    await expect(sheet.get_by_role("heading", name="New constraint")).to_be_visible()
    await sheet.get_by_label("What do you take as given?").fill("The door is 3 m wide and stays that way.")
    await sheet.get_by_role("button", name="Add constraint").click()
    await expect(given).to_contain_text("SR.1.3 The door is 3 m wide and stays that way.")
    # a sentence with "will" binds nobody, so the form offers to file it where it belongs
    await js.evaluate(APP)   # this helper ends on the Help page
    await go(f, "requirements")
    await js.evaluate("() => void app.create('requirements', [], undefined, app.ctx.g.docsFor('requirements')[0].id)")
    await sheet.locator(".main-text").fill("The bay will have power at all times.")
    await sheet.get_by_role("button", name="File it as an assumption").click()
    await expect(sheet.get_by_label("What do you take as given?")).to_have_value("The bay will have power at all times.")
    await sheet.get_by_role("button", name="Add assumption").click()
    await expect(given).to_contain_text("SR.1.4 The bay will have power at all times.")
    await save(f)
    e = {x["number"]: x for x in page.store.E.values()}
    names = {x["id"]: x["name"] for x in page.store.schema["labels"]}
    assert [names[l] for l in e["SR.1.3"]["labelIds"]] == ["Constraint"] and [names[l] for l in e["SR.1.4"]["labelIds"]] == ["Assumption"]
    assert linked(page.store, e["SR.1.4"]["id"], "sourced by", page.ids["sr"])
    # nobody is asked to link them, number them again or say who said them, and a new note still goes with the notes
    await js.evaluate(APP)
    await go(f, "check")
    for words in ("SR.1.3", "SR.1.4"):
        await expect(f.locator("#view")).not_to_contain_text(words)
    assert await js.evaluate("() => app.ctx.g.docsFor('notes').map(d => d.number)") == ["EX.1", "SD.1"]
    await js.evaluate("() => void app.create('notes')")
    assert (await sheet.get_by_label("Number", exact=True).input_value()).startswith(("EX.", "SD."))
