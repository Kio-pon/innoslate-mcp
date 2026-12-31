"""What the parts weigh and cost: reading a value, adding up, typing it in and comparing it with a limit."""
from __future__ import annotations

import samples
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_standard import APP

READ = "([what, text, units]) => { const v = Totals.read(what, text, units); return v.wrong ?? Totals.exact(v); }"
# What the page knows now: the total, how many parts lack a value, and how many cannot be read.
SUM = "([what, id]) => { const c = app.ctx, t = Totals.of(c), x = id ? t.total(c.g.byId.get(id), what) : t.whole(what); return [Totals.say(what, x), x.missing.length, x.bad.length]; }"


def weigh(store, part: int, value: str, units: str = "g", cls: str = "Characteristic") -> int:
    return store.add(cls, "", "Weight of it", attrs={"Value": value, "Units": units}, links=[("specifies", part)])


def price(store, part: int, amount: float, units: str = "Rs", rate: str = "Fixed") -> int:
    return store.add("Cost", "", "Cost of it", attrs={"Amount": amount, "Units": units, "Rate": rate}, links=[("incurred by", part)])


def tree(store, *rows) -> dict:
    """rows: (key, number, the keys it is inside). A small product, made of what the test names."""
    i = samples.chain(store)
    for key in ("p1", "p2"):
        store.E.pop(i[key])
    for e in store.E.values():
        e["rels"] = [r for r in e["rels"] if r["targetId"] in store.E]
    for key, number, name, *above in rows:
        i[key] = store.add("Asset", number, name)
        for a in above:
            store.link(i[key], "decomposes", i[a])
    return i


async def test_a_value_is_read_or_refused_and_never_guessed(pages):  # noqa: F811
    _, _, js = await pages(samples.chain, "parts")
    for text, units, want in [
            ("250", "g", "250 g"), ("2,5 kg", "", "2.5 kg"), ("2.5KG", "", "2.5 kg"), ("1,250 g", "", "1,250 g"), ("0,250", "kg", "0.25 kg"), ("0", "g", "0 g"), (".5", "Kilograms", "0.5 kg"), ("3 lbs", "", "3 lb"), ("2.5 kg", "kg", "2.5 kg"),
            ("about 3", "kg", "number"), ("3-4", "kg", "number"), ("TBD", "kg", "number"), ("2 x 3 g", "", "number"), ("-2", "kg", "below"), ("\u22122 kg", "", "below"), ("2.5", "", "unit"), ("2.5", "stone", "unknown"), ("2.5 kg", "g", "unknown"), ("5", "N", "unknown")]:
        assert await js.evaluate(READ, ["weight", text, units]) == want, (text, units)
    for text, units, want in [
            ("4500", "Rs", "Rs 4,500"), ("Rs. 4,500/-", "", "Rs 4,500"), ("Rs.4500", "", "Rs 4,500"), ("1,20,000 PKR", "", "Rs 120,000"), ("$20", "", "USD 20"), ("20 aed", "", "AED 20"), ("500 Rs per hour", "", "Rs 500 per hour"), ("Rs 500/hr", "", "Rs 500 per hour"),
            ("about 3", "Rs", "number"), ("20", "", "unit"), ("20", "apples", "unknown"), ("20", "pcs", "unknown"), ("-20", "Rs", "below")]:
        assert await js.evaluate(READ, ["cost", text, units]) == want, (text, units)
    names = await js.evaluate("l => l.map(n => Totals.about(n))", ["Weight of Load cell", "Total weight", "Load cell weight", "Maximum mass (kg)", "Weight limit", "Payload weight", "Weight capacity", "Total cost", "Budget", "Alert time"])
    assert names == ["weight"] * 5 + [None, None, "cost", "cost", None]


async def test_the_parts_inside_count_and_nothing_counts_twice(pages):  # noqa: F811
    def fill(store):
        i = tree(store, ("arm", "C.1", "Arm"), ("motor", "C.1.1", "Motor", "arm"), ("bolt", "C.1.2", "Bolt", "arm"), ("base", "C.2", "Base"), ("pad", "C.2.1", "Rubber pad", "base"), ("screw", "C.3", "Screw", "arm", "base"), ("man", "EXT.1", "Operator"))
        weigh(store, i["arm"], "5", "kg")   # an own number on an assembly whose parts are weighed
        weigh(store, i["motor"], "1.2", "kg"); weigh(store, i["bolt"], "0.5", "lb"); weigh(store, i["base"], "700", "g"); weigh(store, i["screw"], "10", "g"); weigh(store, i["man"], "80", "kg")
        price(store, i["motor"], 4500); price(store, i["motor"], 500, "PKR"); price(store, i["bolt"], 20, "USD"); price(store, i["pad"], 100, rate="Per Hour")
        return i
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    i = page.ids
    assert await js.evaluate(SUM, ["weight", i["arm"]]) == ["1.437 kg", 0, 0]   # not 5 kg, and not 6.437
    assert await js.evaluate(SUM, ["weight", i["base"]]) == ["At least 10 g", 1, 0]   # one part inside is weighed, so the base's own number is not used and the pad is missing
    assert await js.evaluate(SUM, ["weight", None]) == ["At least 1.437 kg", 1, 0]   # the screw is in both and counts once, the operator not at all
    assert await js.evaluate("() => { const c = app.ctx, t = Totals.of(c); return t.parts.filter(p => t.ignored(p, 'weight')).map(p => p.name); }") == ["Arm", "Base"]
    assert await js.evaluate(SUM, ["cost", i["arm"]]) == ["At least Rs 5,000 and USD 20", 1, 0]   # two prices of one part add up, two currencies do not
    assert await js.evaluate(SUM, ["cost", i["base"]]) == ["At least Rs 100 per hour", 1, 0]
    assert await js.evaluate("() => app.ctx.g.lists.measures.map(e => e.number)") == ["M.1", "M.2"]   # a weight is no measure


async def test_an_assembly_bought_whole_and_values_nobody_can_add(pages):  # noqa: F811
    def fill(store):
        i = tree(store, ("sys", "AST.1", "Rover"), ("pump", "AST.1.1", "Pump", "sys"), ("seal", "AST.1.1.1", "Seal", "pump"), ("a", "AST.1.2", "Plate", "sys"), ("b", "AST.1.3", "Cable", "sys"), ("c", "AST.1.4", "Box", "sys"), ("d", "AST.1.5", "Lid", "sys"), ("lost", "C.9", "Not placed yet"))
        weigh(store, i["pump"], "2", "kg"); weigh(store, i["a"], "about 3", "kg"); weigh(store, i["b"], "2", "stone"); weigh(store, i["c"], "1", "kg"); weigh(store, i["c"], "2", "kg"); weigh(store, i["lost"], "250", "g"); weigh(store, i["d"], "", "g")
        return i
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    assert await js.evaluate(SUM, ["weight", page.ids["pump"]]) == ["2 kg", 0, 0]   # nothing is written on the seal, so the pump counts as bought
    assert await js.evaluate(SUM, ["weight", None]) == ["At least 2.25 kg", 1, 3]   # three cannot be added, the lid is empty, and the loose part belongs to the system
    assert await js.evaluate(SUM, ["weight", page.ids["sys"]]) == ["At least 2.25 kg", 1, 3]
    assert await js.evaluate("() => { const t = Totals.of(app.ctx); return t.parts.map(p => t.own(p, 'weight').wrong).filter(Boolean); }") == ["number", "unknown", "twice"]


async def test_parts_inside_each_other_and_three_hundred_of_them(pages):  # noqa: F811
    def fill(store):
        i = tree(store, ("a", "C.1", "Ring"), ("b", "C.2", "Hub", "a"), ("c", "C.3", "Alone"))
        store.link(i["a"], "decomposes", i["b"])   # each is inside the other
        weigh(store, i["b"], "100"); weigh(store, i["c"], "5")
        for n in range(300):
            p = store.add("Asset", f"C.4.{n + 1}", f"Tile {n + 1}", links=[("decomposes", i["c"])]); weigh(store, p, "0.1", "kg")
        return i
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    assert await js.evaluate(SUM, ["weight", None]) == ["30.1 kg", 0, 0]   # 300 times 0.1 kg is exactly 30 kg
    assert await js.evaluate("() => Totals.of(app.ctx).loops.size") > 0
    assert await js.evaluate("() => { const t0 = performance.now(), t = Totals.of({ ...app.ctx, g: { ...app.ctx.g } }); t.parts.forEach(p => t.total(p, 'weight')); return performance.now() - t0; }") < 300


async def test_a_total_against_a_limit(pages):  # noqa: F811
    _, _, js = await pages(samples.chain, "parts")
    say = """([what, sums, raw, unit, missing]) => { const t = { sums: new Map(sums), missing: Array(missing ?? 0), bad: [] }, x = Totals.against(what, t, { raw, unit, value: raw ? Totals.read(what, raw, unit) : null }); return [x.tone, x.words]; }"""
    for args, want in [
            (["weight", [["g", 2400]], "3", "kg"], ["good", "0.6 kg left under the limit of 3 kg."]), (["weight", [["g", 2400]], "3", "kg", 2], ["quiet", "0.6 kg left under the limit of 3 kg, so far."]),
            (["weight", [["g", 3400]], "3", "kg", 2], ["bad", "0.4 kg over the limit of 3 kg."]), (["weight", [["g", 300.0000000001]], "300", "g"], ["good", "Exactly at the limit of 300 g."]),
            (["weight", [["g", 3400]], "light", "kg"], ["warn", 'The limit "light kg" can\'t be compared. Write a number, and g or kg as the unit.']), (["weight", [], "3", "kg"], ["quiet", "The limit is 3 kg."]), (["weight", [["g", 1]], "", ""], ["quiet", "No limit set yet."]),
            (["cost", [["Rs", 9000], ["Rs per hour", 500]], "10,000", "Rs"], ["good", "Rs 1,000 left under the limit of Rs 10,000."]), (["cost", [["Rs", 9000], ["USD", 5]], "10000", "PKR"], ["quiet", "Rs 1,000 left under the limit of Rs 10,000, so far."]),
            (["cost", [["Rs", 9000]], "50", "USD"], ["warn", "The limit is USD 50. No cost is in that currency."])]:
        assert await js.evaluate(say, args) == want, args
