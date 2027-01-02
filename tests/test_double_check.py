"""Rows the second reading of the standard found wrong: blocks are known by what they are, and numbers by the table of the standard."""
from __future__ import annotations

import pytest
import samples
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from test_standard import APP, pages  # noqa: F401

GAPS = "() => { const m = {}; for (const x of Gaps.find(app)) (m[x.e.name] ??= []).push(x.rule.id); return m; }"
NUMBERS = "() => { const m = {}; for (const f of Naming.study(app.ctx.g).findings) if (['missing', 'odd', 'parent', 'taken'].includes(f.code)) m[f.item.name] = [f.code, f.fix?.number ?? null]; return m; }"


def blocks(store):
    i, a = standard.clean(store), store.add
    for n, (name, kind) in enumerate([("Repeat for every pallet", "LOOP"), ("Wait for both", "SYNC"), ("Truck or van", "OR"), ("Push the cart", "SERIAL")], 50):
        store.E[a("Action", f"ACT.1.1.{n}", name, links=[("decomposes", i["sc1"])])]["controlType"] = kind
    a("Action", "ACT.1.1.60", "Weigh the cart", links=[("decomposes", i["sc1"]), ("related to", i["ast"])])
    return i


async def test_a_block_is_known_by_what_it_is(pages):  # noqa: F811
    _, f, js = await pages(blocks, "guide")
    await js.evaluate(APP)
    found = await js.evaluate(GAPS)
    assert sorted(n for n, rules in found.items() if "C9" in rules) == ["Push the cart", "Weigh the cart"], found


def numbers(store):
    i, a = standard.clean(store), store.add

    def req(number, name, home="sr"):
        a("Requirement", number, name, "The system shall work.", links=[("sourced by", i[home]), ("traced from", i["n1"])])
    req("SR.2.1", "Second document")
    req("SYS.3.1", "Third document", "sys")
    req("SUBSYS.2.1", "Other document", "sub")
    req("sr.1.9", "Small letters")
    req("SR.1.8", "Good one")
    i["h"] = a("Statement", "SR.1.5", "Night rules", links=[("sourced by", i["sr"])])
    a("Requirement", "", "Under a heading", "The system shall work in the dark.", links=[("decomposes", i["h"]), ("traced from", i["n1"])])
    a("Asset", "", "Driver", labels=["Personnel"])
    a("Asset", "", "Yard office", links=[("decomposes", i["today"])])
    a("Asset", "", "Somewhere")
    a("Asset", "", "Acme lamp", labels=["Selected Component"])
    a("Asset", "", "Acme lens", labels=["Selected Component"], links=[("decomposes", i["read"])])
    a("Asset", "", "Power", labels=["Subsystem"], links=[("decomposes", i["ast"])])
    return i


async def test_numbers_follow_the_table(pages):  # noqa: F811
    _, f, js = await pages(numbers, "guide")
    await js.evaluate(APP)
    got = await js.evaluate(NUMBERS)
    assert sorted([got.pop("Driver")[1], got.pop("Yard office")[1]]) == ["EXT.2", "EXT.3"]
    assert got == {"Second document": ["odd", "SR.1.10"], "Third document": ["odd", "SYS.1.4"], "Other document": ["odd", "SUBSYS.1.5"], "Small letters": ["odd", "SR.1.9"],
                   "Under a heading": ["missing", "SR.1.5.1"], "Somewhere": ["missing", None], "Acme lamp": ["missing", None], "Acme lens": ["missing", "AST.1.1.2"], "Power": ["missing", "AST.1.3"]}
    found = await js.evaluate(GAPS)
    assert sorted(n for n, rules in found.items() if "A16" in rules) == ["Other document", "Second document", "Small letters", "Third document", "Under a heading"]


async def test_help_warns_before_auto_number(pages):  # noqa: F811
    _, f, js = await pages(standard.clean, "guide")
    await go(f, "screens")
    assert "Do not do this in an approved document." in await f.locator("#view").inner_text()


# ---------- chains ----------
STORY = "n => { const g = app.ctx.g, s = Story.storiesOf(g, g.items.find(e => e.number === n || e.name === n)); return [s.ends.map(e => e.number).sort(), s.way.map(e => e.number || e.name)]; }"


async def test_any_item_has_its_story_and_its_chain(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    assert await js.evaluate(STORY, "EX.1.1") == [["UN.1.1"], []]
    for number, need in (("RSK.1", "UN.1.1"), ("EXT.1", "UN.1.1"), ("ACT.1.2", "UN.1.2"), ("AST.1.2", "UN.1.2"), ("DEC.1", "UN.1.1"), ("INT_Loader_2026-01-14", "UN.1.1")):
        ends, _ = await js.evaluate(STORY, number)
        assert need in ends, (number, ends)
    await js.evaluate("n => app.go('story', { item: n })", page.ids["x1"])
    view = f.locator("#view")
    await expect(view.locator("h1")).to_have_text("Story of UN.1.1")
    await expect(view.locator(".card.here")).to_contain_text("EX.1.1")
    await expect(view).not_to_contain_text("not linked to a user need")
    await js.evaluate("n => app.go('story', { item: n })", page.ids["risk"])
    await expect(f.locator("#story-way")).to_have_text("RSK.1 Tag masked by metal belongs to it through AST.1.1.1 Acme RX-9.")
    await js.evaluate("n => app.go('chain', { item: n })", page.ids["sc2"])
    await expect(f.locator(".ch [data-box=m1]")).to_contain_text("ACT.1.2")


async def test_what_is_linked_to_nothing_has_no_story(pages):  # noqa: F811
    def alone(store):
        i = standard.clean(store)
        i["lost"] = store.add("Statement", "EX.1.9", "Cold hands", "My hands get cold.", links=[("sourced by", i["ex"])])
        return i
    page, f, js = await pages(alone, "guide")
    await js.evaluate(APP)
    await js.evaluate("n => app.go('story', { item: n })", page.ids["lost"])
    await expect(f.locator("#view")).to_contain_text("is not linked to a user need yet")


async def test_three_chains_start_at_what_changed_lately(pages):  # noqa: F811
    def dated(store):
        i = standard.clean(store)
        for e in store.E.values():
            e["modified"] = 1700000000000
        for n in range(25):
            e = store.add("Requirement", f"SUBSYS.1.{n + 10}", f"Share {n}", "The reader shall answer.", links=[("sourced by", i["sub"]), ("traced from", i["s1"])])
            store.E[e]["modified"] = 1760000000000 + n
        return i
    _, f, js = await pages(dated, "guide")
    await js.evaluate(APP)
    late = await js.evaluate("() => Story.lately(app.ctx.g).map(x => x.e.number)")
    assert late == [f"SUBSYS.1.{n + 10}" for n in range(24, 4, -1)]
    await go(f, "story")
    await f.get_by_role("button", name="3 at random").click()
    rows = f.locator("button.track[data-item]")
    await expect(rows).to_have_count(3)
    await expect(rows.first).to_contain_text("changed")
    await rows.first.click()
    await expect(f.locator("#view h1")).to_have_text("Story of UN.1.1")


# ---------- what to hand in ----------
async def test_a_dashed_line_on_the_context_diagram_is_told_at_gate_2(pages):  # noqa: F811
    def dashed(store):
        i = standard.clean(store)
        store.add("Conduit", "", "Spare cable", links=[("connects to", i["ast"]), ("connects to", i["loader"])])
        store.add("Input/Output", "", "Shout", links=[("generated by", i["st1"]), ("received by", i["st2"])])
        return i
    _, _, js = await pages(dashed, "guide")
    await js.evaluate(APP)
    work = await js.evaluate("() => { const d = Handin.work(app).flatMap(([, l]) => l).find(d => d.id === '1.2'); return [d.state, d.gaps.map(x => x.text)]; }")
    assert work[0] == "part" and len(work[1]) == 2, work


# ---------- what the forms can say ----------
async def test_words_for_the_forms(pages):  # noqa: F811
    def scored(store):
        i = standard.clean(store)
        store.quality(i["sr"])
        score = next(str(p["id"]) for p in store.schema["properties"] if p["type"] == "QUALITY_SCORE")
        store.E[i["r1"]]["attrs"][score], store.E[i["r2"]]["attrs"][score] = 56, 78
        return i
    page, _, js = await pages(scored, "guide")
    await js.evaluate(APP)
    say = "t => Kit.review.needSays(t)"
    for text, word in (("The loader must sit.", "must"), ("The loader should sit.", "should"), ("The loader shall sit.", "shall"), ("The loader can lift 20 kg.", "20")):
        assert (await js.evaluate(say, text)).startswith(f'Says "{word}"')
    assert await js.evaluate(say, "The loader can sit.") == ""
    under = "id => Kit.review.underBar(app.ctx.g, app.ctx.S, app.ctx.g.byId.get(id))"
    assert await js.evaluate(under, page.ids["r1"]) == "Innoslate's quality check gave it 56. It should be 78 or more."
    assert [await js.evaluate(under, page.ids[k]) for k in ("r2", "s1", "vr1")] == [""] * 3


@pytest.mark.parametrize("fill, words", [(standard.clean, "1 system requirement has no subsystem"), (samples.chain, "1 system requirement has no function or part")])
async def test_who_meets_a_requirement_is_a_subsystem(pages, fill, words):  # noqa: F811
    _, _, js = await pages(fill, "guide")
    await js.evaluate(APP)
    assert await js.evaluate("() => Chain.CHECKS.doer.name(1)") == words
