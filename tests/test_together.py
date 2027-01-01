"""Where two parts of the extension meet: the student picks the document, the standard gives the number, the link and the group of the test plan, and every page counts the result."""
from __future__ import annotations

import io
import re
import time

import openpyxl
import samples
import samples_standard as standard
from playwright.async_api import expect
from page_list import go
from project_pages import pages, save  # noqa: F401
from test_comments import on, review, row, write  # noqa: F401
from test_jira_tickets import door, ready, world  # noqa: F401
from test_project_files import download, excel, upload
from test_project_pages import by_number, linked
from test_standard import APP, labels

TESTS = ["Number", "Name", "What are the test steps?", "Covers"]


async def show(f, page_name: str) -> None:
    await go(f, page_name)


async def number_of(rows, i: int) -> str:
    return await rows.nth(i).get_by_label("Number").input_value()


# ------------------------------------------------------------ files

async def test_tests_from_a_file_land_in_their_group(pages):  # noqa: F811
    """No number: the next one of the group. A number of the other group: that group, and so a validation."""
    page, f, js = await pages(standard.clean, "tests")
    i, s = page.ids, page.store
    await upload(f, "runs.xlsx", excel([TESTS, ["", "Carry one item", "Walk through once.", "VR.2.1"], ["TS.1.1.7", "Carry a hundred", "Walk through a hundred times.", "VR.3.1"], ["TS.1.2.5", "A week with the loader", "Watch the loader work.", "VR.1.1"], ["", "Carry two items", "Walk through twice.", "VR.2.2"]]))
    rows = f.locator(".of-body > .of-rows > li")
    await expect(rows).to_have_count(4)
    assert [await number_of(rows, n) for n in range(4)] == ["TS.1.1.2", "TS.1.1.7", "TS.1.2.5", "TS.1.1.3"]
    await expect(rows.nth(2)).to_contain_text("Goes in TS.1.2 System Validation.")
    await f.get_by_role("button", name="Add 4 to draft").click()
    await save(f)
    n = by_number(s)
    for number, group, check in (("TS.1.1.2", "g1", "vs1"), ("TS.1.1.7", "g1", "vb1"), ("TS.1.2.5", "g2", "vr1"), ("TS.1.1.3", "g1", "vs2")):
        e = n[number]
        assert linked(s, e["id"], "decomposes", i[group]) and linked(s, e["id"], "verifies", i[check]) and len(e["rels"]) == 2, number
    await expect(f.locator("[data-page=tests] .n")).to_have_text("4")
    await expect(f.locator("[data-page=validation] .n")).to_have_text("2")


async def test_the_first_tests_of_a_project_come_from_a_file(pages):  # noqa: F811
    """There is no test plan yet, so it is made with the group, once for both groups. Each group has the name the student gave it."""
    page, f, js = await pages(standard.empty, "overview")
    await go(f, "tests")
    s = page.store
    await upload(f, "runs.xlsx", excel([TESTS[:3], ["", "Bench run", "Switch it on."], ["", "Yard run", "Take it outside."]]))
    window = f.locator("dialog.of-upload[open]")
    await window.get_by_role("button", name="Use several groups").click()
    split = f.locator("dialog.hm-split[open]")
    await split.get_by_role("checkbox", name=re.compile("Yard")).check()
    await split.get_by_label("What to call it").fill("Validation in the yard")
    await split.get_by_role("button", name="Move 1 test").click()
    await expect(split).to_contain_text('Leave "validation" out of the name.')   # the name decides what the group holds
    await split.get_by_label("What to call it").fill("Integration in the yard")
    await split.get_by_role("button", name="Move 1 test").click()
    await expect(window).to_contain_text("1 in TS.1.1 Development, Integration, Verification and 1 in TS.1.2 Integration in the yard.")
    await window.get_by_role("button", name="Add 2 to draft").click()
    await save(f)
    n = by_number(s)
    assert sorted(n) == ["TS.1", "TS.1.1", "TS.1.1.1", "TS.1.2", "TS.1.2.1"] and (n["TS.1"]["name"], n["TS.1.2"]["name"]) == ("Test Plan", "Integration in the yard") and "Test Suite" in labels(s, n["TS.1"])
    assert all(linked(s, n[g]["id"], "references", n["TS.1"]["id"]) and linked(s, n[g + ".1"]["id"], "decomposes", n[g]["id"]) for g in ("TS.1.1", "TS.1.2"))
    await show(f, "documents")   # the plan takes no test of its own: from here too it goes in a group
    await expect(f.locator(f".rows [data-id='{n['TS.1']['id']}']")).to_contain_text("2 tests and 2 groups")
    await f.get_by_role("button", name="Add test to TS.1 Test Plan").click()
    sheet = f.locator("dialog.sheet[open]")
    await sheet.locator("summary", has_text="More").click()
    await expect(sheet.get_by_label("Number", exact=True)).to_have_value("TS.1.2.2")
    await sheet.get_by_label("Test plan group").select_option(label="TS.1.1 Development, Integration, Verification")
    await expect(sheet.get_by_label("Number", exact=True)).to_have_value("TS.1.1.2")


async def test_a_file_follows_the_level_of_what_it_comes_from(pages):  # noqa: F811
    """A check goes in the plan of its level and a subsystem requirement in the document for those, unless the student says otherwise."""
    page, f, js = await pages(standard.clean, "checks")
    i, s = page.ids, page.store
    head = ["Number", "How will you check it, and what counts as a pass?", "Verifies"]
    lines = [["", "Ask the loader. Pass if nobody stops.", "SR.1.1"], ["", "Count the lines. Pass if ten are there.", "SYS.1.2"], ["", "Measure it. Pass at 4 m.", "SUBSYS.1.2"]]
    await upload(f, "checks.xlsx", excel([head, *lines]))
    window, rows = f.locator("dialog.of-upload[open]"), f.locator(".of-body > .of-rows > li")
    await expect(rows).to_have_count(3)
    assert [await number_of(rows, n) for n in range(3)] == ["VR.1.3", "VR.2.4", "VR.3.5"]
    await window.get_by_role("button", name="Add 3 to draft").click()
    await show(f, "system")
    await upload(f, "more.xlsx", excel([["Number", "System requirement", "Comes from"], ["", "The system shall print the list in 10 s.", "SR.1.2"], ["", "The record keeping shall keep 30 days of crossings.", "SYS.1.2"]]))
    await expect(rows).to_have_count(2)
    assert [await number_of(rows, n) for n in range(2)] == ["SYS.1.4", "SUBSYS.1.5"]
    await window.get_by_role("button", name="Add 2 to draft").click()
    await save(f)
    n = by_number(s)
    for number, home, rel, source in (("VR.1.3", "plan1", "verifies", "r1"), ("VR.2.4", "plan2", "verifies", "s2"), ("VR.3.5", "plan3", "verifies", "b2"), ("SYS.1.4", "sys", "traced from", "r2"), ("SUBSYS.1.5", "sub", "traced from", "s2")):
        assert linked(s, n[number]["id"], "sourced by", i[home]) and linked(s, n[number]["id"], rel, i[source]) and len(n[number]["rels"]) == 2, number


async def test_uploaded_parts_and_steps_sit_where_the_standard_puts_them(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "parts")
    i, s = page.ids, page.store
    window = f.locator("dialog.of-upload[open]")
    await upload(f, "parts.xlsx", excel([["Number", "Name", "Type"], ["", "Power supply", "Subsystem"], ["", "Yard manager", "Personnel"]]))
    await window.get_by_role("button", name="Add 2 to draft").click()
    await show(f, "functions")
    await upload(f, "steps.xlsx", excel([["Number", "Name", "What does this function do?", "Comes from"], ["", "Ring the bell", "Loud enough for the yard.", "ACT.1.2"]]))
    await window.get_by_role("button", name="Add 1 to draft").click()
    await save(f)
    n = by_number(s)
    assert linked(s, n["AST.1.3"]["id"], "decomposes", i["ast"]) and not n["EXT.2"]["rels"] and linked(s, n["ACT.1.2.2"]["id"], "decomposes", i["sc2"])


async def test_a_bare_list_is_known_by_its_numbers(pages):  # noqa: F811
    """Both the numbers of the standard and those of older projects, with no heading to help."""
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    kind = """rows => Office.read(new File([new TextEncoder().encode(rows.map(r => r.join(',')).join('\\n'))], 'list.csv'), app).then(r => r.kind)"""
    for want, numbers in {"functions": ("F.1", "F.2"), "tests": ("TC.1", "TC.2"), "parts": ("C.1", "C.2"), "validation": ("TS.1.2.8", "TS.1.2.9"), "scenarios": ("ACT.1.8", "ACT.1.9"), "system": ("SUBSYS.1.8", "SUBSYS.1.9"), "risks": ("R.1", "R.2")}.items():
        assert await js.evaluate(kind, [[n, "Something that takes a while to read"] for n in numbers]) == want, numbers
    assert await js.evaluate(kind, [["ACT.1.2.8", "Something that takes a while to read"], ["ACT.1.2.9", "Something else that takes a while"]]) == "functions"


# ------------------------------------------------------------ documents

async def test_a_second_user_needs_document_reaches_missing_links(pages):  # noqa: F811
    """Made on the Documents page and filled from there. Missing links counts it with the first one and can show it alone."""
    page, f, js = await pages(standard.clean, "documents")
    await f.get_by_role("button", name="New document", exact=True).click()
    box = f.locator("dialog.hm-new[open]")
    await box.get_by_label("Name").fill("Operator needs")
    await box.get_by_role("button", name="Add document").click()
    await f.get_by_role("button", name="Add user need to UN.2 Operator needs").click()
    sheet = f.locator("dialog.sheet[open]")
    await sheet.get_by_label("What do they need?").fill("The operator can hear the bell.")
    await sheet.get_by_role("button", name="Add user need").click()
    await save(f)
    await show(f, "gaps")
    await expect(f.locator("#gp-needs")).to_contain_text("1 of 3")   # two in the first document, and this one with no source
    await expect(f.locator(".gp-list [data-rule=A4]")).to_contain_text("UN.2.1")
    await f.locator("#gp-due-2").click()
    await expect(f.locator(".gp-list [data-rule=B1]")).to_contain_text("UN.2.1")
    await show(f, "docs")
    await expect(f.locator("[data-doc=needs]")).to_have_count(2)
    await expect(f.locator("[data-doc=needs]").nth(1)).to_contain_text("Yes, with 1 user need")


async def test_new_documents_keep_the_numbers_that_mean_a_level(pages):  # noqa: F811
    """VR.2 and VR.3 say which level they are for, so another document of checks never gets one of those by accident."""
    def one(store):
        standard.template(store)
        return {"plan1": store.add("Artifact", "VR.1", "Stakeholder Verification Requirements", labels=["Requirements Document"])}
    page, f, js = await pages(one, "documents")
    box = f.locator("dialog.hm-new[open]")

    async def start(what):
        await f.get_by_role("button", name="New document", exact=True).click()
        await box.get_by_label("What goes in it").select_option(label=what)
    await start("Checks of stakeholder requirements")
    await expect(box.get_by_label("Number")).to_have_value("VR.4")
    await box.get_by_label("Name").fill("Checks in the yard")
    await box.get_by_label("Number").fill("VR.2")
    await box.get_by_role("button", name="Add document").click()
    await expect(box.get_by_role("alert")).to_contain_text("VR.2 is for the checks of system requirements.")
    await box.get_by_label("Number").fill("VR.4")
    await box.get_by_role("button", name="Add document").click()
    await start("Checks of system requirements")
    await expect(box.get_by_label("Number")).to_have_value("VR.2")
    await box.get_by_role("button", name="Add document").click()
    await start("Tests and validation")   # one plan is all a project needs, and its name is how the pages know it
    await expect(box.get_by_label("Name")).to_have_value("Test Plan")
    await box.get_by_role("button", name="Add document").click()
    assert await js.evaluate("Draft.data().create.map(c => c.number + ' ' + c.name)") == ["VR.4 Checks in the yard", "VR.2 System Verification Requirements", "TS.1 Test Plan"]
    await f.get_by_role("button", name="New document", exact=True).click()
    await expect(box).to_contain_text("Tests don't need a new document.")
    assert not [o for o in await box.get_by_label("What goes in it").locator("option").all_inner_texts() if "est" in o and "equest" not in o and "takeholder" not in o]


async def test_a_new_group_from_the_form_and_a_move_between_groups(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    i, s = page.ids, page.store
    await js.evaluate(APP)
    await js.evaluate("id => app.create('validation', [app.ctx.g.byId.get(id)])", i["n1"])
    sheet = f.locator("dialog.sheet[open]")
    await sheet.get_by_label("Name", exact=True).fill("One day in the yard")
    await sheet.locator("summary", has_text="More").click()
    await sheet.get_by_label("Test plan group").select_option(label="New group: TS.1.3 System Validation 2")
    await sheet.get_by_label("What to call it").fill("Yard trial")
    await sheet.get_by_role("button", name="Add validation").click()
    await expect(sheet.get_by_role("alert")).to_contain_text('Put "validation" in the name.')
    await sheet.get_by_label("What to call it").fill("System Validation in the yard")
    await expect(sheet.get_by_label("Number", exact=True)).to_have_value("TS.1.3.1")
    await sheet.get_by_role("button", name="Add validation").click()
    # an older test hung on the plan itself, or in the wrong group, can be put right
    await js.evaluate("id => app.edit(app.ctx.g.byId.get(id))", i["t2"])
    await sheet.locator("summary", has_text="More").click()
    await sheet.get_by_label("Test plan group").select_option(label="TS.1.3 System Validation in the yard")
    await sheet.get_by_role("button", name="Save to draft").click()
    await save(f)
    n = by_number(s)
    group = n["TS.1.3"]
    assert linked(s, group["id"], "references", i["plan"]) and linked(s, n["TS.1.3.1"]["id"], "decomposes", group["id"]) and linked(s, n["TS.1.3.1"]["id"], "verifies", i["vr1"])
    assert linked(s, i["t2"], "decomposes", group["id"]) and not linked(s, i["t2"], "decomposes", i["g2"]) and not linked(s, i["g2"], "decomposed by", i["t2"])


async def test_pasted_checks_go_by_level_until_the_student_picks(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "checks")
    await f.locator("#view").get_by_role("button", name="Add several").click()
    box = f.locator("dialog.several[open]")
    await box.get_by_label("Checks", exact=True).fill("Ask the loader.\tSR.1.1\nCount the lines.\tSYS.1.2")
    await expect(box.locator("li b")).to_have_text(["VR.1.3", "VR.2.4"])
    await expect(box).to_contain_text("1 in VR.1 Stakeholder Verification Requirements and 1 in VR.2 System Verification Requirements.")
    await box.get_by_label("Document").select_option(label="VR.3 Subsystem Verification Requirements")
    await expect(box.locator("li b")).to_have_text(["VR.3.5", "VR.3.6"])


async def test_the_page_of_one_document_does_not_pull_in_another_level(pages):  # noqa: F811
    """With only SYS.1 on screen a new requirement goes there, but one for a subsystem still goes with the subsystem requirements."""
    page, f, js = await pages(standard.clean, "guide")
    i = page.ids
    await js.evaluate(APP)
    await js.evaluate("id => { app.state.system = { filter: 'all', query: '', doc: String(id) }; app.go('system'); }", i["sys"])
    at = "links => { const d = Kit.form(app, { kind: 'system', links }), n = [...d.querySelectorAll('label')].find(l => l.textContent === 'Number').control.value; d.close(); return n; }"
    rel = page.store.rel["traced from"]
    assert await js.evaluate(at, []) == "SYS.1.4" and await js.evaluate(at, [{"rel": rel, "to": i["r1"]}]) == "SYS.1.4" and await js.evaluate(at, [{"rel": rel, "to": i["s1"]}]) == "SUBSYS.1.5"


# ------------------------------------------------------------ copies and evidence

async def test_what_is_handed_in_has_the_validation_and_the_evidence(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    i, s = page.ids, page.store
    await show(f, "handin")
    await f.locator("#gate-2").click()
    menu = f.locator("[data-id='1.5']").get_by_role("button", name=re.compile("^Download")).first

    async def table():
        await menu.click()
        await f.locator("[data-id='1.5']").get_by_role("button", name="Excel", exact=True).click()
    _, data = await download(page, table)
    cells = [[c.value for c in r] for r in openpyxl.load_workbook(io.BytesIO(data)).worksheets[0]]
    top = next(n for n, r in enumerate(cells) if r[0] == "Requirement")
    rows = [r for r in cells[top + 1:] if r[0]]
    assert [(r[0], r[2], r[5]) for r in rows] == [("SR.1.1", "VR.1.1", "TS.1.2.1 One night with the clerk"), ("SR.1.2", "VR.1.2", "TS.1.2.1 One night with the clerk")], "a stakeholder requirement is closed by a validation"

    await show(f, "documents")
    file = f.locator(f".drop [data-id='{i['report']}']")
    await expect(file).to_contain_text("Evidence for SUBSYS.1.2")
    await expect(f.locator(f".drop [data-id='{i['src']}']")).not_to_contain_text("Evidence for")   # a document taken from it is not what it proves
    # a teammate deletes the last file: its number is not given again
    gone = i["report"]
    for e in s.E.values():
        e["rels"] = [r for r in e["rels"] if r["targetId"] != gone]
    del s.E[gone]
    await js.evaluate(APP)
    await js.evaluate("() => app.load(true)")
    await expect(f.locator("#ov-status")).to_have_text("Project reloaded.")
    await show(f, "documents")
    await expect(file).to_have_count(0)
    await f.locator("#pick-file").set_input_files([{"name": n, "mimeType": "text/plain", "buffer": b"x"} for n in ("Sizing again.txt", "Photo.txt")])
    for n in ("Sizing again.txt", "Photo.txt"):
        await f.locator("dialog.fl[open]").get_by_role("group", name=n).get_by_label("What kind of file is it?").select_option("report")
    await f.locator("dialog.fl[open]").get_by_role("button", name="Upload 2 files").click()
    await expect(f.locator(".drop")).to_contain_text("ART.6 Photo")
    await expect(f.locator(".drop")).to_contain_text("ART.5 Sizing again")


async def test_an_older_project_keeps_its_own_links_in_a_file(pages):  # noqa: F811
    """Validation straight against a need, and system requirements inside each other, are how older projects did it. Their files still say so."""
    def fill(store):
        i = samples.chain(store)
        i["sub"] = store.add("Requirement", "SYS.1.1.1", "Read the sensor", "The system shall read the sensor 10 times per second.", links=[("decomposes", i["s1"])])
        return i
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    table = "k => { const [s] = Office.listDoc(app, k, app.ctx.g.lists[k], { reader: true }).sections, at = s.head.indexOf('Comes from'); return Object.fromEntries(s.rows.map(r => [r[0], r[at]])); }"
    assert (await js.evaluate(table, "validation"))["VAL.1"] == "UN.1.1" and (await js.evaluate(table, "system"))["SYS.1.1.1"] == "SYS.1.1"


# ------------------------------------------------------------ comments

async def test_a_dated_comment_in_a_second_document(review):  # noqa: F811
    w = review
    w.ids["un2"] = w.store.add("Artifact", "UN.2", "Operator needs", labels=["Requirements Document"])
    w.ids["o1"] = w.store.add("Statement", "UN.2.1", "Loud alerts", "Operators need to hear an alert.", links=[("sourced by", w.ids["un2"])])
    for n in ("un2", "o1"):   # Innoslate lists new items among the changes, and only what is listed is read again
        w.store.changes.insert(0, w.store.change(None, w.store.E[w.ids[n]], "teammate", int(time.time() * 1000)))
    w.teammate(w.ids["need"])
    await w.open("comments")
    for item, words in (("UN.2.1", "How loud?"), ("Operator needs", "Who are the operators?")):
        d = await write(w, item, words, "acc-2", on(2))
        await d.get_by_role("button", name="Post and create ticket").click()
        await expect(w.frame.locator("dialog[open]")).to_contain_text("Everything is linked both ways.")
        await w.frame.get_by_role("button", name="Done", exact=True).click()
        for more in ("on UN.2", "Second Member", "In 2 days"):
            await expect(row(w, words)).to_contain_text(more)
    await w.become("name@habib.edu.pk", "review")
    second = w.frame.locator("[data-group]", has_text="UN.2 Operator needs")
    await expect(second).to_contain_text("2 open")
    await expect(w.frame.locator("[data-group]", has_text="UN.1 User Needs Document")).to_contain_text("None open")
    await expect(row(w, "How loud?")).to_contain_text("Second Member")
    # the student who looks at one of the two user needs documents sees the comments of that one
    await w.become("ab12345@st.habib.edu.pk", "comments")
    await w.frame.get_by_label("Show", exact=True).select_option(label="UN.1 User Needs Document")
    await go(w.frame, "comments")
    await expect(row(w, "How loud?")).to_have_count(0)
    await w.frame.get_by_label("Show", exact=True).select_option(label="UN.2 Operator needs")
    await expect(row(w, "How loud?")).to_have_count(1)


# ------------------------------------------------------------ the pages beside each other

async def test_a_check_is_closed_by_a_test_or_a_validation(pages):  # noqa: F811
    """The Tests and the Validation page agree with the overview: what one of them closes is no gap on the other."""
    def fill(store):
        i = standard.clean(store)
        i["open1"] = store.add("Requirement", "VR.1.8", "Easy to learn", "Ask three loaders. Pass if all can use it.", labels=["Verification Requirement"], links=[("sourced by", i["plan1"]), ("verifies", i["r1"])])
        i["open2"] = store.add("Requirement", "VR.2.8", "Range", "Measure it. Pass at 4 m.", labels=["Verification Requirement"], links=[("sourced by", i["plan2"]), ("verifies", i["s1"])])
        return i
    page, f, js = await pages(fill, "tests")
    empty = f.locator(".slot")
    assert [await x.get_attribute("aria-label") for x in await empty.all()] == ["Add test for VR.1.8", "Add test for VR.2.8"]
    await expect(f.get_by_role("button", name="Verification plan with none (2)")).to_be_visible()
    await show(f, "validation")
    await expect(f.get_by_role("button", name="Verification plan with none (1)")).to_be_visible()
    await expect(empty).to_have_count(1)   # a check of a system requirement asks for a test, not for a validation


async def test_the_documents_page_has_the_order_of_the_project(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "documents")
    names = await f.locator("#view .panel:not(.drop) .rows .open").all_inner_texts()
    at = [next(n for n, x in enumerate(names) if x.startswith(p + " ")) for p in ("UN.1", "SR.1", "SYS.1", "SUBSYS.1", "VR.1", "VR.2", "VR.3", "TS.1")]
    assert at == sorted(at), names
    await expect(f.locator(f".rows [data-id='{page.ids['sub']}']")).to_contain_text("4 subsystem requirements")
    await show(f, "checks")
    heads = await f.locator("#view .doc-name").all_inner_texts()
    assert [h.split(" ")[0] for h in heads if h.startswith("S")] == ["SYS.1", "SUBSYS.1"]
