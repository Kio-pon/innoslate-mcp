"""The pages that put a stage beside the one it comes from: writing there, picking sources, and what reaches Innoslate."""
from __future__ import annotations

import re

import pytest
import samples
from playwright.async_api import expect
from page_list import go
from project_pages import pages, save  # noqa: F401
from test_project_pages import by_number, linked

# stage, the item it comes from (a key of the sample), the link Innoslate gets, what to write (a name first where the kind has names)
STEPS = [
    ("needs", "note", "traced from", ["Supervisors need a daily list of stops."]),
    ("requirements", "n1", "traced from", ["The system shall show the time of the last stop."]),
    ("system", "r1", "traced from", ["The system shall sample vibration 100 times a second."]),
    ("functions", "s1", "satisfies", ["Read the vibration", "Take a sample from the sensor."]),
    ("parts", "f1", "performs", ["Second sensor", "A spare on the other side of the machine."]),
    ("checks", "s1", "verifies", ["Stop the machine and time the alert."]),
    ("tests", "v1", "verifies", ["Response run", "Ten stops in a row."]),
    ("validation", "n1", "traced from", ["Supervisor trial", "One shift with two supervisors."]),
]


@pytest.mark.parametrize("stage, source, link, words", STEPS, ids=[s[0] for s in STEPS])
async def test_write_beside_the_source(pages, stage, source, link, words):  # noqa: F811
    def seed(store):
        ids = samples.chain(store)
        ids["note"] = store.add("Statement", "EX.1", "Shift interview", "Nobody could say how often the line stopped.")
        return ids
    page, f, _ = await pages(seed, stage)
    store, at, before = page.store, page.ids[source], set(page.store.E)
    await f.locator(f"[data-add='{at}']").click()
    for i, w in enumerate(words):
        await f.locator(".it.write").get_by_role("textbox").nth(i).fill(w)
    await f.locator(".it.write").get_by_role("button", name="Add", exact=True).click()
    await expect(f.locator(".it.write").get_by_role("textbox").first).to_have_value("")   # ready for the next one
    await expect(f.locator(".it.write").get_by_role("textbox").first).to_be_focused()
    await expect(f.locator(".grp", has=f.locator(f".src-card[data-id='{at}']")).locator(".it:not(.write)", has_text=words[0])).to_be_visible()
    await save(f)
    new = [e for i, e in store.E.items() if i not in before and words[-1] in e["description"]]
    assert len(new) == 1 and new[0]["number"]
    assert linked(store, new[0]["id"], link, at)


async def test_paste_many_and_pick_more_than_one_source(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "system")
    ids, s = page.ids, page.store
    await f.locator(f"[data-add='{ids['r3']}']").click()
    box = f.locator(".it.write")
    await box.get_by_role("textbox").fill("The system shall store each confirmation.\nThe system shall show the name.\tSR.1.2")
    await expect(box.get_by_role("button", name="Add 2 system requirements")).to_be_enabled()
    await box.get_by_role("button", name=re.compile("^(From|Pick the) ")).click()   # the pasted number wins over the group for its own line
    ask = f.locator("dialog.choose[open]")
    await ask.get_by_role("checkbox", name=re.compile("SR.1.1")).check()
    await ask.get_by_role("button", name="Done").click()
    await expect(box).to_contain_text("From SR.1.1, SR.1.3")
    await box.get_by_role("button", name="Add 2 system requirements").click()
    await box.get_by_role("button", name="Stop writing").click()
    await expect(f.locator(".it.brief", has_text="store each confirmation")).to_have_count(1)   # in full beside the first source, short beside the second
    await save(f)
    made = {e["description"]: e for e in s.E.values()}
    both, one = made["<p>The system shall store each confirmation.</p>"], made["<p>The system shall show the name.</p>"]
    assert all(linked(s, both["id"], "traced from", ids[k]) for k in ("r1", "r3"))
    assert linked(s, one["id"], "traced from", ids["r2"]) and not linked(s, one["id"], "traced from", ids["r3"])


async def test_link_what_is_there_and_take_a_link_away(pages):  # noqa: F811
    page, f, _ = await pages(samples.chain, "requirements")
    ids, s = page.ids, page.store
    await f.get_by_role("button", name="User needs with none (1)").click()
    await expect(f.locator(".src-card")).to_have_count(1)
    await f.get_by_role("button", name="Link stakeholder requirements to UN.1.4").click()
    ask = f.locator("dialog.choose[open]")
    await ask.get_by_role("checkbox", name=re.compile("SR.1.3")).check()
    await ask.get_by_role("button", name="Done").click()
    await f.get_by_role("button", name=re.compile(r"^All \(")).click()
    await f.locator(f".it:not(.brief)[data-id='{ids['r3']}']").get_by_role("button", name=re.compile("Change what")).click()
    await ask.get_by_role("checkbox", name=re.compile("UN.1.3")).uncheck()
    await ask.get_by_role("button", name="Done").click()
    await save(f)
    assert linked(s, ids["r3"], "traced from", ids["n4"]) and not linked(s, ids["r3"], "traced from", ids["n3"]) and not linked(s, ids["n3"], "traced to", ids["r3"])


async def test_every_line_ends_at_its_cards(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "requirements")
    for width in (1536, 1200):
        await page.set_viewport_size({"width": width, "height": 722})
        await js.wait_for_timeout(200)
        off = await js.evaluate("""() => [...document.querySelectorAll('.grp:has(.wires)')].flatMap(g => { const o = g.querySelector('.wires').getBoundingClientRect(), dots = [...g.querySelectorAll('.wires circle')].map(c => o.top + +c.getAttribute('cy'));
          return [...g.querySelectorAll('[data-line]')].filter(t => { const r = t.getBoundingClientRect(); return !dots.some(y => y >= r.top && y <= r.bottom); }).map(t => t.textContent.slice(0, 40)); })""")
        assert off == []
    await page.set_viewport_size({"width": 390, "height": 800})
    assert await js.evaluate("document.documentElement.scrollWidth <= innerWidth")


async def test_headings_from_a_word_file_are_no_requirements(pages):  # noqa: F811
    def seed(store):
        ids = samples.chain(store)
        ids["doc"] = store.add("Artifact", "", "Imported System Requirements", labels=["Requirements Document"])
        ids["head"] = store.add("Requirement", "3.7", "Safety Requirements", "Guidance: This paragraph specifies the safety requirements, if any.", links=[("sourced by", ids["doc"])])
        ids["real"] = store.add("Requirement", "3.7.1", "Guard", "The system shall stop the belt when the guard is open.", links=[("sourced by", ids["doc"]), ("decomposes", ids["head"])])
        return ids
    page, f, _ = await pages(seed, "system")
    await expect(f.get_by_role("button", name="All (4)")).to_be_visible()
    await f.get_by_role("button", name="As a list").click()
    await expect(f.locator(f".tr[data-id='{page.ids['real']}']")).to_be_visible()
    await expect(f.locator(f".tr[data-id='{page.ids['head']}']")).to_have_count(0)
    await expect(f.locator(".section-name")).to_have_text("3.7 Safety Requirements")
    await expect(f.locator(".doc-name")).to_have_count(2)   # one document after the other


async def test_the_story_lights_only_what_is_linked(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "story")
    ids = page.ids
    await f.get_by_role("button", name=re.compile("UN.1.1")).first.click()
    await f.locator(f".canvas [data-id='{ids['v1']}']").hover()
    lit = await js.evaluate("[...document.querySelectorAll('.canvas .card.on')].map(c => Number(c.dataset.id))")
    ends = {r["targetId"] for r in page.store.E[ids["v1"]]["rels"]}
    assert ids["v1"] in lit and ids["n1"] not in lit
    assert set(lit) - {ids["v1"]} <= ends, "only direct links, and no gap"


async def test_one_scroll_bar(pages):  # noqa: F811
    page, f, js = await pages(samples.big, "story")
    await f.get_by_role("button", name=re.compile("UN.1.1")).first.click()
    for view in ("story", "matrix"):
        if view == "matrix":
            await go(f, "matrix")
        await js.wait_for_timeout(200)
        assert await js.evaluate("document.documentElement.scrollHeight <= innerHeight + 1"), view
    assert await js.evaluate("getComputedStyle(document.getElementById('pages')).scrollbarWidth") == "none"
