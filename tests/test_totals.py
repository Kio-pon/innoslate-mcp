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
    first, each = await js.evaluate("() => Amounts.copy(app).map(s => s.rows)")   # what a file gets
    assert first[0] == ["Weight", "At least 1.437 kg", "No limit yet.", "1 part has no weight yet."]
    assert each[0] == ["C.1 Arm", "5 kg", "", "1.437 kg, At least Rs 5,000 and USD 20", "Weight: Not counted, because parts inside have a weight too."]
    assert each[1][:3] == ["C.1.1 Motor", "1.2 kg", "Rs 4,500, Rs 500"]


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


def held(store, part: int, cls: str) -> list[dict]:
    """The weights or the costs of a part, with their attributes by name."""
    names = {str(p["id"]): p["name"] for p in store.schema["properties"]}
    ids = {r["targetId"] for r in store.E[part]["rels"]}
    return [{names[k]: v for k, v in store.E[x]["attrs"].items()} for x in ids if store.E[x]["classId"] == store.class_id[cls]]


async def test_typing_in_the_table_with_the_keyboard(pages):  # noqa: F811
    def fill(store):
        i = tree(store, ("arm", "C.1", "Arm"), ("motor", "C.1.1", "Motor", "arm"), ("bolt", "C.1.2", "Bolt", "arm"), ("old", "C.2", "Old frame"))
        weigh(store, i["old"], "about 3", "kg")
        return i
    page, f, js = await pages(fill, "amounts")
    i, k = page.ids, page.keyboard
    motor, bolt, old = (f.get_by_role("textbox", name=f"Weight of {n}") for n in ("C.1.1 Motor", "C.1.2 Bolt", "C.2 Old frame"))
    await expect(old).to_have_value("about 3 kg")
    await expect(f.locator("#view")).to_contain_text('"about 3 kg" is not a number, so it is not counted.')
    await motor.focus()
    await k.type("1,2 kg")
    await k.press("Enter")
    await expect(motor).to_have_value("1.2 kg")
    await expect(bolt).to_be_focused()   # Enter goes down the column
    await k.type("250")
    await k.press("Tab")
    await expect(bolt).to_have_value("250 kg")   # the unit the project uses most by now
    cost = f.get_by_role("textbox", name="Cost of C.1.2 Bolt")
    await expect(cost).to_be_focused()   # nothing was drawn again under the student
    await k.type("4500/-")
    await k.press("Shift+Tab")
    await expect(cost).to_have_value("Rs 4,500")
    await k.type("250 g")   # Tab selects what is in a box
    await k.press("ArrowUp")
    await expect(motor).to_be_focused()
    await expect(f.locator("[data-total=weight]")).to_contain_text("At least 1.45 kg")
    await expect(f.locator(f"[data-id='{i['arm']}'] .am-inside")).to_contain_text("Weight inside: 1.45 kg")
    await motor.fill("heavy")
    await k.press("Tab")
    await expect(motor).to_have_attribute("aria-invalid", "true")
    await expect(f.locator("#view")).to_contain_text("Not kept. Write a number and its unit, like 250 g or 1.2 kg.")
    await motor.focus()
    await k.press("Escape")
    await expect(motor).to_have_value("1.2 kg")
    await old.fill("heavy")
    await k.press("Tab")
    await old.fill("about 3 kg")   # back to what Innoslate has: that is no mistake and no change
    await k.press("Tab")
    await expect(old).not_to_have_attribute("aria-invalid", "true")
    await save(f)
    assert held(page.store, i["motor"], "Characteristic") == [{"Value": "1.2", "Units": "kg"}]
    assert held(page.store, i["bolt"], "Characteristic") == [{"Value": "250", "Units": "g"}]
    assert held(page.store, i["bolt"], "Cost") == [{"Amount": 4500, "Units": "Rs", "Rate": "Fixed"}]
    assert held(page.store, i["old"], "Characteristic") == [{"Value": "about 3", "Units": "kg"}]   # nobody touched it
    names = {e["name"] for e in page.store.E.values()}
    assert {"Weight of Motor", "Weight of Bolt", "Cost of Bolt"} <= names
    await expect(motor).to_have_value("1.2 kg")   # read back from Innoslate
    await f.get_by_label("Unit of a weight typed without one").select_option("lb")
    await motor.fill("3")   # it was in kg, so it stays in kg
    await k.press("Enter")
    await expect(motor).to_have_value("3 kg")
    await f.locator("#save").click()
    await expect(f.locator("dialog[open]")).to_contain_text('Value: "1.2" to "3"')
    await expect(f.locator("dialog[open]")).not_to_contain_text("Units")   # only what is different
    await f.get_by_role("button", name="Keep editing").click()
    await expect(f.locator("dialog")).to_have_count(0)
    await bolt.fill("")
    await k.press("Enter")
    await expect(f.get_by_role("button", name="No weight (1)")).to_be_visible()
    await save(f)
    assert held(page.store, i["motor"], "Characteristic") == [{"Value": "3", "Units": "kg"}]   # the same item, not a second one
    assert held(page.store, i["bolt"], "Characteristic")[0].get("Value") in ("", None)


async def test_weight_and_cost_on_the_form_of_a_part(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "parts")
    i, form = page.ids, f.locator("dialog[open]")
    await f.get_by_role("button", name="Edit C.1 Vibration sensor").click()
    await form.get_by_label("Weight", exact=True).fill("heavy")
    await f.get_by_role("button", name="Save to draft").click()
    await expect(f.get_by_role("alert").filter(has_text="Weight:")).to_contain_text("Weight: Write a number and its unit, like 250 g or 1.2 kg.")
    await form.get_by_label("Weight", exact=True).fill("45")
    await form.get_by_label("Cost", exact=True).fill("$12.5")
    await f.get_by_role("button", name="Save to draft").click()
    await f.get_by_role("button", name="Undo").click()   # one step, with everything in it
    await expect(f.locator("#bar")).to_be_hidden()
    await f.get_by_role("button", name="Edit C.1 Vibration sensor").click()
    await form.get_by_label("Weight", exact=True).fill("45")
    await f.get_by_role("button", name="Save to draft").click()
    await f.get_by_role("button", name="As a list").click()   # there the button opens the form
    await f.locator("#add").click()
    await form.get_by_label("Name", exact=True).fill("Mast")
    await form.get_by_label("Weight", exact=True).fill("2,5 kg")
    await form.get_by_label("Cost", exact=True).fill("Rs 500 per hour")
    await form.locator(".sheet-foot .main").click()
    await save(f)
    assert held(page.store, i["p1"], "Characteristic") == [{"Value": "45", "Units": "g"}]
    mast = next(e for e in page.store.E.values() if e["name"] == "Mast")
    assert held(page.store, mast["id"], "Characteristic") == [{"Value": "2.5", "Units": "kg"}] and held(page.store, mast["id"], "Cost") == [{"Amount": 500, "Units": "Rs", "Rate": "Per Hour"}]
    await f.get_by_role("button", name="Edit C.1 Vibration sensor").click()
    await expect(form.get_by_label("Weight", exact=True)).to_have_value("45 g")
    await form.get_by_label("Name", exact=True).fill("Motion sensor")
    await f.get_by_role("button", name="Save to draft").click()
    await save(f)
    assert "Weight of Motion sensor" in {e["name"] for e in page.store.E.values()}


async def test_a_second_tab_and_a_part_with_two_weights(pages):  # noqa: F811
    def fill(store):
        i = tree(store, ("a", "C.1", "Arm"), ("b", "C.2", "Base"))
        i["w1"] = weigh(store, i["a"], "1", "kg"); i["w2"] = weigh(store, i["a"], "2", "kg")
        return i
    page, f, js = await pages(fill, "amounts")
    await expect(f.get_by_role("textbox", name="Weight of C.1 Arm")).to_have_count(0)   # nobody can say which one a box would mean
    await expect(f.locator("#view")).to_contain_text("Not counted, because this part has 2 weights.")
    await f.get_by_role("button", name="Open Weight of it: 1 kg").click()
    await f.locator("dialog[open]").get_by_label("Value", exact=True).fill("")
    await f.get_by_role("button", name="Save to draft").click()
    await expect(f.get_by_role("textbox", name="Weight of C.1 Arm")).to_have_value("2 kg")   # the empty one no longer counts
    base = f.get_by_role("textbox", name="Weight of C.2 Base")
    await base.focus()
    await page.keyboard.type("5")
    # another tab empties the draft, and its storage event has not come yet
    await js.evaluate("() => { const k = Object.keys(localStorage).find(k => k.startsWith('project-draft:') && !/:(made|unread)$/.test(k)); localStorage.removeItem(k); }")
    await page.keyboard.press("Tab")
    await expect(base).to_have_value("5 kg")
    await save(f)
    assert held(page.store, page.ids["b"], "Characteristic") == [{"Value": "5", "Units": "kg"}]
    assert len(held(page.store, page.ids["a"], "Characteristic")) == 2 and "" not in [x.get("Value") for x in held(page.store, page.ids["a"], "Characteristic")]


async def test_no_parts_yet(pages):  # noqa: F811
    _, f, _ = await pages(samples.empty, "guide")
    await f.locator("#all-pages").click()
    await go(f, "amounts")
    await expect(f.locator("#view")).to_contain_text("No parts yet")
    await f.get_by_role("button", name="Go to parts").click()
    await expect(f.locator("#view h1")).to_have_text("Parts")


async def test_the_total_in_numbers_and_used_as_the_current_value(pages):  # noqa: F811
    def fill(store):
        i = tree(store, ("arm", "C.1", "Arm"), ("motor", "C.1.1", "Motor", "arm"), ("base", "C.2", "Base"))
        weigh(store, i["motor"], "1.2", "kg"); weigh(store, i["base"], "700", "g")
        i["total"] = store.add("Measure", "M.3", "Total weight", attrs={"Threshold Value": "2", "Units": "kg"})
        i["part"] = store.add("Measure", "M.4", "Weight of the arm", attrs={"Threshold Value": "1000", "Units": "g", "Projected Value": "900"}, links=[("specifies", i["arm"])])
        i["other"] = store.add("Measure", "M.5", "Weight of the box", attrs={"Threshold Value": "1", "Units": "kg", "Projected Value": "0.5"})
        return i
    page, f, js = await pages(fill, "measures")
    row = lambda n: f.get_by_role("row", name=n)  # noqa: E731
    await expect(f.locator("[data-total=weight]")).to_contain_text("1.9 kg")
    await expect(f.locator("[data-total=weight]")).to_contain_text("0.1 kg left under the limit of 2 kg.")   # not the box, which is about something else
    await expect(f.locator("[data-total=cost]")).to_contain_text("No costs yet")
    await expect(row("M.4 Weight of the arm")).to_contain_text("Within limit")   # a weight below its limit is fine, also without a goal
    await expect(row("M.4 Weight of the arm")).to_contain_text("Parts in C.1 Arm: 1,200 g.")
    await expect(row("M.5 Weight of the box")).to_contain_text("pick the part it is about")
    assert (page.store.E[page.ids["total"]]["attrs"].keys() & {"13"}) == set()   # nothing is written by itself
    await row("M.3 Total weight").get_by_role("button", name="Use 1.9 kg from the parts").click()
    await expect(row("M.3 Total weight")).to_contain_text("Within limit")
    await row("M.4 Weight of the arm").get_by_role("button", name="Use 1200 g").click()
    await expect(row("M.4 Weight of the arm")).to_contain_text("Misses limit")
    await expect(row("M.4 Weight of the arm").get_by_role("button", name="Use")).to_have_count(0)
    await save(f)
    names = {p["name"]: str(p["id"]) for p in page.store.schema["properties"] if p.get("classId") == page.store.class_id["Measure"]}
    assert [page.store.E[page.ids[k]]["attrs"][names["Projected Value"]] for k in ("total", "part")] == ["1.9", "1200"]
    await f.locator("[data-total=cost]").get_by_role("button", name="Set a limit for the total cost").click()
    await expect(f.get_by_label("Name", exact=True)).to_have_value("Total cost")
    await expect(f.get_by_label("Units", exact=True)).to_have_value("Rs")
