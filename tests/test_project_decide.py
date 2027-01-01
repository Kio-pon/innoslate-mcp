"""The trade study and risk pages: the comparison kept as a table in Innoslate, and the risk matrix."""
from __future__ import annotations

import json
import re

import samples
from playwright.async_api import expect
from page_list import GO, go
from project_pages import pages, save  # noqa: F401

LINE = "Weighted scores. Each option is rated from 1 (poor) to 5 (strong) on every criterion."
TABLE = ("<table><thead><tr><th>Criterion</th><th>Weight</th><th>Vibration sensor</th><th>Camera</th></tr></thead><tbody><tr><td>Cost</td><td>1</td><td>4</td><td>2</td></tr>"
         "<tr><td>Accuracy</td><td>2</td><td>5</td><td>?</td></tr><tr><td>Weighted total</td><td></td><td>4.67</td><td>?</td></tr></tbody></table>")
STUDY = f"<p>Which sensor should detect a stop?</p><p>{LINE}</p>{TABLE}<p>Prices from two shops.</p>"
FOREIGN = "<p>We looked at two servers.</p><table><tbody><tr><td>Factory</td><td>works offline</td></tr></tbody></table>"


def art(store, number, name, html):
    eid = store.add("Artifact", number, name, labels=["Trade Study"])
    store.E[eid]["description"] = html
    return eid


def with_studies(store):
    ids = samples.chain(store)
    ids["study"], ids["foreign"] = art(store, "TS.3", "Stop sensor", STUDY), art(store, "TS.4", "Where to run the server", FOREIGN)
    ids["old"] = store.add("Decision", "D.1", "Alert channel", "Send text messages.")
    return ids


async def test_the_comparison_as_text(pages):  # noqa: F811
    _, _, js = await pages(samples.empty, "studies")
    pugh = {"method": "pugh", "question": 'Is "A" < B & C?', "baseline": 1, "options": ["<b>Camera</b>", "R&D \"box\" 'x'", "نگرانی کا سینسر", "baseline"],
            "criteria": [{"name": "Cost < 5 & up", "weight": 1.5}, {"name": "Weighted net", "weight": None}, {"name": "速度", "weight": 3}],
            "scores": [[1, 0, -1, None], [0, 0, 0, 1], [None, 0, 1, -1]], "notes": "First line, 5 < 6\nSecond & last"}
    weighted = {"method": "weighted", "question": "Which?", "baseline": 0, "options": ["A", "B"], "criteria": [{"name": "Cost", "weight": 2}], "scores": [[5, None]], "notes": ""}
    for s in (pugh, weighted):
        assert await js.evaluate("s => Study.decode(Study.encode(s))", s) == s
    html = await js.evaluate("s => Study.encode(s)", pugh)
    assert "&lt;b&gt;Camera" in html and "data-" not in html and "class=" not in html
    # what an editor may add without changing a word is fine, anything that a rewrite would lose is not
    assert await js.evaluate("h => Study.decode(h)?.options", STUDY.replace("<table>", '<table class="x" style="width:50%">\n').replace("<td>Cost</td>", "<td><p>Cost</p></td>")) == ["Vibration sensor", "Camera"]
    for other in ["", None, "<p>Text</p>", FOREIGN, STUDY.replace("4.67", "4.70"), STUDY.replace("<td>Cost</td>", "<td><b>Cost</b></td>"), STUDY + "<ul><li>More</li></ul>", STUDY + "loose words", "<h2>Study</h2>" + STUDY,
                  STUDY.replace("<td>4</td>", "<td>7</td>"), STUDY.replace(LINE, "Scores."), STUDY + TABLE, STUDY.replace("<td>Cost</td><td>1</td>", "<td>Cost</td><td>-1</td>")]:
        assert await js.evaluate("h => Study.decode(h)", other) is None, other

    async def ask(method, scores, weights, baseline=0):
        s = {"method": method, "question": "q", "baseline": baseline, "options": list("ABC")[:len(scores[0])], "criteria": [{"name": f"k{i}", "weight": w} for i, w in enumerate(weights)], "scores": scores, "notes": ""}
        return await js.evaluate("s => { const t = Study.totals(s); return [t.each.map(x => x.total), t.leaders, t.complete, Study.verdict(s), Study.sensitivity(s)]; }", s)
    assert await ask("weighted", [[4, 2, 5], [5, 4, 2]], [1, 2]) == [[4.67, 3.33, 3], [0], True, "A leads with 4.67 out of 5.", "The winner stays the same if you double the weight of any criterion."]
    assert await ask("weighted", [[5, 1], [2, 5]], [3, 2]) == [[3.8, 2.6], [0], True, "A leads with 3.80 out of 5.", "Doubling the weight of k1 changes the result: A and B would tie."]
    assert (await ask("weighted", [[5, 1], [2, 5]], [1, 1]))[4] == "Doubling the weight of k1 changes the result: B would lead."
    assert await ask("weighted", [[3, 5], [5, 3]], [1, 1]) == [[4, 4], [0, 1], True, "A and B tie at 4.00 out of 5.", "Doubling the weight of k0 changes the result: B would lead. Doubling the weight of k1 changes the result: A would lead."]
    assert (await ask("weighted", [[4, 4], [2, 2]], [1, 1]))[4] == "The tie stays if you double the weight of any criterion."
    assert await ask("weighted", [[4, 2, None], [5, 4, 5]], [1, 2]) == [[4.67, 3.33, None], [0], False, "A leads with 4.67 out of 5. C is incomplete, so it is left out.", ""]
    assert (await ask("weighted", [[4, None]], [1]))[1:3] == [[], False]
    assert await ask("pugh", [[0, 1, -1], [0, 1, -1], [0, -1, 1]], [1, 1, 3]) == [[0, -1, 1], [2], True, "C leads with a weighted net of +1.", "Doubling the weight of k0 or k1 changes the result: A, B and C would tie."]
    assert (await ask("pugh", [[-1, 0]], [2], 1))[:2] == [[-2, 0], [1]]          # nothing beats the baseline
    assert (await ask("pugh", [[0, 1]], [None]))[3] == "Give every criterion a weight above 0 to see the totals."


async def test_new_study_and_decision_reach_innoslate(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "studies")
    await f.get_by_role("button", name="Add trade study").click()
    await f.locator("#ts-keep").click()
    await expect(f.get_by_role("alert")).to_have_text("Write the decision question first.")
    await f.locator("#ts-q").fill("Which <sensor> should we buy?")
    await f.locator("#ts-o0").fill("Camera")
    await f.locator("#ts-o1").fill("Vibration & sound")
    await f.locator("#ts-c0").fill("Cost")
    await f.get_by_role("button", name="Add criterion").click()
    await expect(f.locator("#ts-c1")).to_be_focused()
    await page.keyboard.type("Accuracy")
    await page.keyboard.press("Tab")
    await page.keyboard.type("2")
    await f.locator("#ts-w1").fill("2")
    await f.get_by_label("Cost, Vibration & sound").focus()
    await page.keyboard.press("-")
    await expect(f.locator(".ts-result")).to_have_text("Score at least two options on every criterion to see which one leads.")
    await f.get_by_label("Accuracy, Vibration & sound").focus()
    await page.keyboard.press("+")
    await expect(f.locator(".ts-result")).to_have_text("Vibration & sound leads with a weighted net of +1.")
    await expect(f.locator("#ts-t2-1")).to_have_text("+1leads")
    await f.locator("#ts-keep").click()
    row = f.locator("[aria-labelledby=ts-h] article", has_text="Which <sensor> should we buy")
    await expect(row).to_contain_text("Vibration & sound leads with a weighted net of +1.")
    await expect(row).to_contain_text("No decision yet")
    await row.get_by_role("button", name="Add decision for").click()
    sheet = f.locator("dialog.sheet")
    await expect(sheet.get_by_label("What was decided?")).to_have_value("We chose Vibration & sound.")
    for box, number in (("Answers", "SYS.1.1"), ("Selects", "C.1")):
        await sheet.get_by_role("combobox", name=f"{box}: find").fill(number)
        await page.keyboard.press("Enter")
    await sheet.get_by_role("button", name="Add decision").click()
    await expect(row).to_contain_text("Decided in DEC.1")
    await expect(f.locator("[aria-labelledby=dec-h]")).to_contain_text("Based on ART.1")
    await save(f)

    items = {e["number"]: e for e in page.store.E.values()}
    study, decision, rel = items["ART.1"], items["DEC.1"], page.store.rel
    assert study["description"].startswith("<p>Which &lt;sensor&gt; should we buy?</p><p>Pugh matrix.")
    assert await js.evaluate("h => Study.decode(h).scores", study["description"]) == [[0, -1], [0, 1]]
    assert [x["name"] for x in page.store.schema["labels"] if x["id"] in study["labelIds"]] == ["Trade Study"]
    assert {(r["relationId"], r["targetId"]) for r in decision["rels"]} == {(rel["result of"], study["id"]), (rel["result of"], page.ids["s1"]), (rel["result of"], page.ids["p1"])}
    assert any("leads with a weighted net of +1. See ART.1." in str(v) for v in decision["attrs"].values())


async def test_edit_a_study_and_leave_a_foreign_one_alone(pages):  # noqa: F811
    page, f, js = await pages(with_studies, "studies")
    ours, foreign = f.locator(f"[data-id='{page.ids['study']}']"), f.locator(f"[data-id='{page.ids['foreign']}']")
    await expect(ours).to_contain_text("Camera (incomplete)")
    await expect(foreign).to_contain_text("works offline")
    assert await foreign.get_by_role("button", name="comparison").count() == 0
    await foreign.get_by_role("button", name="Edit").click()
    await expect(f.locator("dialog.sheet .rich-box table")).to_be_visible()   # shown as it is in Innoslate, and kept unless asked
    await expect(f.locator("dialog.sheet textarea.main-text")).to_be_hidden()
    await f.locator("dialog.sheet").get_by_role("button", name="Close").click()
    await expect(f.locator("section", has_text="Send text messages.")).to_contain_text("No reason written yet")

    # opening and closing without a change leaves nothing behind
    await ours.get_by_role("button", name="Edit comparison").click()
    await f.locator("#ts-keep").click()
    await expect(f.locator("#bar")).to_be_hidden()

    # removing can be taken back, a new baseline keeps only the scores that still follow, and the other method keeps its scores
    await ours.get_by_role("button", name="Edit comparison").click()
    await f.get_by_role("button", name="Remove Accuracy").click()
    assert await f.locator("#ts-c1").count() == 0
    await f.get_by_role("button", name="Undo").click()
    await expect(f.locator("#ts-c1")).to_have_value("Accuracy")
    await f.locator("#ts-m-pugh").check()
    await f.get_by_role("button", name="Add option").click()
    await page.keyboard.type("Microphone")
    for cell, key in (("#ts-s0-1", "+"), ("#ts-s0-2", "+"), ("#ts-s1-1", "+"), ("#ts-s1-2", "-")):
        await f.locator(cell).focus()
        await page.keyboard.press(key)
    await f.locator("#ts-b1").check()
    assert await js.evaluate("[...document.querySelectorAll('.ts-grid select')].map(s => s.value)") == ["-1", "", "-1", "-1"]
    await f.locator("#ts-m-weighted").check()
    await f.get_by_role("button", name="Remove Microphone").click()
    await f.locator("#ts-s1-1").focus()
    await page.keyboard.press("1")
    await expect(f.locator(".ts-result")).to_have_text("Vibration sensor leads with 4.67 out of 5.")

    # unfinished work waits on the list, even after the page was closed
    await f.locator("#view").get_by_role("button", name="Trade studies", exact=True).click()
    await expect(ours).to_contain_text("aren't in your draft yet")
    await page.reload()
    page, f, js = await pages.again("studies")
    ours = f.locator(f"[data-id='{page.ids['study']}']")
    await ours.get_by_role("button", name="Continue").click()
    await expect(f.locator("#ts-s1-1")).to_have_value("1")
    await f.locator("#ts-keep").click()
    await expect(ours).to_contain_text("Vibration sensor (4.67), Camera (1.33)")
    await save(f)
    store = page.store.E
    assert store[page.ids["study"]]["description"] == STUDY.replace("<td>5</td><td>?</td>", "<td>5</td><td>1</td>").replace("<td>4.67</td><td>?</td>", "<td>4.67</td><td>1.33</td>")
    assert store[page.ids["study"]]["name"] == "Stop sensor" and store[page.ids["foreign"]]["description"] == FOREIGN

    # a study saved before the wording changed still opens as a comparison
    old = STUDY.replace(LINE, "Weighted scores. Each option gets 1 (poor) to 5 (very good) for each criterion.")
    assert old != STUDY and await js.evaluate("h => JSON.stringify(Study.decode(h))", old) == await js.evaluate("h => JSON.stringify(Study.decode(h))", STUDY) != "null"

    # somebody else changes the study while it is open here: say so first, and never replace what this page cannot read
    await ours.get_by_role("button", name="Edit comparison").click()
    await f.locator("#ts-s0-0").select_option("3")
    await js.evaluate("() => { const real = connector.model; connector.model = async o => { const m = await real(o); return { ...m, items: m.items.map(x => x.number === 'TS.3' ? { ...x, html: window.theirs } : x) }; }; }")
    for theirs, said in ((STUDY, "Press the button again to replace their version"), (FOREIGN, "Nothing was overwritten")):
        await js.evaluate("h => { window.theirs = h; }", theirs)
        await go(f, "overview")
        await f.locator("#reload").click()
        await expect(f.locator("#reload")).to_be_enabled()
        await go(f, "studies")
        await ours.get_by_role("button", name="Continue").click()
        await f.locator("#ts-keep").click()
        await expect(f.get_by_role("alert")).to_contain_text(said)
        await expect(f.locator("#bar")).to_be_hidden()


RISKS = [("R.1", 0, 0, "Open"), ("R.2", 20, 19.9, "Open"), ("R.3", 100, 100, "Open"), ("R.4", 99, 80, None), ("R.5", 40, 60, "Open"), ("R.6", None, 50, "Open"), ("R.7", 90, 90, "Resolved"), ("R.8", 90, 90, "Duplicate")]


def with_risks(store):
    ids = samples.chain(store)
    del store.E[ids["risk"]], store.E[ids["issue"]]
    for e in store.E.values():
        e["rels"] = [r for r in e["rels"] if r["targetId"] in store.E]
    for number, p, c, status in RISKS:
        attrs = {k: v for k, v in {"Probability": p, "Consequence": c, "Status": status}.items() if v is not None}
        ids[number] = store.add("Risk", number, f"Risk {number[2:]}", "Something.", attrs=attrs, links=[("caused by", ids["p1"]), *([("mitigated by", ids["f1"])] if number == "R.4" else [])])
    store.add("Issue", "ISS.1", "Which phones?", attrs={"Status": "Closed", "Priority": "Critical"})
    store.add("Issue", "ISS.2", "Who pays?", attrs={"Status": "Open", "Priority": "Minor"}, links=[("caused by", ids["r1"])])
    store.add("Issue", "ISS.3", "How loud is it?", attrs={"Status": "Open", "Priority": "Serious"})
    return ids


async def test_risk_matrix(pages):  # noqa: F811
    page, f, js = await pages(with_risks, "risks")
    where = await js.evaluate("Object.fromEntries([...document.querySelectorAll('.rk-cell')].filter(b => b.querySelector('.rk-nums').children.length).map(b => [b.id, [...b.querySelectorAll('.rk-nums span')].map(s => s.textContent)]))")
    assert where == {"rk-0-0": ["R.1"], "rk-1-0": ["R.2"], "rk-4-4": ["R.3", "R.4"], "rk-2-3": ["R.5"]}
    assert await f.locator(".rk-cell").count() == 25
    await expect(f.locator("#rk-4-4")).to_have_accessible_name("Probability 80 to 100%, impact 80 to 100%, high risk, 2 risks: R.3, R.4")
    side = f.locator(".rk-side")
    await expect(side).to_contain_text("2 risks hidden from the matrix because they are settled or closed")
    await expect(side.get_by_role("button", name="R.6 Risk 6")).to_be_visible()
    numbers = "[...document.querySelectorAll('[aria-labelledby=rk-h] .row .num')].map(n => n.textContent)"
    assert await js.evaluate(numbers) == ["R.3", "R.4", "R.5", "R.2", "R.1", "R.6", "R.7", "R.8"]
    rows = f.locator("[aria-labelledby=rk-h] article")
    await expect(rows.nth(0)).to_contain_text("Nothing reduces this high risk yet")
    await expect(rows.nth(1)).to_contain_text("Reduced by F.1 Detect a machine stop")
    await expect(rows.nth(5)).to_contain_text("Unrated")
    assert "Nothing reduces" not in await rows.nth(6).inner_text()

    # one stop for Tab, the arrow keys move and stop at the edge, Enter filters and filters again to clear
    assert await f.locator(".rk-cell[tabindex='0']").count() == 1
    await f.locator("#rk-4-4").focus()
    for key in ("ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft"):
        await page.keyboard.press(key)
    await expect(f.locator("#rk-2-3")).to_be_focused()
    await page.keyboard.press("Enter")
    assert await js.evaluate(numbers) == ["R.5"]
    await expect(f.locator("#rk-2-3")).to_have_attribute("aria-pressed", "true")
    await page.keyboard.press("ArrowLeft")
    await page.keyboard.press("Space")
    await expect(f.locator("[aria-labelledby=rk-h]")).to_contain_text("No open risks in this cell.")
    await f.get_by_role("button", name="Show all risks").click()
    assert len(await js.evaluate(numbers)) == 8

    # rating the unrated one moves it into the matrix
    await side.get_by_role("button", name="R.6 Risk 6").click()
    await f.locator("#item-edit").click()
    await f.get_by_label("Probability (%)").fill("60")
    await f.get_by_role("button", name="Save to draft").click()
    await f.locator("#item-back").click()
    await expect(f.locator("#rk-3-2")).to_contain_text("R.6")
    await f.get_by_role("button", name="Edit R.1 Risk 1").click()
    await f.locator("dialog[open]").get_by_label("Impact (%)").fill("20")
    await f.locator("dialog[open]").get_by_role("button", name="Save to draft").click()
    await expect(f.locator("#rk-0-1")).to_contain_text("R.1")
    assert await js.evaluate("document.activeElement.dataset.tip") == "Edit"
    assert await js.evaluate("[...document.querySelectorAll('[aria-labelledby=iss-h] .row .num')].map(n => n.textContent)") == ["ISS.2", "ISS.3", "ISS.1"]   # open first, and the one nobody touched for longest on top
    await expect(f.locator("[aria-labelledby=iss-h]")).to_contain_text("About SR.1.1 Alert within 5 seconds")


def crowded(store):
    ids = samples.chain(store)
    long = "Supervisors of the night shift miss the alert because the phone is in a locker on the other side of the building"
    for n in range(60):
        store.add("Risk", f"RISK-2026-{n:03d}", long, attrs={"Probability": n * 37 % 101, "Consequence": n * 53 % 101}, links=[("caused by", ids["p1"])])
    options = ["Bluetooth_temperature_probe_with_no_breaks_in_name", long, "C", "D", "E", "F"]
    study = {"method": "weighted", "question": long, "baseline": 0, "options": options, "criteria": [{"name": f"{long} {n}", "weight": 1} for n in range(12)], "scores": [[1 + (n + o) % 5 for o in range(6)] for n in range(12)], "notes": ""}
    ids["study"], ids["made"] = art(store, "TS.3", long, ""), study
    return ids


async def test_empty_and_crowded_projects_fit(pages):  # noqa: F811
    page, f, js = await pages(crowded, "studies")
    fits = "document.documentElement.scrollWidth <= innerWidth"
    page.store.E[page.ids["study"]]["description"] = await js.evaluate("s => Study.encode(s)", page.ids["made"])
    page.store.E[page.ids["study"]]["version"] += 1
    await js.evaluate("connector.model({ fresh: true })")
    await page.reload()
    _, f, js = await pages.again("studies")
    for width in (1360, 800, 390):
        await page.set_viewport_size({"width": width, "height": 860})
        await js.evaluate(GO, "studies")
        assert await js.evaluate(fits)
        await f.get_by_role("button", name="Edit comparison").click()
        assert await f.locator(".ts-grid select").count() == 72 and await js.evaluate(fits)
        await js.evaluate(GO, "risks")
        assert await f.locator("[aria-labelledby=rk-h] article").count() == 50 and await js.evaluate(fits)


async def test_an_empty_project_says_what_to_do(pages):  # noqa: F811
    _, f, js = await pages(samples.empty, "risks")
    await expect(f.get_by_role("button", name="Add first risk")).to_be_visible()
    await expect(f.locator("[aria-labelledby=iss-h]")).to_contain_text("Example: How long are alerts kept?")
    await js.evaluate(GO, "studies")
    await expect(f.locator("#view")).to_contain_text("No trade studies yet")
    await f.get_by_role("button", name="Add trade study").click()
    await f.locator("#ts-q").fill("Which one?")
    await f.locator("#view").get_by_role("button", name="Trade studies", exact=True).click()
    await expect(f.locator("#view")).to_contain_text("Not in your draft yet: Which one?")
    await f.get_by_role("button", name="Drop changes").click()
    await f.get_by_role("button", name="Drop changes").click()
    assert await js.evaluate("Object.keys(localStorage).filter(k => k.startsWith('project-studies'))") == []
    assert "Not added yet" not in await f.locator("#view").inner_text()


PROSE = """<p>Weighted method. Criteria (weight): cost (0.3); size, with the case (0.2); accuracy (0.5). Totals: A Camera 3.10; B Vibration sensor 4.40.</p>"""


async def test_a_study_written_in_innoslate_is_read_and_scored_here(pages):  # noqa: F811
    def seed(store):
        ids = samples.chain(store)
        ids["prose"] = store.add("Artifact", "TS.8", "Trade study: sensor", labels=["Trade Study"])
        store.E[ids["prose"]]["description"] = PROSE
        ids["grid"] = store.add("Artifact", "TS.9", "Trade study: horn", labels=["Trade Study"])
        store.E[ids["grid"]]["description"] = ("<p>Which horn?</p><table><tr><th>Criteria</th><th>Weight</th><th>Loud</th><th>Small</th></tr><tr><td>Price</td><td>2</td><td>S</td><td>+</td></tr>"
                                               "<tr><td>Range</td><td>3</td><td>S</td><td>-</td></tr><tr><td>Total</td><td></td><td>0</td><td>-1</td></tr></table>")
        return ids
    page, f, js = await pages(seed, "studies")
    ids, store = page.ids, page.store
    line = f.locator(f"article[data-id='{ids['prose']}']")
    await expect(line).to_contain_text("B Vibration sensor leads with 4.4.")
    assert await line.get_by_role("button", name="in Innoslate").count() == 0, "the study is read here"
    await line.get_by_role("button", name="Open TS.8").click()
    await expect(f.locator("#view")).to_contain_text("size, with the case")
    await expect(f.locator("#view")).to_contain_text("20%")
    await f.get_by_role("button", name="Score it here").click()
    await expect(f.locator("#ts-c1")).to_have_value("size, with the case")
    await expect(f.locator("#ts-o1")).to_have_value("B Vibration sensor")
    for at in ("0-0", "1-0", "2-0"):
        await f.locator(f"#ts-s{at}").select_option("3")
    await f.locator("#ts-keep").click()
    await save(f)
    now = store.E[ids["prose"]]["description"]
    assert "<table" in now and "Totals: A Camera 3.10; B Vibration sensor 4.40." in now, "the words that were there are kept"

    read = await js.evaluate("async id => { const m = await connector.model(); return Study.glean(m.items.find(e => e.id === id).html); }", ids["grid"])
    assert read["method"] == "pugh" and read["options"] == ["Loud", "Small"] and read["scores"] == [[0, 1], [0, -1]]
    assert read["criteria"] == [{"name": "Price", "weight": 2}, {"name": "Range", "weight": 3}]
    none = await js.evaluate("Study.glean('<p>We looked at three cameras and liked the second (0.3 kg).</p>')")
    assert not none["options"] and not none["criteria"], "nothing is guessed"


async def test_link_a_risk_from_its_row(pages):  # noqa: F811
    page, f, _ = await pages(samples.chain, "risks")
    ids, store = page.ids, page.store
    line = f.locator(f"article[data-id='{ids['risk']}']")
    await line.get_by_role("button", name=re.compile("^Reduced by: change links")).click()
    ask = f.locator("dialog.choose[open]")
    await ask.get_by_role("button", name="Parts").click()
    await ask.get_by_role("checkbox", name=re.compile("C.2")).check()
    await ask.get_by_role("button", name="Done").click()
    await expect(line).to_contain_text("C.2")
    await save(f)
    c2 = next(i for i, e in store.E.items() if e["number"] == "C.2")
    assert any(r["targetId"] == c2 and r["relationId"] == store.rel["mitigated by"] for r in store.E[ids["risk"]]["rels"])
