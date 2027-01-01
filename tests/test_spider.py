"""The spider diagram: one item in the middle, only its direct links around it, and one press to move on."""
from __future__ import annotations

import pytest
import samples
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401

CROSS = """async () => { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await Promise.all(document.getAnimations().map(a => a.finished.catch(() => 0))); const r = [...document.querySelectorAll('.sp-mid, .sp-box')].map(n => [n.textContent, n.getBoundingClientRect()]), out = [];
  r.forEach(([a, A], i) => r.slice(i + 1).forEach(([b, B]) => { if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) out.push([a, b]); })); return out; }"""


def many(store):
    i = standard.clean(store)
    for n in range(14):
        store.add("Requirement", f"VR.1.{n + 20}", f"Extra check {n}", "Look at it. Pass if it is there.", ["Verification Requirement"], links=[("verifies", i["r1"])])
    return i


async def test_only_the_direct_links_show(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "spider")
    await page.set_viewport_size({"width": 1366, "height": 900})
    middle = f.locator(".sp-mid")
    await expect(middle).to_contain_text("SR.1.1 Hands-free passage")
    await expect(f.get_by_role("button", name="verified by VR.1.1", exact=False)).to_be_visible()
    assert await f.locator(".sp", has_text="EX.1.1").count() == 0, "two links away, so it is not here"
    n = await f.locator(".sp-box[data-id]").count()
    await expect(f.get_by_role("status").filter(has_text="direct link")).to_contain_text(f"{n} direct links")


async def test_a_press_moves_to_the_neighbour_and_back(pages):  # noqa: F811
    page, f, _ = await pages(standard.clean, "spider")
    await page.set_viewport_size({"width": 1366, "height": 900})
    await f.locator(".sp-box", has_text="UN.1.1").click()
    await expect(f.locator(".sp-mid")).to_contain_text("UN.1.1")
    await expect(f.locator(".sp-box.from")).to_have_count(1)   # the one before is a neighbour now, and its own links are gone
    await expect(f.locator(".sp-box.from")).to_contain_text("SR.1.1")
    await expect(f.locator(".sp")).not_to_contain_text("VR.1.1")
    await f.locator(".sp-box", has_text="EX.1.1").click()
    await expect(f.get_by_role("navigation", name="The way here").get_by_role("button")).to_have_count(2)
    await f.get_by_role("button", name="Back to UN.1.1").click()
    await expect(f.locator(".sp-mid")).to_contain_text("UN.1.1")
    await expect(f.get_by_role("navigation", name="The way here").get_by_role("button")).to_have_count(1)


async def test_many_links_of_one_kind_stay_together(pages):  # noqa: F811
    page, f, js = await pages(many, "spider")
    await page.set_viewport_size({"width": 1366, "height": 900})
    await expect(f.locator(".sp-more")).to_have_count(1)
    await expect(f.locator(".sp-more")).to_contain_text("11 more checks")
    assert await js.evaluate(CROSS) == []
    await f.locator(".sp-more").click()
    await expect(f.locator(".sp-more")).to_have_count(0)
    assert await js.evaluate(CROSS) == []


async def test_what_is_missing_stands_among_the_links(pages):  # noqa: F811
    def bare(store):
        i = standard.clean(store)
        i["r9"] = store.add("Requirement", "SYS.1.4", "Cold", "The system shall work at 5 °C.", ["Environmental Requirement"], links=[("sourced by", i["sys"]), ("traced from", i["r1"]), ("satisfied by", i["keep"])])
        return i
    page, f, _ = await pages(bare, "spider")
    await f.locator(".sp-box", has_text="SYS.1.4").click()
    await expect(f.get_by_role("status").filter(has_text="missing")).to_be_visible()
    assert await f.locator(".sp-lack").count() == await f.locator(".sp-box").count() - await f.locator(".sp-box[data-id]").count()
    await f.locator(".sp-lack").get_by_text("Add check").click()
    await expect(f.locator("dialog.sheet[open]").get_by_role("heading", name="New check")).to_be_visible()


@pytest.mark.parametrize("width", [1366, 1024, 700])
@pytest.mark.parametrize("fill", [samples.chain, standard.faulty, standard.empty], ids=["older", "faulty", "empty"])
async def test_nothing_overlaps_for_any_item(pages, fill, width):  # noqa: F811
    page, f, js = await pages(fill, "spider")
    await page.set_viewport_size({"width": width, "height": 900})
    for _ in range(8):   # a walk from neighbour to neighbour
        assert await js.evaluate(CROSS) == []
        assert await js.evaluate("() => document.documentElement.scrollWidth - innerWidth") <= 1
        there = f.locator(".sp-box[data-id]:not(.from)")
        if not await there.count():
            break
        await there.last.click()
    await go(f, "overview")
