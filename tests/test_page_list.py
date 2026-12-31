"""The list of pages: everything in it can be reached, Help is always on screen, and the draft bar covers none of it."""
from __future__ import annotations

import pytest
from playwright.async_api import expect

import samples
from page_list import go
from project_pages import pages  # noqa: F401

ADD = "() => { Draft.add({ classId: Kit.now().schema.classId('Statement'), number: 'UN.9', name: 'One more', html: '<p>One more</p>' }); }"
SEEN = "b => { const r = b.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), low = document.elementFromPoint(r.x + r.width / 2, r.bottom - 2); return r.bottom <= innerHeight && b.contains(at) && b.contains(low); }"


@pytest.mark.parametrize("bar", [False, True])
async def test_help_is_on_screen_and_nothing_hides_a_page(pages, bar):  # noqa: F811
    page, f, js = await pages(samples.chain, "overview")
    await page.set_viewport_size({"width": 1536, "height": 722})
    if bar:
        await f.locator("[data-page=needs]").click()
        await js.evaluate(ADD)
        await f.locator("[data-page=overview]").click()
        await expect(f.locator("#bar")).to_be_visible()
    assert await f.locator("[data-page=guide]").evaluate(SEEN)
    lines = f.locator("#pages button")
    await f.locator("#skip").focus()
    for i in range(await lines.count()):   # with Tab, the way a keyboard goes through them
        await lines.nth(i).focus()
        assert await lines.nth(i).evaluate(SEEN), await lines.nth(i).inner_text()


async def test_a_page_beside_a_stage_is_a_tab_of_it(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "flows")
    await expect(f.locator("#pages [aria-current]")).to_have_attribute("data-page", "functions")
    await expect(f.locator(".page-tabs [aria-current]")).to_have_text("Inputs and outputs")
    await go(f, "connections")
    await expect(f.locator("#pages [aria-current]")).to_have_attribute("data-page", "parts")


async def test_every_page_is_open_in_an_empty_project(pages):  # noqa: F811
    """The lanes of a stage are worked together, so no page waits for another."""
    _, f, js = await pages(samples.empty, "overview")
    assert await js.evaluate("() => Flow.PATH.map(p => p[0]).filter(k => !document.querySelector(`[data-page=${k}]`))") == []
    for kind in ("parts", "functions", "system", "subsystem", "checks", "tests", "scenarios"):
        await go(f, kind)
        await expect(f.locator("#add")).to_be_visible()
