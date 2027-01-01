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
    await expect(d).to_contain_text("Pick at least one goal.")
    await d.get_by_label("Add a goal").select_option("9 Industry, innovation and infrastructure")
    await d.get_by_label("Add a goal").select_option("3 Good health and well-being")
    await d.locator("#sdg-9").fill("Small firms can <track> goods.")
    await d.get_by_role("button", name="User needs for 9").click()
    pick = f.locator("dialog.choose[open]")
    await pick.get_by_label("UN.1.1").check()
    await pick.locator(".main").click()
    await expect(d).to_contain_text("For UN.1.1.")
    await d.get_by_role("button", name="Remove 3").click()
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


async def test_an_older_project_is_not_asked(pages):  # noqa: F811
    _, f, js = await pages(samples.chain, "guide")
    await js.evaluate(APP)
    assert await js.evaluate("() => Sdg.lacking(app)") is None
