"""Pages that say what a project still owes, beside the sentences of the standard: in the clean project, in the empty template, with one fault, and in an older project."""
from __future__ import annotations

import pytest
import samples
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_standard import APP

WORK = "() => Object.fromEntries(Handin.work(app).flatMap(([, l]) => l).map(d => [d.id, { state: d.state, gaps: d.gaps.map(x => x.text), have: d.have.map(h => h[0]) }]))"
KINDS = "() => Object.fromEntries(Object.entries(ProcessMap.studiesFor(app.ctx.g, app.ctx.S)).map(([k, l]) => [k, l.map(e => e.number)]))"
BOXES = "() => Object.fromEntries(ProcessMap.boxes(app).map(b => [b.id, [b.words, b.lack.length, b.owes?.left ?? 0]]))"


async def read(pages, fill):
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    return page, f, js, await js.evaluate(WORK)


async def test_a_project_with_everything_owes_nothing(pages):  # noqa: F811
    page, f, js, work = await read(pages, standard.handed_in)
    assert {k: v["gaps"] for k, v in work.items() if v["gaps"]} == {"3.1": ["1 main function has no steps inside"]}   # ACT.1.2.1 is a step of the system, and nobody has opened it. ACT.1 and the loader's step are not counted
    boxes = await js.evaluate(BOXES)
    assert all(lack == owes == 0 for _, lack, owes in boxes.values()), boxes
    assert boxes["context"][0] == "2 diagrams" and boxes["people"][0] == "2 stakeholders" and boxes["ts2"][0] == "2 documents" and boxes["ts3"][0] == "1 study"
    await go(f, "map")
    assert await f.locator(".pm-stage header").get_by_text("Nothing missing").count() == 3


# ---------- context diagrams, stakeholders ----------
async def test_the_empty_template_asks_for_both_context_diagrams_and_a_stakeholder(pages):  # noqa: F811
    page, f, js, work = await read(pages, standard.template_only)
    assert work["1.2"]["gaps"][0] == "The two context diagrams are not drawn yet" and work["1.2"]["state"] == "none"
    assert "No stakeholders listed yet" in work["1.1"]["gaps"]
    await go(f, "map")
    box = f.locator("[data-box=context]")
    await expect(box).to_contain_text("None yet")
    await expect(box.get_by_role("button", name="2 to draw: Context Diagram")).to_be_visible()
    await expect(f.locator(".pm-stage[data-stage='1'] header")).to_contain_text("2 context diagrams to draw")
    await expect(f.locator(".pm-stage[data-stage='1'] header")).not_to_contain_text("Nothing missing")


async def test_one_context_diagram_is_not_two(pages):  # noqa: F811
    def one(store):
        i = standard.clean(store)
        for a, b in ((i["today"], i["loader"]), (i["loader"], i["today"])):
            store.E[a]["rels"] = [r for r in store.E[a]["rels"] if r["targetId"] != b]
        store.E[i["sd"]]["description"] = ""
        return i
    page, f, js, work = await read(pages, one)
    assert "One of the two context diagrams is not drawn yet" in work["1.2"]["gaps"] and work["1.2"]["state"] == "part"
    assert "No stakeholders listed yet" in work["1.1"]["gaps"], "a person drawn as a part is no entry on the list"
    boxes = await js.evaluate(BOXES)
    assert boxes["context"] == ["1 diagram", 0, 1] and boxes["people"][0] == "0 stakeholders"
    await go(f, "context")
    await expect(f.locator("#next-here")).to_contain_text("Draw the context diagram")


# ---------- studies ----------
async def test_what_a_study_is_for(pages):  # noqa: F811
    """SYS.1.1 is sourced by the concept study, as the standard asks. SUBSYS.1.2 has its number from a report, SUBSYS.1.4 from a standard. The decision of the component study names the component."""
    page, f, js, work = await read(pages, standard.handed_in)
    assert await js.evaluate(KINDS) == {"concept": ["ART.2"], "sizing": ["ART.3", "ART.4"], "choosing": ["ART.5"]}
    assert work["2.2"]["gaps"] == work["3.4"]["gaps"] == work["3.7"]["gaps"] == []
    assert work["3.4"]["have"][0] == "2 documents behind a number"
    await go(f, "sizing")
    view = f.locator("#view")
    for words in ("Documents (2)", "ART.4 Sizing of the reader", "ART.3 ISO 18000-63:2021", "SUBSYS.1.2"):
        await expect(view).to_contain_text(words)
    await expect(view).not_to_contain_text("No study is linked")
    await go(f, "choosing")
    await expect(view).to_contain_text("ART.5 Choice of tag reader")
    await expect(view).not_to_contain_text("Not linked to")
    await go(f, "concept")
    await expect(view).to_contain_text("ART.2 Choice of system concept")
    await expect(view).not_to_contain_text("ART.5")
    await expect(view).not_to_contain_text("Not linked to")


async def test_no_study_and_a_decision_about_nothing(pages):  # noqa: F811
    page, f, js, work = await read(pages, standard.template_only)
    assert work["2.2"]["gaps"][0] == "No trade study for the concept yet" and work["3.7"]["gaps"][0] == "No trade study for a component yet"
    await go(f, "sizing")
    await expect(f.locator("#view")).to_contain_text("No number of a subsystem requirement has a document behind it yet")
    await go(f, "functions")
    await expect(f.locator("#view")).to_contain_text("Add scenarios first, so each function has something to link back to.")


async def test_a_decision_about_nothing_is_still_named(pages):  # noqa: F811
    page, f, _ = await pages(standard.faulty, "studies")
    await expect(f.locator("#view")).to_contain_text("Not linked to what it is about yet")   # DEC.18
    assert await f.get_by_text("Not linked to what it is about yet").count() == 1


# ---------- verification plan, files ----------
async def test_a_check_with_no_test_is_no_gap_before_gate_4(pages):  # noqa: F811
    def no_tests(store):
        i = standard.handed_in(store)
        for k in ("t1", "t2"):
            store.E[i[k]]["rels"] = [r for r in store.E[i[k]]["rels"] if r["relationId"] != store.rel["verifies"]]
            for e in store.E.values():
                e["rels"] = [r for r in e["rels"] if not (r["targetId"] == i[k] and r["relationId"] == store.rel["verified by"])]
        return i
    page, f, js, work = await read(pages, no_tests)
    for n in ("1.5", "2.4", "3.6"):
        assert work[n]["gaps"] == [] and work[n]["state"] == "done", n
    await go(f, "gaps")
    await f.locator("#gp-due-5").click()
    await expect(f.locator("#view")).to_contain_text("9 checks have no")   # due by the final architecture


async def test_reports_and_the_proposal_have_a_place(pages):  # noqa: F811
    page, f, js, work = await read(pages, standard.clean)
    assert [work[n]["state"] for n in ("2.5", "3.8", "3.9")] == ["none"] * 3
    assert work["2.5"]["gaps"] == ["No red-team critique yet"] and work["3.8"]["gaps"] == ["No design analysis report yet", "No bill of materials yet"] and work["3.9"]["gaps"] == ["No capstone proposal yet", "No project plan yet"]
    await js.evaluate("() => { app.state.handin = { gate: 4 }; app.go('handin'); }")
    await expect(f.locator("#view")).not_to_contain_text("Innoslate has no place for this")
    await f.locator("[data-id='3.8']").get_by_role("button", name="Add file: No bill of materials yet").click()
    box = f.locator("dialog.fl[open]")
    await box.locator("input[type=file]").set_input_files({"name": "parts.csv", "mimeType": "text/csv", "buffer": b"a,b"})
    await expect(box.get_by_label("What kind of file is it?")).to_have_value("report")
    await expect(box).to_contain_text("Saved as ART.5 Bill of materials")
    await box.get_by_role("button", name="Upload file").click()
    await expect(f.locator("[data-id='3.8']").get_by_role("button", name="ART.5 Bill of materials", exact=True)).to_be_visible()
    await expect(f.locator("[data-id='3.8'] .status")).to_have_text("Partly there")
    await f.locator("#gate-3").click()
    await expect(f.locator("[data-id='2.5']").get_by_role("button", name="Download blank tables")).to_be_visible()


async def test_a_report_without_its_label_is_named(pages):  # noqa: F811
    def bare(store):
        i = standard.handed_in(store)
        store.E[i["red"]]["labelIds"] = []
        return i
    _, _, _, work = await read(pages, bare)
    assert work["2.5"]["gaps"] == ["ART.6 Red-team critique does not have the label Report"]


# ---------- functions and levels ----------
async def test_a_function_meets_no_system_requirement(pages):  # noqa: F811
    page, f, js = await pages(standard.faulty, "guide")
    await js.evaluate(APP)
    i = page.ids
    adds = lambda e: js.evaluate("id => { app.go('item', { item: id }); return [...document.querySelectorAll('#item-add button')].map(b => b.textContent); }", e)  # noqa: E731
    assert "Add function" not in await adds(i["s1"]) and "Add function" not in await adds(i["r1"])
    assert "Add function" in await adds(i["b1"])
    await go(f, "system")
    await f.get_by_role("button", name="As a list").click()
    await expect(f.get_by_role("button", name="No subsystem (1)")).to_be_visible()   # SYS.1.32
    await expect(f.get_by_role("button", name="Link SYS.1.32 to the subsystem that meets it")).to_be_visible()
    assert await f.get_by_role("button", name="Add function for SYS").count() == 0
    await js.evaluate("() => app.go('matrix', { filter: 'functions-system' })")
    await expect(f.locator("#pair option:checked")).to_have_text("Functions vs. subsystem requirements")
    await expect(f.locator("#view")).not_to_contain_text("SYS.1.1 Detection rate")
    await go(f, "functions")
    await expect(f.locator("#next-here")).not_to_contain_text("Add a function for SYS")


async def test_an_old_link_to_a_system_requirement_still_shows(pages):  # noqa: F811
    def linked(store):
        i = standard.clean(store)
        store.link(i["st2"], "satisfies", i["s1"])
        return i
    page, f, js = await pages(linked, "guide")
    await js.evaluate(APP)
    await js.evaluate("id => app.go('item', { item: id })", page.ids["s1"])
    await expect(f.locator("#item-links")).to_contain_text("ACT.1.1.2 Note the crossing")


async def test_a_chosen_part_goes_in_a_subsystem_only(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    i = page.ids
    adds = lambda e: js.evaluate("id => { app.go('item', { item: id }); return [...document.querySelectorAll('#item-add button')].map(b => b.textContent); }", e)  # noqa: E731
    assert "Add chosen part" in await adds(i["read"]) and "Add subsystem" in await adds(i["ast"])
    for k in ("part", "loader"):
        assert "Add chosen part" not in await adds(i[k]), k


async def test_lists_say_which_level_and_hold_only_functions_of_the_system(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "all")
    for name, one in (("SYS.1.1 Detection rate", "System requirement"), ("SUBSYS.1.1 Item detection", "Subsystem requirement"), ("SUBSYS.1.2 Read range", "Technical requirement")):
        await expect(f.locator("[data-id]", has=f.get_by_role("button", name=f"Open {name}", exact=True)).locator("p.small").first).to_contain_text(one)
    await js.evaluate(APP)
    assert await js.evaluate("() => app.ctx.g.on('functions').map(e => e.number)") == ["ACT.1.1.2", "ACT.1.1.2.1", "ACT.1.1.2.2", "ACT.1.2.1"]
    await go(f, "functions")
    for words in ("Run the loading bay", "Carry an item through the door"):
        await expect(f.locator("#view")).not_to_contain_text(words)
    say = "() => { const was = { items: app.ctx.items.filter(e => !/^SUBSYS/.test(e.number)), drawn: new Set(), date: 0 }; return Past.compare(app, was).added.map(x => `${x.e.number} ${Past.what(x)}`); }"
    got = await js.evaluate(say)
    assert "SUBSYS.1.1 Subsystem requirement" in got and "SUBSYS.1.2 Technical requirement" in got


# ---------- numbers ----------
@pytest.mark.parametrize("status,said", [("Not Run", "0 of 2"), ("Failed", "0 of 2"), ("Passed", "2 of 2")])
async def test_only_a_validation_that_passed_counts(pages, status, said):  # noqa: F811
    def ran(store):
        i = standard.clean(store)
        store.add("Test Case", "TS.1.2.2", "A week with both", attrs={"Set Up": "The door.", "Expected Result": "Both use it.", "Status": status}, links=[("decomposes", i["g2"]), ("verifies", i["vr1"]), ("verifies", i["vr2"])])
        return i
    page, f, _ = await pages(ran, "measures")
    await expect(f.locator("#view")).to_contain_text(f"{said} user needs were validated with users")
    await expect(f.locator("#view")).to_contain_text("9 of 9 checks have a test or validation")
    await expect(f.locator("#view")).to_contain_text("3 of 3 system requirements belong to a subsystem")


# ---------- one chain ----------
async def test_a_chain_of_a_need_and_of_a_requirement_in_the_middle(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "story")
    pick = f.get_by_label("Requirement or user need", exact=True)
    await f.locator(f".track[data-need='{page.ids['n2']}']").click()
    await f.get_by_role("button", name="One chain", exact=True).click()
    await expect(pick.locator("option:checked")).to_have_text("UN.1.2 Clerk: see what left")   # the one that was open on the tab before
    for box, number in {"need": "UN.1.2", "r1": "SR.1.2", "r2": "SYS.1.2", "r3": "SUBSYS.1.3", "test": "TS.1.1.1"}.items():
        await expect(f.locator(f".ch [data-box={box}]")).to_contain_text(number)
    await expect(f.get_by_role("status").filter(has_text="No gaps in this chain")).to_be_visible()
    await expect(f.locator(".ch [data-box=need] .ch-last")).to_contain_text("student")
    await pick.select_option(label="SYS.1.1 Detection rate")
    await expect(f.locator(".ch [data-box=r3]")).to_contain_text("SUBSYS.1.2")
    await expect(f.locator(".ch [data-box=r2]")).not_to_contain_text("SYS.1.3")
    await expect(f.get_by_role("status").filter(has_text="No gaps in this chain")).to_be_visible()
    assert await pick.locator("option").count() == 2 + 2 + 3 + 4


async def test_a_chain_names_the_branch_that_stops(pages):  # noqa: F811
    def stops(store):
        i = standard.clean(store)
        i["s9"] = store.add("Requirement", "SYS.1.9", "Cold", "The system shall work at 5 °C.", ["Environmental Requirement"], links=[("sourced by", i["sys"]), ("traced from", i["r1"]), ("satisfied by", i["keep"])])
        i["n9"] = store.add("Statement", "UN.1.9", "Guard: see the door", "The guard can see the door.", links=[("sourced by", i["un"]), ("traced from", i["x1"])])
        return i
    page, f, _ = await pages(stops, "chain")
    pick = f.get_by_label("Requirement or user need", exact=True)
    await pick.select_option(label="SR.1.1 Hands-free passage")
    await expect(f.locator(".ch [data-box=r3]")).to_contain_text("SYS.1.9 has no subsystem requirement yet.")
    await pick.select_option(label="UN.1.9 Guard: see the door")
    await expect(f.get_by_role("status").filter(has_text="1 gap in this chain")).to_be_visible()
    await f.get_by_role("button", name="Add one: UN.1.9 has no stakeholder requirement yet").click()
    await expect(f.locator("dialog.sheet[open]").get_by_role("heading", name="New stakeholder requirement")).to_be_visible()


async def test_auto_number_is_not_for_an_approved_document(pages):  # noqa: F811
    _, f, _ = await pages(standard.clean, "screens")
    await expect(f.locator("#view")).to_contain_text('"Auto Number". Do not do this in an approved document.')


# ---------- an older project ----------
async def test_an_older_project_reads_as_before(pages):  # noqa: F811
    page, f, js, work = await read(pages, samples.chain)
    assert work["2.5"]["state"] == work["3.8"]["state"] == work["3.9"]["state"] == "own"
    assert not any("context diagram" in x for d in work.values() for x in d["gaps"])
    boxes = await js.evaluate(BOXES)
    assert "connection" in boxes["context"][0] and not any(b[2] for b in boxes.values())
    await go(f, "measures")
    await expect(f.locator("#view")).to_contain_text("have a function or part")
    await expect(f.locator("#view")).not_to_contain_text("have a test or validation")
    await js.evaluate("id => app.go('item', { item: id })", page.ids["s1"])
    await expect(f.locator("#item-add").get_by_role("button", name="Add function", exact=True)).to_be_visible()
    await go(f, "chain")
    pick = f.get_by_label("Requirement", exact=True)
    assert await pick.locator("optgroup").count() == 0 and await f.locator(".ch-last").count() == 0
    assert not [x for x in await pick.locator("option").all_text_contents() if x.startswith("UN.")]
