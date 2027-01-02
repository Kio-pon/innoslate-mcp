"""The two pictures of the standard as pages: the process map, and the chain of one requirement."""
from __future__ import annotations

import re

import pytest
import samples
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_project_pages import by_number, linked
from test_standard import APP

# The boxes of the standard's picture, stage by stage, lane by lane.
MAP = {
    "1": ["List of Stakeholders", "Source Documents", "User Needs", "Stakeholder Requirements", "Verification Requirements against stakeholder requirements", "Context Diagram", "Scenarios", "High-Level Action Diagram"],
    "2": ["System Requirements", "Verification Requirements against system requirements", "Trade Study for system-level concept selection", "System Concept"],
    "3": ["Subsystem Requirements", "Verification Requirements against subsystem requirements", "Physical I/O Diagram of Subsystem Decomposition", "Trade Study to derive technical requirements",
          "Technical Requirements on the Physical I/O Diagram", "Trade Study for component selection", "Physical I/O Diagram with Selected Components", "Low-Level Action Diagrams"],
}


async def test_the_map_is_the_one_of_the_course(pages):  # noqa: F811
    page, f, _ = await pages(standard.clean, "map")
    await page.set_viewport_size({"width": 1366, "height": 1200})
    for stage, names in MAP.items():
        got = await f.locator(f".pm-stage[data-stage='{stage}'] .pm-name").all_text_contents()
        assert sorted(got) == sorted(names), stage
    assert await f.locator(".pm svg path[data-arrow]").count() == 18
    assert sorted(t for t in await f.locator(".pm svg text").all_text_contents()) == ["decomposition", "decomposition", "functional allocation"]
    assert await f.locator(".pm-pan").evaluate("n => n.scrollWidth - n.clientWidth") <= 1, "the whole map shows on a laptop"
    await expect(f.locator("#view")).not_to_contain_text("missing by then")   # the clean project owes nothing
    await expect(f.locator("[data-box=sr]")).to_contain_text("2 requirements")
    await f.locator("[data-box=sub] .pm-name").click()
    await expect(f.get_by_role("heading", name="Subsystem requirements", level=1)).to_be_visible()


async def test_a_box_says_what_is_missing_and_closes_it(pages):  # noqa: F811
    def bare(store):
        i = standard.clean(store)
        i["r9"] = store.add("Requirement", "SYS.1.4", "Cold", "The system shall work at 5 °C.", ["Environmental Requirement"], links=[("sourced by", i["sys"]), ("traced from", i["r1"]), ("satisfied by", i["keep"])])
        return i
    page, f, _ = await pages(bare, "map")
    await f.locator("[data-box=vr2]").get_by_role("button", name="1 missing").click()
    box = f.locator("dialog[open]")
    await expect(box).to_contain_text("SYS.1.4 Cold")
    await box.get_by_role("button", name="Add check: SYS.1.4 Cold").click()
    await expect(f.locator("dialog.sheet[open]").get_by_role("heading", name="New check")).to_be_visible()


@pytest.mark.parametrize("fill", [standard.empty, samples.chain, standard.faulty], ids=["empty", "older", "faulty"])
async def test_every_gap_due_by_a_gate_is_in_one_box_at_most(pages, fill):  # noqa: F811
    page, f, js = await pages(fill, "map")
    await js.evaluate(APP)   # gives the page's app to the next line, and leaves the page on Help
    twice = await js.evaluate("""() => { const seen = new Map(), out = []; for (const b of ProcessMap.boxes(app)) for (const x of b.lack) { const k = x.rule.id + ' ' + x.e.id; seen.has(k) ? out.push([k, seen.get(k), b.id]) : seen.set(k, b.id); } return out; }""")
    assert twice == []
    await go(f, "map")
    assert await f.locator(".pm-name").count() == 20


async def test_one_chain_is_the_picture_of_the_standard(pages):  # noqa: F811
    page, f, _ = await pages(standard.clean, "chain")
    await page.set_viewport_size({"width": 1366, "height": 1200})
    await f.get_by_label("Requirement or user need", exact=True).select_option(label="SUBSYS.1.2 Read range")
    await expect(f.get_by_role("status").filter(has_text="No gaps in this chain")).to_be_visible()
    want = {"source": "ART.1", "said": "EX.1.1", "need": "UN.1.1", "r1": "SR.1.1", "v1": "VR.1.1", "m1": "ACT.1.1", "r2": "SYS.1.1", "v2": "VR.2.1", "m2": "AST.1.1", "r3": "SUBSYS.1.2", "v3": "VR.3.2", "m3": "AST.1.1", "doc": "ART.4", "test": "TS.1.1.1"}
    for box, number in want.items():
        await expect(f.locator(f".ch [data-box={box}]")).to_contain_text(number)
    await expect(f.locator(".ch-box", has=f.get_by_role("heading", name="Selected component"))).to_contain_text("AST.1.1.1 Acme RX-9")
    words = await f.locator(".ch svg text").all_text_contents()
    assert set(words) == {"sourced by", "traced from", "verified by", "satisfied by"} and words.count("traced from") == 4
    # an interface requirement is met by a conduit, a functional one by a lane action
    await f.get_by_label("Requirement or user need", exact=True).select_option(label="SUBSYS.1.4 Crossing message")
    await expect(f.locator(".ch-box", has=f.get_by_role("heading", name="Conduit"))).to_contain_text("Crossing report")
    await f.get_by_label("Requirement or user need", exact=True).select_option(label="SUBSYS.1.3 Crossing storage")
    await expect(f.locator(".ch-box", has=f.get_by_role("heading", name="Lane action"))).to_contain_text("ACT.1.1.2.2")


async def test_a_gap_in_the_chain_is_closed_there(pages):  # noqa: F811
    def bare(store):
        i = standard.clean(store)
        i["b5"] = store.add("Requirement", "SUBSYS.1.5", "Start", "The record keeping shall start in 3 s.", ["Performance Requirement"], links=[("sourced by", i["sub"]), ("traced from", i["s2"]), ("satisfied by", i["keep"])])
        return i
    page, f, _ = await pages(bare, "chain")
    await f.get_by_label("Requirement or user need", exact=True).select_option(label="SUBSYS.1.5 Start")
    await expect(f.get_by_role("status").filter(has_text="3 gaps in this chain")).to_be_visible()
    for words in ("SUBSYS.1.5 has no check.", "SUBSYS.1.5 has a number with no source.", "SUBSYS.1.5 has no selected component."):
        await expect(f.locator(".ch")).to_contain_text(words)
    await f.get_by_role("button", name="Add check: SUBSYS.1.5 has no check").click()
    sheet = f.locator("dialog.sheet[open]")
    await sheet.locator(".main-text").fill("Start it ten times. Pass if each start takes 3 s or less.")
    await sheet.locator(".sheet-foot .main").click()
    await expect(f.get_by_role("status").filter(has_text="2 gaps in this chain")).to_be_visible()
    await save(f)
    n = by_number(page.store)
    assert linked(page.store, n["VR.3.5"]["id"], "verifies", page.ids["b5"])


@pytest.mark.parametrize("fill", [standard.empty, samples.chain, standard.faulty], ids=["empty", "older", "faulty"])
async def test_every_chain_of_any_project_opens(pages, fill):  # noqa: F811
    page, f, _ = await pages(fill, "chain")
    pick = f.get_by_label(re.compile("^Requirement( or user need)?$"))   # needs are on the list of a project on the standard
    if not await pick.count():
        await expect(f.get_by_role("heading", name="No requirements yet")).to_be_visible()
        return
    for n in range(await pick.locator("option").count()):
        await pick.select_option(index=n)
        await expect(f.locator(".ch [aria-current]")).to_have_count(1)
