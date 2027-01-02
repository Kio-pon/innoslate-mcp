"""The page of an item: everything that names one leads here, and only Edit, Link and Add open the window in the middle."""
from __future__ import annotations

import samples
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401

LONG = "Hands-free passage of every trailer that comes to the loading bay at night, in the rain and with its lights off, " * 2


def many(store):
    i = standard.clean(store)
    for n in range(40):
        store.add("Requirement", f"VR.1.{n + 20}", f"Extra check {n}", "Look at it. Pass if it is there.", ["Verification Requirement"], links=[("verifies", i["r1"])])
    store.E[i["r1"]]["name"] = LONG.strip()[:200]
    return i


async def test_the_page_shows_the_item_and_its_links_both_ways(pages):  # noqa: F811
    page, f, _ = await pages(standard.clean, "requirements")
    await f.locator(f"[data-id='{page.ids['r1']}'] button.open").first.click()
    await expect(f.locator("#view h1")).to_contain_text("SR.1.1 Hands-free passage")
    await expect(f.locator("dialog")).to_have_count(0)
    await expect(f.locator("#pages [aria-current]")).to_contain_text("Stakeholder requirements")
    links = f.locator("#item-links")
    await expect(links).to_contain_text("UN.1.1")
    await expect(links).to_contain_text("VR.1.1")
    await expect(f.locator("#item-comments")).to_contain_text("Comments")
    await expect(f.locator("#view .facts")).to_contain_text("Last changed")
    await links.get_by_role("button", name="Open UN.1.1").click()
    await expect(f.locator("#view h1")).to_contain_text("UN.1.1")
    await f.get_by_role("button", name="Back to SR.1.1").click()
    await expect(f.locator("#view h1")).to_contain_text("SR.1.1")
    await f.get_by_role("button", name="Back to Stakeholder requirements").click()
    await expect(f.get_by_role("heading", level=1, name="Stakeholder requirements")).to_be_visible()


async def test_back_returns_to_the_same_place_and_a_reload_stays(pages):  # noqa: F811
    page, f, js = await pages(many, "checks")
    await page.set_viewport_size({"width": 1366, "height": 768})
    one = f.get_by_role("button", name="Open VR.1.50 Extra check 30")
    await one.scroll_into_view_if_needed()
    was = await js.evaluate("scrollY")
    assert was > 300
    await one.click()
    await expect(f.locator("#view h1")).to_contain_text("VR.1.50")
    assert await js.evaluate("scrollY") == 0
    await f.locator("#item-back").click()
    await expect(one).to_be_focused()
    assert abs(await js.evaluate("scrollY") - was) < 3
    await one.click()
    await js.evaluate("location.reload()")
    f = page.frame_locator("iframe[title='Project overview']")
    await expect(f.locator("#view h1")).to_contain_text("VR.1.50")


async def test_what_is_missing_has_the_button_that_fixes_it(pages):  # noqa: F811
    def bare(store):
        i = standard.clean(store)
        i["new"] = store.add("Requirement", "SR.1.9", "Bare", "The system shall wait.", ["Functional Requirement"], links=[("sourced by", i["sr"])] if "sr" in i else [])
        return i
    page, f, _ = await pages(bare, "requirements")
    await f.get_by_role("button", name="Open SR.1.9").click()
    lacks = f.locator("#item-missing")
    await expect(lacks).to_contain_text("Does not say where it comes from")
    await lacks.locator("[data-rule=A1]").get_by_role("button", name="Link it").click()
    window = f.locator("dialog.sheet[open]")
    await expect(window.locator(".sheet-links [role=combobox]").first).to_be_focused()
    await window.locator(".sheet-links [role=combobox]").first.fill("UN.1.1")
    await window.get_by_role("option").first.click()
    await window.get_by_role("button", name="Save to draft").click()
    await expect(f.locator("#view h1")).to_contain_text("SR.1.9")   # the page stays and follows
    await expect(f.locator("#item-links")).to_contain_text("UN.1.1")
    await expect(f.locator("[data-rule=A1]")).to_have_count(0)


async def test_a_new_item_keeps_its_page_after_the_save(pages):  # noqa: F811
    page, f, _ = await pages(standard.clean, "requirements")
    await f.locator(f"[data-id='{page.ids['r1']}'] button.open").first.click()
    await f.locator("#item-add").get_by_role("button", name="Add check", exact=True).click()
    window = f.locator("dialog.sheet[open]")
    await window.locator("textarea").first.fill("Walk through with both hands full. Pass if the door opens.")
    await window.get_by_role("button", name="Add check", exact=True).click()
    await f.locator("#item-links").get_by_role("button", name="Open VR.").last.click()
    await expect(f.locator("#view h1")).to_contain_text("Hands-free passage")   # the check goes by the name of its requirement
    await expect(f.locator("#item-comments")).to_have_count(0)
    await f.locator("#save").click()
    await f.get_by_role("button", name="Save to Innoslate").click()
    await f.get_by_role("button", name="Done", exact=True).click()
    await expect(f.locator("#view h1")).to_contain_text("Hands-free passage")
    await expect(f.locator("#item-comments")).to_have_count(1)


async def test_nothing_is_cut_or_wider_than_the_page(pages):  # noqa: F811
    page, f, js = await pages(many, "requirements")
    await f.locator(f"[data-id='{page.ids['r1']}'] button.open").first.click()
    await expect(f.get_by_role("button", name="Show all 41")).to_be_visible()
    for w in (1536, 1366, 768, 683):
        await page.set_viewport_size({"width": w, "height": 768})
        assert await js.evaluate("document.documentElement.scrollWidth <= innerWidth"), w
        assert await js.evaluate("(h => h.scrollHeight <= h.clientHeight + 2 && h.scrollWidth <= h.clientWidth + 2)(document.querySelector('#view h1'))"), w
    await f.locator("#item-edit").click()
    window = f.locator("dialog.sheet[open]")
    for w in (1536, 1366, 768, 683):
        await page.set_viewport_size({"width": w, "height": 768})
        box = await js.evaluate("(d => { const r = d.getBoundingClientRect(), b = d.querySelector('.sheet-body'); return [r.left, innerWidth - r.right, r.top, innerHeight - r.bottom, b.scrollWidth - b.clientWidth]; })(document.querySelector('dialog.sheet'))")
        assert abs(box[0] - box[1]) < 20 and min(box[:4]) >= 0 and box[4] <= 0, (w, box)
        await expect(window.get_by_role("button", name="Save to draft")).to_be_in_viewport()
        await expect(window.get_by_role("button", name="Close")).to_be_in_viewport()


async def test_an_older_project_has_the_page_too(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "functions")
    await f.get_by_role("button", name="Open F.1 Detect a machine stop").click()
    await expect(f.locator("#view h1")).to_contain_text("F.1 Detect a machine stop")
    await js.evaluate("history.back()")
    await expect(f.get_by_role("heading", level=1, name="Functions")).to_be_visible()


async def test_every_list_of_items_ends_with_the_same_button(pages):  # noqa: F811
    """What can be done with an item stands at the right end, and Edit is the last of it."""
    _, f, _ = await pages(standard.clean, "overview")
    for to, rows in (("functions", ".tr[data-id]"), ("tests", ".tr[data-id]"), ("studies", ".row[data-id]"), ("all", ".row[data-id]")):
        await go(f, to)
        if await f.locator("#view-list").count():
            await f.locator("#view-list").click()
        await f.locator(rows).first.wait_for()
        last = await f.locator(rows).evaluate_all("l => l.map(r => [...r.querySelectorAll('.td-acts button, .row-actions button')].at(-1)?.dataset.tip)")
        assert set(last) == {"Edit"}, (to, last)
