"""What the design review of 30 December 2026 asked for: what was added is seen, and the way on is a button."""
from __future__ import annotations

import pytest
from playwright.async_api import expect

import samples
from page_list import EVERY, GO, go
from project_pages import pages  # noqa: F401
from test_page_list import ADD

CLEAR = "n => { const r = n.getBoundingClientRect(), bar = document.querySelector('#bar').offsetHeight, top = document.querySelector('#leave').getBoundingClientRect(); return bar > 0 && r.top >= top.bottom && r.bottom <= innerHeight - bar; }"


@pytest.mark.parametrize("size", [(1536, 722), (390, 844)])
@pytest.mark.parametrize("keyboard", [False, True])
async def test_a_new_item_is_seen_above_the_draft_bar(pages, size, keyboard):  # noqa: F811
    page, f, _ = await pages(samples.chain, "needs")
    await page.set_viewport_size({"width": size[0], "height": size[1]})
    if keyboard:
        await f.locator("#add").focus()
        await page.keyboard.press("Enter")
        await page.keyboard.type("Drivers need to know when a machine is free.")
        await f.get_by_role("dialog").get_by_role("button", name="Add user need", exact=True).focus()
        await page.keyboard.press("Enter")
    else:
        await f.locator("#add").click()
        await f.get_by_role("dialog").locator("textarea").first.fill("Drivers need to know when a machine is free.")
        await f.get_by_role("dialog").get_by_role("button", name="Add user need", exact=True).click()
    new = f.locator("#view [data-id^='new:']")
    await expect(new).to_have_count(1)
    assert await new.evaluate(CLEAR), "the new need is under a bar"
    await expect(new).to_have_class("tr arrived")


async def test_a_new_item_far_down_a_long_list_is_seen_too(pages):  # noqa: F811
    _, f, _ = await pages(samples.big, "needs")
    await f.locator("#add").click()
    await f.get_by_role("dialog").locator("textarea").first.fill("Drivers need to know when a machine is free.")
    await f.get_by_role("dialog").get_by_role("button", name="Add user need", exact=True).click()
    new = f.locator("#view [data-id^='new:']")
    await expect(new).to_have_count(1)
    assert await new.evaluate(CLEAR)


@pytest.mark.parametrize("bar", [False, True])
async def test_the_next_step_shows_without_scrolling(pages, bar):  # noqa: F811
    """The stepper is above it, so there is little room to spare on a small laptop."""
    page, f, js = await pages(samples.chain, "overview")
    await page.set_viewport_size({"width": 1536, "height": 722})
    if bar:
        await js.evaluate(ADD)
        await go(f, "needs")
        await go(f, "overview")
        await expect(f.locator("#bar")).to_be_visible()
    low = (await f.locator("#bar").bounding_box())["y"] if bar else 722
    for x in (f.locator(".next-first p").first, f.locator("#next-list .main")):
        box = await x.bounding_box()
        assert box["y"] + box["height"] <= low, "it is below the edge"


async def test_home_and_what_to_hand_in_name_the_same_gate(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "overview")
    gate = f.locator("#next-gate")
    await expect(gate).to_contain_text("Gate 2, week 6")
    ready = await gate.locator("p").nth(1).inner_text()
    await gate.get_by_role("button", name="View the list for gate 2").click()
    await expect(f.locator("#view")).to_contain_text(ready)


async def test_the_bars_on_in_numbers_can_be_seen(pages):  # noqa: F811
    page, f, _ = await pages(samples.chain, "measures")
    for width in (1536, 390):
        await page.set_viewport_size({"width": width, "height": 800})
        bars = f.locator(".gauge .stage-bar")
        assert await bars.count() > 5
        assert min([(await b.bounding_box())["width"] for b in await bars.all()]) > 60


async def test_recording_a_result_is_a_button_with_words(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "tests")
    await expect(f.get_by_role("button", name="Record result for TC.2").first).to_have_text("Record result")
    await go(f, "requirements")
    await expect(f.get_by_role("button", name="Download", exact=True)).to_be_visible()
    await expect(f.locator(".slot").first).to_have_text("Add stakeholder requirement")


async def test_the_later_steps_have_room_for_their_words(pages):  # noqa: F811
    """On a small laptop they stood beside their button in a column of one word."""
    page, f, _ = await pages(samples.chain, "overview")
    for width in (900, 1200, 1366):
        await page.set_viewport_size({"width": width, "height": 722})
        assert (await f.locator(".next-rest .next-copy").first.bounding_box())["width"] >= 180, width


async def test_a_pressed_filter_keeps_the_focus(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "requirements")
    await f.get_by_role("button", name="No check (1)").focus()
    await page.keyboard.press("Enter")
    assert await js.evaluate("document.activeElement.textContent") == "No check (1)"
    await expect(f.locator(".filter-tabs [aria-pressed=true]")).to_have_text("No check (1)")


async def test_a_stage_page_names_the_same_next_step_as_home(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "overview")
    first = await f.locator(".next-first p").first.inner_text()
    await go(f, "tests")
    await expect(f.locator("#next-here")).to_contain_text(f"Next here: {first}.")
    await go(f, "parts")   # Home calls this stage complete
    await expect(f.locator("#next-here")).to_contain_text("Nothing missing here. Next: Subsystem requirements")


async def test_an_empty_stage_page_has_one_filled_button(pages):  # noqa: F811
    _, f, _ = await pages(samples.empty, "needs")
    await expect(f.locator("#view .main")).to_have_count(1)
    await expect(f.locator("#view .main")).to_have_text("Add first user need")


async def test_a_page_with_no_scenario_yet_shows_one_and_a_place_for_it(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "scenarios")
    side = f.locator(".its").filter(has_text="Example:")
    await expect(side).to_have_count(1)
    await side.get_by_role("button", name="Add scenario").click()
    await expect(f.locator(".it.write")).to_be_visible()


async def test_after_a_save_nothing_else_is_asked(pages):  # noqa: F811
    page, f, _ = await pages(samples.chain, "needs")
    await f.locator("#add").click()
    await f.get_by_role("dialog").locator("textarea").first.fill("Drivers need to know when a machine is free.")
    await f.get_by_role("dialog").get_by_role("button", name="Add user need", exact=True).click()
    await f.locator("#save").click()
    box = f.get_by_role("dialog", name="Preview and save")
    lines = await box.locator(".list li").count()
    await box.get_by_role("button", name="Save to Innoslate").click()
    await expect(box.get_by_role("heading", name="Saved", exact=True)).to_be_visible()
    assert await box.locator(".list li").count() == lines   # what was saved can still be read
    assert await box.locator(".acts button:visible").all_text_contents() == ["Done"]
    await expect(box.locator("#save-next")).to_be_hidden()


async def test_the_draft_bar_comes_up_once(pages):  # noqa: F811
    _, f, js = await pages(samples.chain, "needs")
    await js.evaluate("() => { window.ran = []; document.addEventListener('animationstart', e => ran.push(e.animationName)); }")
    for words in ("Drivers need a free machine.", "Guards need a quiet night."):
        await f.locator("#add").click()
        await f.locator("dialog[open]").locator("textarea").first.fill(words)
        await f.locator("dialog[open]").get_by_role("button", name="Add user need", exact=True).click()
        await expect(f.locator(".arrived")).to_have_count(1)
    await f.locator(".filter-tabs button").nth(1).click()
    await js.wait_for_timeout(300)
    ran = await js.evaluate("ran")
    assert ran.count("came") == 1 and ran.count("opened") == 2, ran


async def test_only_the_line_of_a_new_link_is_drawn(pages):  # noqa: F811
    _, f, js = await pages(samples.chain, "requirements")
    await expect(f.locator(".wires path").first).to_be_attached()
    await js.evaluate("() => { window.ran = []; document.addEventListener('animationstart', e => ran.push(e.animationName)); }")
    await f.get_by_role("button", name="Link stakeholder requirements to UN.1.4").click()
    box = f.get_by_role("dialog")
    await box.locator("label", has_text="SR.1.3").click()
    await expect(box).to_contain_text("Picked: SR.1.3")
    await box.get_by_role("button", name="Done").click()
    await js.wait_for_timeout(600)
    ran = await js.evaluate("ran")
    assert ran.count("drawn") >= 1
    assert await f.locator(".wires path.drawn").count() <= 1


async def test_nothing_moves_for_who_asked_for_less_motion(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "needs")
    await page.emulate_media(reduced_motion="reduce")
    await js.evaluate("() => { window.ran = []; document.addEventListener('animationstart', e => ran.push(e.animationName)); }")
    await f.locator("#add").click()
    await f.locator("dialog[open]").locator("textarea").first.fill("Drivers need a free machine.")
    await f.locator("dialog[open]").get_by_role("button", name="Add user need", exact=True).click()
    await expect(f.locator(".arrived")).to_have_count(1)
    await js.wait_for_timeout(300)
    assert not {"came", "opened", "drawn"} & set(await js.evaluate("ran"))
    assert await f.locator(".arrived").evaluate(CLEAR)


async def test_a_result_has_one_colour_and_one_word_everywhere(pages):  # noqa: F811
    _, _, js = await pages(samples.chain, "measures")
    said = await js.evaluate("['Blocked', 'In Progress', 'Not Run'].map(s => { const n = Kit.statusText(s); return [n.className, n.textContent]; })")
    assert said == [["status warn", "Blocked"], ["status quiet", "In progress"], ["status quiet", "Not run"]]


# ------------------------------------------------------------ the stress review of 30 December 2026, by the number of its finding

def one_source(store) -> dict:
    """One need, and nothing else that a validation could come from."""
    doc = store.add("Artifact", "UN.1", "User Needs Document", labels=["Requirements Document"])
    return {"need": store.add("Statement", "UN.1.1", "Know when a machine stops", "Supervisors need to know when a machine stops.", links=[("sourced by", doc)])}


def unchecked(store) -> dict:
    """The chain, with two checks nobody has run: one of a stakeholder requirement, one of a system requirement."""
    i = samples.chain(store)
    i["user"] = store.add("Requirement", "VR.1.3", "Ask who confirmed", "Look at one alert. Pass if the name is there.", ["Inspection"], links=[("sourced by", i["vr"]), ("verifies", i["r3"])])
    i["inner"] = store.add("Requirement", "VR.1.4", "Time the detection", "Stop one machine. Pass if it is seen in 2 seconds.", ["Test"], links=[("sourced by", i["vr"]), ("verifies", i["s1"])])
    return i


async def test_7_the_add_button_takes_the_only_source(pages):  # noqa: F811
    page, f, _ = await pages(one_source, "requirements")
    await f.locator("#add").click()
    await expect(f.locator(".it.write")).to_contain_text("From UN.1.1")
    await page.keyboard.type("The system shall alert the supervisor when a machine stops.")
    await f.locator(".it.write").get_by_role("button", name="Add", exact=True).click()
    await expect(f.locator("#view [data-id^='new:']")).to_have_count(1)
    await expect(f.locator("#view")).not_to_contain_text("Not linked to any user need yet")


async def test_7_an_item_linked_to_nothing_is_said_in_orange(pages):  # noqa: F811
    page, f, _ = await pages(samples.chain, "validation")
    await f.locator("#add").click()
    await expect(f.locator(".it.write .it-foot .line.warn")).to_have_text("Pick the user need this comes from")
    await page.keyboard.type("One shift with two supervisors")
    await f.locator(".it.write").get_by_role("button", name="Add", exact=True).click()
    await expect(f.locator(".it.write > .line.warn")).to_have_text("Added one, but not linked to any user need yet.")


async def test_8_the_button_says_validation_when_it_adds_one(pages):  # noqa: F811
    page, f, _ = await pages(unchecked, "gaps")
    await f.locator("#gp-due-5").click()
    for item, one in (("user", "validation"), ("inner", "test")):
        b = f.locator(f"#gp-fix-B11-{page.ids[item]}")
        await expect(b).to_have_text(f"Add {one}")
        await b.click()
        d = f.get_by_role("dialog", name=f"New {one}")
        await expect(d.get_by_role("heading", name=f"New {one}")).to_be_visible()
        await d.get_by_role("button", name="Close").click()
        await expect(f.get_by_role("dialog")).to_have_count(0)   # it takes a moment to leave


async def test_9_a_link_shows_once_in_the_form(pages):  # noqa: F811
    page, f, _ = await pages(unchecked, "gaps")
    await f.locator("#gp-due-5").click()
    await f.locator(f"#gp-fix-B11-{page.ids['inner']}").click()
    d = f.get_by_role("dialog")
    await expect(d.locator(".linked li", has_text="VR.1.4")).to_have_count(1)
    await expect(d.locator(".field", has=f.locator(".linked li", has_text="VR.1.4")).locator(".flabel").first).to_have_text("Covers")


async def test_10_the_warning_names_the_field_on_the_form(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "requirements")
    await f.get_by_role("button", name="Open SR.1.1 Alert within 5 seconds").click()
    await f.locator("#item-edit").click()
    d = f.get_by_role("dialog")
    await d.get_by_label("Why? (or where this number comes from)").fill("")
    await expect(d.locator(".issues")).to_contain_text('Check: Say under "Why?" where "5 seconds" comes from. If nobody knows yet, write TBD.')


async def test_11_a_number_out_of_range_is_named_and_marked(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "risks")
    await f.get_by_role("button", name="Edit R.1 Late alerts when Wi-Fi drops").click()
    d = f.get_by_role("dialog")
    p = d.get_by_label("Probability (%)")
    await p.fill("140")
    await d.get_by_role("button", name="Save to draft").click()
    await expect(d.get_by_role("alert")).to_have_text("Probability (%) must be between 0 and 100.")
    await expect(p).to_be_focused()
    await expect(p).to_have_attribute("aria-invalid", "true")
    await p.fill("40")
    assert await p.get_attribute("aria-invalid") is None and not await d.locator("[role=alert]").text_content()
    await d.get_by_role("button", name="Save to draft").click()
    await expect(d).to_have_count(0)


@pytest.mark.parametrize("size", [(1536, 722), (390, 844)])
async def test_12_what_has_the_focus_in_a_form_is_not_cut_off(pages, size):  # noqa: F811
    page, f, js = await pages(samples.chain, "requirements")
    await page.set_viewport_size({"width": size[0], "height": size[1]})
    await f.get_by_role("button", name="Open SR.1.1 Alert within 5 seconds").click()
    await f.locator("#item-edit").click()
    cut = await js.evaluate("""async () => {
      const box = document.querySelector('.sheet-body'), out = [];
      for (const x of box.querySelectorAll('input, select, textarea, button, summary')) {
        if (!x.checkVisibility()) continue; box.scrollTop = 0; x.focus(); await new Promise(requestAnimationFrame);
        const a = x.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.height < b.height - 40 && (a.bottom + 4 > b.bottom || a.top < b.top)) out.push(x.getAttribute('aria-label') || x.labels?.[0]?.textContent || x.textContent);
      } return out; }""")
    assert not cut


async def test_13_an_automatic_name_stops_with_the_sentence(pages):  # noqa: F811
    _, _, js = await pages(samples.empty, "needs")
    for words, name in (("Stop one machine and time the alert. Pass if it arrives within 5 seconds.", "Stop one machine and time the alert"),
                        ('"I only find out a machine stopped when somebody calls me."', "I only find out a machine stopped"),
                        ('Show "Stopped" on the screen', 'Show "Stopped" on the screen'),
                        ("The system shall list the last 10 trial stops within 1 second.", "List the last 10 trial stops")):
        assert await js.evaluate("t => connector.shortName(t)", words) == name


async def test_14_a_column_without_a_number_shows_its_whole_name(pages):  # noqa: F811
    def fill(store):
        i = samples.chain(store)
        store.add("Requirement", "", "No number at all", "The system shall keep each alert.", ["Functional Requirement"], links=[("sourced by", i["sr"]), ("traced from", i["n4"])])
        return i
    _, f, js = await pages(fill, "matrix")
    await f.locator("#pair").select_option("1")   # the stakeholder requirements are its columns
    names = f.locator(".mx-top span", has_text="No number at all")
    await expect(names).to_have_count(1)
    assert await names.evaluate("n => { const r = document.createRange(); r.selectNodeContents(n); const a = r.getBoundingClientRect(), b = n.getBoundingClientRect(); return a.height <= b.height + 1 && a.width <= b.width + 1; }")


async def test_25_connections_ask_for_parts_first(pages):  # noqa: F811
    def fill(store):
        i = one_source(store)
        store.add("Action", "F.1", "Detect a stop", "Compare the vibration with the limit.", ["Function"], links=[("satisfies", store.add("Requirement", "SYS.1.1", "Detect a stop", "The system shall detect a machine stop within 2 seconds.", ["Functional Requirement"]))])
        return i
    _, f, _ = await pages(fill, "connections")
    await expect(f.locator("#view")).to_contain_text("Add two parts first so you can connect them.")
    await expect(f.get_by_role("button", name="Go to parts")).to_be_visible()


async def test_a_short_comment_on_home_takes_one_line(pages):  # noqa: F811
    """Every line there pushes "Do this next" down."""
    def fill(store):
        i = samples.chain(store)
        store.comments = [{"id": 801, "entityId": i["n1"], "projectId": 42, "resolved": False, "createdBy": "instructor", "modifiedBy": "instructor", "created": 1_798_000_000_000, "modified": 1_798_000_000_000, "description": "<p>Name the machine.</p>"}]
        return i
    page, f, js = await pages(fill, "overview")
    await page.set_viewport_size({"width": 1536, "height": 722})
    row = f.locator("#comments [data-comment]")
    await expect(row).to_contain_text("Name the machine.")
    for name in ("Reply to", "Resolve"):
        await expect(row.get_by_role("button", name=name)).to_be_visible()
    assert (await row.bounding_box())["height"] <= 50
    assert await f.locator("#next-list .main").evaluate("b => b.getBoundingClientRect().bottom <= innerHeight"), "the next step is below the first screen"


async def test_5_a_test_nobody_has_run_is_a_next_step(pages):  # noqa: F811
    def fill(store):
        i = one_source(store)
        i["check"] = store.add("Requirement", "VR.1.1", "Time an alert", "Stop one machine. Pass if the alert is there in 5 seconds.", ["Test"], links=[("verifies", store.add("Requirement", "SYS.1.1", "Detect a stop", "The system shall detect a machine stop within 2 seconds.", ["Functional Requirement"]))])
        store.add("Test Case", "TC.1", "Alert time after a stop", "Follow the check.", attrs={"Status": "Not Run"}, links=[("verifies", i["check"])])
        return i
    _, f, _ = await pages(fill, "tests")
    await expect(f.locator("#next-here")).to_contain_text("Record the result of TC.1 Alert time after a stop.")
    await f.locator("#next-here").get_by_role("button", name="Record result").click()
    await expect(f.get_by_role("dialog")).to_contain_text("TC.1")


async def test_6_a_context_diagram_is_not_a_part(pages):  # noqa: F811
    """It is an asset in Innoslate like a part, and Home itself asks for two. The first real part is still the first."""
    def fill(store):
        i = one_source(store)
        i["sys"] = store.add("Requirement", "SYS.1.1", "Detect a stop", "The system shall detect a machine stop within 2 seconds.", ["Functional Requirement"])
        i["job"] = store.add("Action", "F.1", "Detect a stop", "Compare the vibration with the limit.", ["Function"], links=[("satisfies", i["sys"])])
        i["today"] = store.add("Asset", "OCD.1", "Context Diagram for As-is Architecture", "")
        i["later"] = store.add("Asset", "OCD.2", "Context Diagram for To-be Architecture", "")
        i["who"] = store.add("Asset", "EXT.1", "Supervisor", "Walks the floor.", links=[("decomposes", i["today"])])
        return i
    _, f, _ = await pages(fill, "parts")
    await expect(f.locator(".filter-tabs button").first).to_have_text("All (1)")
    await expect(f.locator("#view")).not_to_contain_text("OCD.")
    await go(f, "gaps")
    for n in (2, 3, 4, 5):
        await f.locator(f"#gp-due-{n}").click()
        await expect(f.locator(".gp-list")).not_to_contain_text("OCD.")
    await go(f, "check")
    await expect(f.locator("#view")).to_contain_text("has no source")
    await expect(f.locator("#view")).not_to_contain_text("OCD.")
    await go(f, "overview")
    await expect(f.locator("#next-list")).not_to_contain_text("OCD.")
    await go(f, "diagrams")   # what is on it is still drawn there
    await expect(f.locator("#view")).to_contain_text("Context Diagram for As-is Architecture")
    await go(f, "functions")
    await f.get_by_role("button", name="Open F.1 Detect a stop").first.click()
    await f.locator("#item-add").get_by_role("button", name="Add part", exact=True).click()
    d = f.get_by_role("dialog", name="New part")
    assert not (await d.get_by_label("Number", exact=True).input_value()).startswith("OCD")


async def test_a_page_has_one_filled_button_at_most(pages):  # noqa: F811
    """Also when the project is empty, where a page has a button of its own in the middle."""
    _, f, js = await pages(samples.empty, "overview")
    two = []
    for name in await js.evaluate(EVERY):
        await js.evaluate(GO, name)
        await js.wait_for_timeout(60)
        said = await js.evaluate("[...document.querySelectorAll('#view .main')].filter(b => b.checkVisibility()).map(b => b.textContent)")
        if len(said) > 1:
            two.append((name, said))
    assert not two


async def test_header_buttons_start_beside_the_title(pages):  # noqa: F811
    """They used to sit lower the longer the line under the title was."""
    page, f, js = await pages(samples.chain, "needs")
    await page.set_viewport_size({"width": 1536, "height": 722})
    for view in ("needs", "review", "matrix", "guide"):
        await js.evaluate("v => dispatchEvent(new PopStateEvent('popstate', { state: { view: v, params: {} } }))", view)
        await expect(f.locator(f"#view[data-view={view}] > header h1")).to_be_visible()
        gap = await js.evaluate("() => { const h = document.querySelector('#view > header'), y = x => x.getBoundingClientRect().top; return y([...h.children].at(-1)) - y(h.querySelector('h1')) }")
        assert abs(gap) <= 10, f"{view}: the buttons start {gap} px from the title"
    row = f.locator(".path li", has_text="Stakeholder requirements")
    tops = await row.evaluate("li => { const y = n => { const r = document.createRange(); r.selectNodeContents(n); return r.getClientRects()[0].top }; return [y(li.querySelector('.open')), y(li.querySelector('p'))] }")
    assert abs(tops[0] - tops[1]) <= 6, tops


async def test_a_change_is_a_button_and_a_way_is_underlined_words(pages):  # noqa: F811
    """The first word of a text button tells which of the two it is, on every page."""
    _, _, js = await pages(samples.chain, "overview")
    look = """words => words.map(w => OverviewUI.plainBtn(w, null, undefined, true).className)"""
    assert set(await js.evaluate(look, ["Show all", "Open action diagram", "All user needs", "From SR.1.1", "Keep editing", "Not now", "Check the project"])) == {"plain"}
    assert set(await js.evaluate(look, ["Add test", "Link a source", "Resolve", "Reply", "Set limit", "Make a round", "Pick a person and a date", "Remove from draft", "Disconnect Jira"])) == {"does"}
