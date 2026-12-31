"""Innoslate's own simulators under a thin bar of the dashboard, and the way back to the page as it was."""
from __future__ import annotations

import re

import pytest
import samples
from fake_innoslate import PASSWORD, USER
from playwright.async_api import expect
from project_pages import pages  # noqa: F401

SHOW = "([way, id, words]) => connector.show(`${new URLSearchParams(location.search).get('home').match(/^.*\\/p\\/\\d+/)[0]}/${way}/action/${id}`, words)"
WORDS = "Press the triangle on the left to start. One run of F.1 Detect a machine stop."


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


HOOK = """() => { window.log = []; const t = () => Math.round(performance.now()); addEventListener('scroll', () => log.push(['scroll', t(), scrollY, innerHeight, document.scrollingElement.scrollHeight])); addEventListener('resize', () => log.push(['resize', t(), scrollY, innerHeight, innerWidth])); addEventListener('popstate', () => log.push(['popstate', t(), scrollY]));
  const r = Element.prototype.replaceChildren; Element.prototype.replaceChildren = function (...a) { if (this.id === 'view') log.push(['redraw', t(), scrollY, new Error().stack.split('\\n').slice(2, 6).map(x => x.trim().slice(0, 30)).join('|')]); return r.apply(this, a); };
  const s = window.scrollTo; window.scrollTo = (...a) => { log.push(['scrollTo', t(), a.join()]); return s.apply(window, a); }; }"""


@pytest.mark.parametrize("n", range(8))
async def test_the_bar_and_back_as_it_was(pages, n):  # noqa: F811
    """The scroll place, the open item with what is typed in it, and the draft are there again. Innoslate can be used in between."""
    page, f, js = await pages(samples.big, "needs")
    home = page.url
    await js.evaluate(HOOK)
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
    first = await js.evaluate("[scrollY, innerHeight, innerWidth, document.scrollingElement.scrollHeight, document.querySelector('#view').dataset.view, Math.round(performance.now())]")
    await page.wait_for_timeout(1500)
    later = await js.evaluate("[scrollY, innerHeight, innerWidth, document.scrollingElement.scrollHeight, document.querySelector('#view').dataset.view]")
    assert first[0] == later[0] == top, (first, later, await js.evaluate("log"))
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


# ---------------------------------------------------------------- the window before a simulation

HOUR, FIVE = {"value": 1, "units": "HOURS"}, {"value": 5, "units": "SECONDS"}


def steps(store):
    """ACT.1 with four steps: one without a duration, one at exactly 1 hour, one with a time of its own, and a choice. ACT.2 has two timed steps and no choice."""
    i, a = samples.chain(store), store.add
    of = lambda **k: k  # noqa: E731
    i["act"] = a("Action", "ACT.1", "A machine stops at night")
    for k, n, name, attrs in [("a1", 1, "Measure the vibration", None), ("a2", 2, "Send the alert", of(Duration=HOUR)), ("a3", 3, "Read the alert", of(Duration=FIVE)), ("a4", 4, "Is it a real stop?", of(Duration=FIVE))]:
        i[k] = a("Action", f"ACT.1.{n}", name, attrs=attrs, links=[("decomposes", i["act"])])
    store.E[i["a4"]]["controlType"] = "OR"
    i["plain"] = a("Action", "ACT.2", "The weekly summary")
    for n in (1, 2):
        a("Action", f"ACT.2.{n}", f"Part {n} of the summary", attrs=of(Duration=FIVE), links=[("decomposes", i["plain"])])
    a("Action", "ACT.3", "Nothing in it yet")
    return i


def duration(page, item):
    prop = next(str(p["id"]) for p in page.store.schema["properties"] if p["name"] == "Duration" and p["classId"] == page.store.class_id["Action"])
    return page.store.E[item]["attrs"].get(prop)


async def asked(f, words):
    """Presses Simulate at a diagram in the list."""
    box = f.locator("#view :is(.dg-card, .row)").filter(has_text=words)
    await box.get_by_role("button", name="Simulate").click()
    d = f.locator("dialog.sm[open]")
    await expect(d).to_be_visible()
    return d


async def test_times_are_checked_typed_and_saved_before_a_run(pages):  # noqa: F811
    page, f, js = await pages(steps, "diagrams")
    d = await asked(f, "A machine stops at night")
    none, hour = d.locator("section").filter(has_text="1 step without a duration"), d.locator("section").filter(has_text="1 step at exactly 1 hour")
    await expect(none.locator("li")).to_have_count(1)
    await expect(none).to_contain_text("ACT.1.1 Measure the vibration")
    await expect(hour.locator("li")).to_have_count(1)
    await expect(hour).to_contain_text("ACT.1.2 Send the alert")
    await expect(d.locator("summary")).to_have_text("2 other steps with a duration")
    await expect(d.locator(".main")).to_have_text("Run it 100 times")   # there is a choice in it
    await expect(d).not_to_contain_text("one run is usually enough")
    box = d.get_by_label("Duration of ACT.1.1 Measure the vibration")
    await box.fill("-3")
    await box.press("Tab")
    await expect(d.locator(".bad:visible")).to_be_visible()
    assert await js.evaluate("Draft.size()") == 0
    await d.get_by_label("Unit for ACT.1.1 Measure the vibration").select_option("SECONDS")
    await box.fill("30")
    await box.press("Tab")
    await expect(d.locator(".bad:visible")).to_be_hidden()
    await expect(d.get_by_text("Your draft has changes to this diagram.")).to_be_visible()
    await expect(d.locator(".main")).to_have_text("Preview and save")
    assert duration(page, page.ids["a1"]) is None   # only in the draft
    await d.get_by_role("button", name="Preview and save").click()
    await f.get_by_role("button", name="Save to Innoslate").click()
    await f.get_by_role("heading", name="Saved", exact=True).wait_for()
    await f.get_by_role("button", name="Done", exact=True).click()
    assert duration(page, page.ids["a1"]) == {"value": 30, "units": "SECONDS"}
    await expect(d.get_by_text("Your draft has changes to this diagram.")).to_be_hidden()
    await expect(d.locator("section").filter(has_text="without a duration")).to_have_count(0)
    await d.get_by_role("button", name="Run it 100 times").click()
    await expect(bar(page)).to_contain_text("Press the triangle on the left to start. 100 runs of ACT.1 A machine stops at night.")
    assert page.url.endswith(f"/montecarlo/action/{page.ids['act']}")
    # somebody changes it below, and the window knows on the way back
    page.store.rewrite(page.ids["act"], 1_790_000_000_000, name="Renamed in Innoslate")
    await page.get_by_role("button", name="Back to the dashboard").click()
    await expect(d.get_by_role("heading", name="Simulate ACT.1 Renamed in Innoslate")).to_be_visible()
    await expect(d.get_by_role("button", name="Run it once")).to_be_enabled()


async def test_a_diagram_without_a_choice(pages):  # noqa: F811
    page, f, js = await pages(steps, "diagrams")
    d = await asked(f, "The weekly summary")
    await expect(d).to_contain_text("All 2 steps have a duration.")
    await expect(d).to_contain_text("one run is usually enough")
    await expect(d.locator(".main")).to_have_text("Run it once")
    await d.get_by_role("button", name="Run it once").click()
    await expect(bar(page)).to_contain_text("One run of ACT.2 The weekly summary.")
    assert page.url.endswith(f"/discrete/action/{page.ids['plain']}")


async def test_simulate_on_the_drawing_page(pages):  # noqa: F811
    """A step drawn a moment ago is named as missing, a duration typed for it survives the next change of the drawing, and a new diagram waits for a save."""
    page, f, js = await pages(steps, "diagrams")
    view = "(a) => dispatchEvent(new PopStateEvent('popstate', { state: { view: 'draw', params: { item: a, type: 'action' } } }))"
    empty = next(e["id"] for e in page.store.E.values() if e["name"] == "Nothing in it yet")
    await js.evaluate(view, empty)
    await f.get_by_role("button", name="Simulate").click()
    d = f.locator("dialog.sm[open]")
    await expect(d).to_contain_text("There are no steps in this diagram yet.")
    await expect(d.get_by_role("button", name=re.compile("Run it"))).to_have_count(0)
    await d.get_by_role("button", name="Close").click()

    async def drawn(name):
        await f.locator(".dw-stage").focus()
        await page.keyboard.press("s")
        await f.locator(".dw-name").fill(name)
        await page.keyboard.press("Enter")
        await expect(f.locator(".dw-name")).to_have_count(0)

    await drawn("Wake the guard")
    await f.get_by_role("button", name="Simulate").click()
    await expect(d.get_by_text("Your draft has changes to this diagram.")).to_be_visible()
    await d.get_by_label(re.compile("Duration of .*Wake the guard")).fill("2")
    await d.get_by_label(re.compile("Duration of .*Wake the guard")).press("Tab")
    await d.get_by_role("button", name="Close").click()
    await drawn("Call the guard")
    kept = await js.evaluate("Draft.data().create.map(c => [c.name, Object.values(c.attrs)])")
    assert sorted(kept) == [["Call the guard", []], ["Wake the guard", [{"units": "HOURS", "value": 2}]]]
    new = await js.evaluate("Draft.add({ classId: Kit.now().byId.get(%d).classId, number: 'ACT.9', name: 'Only here' })" % empty)
    await js.evaluate(view, new)
    await drawn("First step")
    await f.get_by_role("button", name="Simulate").click()
    await expect(d.get_by_text("This diagram is only in your draft.")).to_be_visible()
    await expect(d.get_by_role("button", name="Run it once")).to_be_disabled()
    await expect(d.get_by_role("button", name="Run it 100 times")).to_be_disabled()


async def test_a_double_click_on_the_way_back(pages):  # noqa: F811
    """The dashboard has "Back to Innoslate" where the bar has its button. And a run started right away waits until Innoslate is back where it was."""
    page, f, js = await pages(samples.chain, "functions")
    home = page.url
    await under(page, js)
    b = await page.get_by_role("button", name="Back to the dashboard").bounding_box()
    await page.mouse.click(b["x"] + 80, b["y"] + 18)
    await page.wait_for_timeout(150)
    await page.mouse.click(b["x"] + 80, b["y"] + 18)
    await under(page, js, "montecarlo")
    await expect(page.get_by_role("heading", name="Monte Carlo Simulator")).to_be_visible()
    await page.wait_for_timeout(600)
    await expect(bar(page)).to_be_visible()
    await page.go_back()
    await back(page)
    await page.wait_for_url(home)
