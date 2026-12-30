"""What changed since a milestone: rebuilt from Innoslate's history and its baselines, on the page and in the file for a gate."""
from __future__ import annotations

import io

import docx
from page_list import go
from project_pages import pages, save  # noqa: F401  the fixture
from samples import chain
from test_project_files import download

DAY = 86_400_000
GATE2 = 1_785_000_000_000   # 25 July 2026. Everything in the sample is older


def moved_on(store, baseline: bool = True) -> dict:
    """The sample after a gate: a baseline of the requirements document, then one thing of each sort happens."""
    i = chain(store)
    if baseline:
        store.baseline("Gate 2", i["sr"], GATE2)
        store.baseline("Gate 2", i["un"], GATE2 + 60_000)
    e = store.E
    store.rewrite(i["r1"], GATE2 + 3 * DAY, description="<p>The system shall alert the supervisor within 3 seconds of a machine stopping.</p>")
    store.rewrite(i["r1"], GATE2 + 5 * DAY, description="<p>The system shall alert the supervisor within 4 seconds of a machine stopping.</p>")
    store.rewrite(i["p1"], GATE2 + 4 * DAY, name="Vibration and sound sensor")
    store.rewrite(i["f2"], GATE2 + 4 * DAY, drawn=True)
    status = next(k for k, v in e[i["t2"]]["attrs"].items() if v == "Failed")
    store.rewrite(i["t2"], GATE2 + 6 * DAY, attrs={**e[i["t2"]]["attrs"], status: "Passed"})
    store.delete(i["risk"], GATE2 + 6 * DAY)
    i["new"] = store.add("Asset", "C.3", "Battery pack", "Keeps the sensor running for a day.", links=[("performs", i["f1"])])
    e[i["new"]]["created"] = GATE2 + 7 * DAY
    store.changes.insert(0, store.change(None, e[i["new"]], "student", GATE2 + 7 * DAY))
    return i


async def changes(frame):
    await frame.locator(".ch-say h2").wait_for()
    return " ".join((await frame.locator(".ch-say h2").inner_text()).split())


async def test_new_changed_and_removed_since_a_baseline(pages):  # noqa: F811
    page, frame, _ = await pages(moved_on, "handin")
    await frame.locator("[data-tab=changes]").click()
    assert await changes(frame) == "1 new, 4 changed and 1 removed since Gate 2, " + await frame.locator("body").evaluate(f"() => Kit.day({GATE2 + 60_000})")
    assert "SR.1 and UN.1 are compared with the baseline made by coach" in await frame.locator(".ch-say").inner_text() or "UN.1 and SR.1 are" in await frame.locator(".ch-say").inner_text()
    r1 = frame.locator(f'.row[data-id="{page.ids["r1"]}"]')
    assert await r1.locator("del").all_inner_texts() == ["5"] and await r1.locator("ins").all_inner_texts() == ["4"]   # the words that changed, across two changes
    risk = frame.locator(f'.row[data-id="{page.ids["risk"]}"]')
    assert "The Wi-Fi drops on the factory floor" in await risk.inner_text() and await risk.locator("button.open").count() == 0   # a deleted item still says what it was
    text = await frame.locator(".ch-lists").inner_text()
    assert "Battery pack" in text and "sound" in text and "It was drawn again" in text and "Passed" in text
    assert "SYS.1.1" not in text   # what did not change is not listed


async def test_without_a_baseline_a_day_does_and_says_who_can_make_one(pages):  # noqa: F811
    page, frame, _ = await pages(lambda s: moved_on(s, baseline=False), "handin")
    await frame.locator("[data-tab=changes]").click()
    await changes(frame)
    assert "no baseline yet" in await frame.locator("section[aria-label='Compare with']").inner_text()
    await frame.get_by_text("About this comparison").click()
    assert "Only the owner of the project can make one" in await frame.locator("details").inner_text()
    day = await frame.locator("body").evaluate(f"() => Past.isoDay({GATE2 + 5 * DAY})")
    await frame.get_by_label("Day").fill(day)
    await frame.get_by_label("Day").dispatch_event("change")
    await frame.locator(".ch-say h2", has_text="1 new").wait_for()
    assert (await changes(frame)).startswith("1 new, 2 changed and 1 removed since ")   # the function and the part were changed the day before
    r1 = frame.locator(f'.row[data-id="{page.ids["r1"]}"]')
    assert await r1.locator("del").all_inner_texts() == ["3"]   # as it was on that day, not as it was in the beginning


async def test_drafts_count_as_changes(pages):  # noqa: F811
    page, frame, inner = await pages(moved_on, "needs")
    version = page.store.E[page.ids["n1"]]["version"]
    await inner.evaluate("([id, version]) => { Draft.edit({ id, version }, { html: '<p>Supervisors need to know at once when a machine stops.</p>' }); }", [page.ids["n1"], version])
    await page.reload()   # the draft is kept, and read again
    page, frame, _ = await pages.again("handin")
    await frame.locator("#look, #gate-file").first.wait_for()
    await frame.locator("[data-tab=changes]").click()
    assert (await changes(frame)).startswith("1 new, 5 changed")
    assert "Your draft changes are in the list too" in await frame.locator(".ch-say").inner_text()


async def test_the_gate_file_starts_with_what_changed(pages):  # noqa: F811
    page, frame, _ = await pages(moved_on, "handin")
    await frame.locator("#gate-3").click()
    await frame.locator("#gate-file").click()
    box = frame.locator("dialog.hi-file")
    await box.get_by_text("1 new, 4 changed and 1 removed").wait_for()
    assert await box.get_by_label("What changed since the last milestone").is_checked()
    name, data = await download(page, lambda: box.get_by_role("button", name="Download Word").click())
    d = docx.Document(io.BytesIO(data))
    heads = [p.text for p in d.paragraphs if p.style.name == "Heading 1"]
    assert heads[0].startswith("What changed since Gate 2")
    table = next(t for t in d.tables if [c.text for c in t.rows[0].cells] == ["Number", "What it is", "What changed", "Before", "Now"])
    line = next(r for r in table.rows if r.cells[0].text == "SR.1.1")
    assert [r.text for r in line.cells[3].paragraphs[0].runs if r.font.strike] == ["5"] and [r.text for r in line.cells[4].paragraphs[0].runs if r.bold] == ["4"]
    assert any("Battery pack" in c.text for t in d.tables for r in t.rows for c in r.cells)
