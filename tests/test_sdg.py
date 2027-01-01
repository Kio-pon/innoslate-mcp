"""The SDG mapping: a table in the text of the User Needs Document, asked for at gate 2 and filled in from the dashboard."""
from __future__ import annotations

import samples
import samples_standard as standard
from page_list import GO
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_standard import APP


def texted(store):
    """The User Needs Document has a text of its own already."""
    i = standard.clean(store)
    store.E[i["un"]]["description"] = "<p>Written after <b>two</b> site visits.</p>"
    return i


async def test_the_table_is_added_to_the_document(pages):  # noqa: F811
    page, f, _ = await pages(texted, "handin")
    await f.locator("#gate-2").click()
    await f.get_by_role("button", name="Add SDG mapping").click()
    d = f.locator("dialog.sdg[open]")
    await d.get_by_role("button", name="Save to draft").click()
    await expect(d).to_contain_text("Press a square first.")
    await expect(d.locator("tr[data-goal]")).to_have_count(17)   # nothing is in use yet, so all of them
    await d.get_by_role("button", name="UN.1.1 and 9 Industry, innovation and infrastructure").click()
    await expect(d.locator("#sdg-9")).to_be_focused()
    await expect(d).to_contain_text("No sentence yet.")
    await page.keyboard.type("Small firms can <track> goods.")
    await expect(d.get_by_text("No sentence yet.")).to_be_hidden()
    good = d.get_by_role("button", name="UN.1.1 and 3 Good health")
    await good.click()
    await good.click()   # taken back
    await expect(good).to_have_attribute("aria-pressed", "false")
    await d.get_by_role("button", name="Save to draft").click()
    await expect(f.get_by_role("button", name="Add SDG mapping")).to_have_count(0)
    await save(f)
    text = page.store.E[page.ids["un"]]["description"]
    assert text.startswith("<p>Written after <b>two</b> site visits.</p><table>")   # what was there stays
    assert "<td>9 Industry, innovation and infrastructure</td><td>Small firms can &lt;track&gt; goods.</td><td>UN.1.1</td>" in text and "Good health" not in text


async def test_a_table_from_innoslate_counts_and_is_left_alone(pages):  # noqa: F811
    def own(store):
        i = texted(store)
        store.E[i["un"]]["description"] += "<table><tr><th>Goal</th><th>Target</th></tr><tr><td>SDG 9</td><td>9.3</td></tr></table>"
        return i
    _, f, js = await pages(own, "documents")
    await js.evaluate(APP)
    await js.evaluate(GO, "documents")
    assert await js.evaluate("() => Sdg.lacking(app)") is None
    await f.get_by_role("button", name="SDG mapping in UN.1").click()
    await expect(f.locator("dialog.sdg[open]")).to_contain_text("has its own columns. Change it in Innoslate.")


async def test_the_goals_in_use_come_first_and_the_rest_on_request(pages):  # noqa: F811
    """A table somebody typed, its columns in another order and a number in it that nobody has any more."""
    def typed(store):
        i = texted(store)
        store.E[i["un"]]["description"] += "<table><tr><td>User Needs</td><td>sdg</td><td>How the project serves it</td></tr><tr><td>UN.1.1, UN.1.9</td><td>SDG 13: Climate action</td><td>Fewer trucks wait.</td></tr></table>"
        return i
    page, f, js = await pages(typed, "documents")
    await f.get_by_role("button", name="SDG mapping in UN.1").click()
    d = f.locator("dialog.sdg[open]")
    await expect(d.locator("tr[data-goal]")).to_have_count(1)
    await expect(d.locator("#sdg-13")).to_have_value("Fewer trucks wait.")
    await expect(d.get_by_role("button", name="UN.1.1 and 13")).to_have_attribute("aria-pressed", "true")
    await d.get_by_role("button", name="Show all 17").click()
    await expect(d.locator("tr[data-goal]")).to_have_count(17)
    await d.get_by_role("button", name="UN.1.1 and 13").focus()
    await page.keyboard.press("ArrowUp")
    await expect(d.get_by_role("button", name="UN.1.1 and 12")).to_be_focused()
    await page.keyboard.press("Enter")
    await page.keyboard.type("Less fuel is burned.")
    for w in (1366, 683):
        await page.set_viewport_size({"width": w, "height": 768})
        assert await js.evaluate("(d => d.scrollWidth <= d.clientWidth && d.getBoundingClientRect().right <= innerWidth)(document.querySelector('dialog.sdg'))"), w
    await d.get_by_role("button", name="Save to draft").click()
    await save(f)
    text = page.store.E[page.ids["un"]]["description"]
    assert "<td>12 Responsible consumption and production</td><td>Less fuel is burned.</td><td>UN.1.1</td></tr><tr><td>13 Climate action</td><td>Fewer trucks wait.</td><td>UN.1.1, UN.1.9</td>" in text


async def test_an_older_project_is_not_asked(pages):  # noqa: F811
    _, f, js = await pages(samples.chain, "guide")
    await js.evaluate(APP)
    assert await js.evaluate("() => Sdg.lacking(app)") is None
