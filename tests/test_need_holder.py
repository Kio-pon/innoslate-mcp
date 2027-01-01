"""Who has a user need: picked from the list of stakeholders, or somebody else, who can go on that list with the same press."""
from __future__ import annotations

import samples_standard as standard
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_standard import APP


def listed(store):
    i = standard.clean(store)
    store.E[i["sd"]]["description"] = "<table><tr><th>Stakeholder</th><th>What they have to do with the project</th></tr><tr><td>Night guard</td><td>Walks the hall.</td></tr></table>"
    return i


async def test_somebody_from_the_list(pages):  # noqa: F811
    page, f, js = await pages(listed, "needs")
    await js.evaluate(APP)
    await js.evaluate("() => app.create('needs')")
    d = f.locator("dialog.sheet[open]")
    await expect(d.get_by_label("Their role")).to_be_hidden()
    await d.get_by_label("Who is it?").select_option("Night guard")
    await expect(d.get_by_label("Add them to the list of stakeholders")).to_be_hidden()
    await d.get_by_label("What can they do, in a few words?").fill("see which door is open")
    await d.locator("textarea").first.fill("The night guard can see which door is open.")
    await d.get_by_role("button", name="Add user need", exact=True).click()
    await save(f)
    assert any(e["name"] == "Night guard: see which door is open" for e in page.store.E.values())


async def test_somebody_new_goes_on_the_list_or_not(pages):  # noqa: F811
    page, f, js = await pages(listed, "needs")
    await js.evaluate(APP)
    d = f.locator("dialog.sheet[open]")
    for who, on in (("Cleaner", True), ("Visitor", False)):
        await js.evaluate("() => app.create('needs')")
        await d.get_by_label("Who is it?").select_option(label="Somebody else")
        await expect(d.get_by_label("Their role")).to_be_focused()
        await d.get_by_label("Their role").fill(who)
        await expect(d.get_by_label("Add them to the list of stakeholders")).to_be_checked()
        if not on:
            await d.get_by_label("Add them to the list of stakeholders").uncheck()
        await d.locator("textarea").first.fill(f"The {who.lower()} can find the way out.")
        await d.get_by_role("button", name="Add user need", exact=True).click()
    await save(f)
    text = page.store.E[page.ids["sd"]]["description"]
    assert "<td>Night guard</td>" in text and "<td>Cleaner</td>" in text and "Visitor" not in text
