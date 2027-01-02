"""Three questions of the standard: is a link named right, who performs an action by Gate 2, and what to read before a merge."""
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_standard import APP


async def test_a_link_with_the_wrong_name_is_told(pages):  # noqa: F811
    def fill(store):
        i = standard.clean(store)
        need = store.add("Statement", "UN.1.8", "Know who left", "The clerk can know who left.")
        i["odd"] = store.add("Requirement", "SR.1.8", "Tell who left", "The system shall tell who left.", links=[("sourced by", i["sr"]), ("related to", need)])
        return i
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    found = str(await js.evaluate("() => app.ctx.g.shown.flatMap(e => app.ctx.g.misnamed(e).map(x => [e.number, x.t.number, x.is, x.want]))"))
    assert "'related to', ['trace" in found and "SR.1.8" in found and found.count("SR.1.8") == 2, found
    await go(f, "check")
    await expect(f.locator("#view")).to_contain_text("a link with the wrong name")


async def test_a_project_linked_by_the_standard_has_no_wrong_name(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    assert await js.evaluate("() => app.ctx.g.shown.flatMap(e => app.ctx.g.misnamed(e).map(x => [e.number, x.t.number || x.t.name, x.is, x.want]))") == []


async def test_who_performs_a_high_level_step_is_asked_by_gate_2(pages):  # noqa: F811
    page, f, js = await pages(standard.faulty, "guide")
    await js.evaluate(APP)
    due = await js.evaluate("() => Gaps.find(app).filter(x => x.rule.id === 'C9').map(x => [x.e.number, x.due, app.ctx.g.on('high').includes(x.e)])")
    assert due and all(d == (2 if high else 4) for _, d, high in due), due


async def test_the_differences_table_is_named_before_a_merge(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "handin")
    await f.locator("#gate-3").click()
    await expect(f.locator("#view")).to_contain_text("Differences table")
    await f.locator("#gate-2").click()
    await expect(f.locator("#view")).not_to_contain_text("Differences table")
