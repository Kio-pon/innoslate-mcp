"""A question, a risk and a decision start from any item they can be about, and the fields and groups the standard asks for are counted."""
from __future__ import annotations

import samples_standard as standard
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_project_pages import by_number, linked
from test_standard import APP

LIST = "id => Kit.review.find(app).find(f => f.id === id).list.map(([e]) => e.id)"


async def test_from_any_item(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    i = page.ids
    about = {"n1": "needs", "r1": "requirements", "b1": "system", "vr1": "checks", "t1": "tests", "t2": "validation", "sc1": "scenarios", "la1": "functions", "read": "parts", "wire": "connections",
             "item": "flows", "study": "studies", "sr": "documents", "report": "files"}
    for key, kind in about.items():
        await js.evaluate("id => app.edit(app.ctx.g.byId.get(id))", i[key])
        for what in ("open question", "risk", "decision"):
            await expect(f.locator("dialog.sheet[open] #about-it").get_by_role("button", name=f"Add {what}", exact=True)).to_be_visible()
        assert await js.evaluate("id => app.ctx.g.kind(app.ctx.g.byId.get(id))", i[key]) == kind
        await f.locator("dialog.sheet[open] #about-it").get_by_role("button", name="Add decision").click()
        sheet = f.locator("dialog.sheet[open]")
        await sheet.get_by_label("Name", exact=True).fill(f"About {key}")
        await sheet.get_by_role("button", name="Add decision", exact=True).click()
        await js.evaluate("id => app.create('issues', [app.ctx.g.byId.get(id)], { name: 'Why ' + id + '?' })", i[key])
        await sheet.get_by_role("button", name="Add open question", exact=True).click()
    await save(f)
    made = {e["name"]: e["id"] for e in page.store.E.values()}
    for key in about:
        assert linked(page.store, made[f"About {key}"], "result of", i[key]) and linked(page.store, made[f"Why {i[key]}?"], "caused by", i[key]), key


async def test_a_failed_validation_gets_its_question(pages):  # noqa: F811
    def failed(store):
        i = standard.clean(store)
        prop = next(str(p["id"]) for p in store.schema["properties"] if p["name"] == "Status" and p.get("classId") == store.class_id["Test Case"])
        store.E[i["t2"]]["attrs"][prop] = "Failed"
        return i
    page, f, js = await pages(failed, "check")
    await f.locator("#ck-unasked").get_by_role("button", name="Add question: TS.1.2.1").click()
    sheet = f.locator("dialog.sheet[open]")
    await sheet.get_by_label("Name", exact=True).fill("Why did it stop?")
    await sheet.get_by_role("button", name="Add open question", exact=True).click()
    await expect(f.locator("#ck-unasked")).to_have_count(0)
    await save(f)
    assert linked(page.store, by_number(page.store)["ISS.2"]["id"], "caused by", page.ids["t2"])


async def test_a_reason_in_the_text_is_not_the_justification(pages):  # noqa: F811
    def more(store):
        i = standard.clean(store)
        i["told"] = store.add("Decision", "DEC.2", "Tag it", "Because it is cheap.", attrs={"Assumptions": "Tags stay on."}, links=[("result of", i["study"])])
        i["loose"] = store.add("Test Case", "TS.1.9", "Run in the rain", attrs={"Set Up": "Rain.", "Expected Result": "Ten."}, links=[("references", i["plan"]), ("verifies", i["vb1"])])
        i["cold"] = store.add("Requirement", "SR.1.9", "Work in the cold", "The system shall work at TBD degrees.", links=[("sourced by", i["sr"]), ("traced from", i["r1"])])
        i["asked"] = store.add("Issue", "ISS.9", "How cold?", f"{standard.TICKET}9", links=[("caused by", i["cold"])])
        return i
    page, f, js = await pages(more, "guide")
    await js.evaluate(APP)
    assert await js.evaluate(LIST, "reason") == [page.ids["told"]] and await js.evaluate(LIST, "phase") == [page.ids["loose"]] and await js.evaluate(LIST, "vague") == [page.ids["asked"]]
    await f.locator("[data-page=review], [data-page=check]").first.click()
    await js.evaluate("() => app.go('check')")
    await f.get_by_role("button", name="Pick a group: TS.1.9").click()
    await expect(f.locator("dialog.sheet[open]").get_by_label("Phase it is first due in (test plan group)")).to_be_focused()
    await f.locator("dialog.sheet[open]").get_by_label("Phase it is first due in (test plan group)").select_option(label="TS.1.1 Development, Integration, Verification")
    await f.locator("dialog.sheet[open]").get_by_role("button", name="Save to draft").click()
    assert await js.evaluate(LIST, "phase") == []
