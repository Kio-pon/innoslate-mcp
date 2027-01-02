"""What somebody does shows at once: an item on the page it was added on, an answer under its question, and the buttons of Check the project doing what they say."""
from __future__ import annotations

import re

import pytest
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_raised import APP

MADE = "() => Draft.data().create.map(c => [c.number, c.name, c.labelIds.map(id => app.ctx.S.labels?.find?.(l => l.id === id)?.name ?? id)])"


@pytest.mark.parametrize("page_id, button, name, number, label", [
    ("subsystems", "Add subsystem", "Alerting", r"AST\.1\.\d+", "Subsystem"),
    ("components", "Add selected component", "Bosch BMA456", r"AST\.1\.\d+\.\d+", "Selected Component"),
    ("tech", "Add technical requirement", "", r"SUBSYS\.\d+\.\d+", "Performance Requirement"),
])
async def test_an_added_item_is_on_its_page(pages, page_id, button, name, number, label):  # noqa: F811
    page, f, js = await pages(standard.clean, "overview")
    await js.evaluate(APP)
    await go(f, page_id)
    await f.get_by_role("button", name=button, exact=True).first.click()
    if page_id == "components":
        await f.get_by_label("Subsystem", exact=True).select_option(index=1)
    if name:
        await f.locator("#cp-name").fill(name)
    await f.locator("#cp-text").fill("The reader shall answer within 2 s." if page_id == "tech" else "Does one thing.")
    await f.get_by_role("button", name="Add", exact=True).click()
    await f.get_by_role("button", name="Stop writing").click()
    new = await js.evaluate("() => { const c = Draft.data().create.at(-1), e = app.ctx.g.byId.get(c.key); return [c.number, app.ctx.g.labels(e), c.key]; }")
    assert re.fullmatch(number, new[0]) and new[1] == [label], new
    await expect(f.locator("#view")).to_contain_text(new[0])
    await save(f)
    await expect(f.locator("#view")).to_contain_text(new[0])


async def test_a_requirement_says_whether_it_is_a_function(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "requirements")
    await js.evaluate(APP)
    await go(f, "requirements")
    for kind, labels in (("Something the system does", ["Functional Requirement"]), ("Something else, such as a limit", [])):
        await f.get_by_role("button", name="Add stakeholder requirement", exact=True).first.click()
        await f.get_by_label("Type", exact=True).select_option(label=kind)
        await f.locator("#cp-text").fill("The system shall warn the guard.")
        await f.get_by_role("button", name="Add", exact=True).click()
        await f.get_by_role("button", name="Stop writing").click()
        assert await js.evaluate("() => app.ctx.g.labels(app.ctx.g.byId.get(Draft.data().create.at(-1).key))") == labels


async def test_what_is_removed_from_the_draft_is_gone(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "needs")
    await js.evaluate(APP)
    await js.evaluate("() => { Draft.add({ classId: app.ctx.S.classId('Statement'), number: 'UN.1.9', name: 'Guard: hear the bell', html: '<p>The guard can hear the bell.</p>' }); app.refresh(); }")
    await go(f, "needs")
    await f.locator("#view").get_by_role("button", name=re.compile("UN.1.9")).first.click()
    await f.get_by_role("button", name="Remove from draft").click()
    await f.locator("dialog[open]").get_by_role("button", name="Remove from draft").click()
    await expect(f.locator("#view")).not_to_contain_text("UN.1.9")
    await expect(f.locator("#view h1")).to_have_text("User needs")


async def test_a_duration_is_read_as_words(pages):  # noqa: F811
    def timed(store):
        i = standard.clean(store)
        store.E[i["st2"]]["attrs"] = {**store.E[i["st2"]].get("attrs", {}), str(store.prop["Duration"] if hasattr(store, "prop") else 1): {"value": 5, "units": "MINUTES"}}
        return i
    page, f, js = await pages(timed, "overview")
    await js.evaluate(APP)
    assert await js.evaluate("() => [[5, 'MINUTES'], [1, 'HOURS']].map(([value, units]) => Kit.sayValue({ value, units }))") == ["5 minutes", "1 hour"]
    await js.evaluate(f"() => app.go('item', {{ item: {page.ids['st2']} }})")
    await expect(f.locator("#view")).not_to_contain_text("[object")


async def test_an_answer_stays_under_its_question(pages):  # noqa: F811
    def asked(store):
        i = standard.clean(store)
        store.comments = [{"id": 700, "entityId": i["r1"], "resolved": False, "createdBy": "teacher", "created": 1_780_000_000_000, "description": "<p>Where does \"5 seconds\" come from?</p>"}]
        return i
    page, f, js = await pages(asked, "comments")
    await js.evaluate(APP)
    await go(f, "comments")
    await f.get_by_role("button", name="Reply to comment on SR.1.1").click()
    talk = f.locator("#item-comments")
    await expect(talk.get_by_label("Your reply")).to_be_focused()
    await page.keyboard.type("From the interview.")
    await talk.get_by_role("button", name="Post reply").click()
    await expect(talk.locator(".cm-answer")).to_contain_text("From the interview.")
    assert len(page.store.comments) == 2 and "Reply to" in page.store.comments[1]["description"]
    await go(f, "comments")
    await expect(f.get_by_role("button", name="To work on (1)")).to_be_visible()
    await expect(f.locator(".jt-row.cm .cm-answer")).to_contain_text("From the interview.")
    await expect(f.locator(".jt-row.cm .cm-answer")).not_to_contain_text("Reply to \"")
    await f.get_by_role("button", name=re.compile("^Resolve comment on")).click()
    await expect(f.locator("#view")).to_contain_text("Comment resolved.")
    assert all(c["resolved"] for c in page.store.comments)


async def test_split_it_makes_a_check_for_each_requirement(pages):  # noqa: F811
    def borrowed(store):
        i = standard.clean(store)
        store.link(i["vb1"], "verifies", i["b3"])
        return i
    page, f, js = await pages(borrowed, "check")
    await js.evaluate(APP)
    await go(f, "check")
    await f.get_by_role("button", name=re.compile("^Split it")).first.click()
    await expect(f.locator("dialog[open]")).to_contain_text("stays for SUBSYS.1.1. SUBSYS.1.3 gets a check of its own with the same words, closed by the same test")
    await f.locator("dialog[open]").get_by_role("button", name="Split it").click()
    assert await js.evaluate("() => Kit.review.find(app).find(f => f.id === 'borrowed')?.list.length ?? 0") == 0
    assert await js.evaluate("() => { const g = app.ctx.g, c = g.byId.get(Draft.data().create.at(-1).key); return [/^VR\\.3\\./.test(c.number), Kit.textOf(c) === Kit.textOf(g.byId.get(%d)), g.follows(c, 'tests').length > 0]; }" % page.ids["vb1"]) == [True, True, True]


async def test_no_group_is_asked_for_without_a_test_plan(pages):  # noqa: F811
    def suite(store):
        store.add("Artifact", "TS.1", "Verification Tests", labels=["Test Suite"])
        i = standard.empty(store)
        d = next(k for k, e in store.E.items() if e["name"] == "Verification Tests")
        i["tc"] = store.add("Test Case", "TC.1", "Alert time", "Stop it.", links=[("references", d)])
        return i
    page, f, js = await pages(suite, "check")
    await js.evaluate(APP)
    assert await js.evaluate("() => app.ctx.g.strict && !app.ctx.g.plan() && (Kit.review.find(app).find(f => f.id === 'phase')?.list.length ?? 0)") == 0


async def test_a_connection_says_where_its_ends_are_drawn(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "connections")
    await js.evaluate(APP)
    await js.evaluate("() => app.create('connections')")
    d = f.locator("dialog.sheet[open]")
    await expect(d).to_contain_text("The two things it joins are drawn in Innoslate. Save it first, then put it on the diagram.")
    await expect(d).not_to_contain_text("Wi-Fi")


def one(store):
    i = standard.empty(store)
    a = store.add
    sr = a("Artifact", "SR.1", "Stakeholder Requirements Document", labels=["Requirements Document"])
    a("Requirement", "SYS.1.1", "Warn within 2 s", "The system shall warn within 2 s.", links=[("sourced by", a("Artifact", "SYS.1", "System Requirements Document", labels=["Requirements Document"]))])
    vr = a("Artifact", "VR.1", "Verification Requirements", labels=["Requirements Document"])
    i["r"] = [a("Requirement", f"SR.1.{n}", f"Warn {n}", "The system shall warn.", links=[("sourced by", sr)]) for n in (1, 2)]
    a("Verification Requirement" if "Verification Requirement" in store.class_id else "Requirement", "VR.1.1", "See the warning", "Watch it. Pass if it warns.", ["Verification Requirement"], links=[("sourced by", vr), ("verifies", i["r"][0])])
    return i


async def test_a_check_goes_in_the_same_document_from_everywhere(pages):  # noqa: F811
    """An older project keeps its checks in one document that names no level."""
    page, f, js = await pages(one, "vr1")
    await js.evaluate(APP)
    await go(f, "vr1")
    await f.get_by_role("button", name="Add check", exact=True).first.click()
    await f.locator("#cp-text").fill("Stop it. Pass if it warns.")
    await f.get_by_role("button", name="Add", exact=True).click()
    assert await js.evaluate("() => Draft.data().create.map(c => c.number)") == ["VR.1.2"]


async def test_the_pages_agree_on_what_is_missing(pages):  # noqa: F811
    page, f, js = await pages(one, "components")
    await js.evaluate(APP)
    await go(f, "components")
    await expect(f.locator("#next-here")).to_contain_text("Add a technical requirement first")
    await go(f, "vr3")
    await expect(f.locator("#next-here")).to_contain_text("Add a subsystem requirement first")
    for n in await js.evaluate("() => Flow.STAGES.flatMap(s => ProcessMap.boxes(app).filter(b => b.stage === s[0] && b.lack.length).map(b => b.page))"):
        await go(f, n)
        if await f.locator("#next-here").count():
            await expect(f.locator("#next-here")).not_to_contain_text("Nothing")
