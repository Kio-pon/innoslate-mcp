"""What the forms set by themselves, as the table of forms in the standard says."""
import pytest
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from test_standard import APP, pages  # noqa: F401

MADE = "() => { const d = Draft.data(), e = d.create.at(-1), g = app.ctx.g, x = g.byId.get(e.key) ?? g.items.find(y => y.number === e.number); return { number: e.number, name: e.name, labels: g.labels(x), why: g.attr(x, 'Rationale') ?? '', met: x.rels.filter(r => app.ctx.S.relationName(r.relationId) === 'satisfied by').map(r => g.byId.get(r.targetId).number) }; }"
NEW = "([page, from]) => { const g = app.ctx.g; app.create(page, [g.items.find(from === 'lane' ? e => g.kind(e) === 'functions' && Linked.sourcesOf(g, e, ['parts']).some(Gaps.look(g, app.ctx.S).subsystem) : from === 'function' ? e => g.levelOf(e) === 3 && g.labels(e).includes('Functional Requirement') && g.carriers(e).some(Gaps.look(g, app.ctx.S).subsystem) : e => e.number === from)]); }"


@pytest.mark.parametrize("source,label", [("lane", "Functional Requirement"), ("function", "Performance Requirement")])
async def test_a_subsystem_requirement_goes_to_the_subsystem_it_comes_from(pages, source, label):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await js.evaluate(NEW, ["system", source])
    d = f.locator("dialog[open]")
    await d.locator(".main-text").fill("The unit shall list 20 items.")
    await expect(d.locator(".issues")).to_contain_text("where the number comes from")
    sized = d.get_by_label("Worst case the number is for")
    if source == "function":
        await expect(sized).to_be_visible()
        await sized.fill("40 alerts in one minute")
        await d.get_by_label("Margin on top of it").fill("20 percent")
    else:
        await expect(sized).to_be_hidden()
    await d.locator("button.main").click()
    made = await js.evaluate(MADE)
    assert label in made["labels"] and made["met"], made
    assert made["why"] == ("Worst case: 40 alerts in one minute. Margin: 20 percent." if source == "function" else "")


async def test_a_check_is_named_after_its_requirement(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await js.evaluate(NEW, ["checks", "SR.1.1"])
    d = f.locator("dialog[open]")
    await d.locator(".main-text").fill("Measure it. Pass if it works.")
    await d.locator("button.main").click()
    assert (await js.evaluate(MADE))["name"] == await js.evaluate("() => Kit.nameOf(app.ctx.g.items.find(e => e.number === 'SR.1.1'))")


async def test_what_meets_a_system_requirement_is_a_subsystem(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await js.evaluate("() => app.edit(app.ctx.g.items.find(e => e.number === 'SYS.1.1'))")
    label = await f.locator("dialog[open] [role=combobox][aria-label^='Met by:']").get_attribute("aria-label")
    assert "function" not in label and "part" in label


async def test_a_new_project_follows_the_standard(pages):  # noqa: F811
    page, f, js = await pages(lambda store: {}, "guide")
    await js.evaluate(APP)
    assert await js.evaluate("() => app.ctx.g.strict")
    assert not {"related to", "derived by"} - set(await js.evaluate("() => [...Chain.DROPPED]"))
