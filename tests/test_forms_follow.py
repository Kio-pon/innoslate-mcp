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


async def test_a_connection_gives_an_interface_requirement(pages):  # noqa: F811
    """At system level too: what crosses the edge of the system."""
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await js.evaluate("() => { const g = app.ctx.g; app.create('system', [g.lists.connections.find(g.crosses)]); }")
    d = f.locator("dialog[open]")
    await d.locator(".main-text").fill("The system shall send JSON.")
    await d.locator("button.main").click()
    made = await js.evaluate(MADE)
    assert made["labels"] == ["Interface Requirement"] and made["number"].startswith("SYS.1."), made


async def test_what_somebody_said_is_named_by_its_first_five_words(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    assert await js.evaluate("() => { Kit.addRows(app, { kind: 'notes', doc: app.ctx.g.docsFor('notes', false)[0].id, rows: [{ words: 'I stop at seven in the morning' }] }); return Draft.data().create.at(-1).name; }") == "I stop at seven in"


async def test_a_chosen_part_is_numbered_inside_its_subsystem(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "components")
    await js.evaluate(APP)
    await go(f, "components")
    await f.get_by_role("button", name="Add selected component").first.click()
    within = f.get_by_label("Subsystem", exact=True)
    await within.select_option(index=1)
    parent = (await within.locator("option:checked").inner_text()).split()[0]
    num = await f.locator(".it.write .num").inner_text()
    assert num.startswith(parent + ".") and num.count(".") == parent.count(".") + 1, (parent, num)


async def test_a_need_that_reads_like_a_requirement(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await js.evaluate("() => app.edit(app.ctx.g.items.find(e => e.number === 'UN.1.1'))")
    d = f.locator("dialog[open]")
    for words, says in (("The clerk must know within 5 minutes.", 'Says "must"'), ("The clerk can carry 20 kg.", 'Says "20"')):
        await d.locator(".main-text").fill(words)
        await expect(d.locator(".issues")).to_contain_text(says)
    await d.locator(".main-text").fill("The clerk can know who came in.")
    await expect(d.locator(".issues li")).to_have_count(0)


async def test_a_risk_has_a_story(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await js.evaluate("() => app.open(app.ctx.g.lists.risks[0])")
    await f.locator("#view button", has_text="Story").first.click()
    await expect(f.locator("#view h1")).to_contain_text("Story")


async def test_a_low_quality_score_shows_on_the_item_and_in_its_form(pages):  # noqa: F811
    def scored(store):
        i, prop = standard.clean(store), next(str(p["id"]) for p in store.schema["properties"] if p["type"] == "QUALITY_SCORE")
        store.E[i["r1"]]["attrs"][prop] = 50
        return i
    page, f, js = await pages(scored, "guide")
    await js.evaluate(APP)
    await js.evaluate("id => app.open(app.ctx.g.byId.get(id))", page.ids["r1"])
    await expect(f.locator("#item-missing")).to_contain_text("gave it 50. It should be 78 or more.")
    await js.evaluate("id => app.edit(app.ctx.g.byId.get(id))", page.ids["r1"])
    await expect(f.locator("dialog[open] .issues")).to_contain_text("gave it 50")


async def test_one_chain_says_who_changed_what_last(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await js.evaluate("id => app.go('chain', { item: id })", (page.ids["r1"]))
    await expect(f.locator(".ch-last").first).to_contain_text("20")
