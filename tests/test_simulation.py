"""Innoslate's own simulators under a thin bar of the dashboard, and the way back to the page as it was."""
from __future__ import annotations

import pytest
import samples
from fake_innoslate import PASSWORD, USER
from playwright.async_api import expect
from project_pages import pages  # noqa: F401

SHOW = "([way, id, words]) => connector.show(`${new URLSearchParams(location.search).get('home').match(/^.*\\/p\\/\\d+/)[0]}/${way}/action/${id}`, words)"
WORDS = "Start with the triangle on the left. One run of F.1 Detect a machine stop."


def bar(page):
    return page.get_by_role("region", name="Project overview")


async def under(page, js, way="discrete", key="f1"):
    """Innoslate's simulator with the bar over it."""
    await js.evaluate(f"a => {{ ({SHOW})(a); }}", [way, page.ids[key], WORDS])
    await expect(bar(page)).to_be_visible()


async def back(page):
    await expect(page.locator("dialog")).to_have_js_property("open", True)
    assert await page.evaluate("document.activeElement.shadowRoot?.activeElement?.tagName") == "IFRAME"
    await expect(bar(page)).to_have_count(0)


async def test_the_bar_and_back_as_it_was(pages):  # noqa: F811
    """The scroll place, the open item with what is typed in it, and the draft are there again. Innoslate can be used in between."""
    page, f, js = await pages(samples.big, "needs")
    home = page.url
    await js.evaluate("scrollTo(0, 700); Draft.edit(Kit.now().byId.get(%d), { name: 'Late name' }); window.mark = 'same page'" % page.ids["n4"])
    top = await js.evaluate("scrollY")
    assert top > 300
    await js.evaluate("document.querySelector('#view .open, #view .row button').click()")
    await f.locator("dialog[open] textarea").first.fill("Half a sentence")
    await under(page, js)
    await expect(bar(page)).to_contain_text(WORDS)
    assert await bar(page).evaluate("b => [b.getBoundingClientRect().top, b.getBoundingClientRect().height]") == [0, 52]
    # the mouse and the keyboard reach Innoslate, and its windows open over the bar
    await page.locator("#play").click()
    await page.get_by_role("button", name="Ok").click()
    await expect(page.get_by_text("Total Time 2.00 hours")).to_be_visible()
    await page.locator("#note").click()
    await page.keyboard.type("typed below")
    await page.keyboard.press("Escape")
    assert await page.locator("#note").input_value() == "typed below"
    await expect(bar(page)).to_be_visible()
    await expect(page.get_by_role("button", name="Project overview")).to_have_count(0)   # one way back, not two
    await page.get_by_role("button", name="Back to the dashboard").click()
    await back(page)
    assert await js.evaluate("[scrollY, window.mark, Draft.size()]") == [top, "same page", 1]
    assert await f.locator("dialog[open] textarea").first.input_value() == "Half a sentence"
    await expect(page.get_by_text("Project Dashboard")).to_have_count(1)   # Innoslate is where it was too
    assert page.url == home


async def test_tab_goes_from_the_bar_into_innoslate(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "functions")
    await under(page, js)
    at = "() => { let e = document.activeElement; while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement; return e.id || e.className || e.tagName; }"
    seen = []
    for _ in range(4):
        await page.keyboard.press("Tab")
        seen.append(await page.evaluate(at))
    assert seen == ["back", "stay", "arrow", "play"]


@pytest.mark.parametrize("way", ["the browser", "the arrow"])
async def test_back_in_the_browser_and_the_arrow_of_the_simulator(pages, way):  # noqa: F811
    page, f, js = await pages(samples.chain, "functions")
    await js.evaluate("window.mark = 1")
    await under(page, js)
    await (page.go_back() if way == "the browser" else page.locator("#arrow").click())
    await back(page)
    assert await js.evaluate("[window.mark, new URLSearchParams(location.search).get('view')]") == [1, "functions"]
    # and once more, so nothing of the first time is left over
    await under(page, js, "montecarlo", "f2")
    await page.get_by_role("button", name="Back to the dashboard").click()
    await back(page)
    assert await js.evaluate("window.mark") == 1


async def test_a_reload_keeps_the_bar(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "functions")
    await js.evaluate("Draft.edit(Kit.now().byId.get(%d), { name: 'Late name' })" % page.ids["n4"])
    await under(page, js)
    await page.reload()
    await expect(bar(page)).to_contain_text(WORDS)
    await page.get_by_role("button", name="Back to the dashboard").click()
    await expect(f.get_by_role("heading", name="Functions", level=1)).to_be_visible()
    await expect(f.locator("#bar")).to_contain_text("1 change in draft")
    await expect(bar(page)).to_have_count(0)


async def test_innoslate_that_does_not_follow_is_loaded(pages):  # noqa: F811
    """Without the change of screen, the address is loaded as before, and the bar comes with it."""
    page, f, js = await pages(lambda store: samples.chain(store) | {"no": setattr(store, "follows", False)}, "functions")
    await page.evaluate("window.first = true")
    await js.evaluate(f"a => {{ ({SHOW})(a); }}", ["discrete", page.ids["f1"], WORDS])
    await expect(page.get_by_role("heading", name="Discrete Event Simulator")).to_be_visible()
    await expect(bar(page)).to_contain_text(WORDS)
    assert await page.evaluate("window.first") is None
    await page.get_by_role("button", name="Back to the dashboard").click()
    await expect(f.get_by_role("heading", name="Functions", level=1)).to_be_visible()


async def test_the_bar_only_says_what_is_true(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "functions")
    await under(page, js)
    await page.evaluate("history.pushState({}, '', location.pathname.replace(/discrete.*/, 'charts'))")
    await expect(bar(page)).to_contain_text("You are in Innoslate.")
    await expect(bar(page)).not_to_contain_text("triangle")
    await page.evaluate("history.pushState({}, '', location.pathname.replace('/p/42', '/p/43'))")
    await expect(bar(page)).to_contain_text("The dashboard still shows the project you came from.")
    await page.get_by_role("button", name="Back to the dashboard").click()
    await back(page)
    await js.evaluate("app => connector.model({ fresh: true })")   # still reads its own project
    assert page.store.gets[-1].count("/p/43") == 0


async def test_stay_in_innoslate(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "functions")
    await under(page, js)
    await page.get_by_role("button", name="Stay in Innoslate").click()
    await expect(bar(page)).to_have_count(0)
    await expect(page.get_by_role("heading", name="Discrete Event Simulator")).to_be_visible()
    await expect(page.get_by_role("button", name="Project overview")).to_be_focused()
    await page.reload()
    await expect(page.get_by_role("button", name="Project overview")).to_be_visible()
    await expect(bar(page)).to_have_count(0)


async def test_signed_out_while_the_bar_is_there(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "functions")
    await js.evaluate("Draft.edit(Kit.now().byId.get(%d), { name: 'Late name' })" % page.ids["n4"])
    await under(page, js)
    page.store.sessions.clear()
    await page.reload()
    await expect(page.locator("input[type=password]")).to_be_visible()
    await expect(bar(page)).to_have_count(0)
    await page.fill("input[type=password]", PASSWORD)
    await page.locator("input:visible:not([type=password])").first.fill(USER)
    await page.keyboard.press("Enter")
    await expect(bar(page)).to_contain_text(WORDS)
    await page.get_by_role("button", name="Back to the dashboard").click()
    await expect(f.locator("#bar")).to_contain_text("1 change in draft")


async def test_a_narrow_window(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "functions")
    for wide in (390, 320):
        await page.set_viewport_size({"width": wide, "height": 700})
        await under(page, js)
        boxes = [await page.get_by_role("button", name=n).bounding_box() for n in ("Back to the dashboard", "Stay in Innoslate")]
        assert all(0 <= b["x"] and b["x"] + b["width"] <= wide and b["y"] >= 0 and b["y"] + b["height"] <= 52 for b in boxes)
        words = await bar(page).get_by_role("status").bounding_box()
        assert words["width"] > 60 and words["y"] >= 0 and words["y"] + words["height"] <= 52
        await page.get_by_role("button", name="Back to the dashboard").click()
        await back(page)
