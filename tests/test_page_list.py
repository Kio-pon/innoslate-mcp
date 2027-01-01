"""The list of pages: everything in it can be reached, Help is always on screen, and the draft bar covers none of it."""
from __future__ import annotations

import pytest
from playwright.async_api import expect

import samples
import samples_standard as standard
from page_list import go
from project_pages import pages  # noqa: F401

ADD = "() => { Draft.add({ classId: Kit.now().schema.classId('Statement'), number: 'UN.9', name: 'One more', html: '<p>One more</p>' }); }"
SEEN = "b => { const r = b.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), low = document.elementFromPoint(r.x + r.width / 2, r.bottom - 2); return r.bottom <= innerHeight && b.contains(at) && b.contains(low); }"


@pytest.mark.parametrize("bar", [False, True])
async def test_help_is_on_screen_and_nothing_hides_a_page(pages, bar):  # noqa: F811
    page, f, js = await pages(samples.chain, "overview")
    await page.set_viewport_size({"width": 1536, "height": 722})
    if bar:
        await go(f, "needs")
        await js.evaluate(ADD)
        await f.locator("[data-page=overview]").click()
        await expect(f.locator("#bar")).to_be_visible()
    assert await f.locator("[data-page=guide]").evaluate(SEEN)
    while await f.locator(".stage[aria-expanded=false]").count():   # all open, so the list is at its longest
        await f.locator(".stage[aria-expanded=false]").first.click()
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


async def test_stages_open_and_close(pages):  # noqa: F811
    """The list opens on the stage the team is in, keeps what somebody opens or closes, and opens a stage by itself when a page in it is shown."""
    page, f, _ = await pages(samples.empty, "overview")
    head = lambda n: f.locator(f".stages[data-stage='{n}'] .stage")  # noqa: E731
    await expect(head(1)).to_have_attribute("aria-expanded", "true")
    await expect(head(3)).to_have_attribute("aria-expanded", "false")
    await expect(f.locator("[data-page=subsystem]")).to_be_hidden()
    assert await f.locator(".stages[data-stage='1'] h3").all_text_contents() == ["Requirements", "Synthesis", "Functional analysis"]
    await head(1).press("Enter")
    await expect(f.locator("[data-page=needs]")).to_be_hidden()
    await expect(head(1)).to_be_focused()
    await go(f, "map")
    await f.locator("[data-box=sub] .pm-name").click()
    await expect(head(3)).to_have_attribute("aria-expanded", "true")
    await expect(f.locator("#pages [aria-current]")).to_have_attribute("data-page", "subsystem")
    await expect(head(1)).to_have_attribute("aria-expanded", "false")   # closed by hand, so it stays closed


async def test_every_box_of_the_map_has_a_page_in_the_list(pages):  # noqa: F811
    _, f, js = await pages(samples.chain, "overview")
    want = await js.evaluate("() => [...new Set(['people', 'notes', 'needs', 'requirements', 'vr1', 'context', 'scenarios', 'high', 'system', 'vr2', 'concept', 'subsystem', 'vr3', 'subsystems', 'sizing', 'tech', 'choosing', 'components', 'low'])].filter(p => !Flow.ORDER.includes(p) || !Views[p])")
    assert want == []
    for page in ("vr1", "context", "high", "vr2", "concept", "vr3", "subsystems", "sizing", "tech", "choosing", "components", "low", "people"):
        await go(f, page)
        await expect(f.locator("#pages [aria-current]")).to_have_attribute("data-page", page)
        await expect(f.locator("#view h1")).not_to_have_text("Couldn't open this page")


async def test_a_page_names_only_its_own_documents(pages):  # noqa: F811
    """Stakeholders are kept like notes, and the three verification plans are one kind. An empty document stands on the page it is for."""
    def fill(store):
        i = standard.clean(store)
        for cls, number, name, label in (("Artifact", "EX.8", "Extracts from the night shift", "Notes Document"), ("Artifact", "SD.1", "List of Stakeholders", "Notes Document"),
                                         ("Artifact", "VR.1", "Stakeholder Verification Requirements", ""), ("Artifact", "VR.2", "System Verification Requirements", ""), ("Artifact", "VR.3", "Subsystem Verification Requirements", "")):
            if not any(e["number"] == number for e in store.E.values()):
                store.add(cls, number, name, "", [label] if label else [])
        i["who"] = store.add("Statement", "SD.1.1", "Night supervisor", "Decides what happens.", links=[("sourced by", next(k for k, e in store.E.items() if e["number"] == "SD.1"))])
        return i
    _, f, _ = await pages(fill, "people")
    view = f.locator("#view")
    await expect(view).to_contain_text("Night supervisor")
    await f.locator("#add").click()
    await expect(f.locator("dialog.sheet[open]").get_by_role("heading", name="New stakeholder")).to_be_visible()
    await f.locator("dialog.sheet[open]").get_by_role("button", name="Close").click()
    await expect(view).not_to_contain_text("EX.")
    await go(f, "notes")
    await expect(view).to_contain_text("EX.8")
    await expect(view).not_to_contain_text("SD.1")
    for page, others in (("vr1", ("VR.2", "VR.3")), ("vr2", ("VR.1 ", "VR.3")), ("vr3", ("VR.1 ", "VR.2"))):
        await go(f, page)
        for o in others:
            await expect(view.locator("h2, h3, option", has_text=o)).to_have_count(0)
