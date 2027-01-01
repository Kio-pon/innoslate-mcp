"""On a project that follows the standard, test results and the allocation of system requirements (matrix M7) are entered in Innoslate. The dashboard opens the place, shows what is there and asks about a failure."""
from __future__ import annotations

import samples_standard as standard
from page_list import GO, go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_catch_up import edited
from test_drawn import WENT, open_item
from test_project_files import excel, upload
from test_standard import APP


def ran(store, key, **said):
    """Somebody fills in the test in Innoslate."""
    prop = {p["name"]: str(p["id"]) for p in store.schema["properties"] if p.get("classId") in store.family(store.class_id["Test Case"])}
    edited(store, key, attrs={**store.E[key]["attrs"], **{prop[n.replace("_", " ")]: v for n, v in said.items()}})


async def test_a_result_is_recorded_in_innoslate(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "tests")
    await f.get_by_role("button", name="Record in Innoslate: TS.1.1.1").first.click()
    bar = page.get_by_role("region", name="Project overview")
    await expect(bar).to_contain_text("Set the status of TS.1.1.1 and write the actual result.")
    assert page.url.endswith(f"/database/entity/{page.ids['t1']}")
    ran(page.store, page.ids["t1"], Status="Failed", Actual_Result="One of ten was missed.")
    await page.get_by_role("button", name="Back to the dashboard").click()
    d = f.locator("dialog[open]")
    await expect(d).to_contain_text("TS.1.1.1 Carry ten items through: failed")
    await d.get_by_role("button", name="Not now").click()
    row = f.locator("#view")
    await expect(row).to_contain_text("No evidence")
    await expect(row).to_contain_text("No question about the failure")
    await f.get_by_role("button", name="Add question for TS.1.1.1").first.click()
    sheet = f.locator("dialog.sheet[open]")
    await expect(sheet).to_contain_text("New open question")
    await expect(sheet.locator(".links").first).to_contain_text("TS.1.1.1")
    await sheet.get_by_role("button", name="Close").click()
    await go(f, "check")
    await expect(f.locator("#ck-unasked")).to_contain_text("1 failed or blocked test has no open question")


async def test_a_draft_is_saved_before_the_run(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "tests")
    await js.evaluate(APP)
    await js.evaluate("id => { Draft.edit(app.ctx.g.byId.get(id), { name: 'Carry twenty items' }); app.refresh(); }", page.ids["t1"])
    await go(f, "tests")
    await f.get_by_role("button", name="Record in Innoslate: TS.1.1.1").first.click()
    await expect(f.locator("dialog[open]")).to_contain_text("Save your draft first.")


async def test_the_form_leaves_results_out(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "tests")
    await js.evaluate(APP)
    sheet = await open_item(f, js, page.ids["t1"])
    await expect(sheet.get_by_label("Expected result")).to_have_count(1)
    await expect(sheet.get_by_label("Actual result")).to_have_count(0)
    await expect(sheet.get_by_label("Status")).to_have_count(0)


async def test_the_allocation_is_filled_in_in_innoslate(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "matrix")
    await js.evaluate(APP)
    await js.evaluate(WENT)
    await js.evaluate(GO, "matrix")
    label = next(n for n in await f.locator("#pair option").all_text_contents() if n.startswith("M7"))
    await f.locator("#pair").select_option(label=label)
    await f.get_by_role("gridcell", name="SYS.1.2, AST.1.2, linked").click()
    await expect(f.locator("#msay")).not_to_contain_text("Select to")
    assert await js.evaluate("() => Draft.size()") == 0
    await f.get_by_role("button", name="Fill in Innoslate").click()
    assert await js.evaluate("() => went") == ["matrices/traceability"]
    sheet = await open_item(f, js, page.ids["s2"])   # the form shows who carries it, and does not change it
    await expect(sheet).to_contain_text("Carried by (from matrix M7)")
    await expect(sheet.get_by_role("button", name="Remove link to AST.1.2")).to_have_count(0)
    sheet = await open_item(f, js, page.ids["b1"])   # a subsystem requirement still says which subsystem meets it
    await expect(sheet.get_by_role("button", name="Remove link to AST.1.1")).to_have_count(1)


async def test_an_uploaded_list_leaves_results_out(pages):  # noqa: F811
    page, f, _ = await pages(standard.clean, "tests")
    await upload(f, "tests.xlsx", excel([["Number", "Test", "Status", "Actual result", "Expected result"], ["TS.1.1.1", "Carry ten items through", "Passed", "All ten were noted.", "Ten lines, in order."]]))
    d = f.locator("dialog[open]")
    await expect(d).to_contain_text("Record the result in Innoslate. The status and actual result in this row were left out.")
    await expect(d).to_contain_text("Ten lines, in order.")
    await expect(d).not_to_contain_text("All ten were noted.")
