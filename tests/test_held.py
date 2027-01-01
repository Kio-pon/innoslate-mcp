"""A number that a baseline holds is given once: it is never offered for renumbering, nobody else gets it, and one that changed is listed."""
from __future__ import annotations

import samples_standard as standard
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_standard import APP

LIST = "id => Kit.review.find(app).find(f => f.id === id).list.map(([e, note]) => [e.number, note])"
GATE = 1_785_000_000_000


async def held(js):
    await js.wait_for_function("() => Naming.given().length > 0")


def messy(store, gate=True):
    """SR.1.5 and SR.1.9 leave gaps, and Gate 2 approved SR.1.9."""
    i = standard.clean(store)
    i["five"] = store.add("Requirement", "SR.1.5", "Night work", "The system shall work at night.", links=[("sourced by", i["sr"]), ("traced from", i["n1"])])
    i["nine"] = store.add("Requirement", "SR.1.9", "Cold work", "The system shall work in the cold.", links=[("sourced by", i["sr"]), ("traced from", i["n1"])])
    if gate:
        store.baseline("Gate 2", i["sr"], GATE, inside=[store.E[i[k]] for k in ("sr", "r1", "r2", "nine")])
    return i


async def test_numbering_again_leaves_held_numbers_alone(pages):  # noqa: F811
    page, f, js = await pages(messy, "guide")
    await js.evaluate(APP)
    await held(js)
    moved = await js.evaluate("id => Naming.order(app.ctx.g, id).filter(c => c.from !== c.to).map(c => [c.from, c.to])", page.ids["sr"])
    assert moved == [["SR.1.5", "SR.1.3"]]
    await js.evaluate("id => app.edit(app.ctx.g.byId.get(id))", page.ids["nine"])
    sheet = f.locator("dialog.sheet[open]")
    await sheet.locator("summary", has_text="More").click()
    await expect(sheet).to_contain_text("Gate 2 holds this number. Keep it.")


async def test_without_a_baseline_every_number_can_move(pages):  # noqa: F811
    page, _, js = await pages(lambda s: messy(s, gate=False), "guide")
    await js.evaluate(APP)
    moved = await js.evaluate("id => Naming.order(app.ctx.g, id).filter(c => c.from !== c.to).map(c => [c.from, c.to])", page.ids["sr"])
    assert moved == [["SR.1.5", "SR.1.3"], ["SR.1.9", "SR.1.4"]]


async def test_the_held_item_keeps_a_number_two_have(pages):  # noqa: F811
    def twice(store):
        i = standard.clean(store)
        i["early"] = store.add("Requirement", "SR.1.9", "Night work", "The system shall work at night.", links=[("sourced by", i["sr"]), ("traced from", i["n1"])])
        i["late"] = store.add("Requirement", "SR.1.9", "Cold work", "The system shall work in the cold.", links=[("sourced by", i["sr"]), ("traced from", i["n1"])])
        store.baseline("Gate 2", i["sr"], GATE, inside=[store.E[i[k]] for k in ("sr", "late")])
        return i
    page, _, js = await pages(twice, "guide")
    await js.evaluate(APP)
    await held(js)
    assert await js.evaluate("() => Kit.review.find(app).find(f => f.id === 'twice').list.map(x => [x[0].name, x[3].fix.number])") == [["Night work", "SR.1.10"]]


async def test_what_changed_and_what_came_back_is_listed(pages):  # noqa: F811
    def later(store):
        i = messy(store)
        store.E[i["nine"]]["number"] = "SR.1.6"                                   # changed after the gate
        store.E[i["five"]]["number"] = "SR.1.2"                                   # took the number of one that was approved
        store.delete(i["r2"], GATE + 1)
        return i
    page, f, js = await pages(later, "guide")
    await js.evaluate(APP)
    await held(js)
    assert await js.evaluate(LIST, "renumbered") == [["SR.1.6", "SR.1.9 in Gate 2, SR.1.6 now."]]
    (again,) = await js.evaluate(LIST, "reused")
    assert again[0] == "SR.1.2" and again[1].startswith('In Gate 2, SR.1.2 is "')
    assert await js.evaluate("() => app.numberIn('requirements', app.ctx.g.lists.documents.find(d => d.number === 'SR.1').id)") == "SR.1.10"   # SR.1.9 is not given to a new one
    await js.evaluate("() => app.go('check')")
    await f.get_by_role("button", name="Put it back: SR.1.6").click()
    await f.get_by_role("button", name="Give a new number: SR.1.2").click()
    assert await js.evaluate("() => Draft.data().update.map(u => u.set.number)") == ["SR.1.9", "SR.1.10"]
    assert await js.evaluate(LIST, "renumbered") == [] and await js.evaluate(LIST, "reused") == []


async def test_a_baseline_of_another_project_says_nothing(pages):  # noqa: F811
    def copied(store):
        i = messy(store, gate=False)
        store.baseline("Gate 2", 999_999, GATE, inside=[store.E[i["nine"]]])
        return i
    _, _, js = await pages(copied, "guide")
    await js.evaluate(APP)
    await js.wait_for_timeout(800) if hasattr(js, "wait_for_timeout") else None
    assert await js.evaluate("() => Naming.given()") == []
