"""Numbers, names and repeated text: what is found, what is suggested, and two people who save at the same time."""
from __future__ import annotations

import pytest

pytest.importorskip("playwright.async_api")

import samples  # noqa: E402
from playwright.async_api import expect  # noqa: E402
from project_pages import pages, save  # noqa: E402,F401

pytestmark = pytest.mark.asyncio

GRAPH = "async () => { const m = await connector.model(); window.g = Graph.build(Draft.apply(m.items), m.schema); Kit.use(g); }"
FOUND = """() => Object.fromEntries(g.items.map(e => [`${e.number} ${Kit.nameOf(e)}`, Naming.of(g, e).filter(f => !f.keeps).map(f => [f.code + (f.near ? ' near' : ''), f.say, f.fix?.number ?? f.fix?.name ?? null])]).filter(x => x[1].length))"""


def untidy(store) -> dict:
    """The sample project with numbers and names that went wrong."""
    i, a = samples.chain(store), store.add
    sys, sr = ("sourced by", i["sys"]), ("sourced by", i["sr"])
    for n, words in enumerate(["show each alert on a red screen", "keep the alert log for a year", "restart after a power cut"], 4):
        i[f"s{n}"] = a("Requirement", f"SYS.1.{n}", f"Extra {words}", f"The system shall {words}.", links=[sys, ("traced from", i["r3"])])
    i["twin"] = a("Requirement", "SYS.1.2", "Play a tone", "The system shall play a tone with each alert.", links=[sys, ("traced from", i["r3"])])
    i["child"] = a("Requirement", "SYS.1.2.1", "Loud tone", "The tone shall reach 80 dB at 1 m.", links=[("decomposes", i["twin"])])
    i["odd"] = a("Requirement", "REQ-9", "Dim at night", "The system shall dim the screen at night.", links=[sys, ("traced from", i["r3"])])
    i["none"] = a("Requirement", "", "Mute", "The system shall let a supervisor mute one alert.", links=[sys, ("traced from", i["r3"])])
    i["copy"] = a("Requirement", "SR.1.4", "Log twice", "The system shall keep the alert log for a year.", links=[sr, ("traced from", i["n3"])])
    i["near"] = a("Action", "F.4", "Detect machine stops")
    i["verb"] = a("Action", "F.5", "Sending the weekly mail")
    i["shall"] = a("Action", "F.6", "The system shall count the stops")
    i["left"] = a("Action", "F.7", "New Action")
    i["file"] = a("Artifact", "ART.1", "IMG_20260114_1022.jpg")
    # good work that must stay quiet: a second document with its own numbers, a sentence that says who does it, two tests that differ in one number
    i["who"] = a("Action", "F.8", "The operator restarts the machine")
    i["t1"] = a("Test Case", "TC.3", "Test Area 1", links=[("references", i["suite"])])
    i["t2"] = a("Test Case", "TC.4", "Test Area 2", links=[("references", i["suite"])])
    return i


def crowded(store) -> dict:
    """Two teams that both began at UN.1."""
    i, a = samples.chain(store), store.add
    i["un2"] = a("Artifact", "UN.1", "Needs of the night shift", labels=["Requirements Document"])
    for n, words in enumerate(["Night crews work with the lights off.", "The guard needs to know who is on site."], 1):
        i[f"b{n}"] = a("Statement", f"UN.1.{n}", "", words, links=[("sourced by", i["un2"])])
    i["note"] = a("Requirement", "SR.1.5", "Quiet alert", "The system shall flash a lamp for UN.1.2 when it is dark.", links=[("sourced by", i["sr"]), ("traced from", i["b1"])])
    return i


def teammate(store, cls, number, name, text="", links=()) -> int:
    """Somebody else saves an item now: it is in the project and in its list of changes."""
    eid = store.add(cls, number, name, text, links=links, by="teammate")
    now = store.E[eid]["created"] = store.E[eid]["modified"] = max([1_790_000_000_000] + [c["date"] for c in store.changes[:1]]) + 1
    store.changes.insert(0, {"id": eid, "username": "teammate", "date": now, "type": "CREATE"})
    return eid


def bound(store) -> dict:
    """A user need that binds like a requirement does, beside one that says what the person can do."""
    i, a = samples.chain(store), store.add
    for n, words in enumerate(["The operator shall read alerts at night.", "The operator can read alerts at night."], 7):
        i[f"w{n}"] = a("Statement", f"UN.1.{n}", f"Night {n}", words, links=[("sourced by", i["un"])])
    return i


async def test_a_need_that_binds_is_told_and_one_that_says_what_a_person_can_do_is_not(pages):  # noqa: F811
    page, f, js = await pages(bound, "check")
    await expect(f.locator("#ck-binds")).to_contain_text("1 user need is written like a requirement")
    await expect(f.locator("#ck-binds")).to_contain_text('Says "shall"')
    await expect(f.locator("#ck-binds")).not_to_contain_text("Night 8")


async def test_each_problem_is_found_with_its_fix(pages):  # noqa: F811
    page, f, js = await pages(untidy, "check")
    await js.evaluate(GRAPH)
    found = await js.evaluate(FOUND)
    assert found == {
        "SYS.1.2 Play a tone": [["taken", 'SYS.1.2 is already the number of "Deliver in 3 seconds"', "SYS.1.7"]],
        "REQ-9 Dim at night": [["odd", "The numbers around it look like SYS.1.1", "SYS.1.9"]],
        " Mute": [["missing", "No number", "SYS.1.8"]],
        "SR.1.4 Log twice": [["twin", "Same text as SYS.1.5 in SYS.1", None]],
        "F.4 Detect machine stops": [["twin near", 'Almost the same name as F.1, "Detect a machine stop"', None]],
        "F.5 Sending the weekly mail": [["verb", 'Starts with "Sending"', "Send the weekly mail"]],
        "F.6 The system shall count the stops": [["verb", "Written like a requirement", "Count the stops"]],
        "F.7 New Action": [["leftover", '"New Action" is a placeholder name', None]],
        "ART.1 IMG_20260114_1022.jpg": [["filename", "Named by a phone, a scanner or a new file", None]]}


async def test_good_work_stays_quiet(pages):  # noqa: F811
    _, _, js = await pages(samples.chain, "check")
    await js.evaluate(GRAPH)
    assert await js.evaluate(FOUND) == {}
    ask = "x => Naming.forNew(g, x).map(f => f.code + (f.near ? ' near' : ''))"
    for kind, name, text, want in [
        ("functions", "Detect a machine stop", "", ["twin"]), ("functions", "detect machine stops", "", ["case", "twin near"]), ("functions", "Detect a machien stop", "", ["twin near"]),
        ("functions", "Detect a machine start", "", []), ("functions", "Detect 2 machine stops", "", []), ("connections", "Server to sensor", "", []),
        ("system", "", "The system shall detect a stop within 2 seconds.", None), ("system", "", "The system shall detect a stop within 5 seconds.", [])]:
        got = await js.evaluate(ask, {"kind": kind, "name": name, "text": text})
        assert want is None or got == want or (name.startswith("detect") and got == want[1:]), (name or text, got)


def imported(store) -> dict:
    """A Word file that came in with its section titles and its own numbers, next to a second one with the same sections."""
    i, a = samples.chain(store), store.add
    for k in ("one", "two"):
        d = i[k] = a("Artifact", "", f"Stage {k}", labels=["Requirements Document"])
        i[k + "h"] = a("Requirement", "3.1", "purpose", "Guidance: say what this section is for.", links=[("sourced by", d)])
        i[k + "r"] = a("Requirement", "3.2", "Dim", f"The system shall dim the {k} lamp at night.", links=[("sourced by", d), ("traced from", i["r3"])])
    i["same"] = a("Requirement", "3.1", "Ring", "The system shall ring when the door opens.", links=[("sourced by", i["one"]), ("traced from", i["r3"])])
    return i


async def test_section_titles_are_left_alone(pages):  # noqa: F811
    _, _, js = await pages(imported, "check")
    await js.evaluate(GRAPH)
    assert await js.evaluate(FOUND) == {"3.1 Ring": [["taken", '3.1 is already the number of "purpose"', "3.3"]]}, "one real repeat, and nothing about titles or the second file"


async def test_while_somebody_types(pages):  # noqa: F811
    page, _, js = await pages(untidy, "check")
    await js.evaluate(GRAPH)
    i, ask = page.ids, "x => Naming.forNew(g, x).map(f => [f.code, f.level, f.fix?.number ?? null, f.other?.id ?? null])"
    assert await js.evaluate(ask, {"kind": "system", "number": "SYS.1.3", "docId": i["sys"]}) == [["taken", "bad", "SYS.1.7", i["s3"]]]
    assert await js.evaluate(ask, {"kind": "system", "number": "SYS.1.3", "docId": i["sys"], "except": i["s3"]}) == []
    assert await js.evaluate(ask, {"kind": "system", "number": "SYS.1.7", "docId": i["sys"]}) == [], "asking twice does not use a number up"
    assert await js.evaluate(ask, {"kind": "system", "number": "S-12", "docId": i["sys"]}) == [["odd", "warn", "SYS.1.7", None]]
    assert await js.evaluate(ask, {"kind": "functions", "number": "", "name": "", "text": ""}) == []


async def test_fast_enough_for_1500_items(pages):  # noqa: F811
    _, _, js = await pages(samples.chain, "check")
    ms = await js.evaluate("""async () => {
      const m = await connector.model(), base = m.items.filter(e => e.html), words = 'sensor alert screen motor valve report shift machine door light pump filter belt guard panel relay'.split(' '), many = [...m.items];
      for (let i = 0; many.length < 1500; i++) { const w = [0, 1, 2, 3, 4].map(k => words[(i * (k * 2 + 3) + (i >> k)) % 16]).join(' '); many.push({ ...base[i % base.length], id: 90000 + i, number: `Q.1.${i}`, name: `Check ${w} ${i}`, html: `<p>The system shall show ${w} within ${i} seconds.</p>` }); }
      const times = []; for (let n = 0; n < 4; n++) { const g = Graph.build(many, m.schema); Kit.use(g); many.forEach(Kit.textOf); const t = performance.now(); for (const e of g.items) Naming.of(g, e); times.push(performance.now() - t); }
      return Math.min(...times); }""")
    print(f"1500 items read in {ms:.0f} ms")
    assert ms < 150


async def test_change_the_ticked_ones_and_take_it_back(pages):  # noqa: F811
    page, f, js = await pages(untidy, "check")
    twice = f.locator("#ck-twice")
    await expect(twice).to_contain_text("1 number inside moves along.")
    await expect(twice.locator(".nm-to")).to_contain_text("SYS.1.7")
    await f.get_by_role("checkbox", name="Change SYS.1.2 Play a tone to SYS.1.7").check()
    await f.get_by_role("checkbox", name="Tick all 2 suggestions").check()
    assert page.store.posts == [] and await f.locator("#bar").is_hidden(), "a tick changes nothing"
    await f.get_by_role("button", name="Change 3 in draft").click()
    await expect(f.locator("#bar")).to_contain_text("4 changes in draft")
    await expect(twice).to_have_count(0)
    await f.get_by_role("button", name="Undo", exact=True).click()
    await expect(f.locator("#bar")).to_be_hidden()
    await expect(twice).to_be_visible()
    await f.get_by_role("button", name="Use SYS.1.7 for SYS.1.2 Play a tone").click()
    await expect(f.locator("#bar")).to_contain_text("2 changes in draft")
    await save(f)
    e = page.store.E
    assert (e[page.ids["twin"]]["number"], e[page.ids["child"]]["number"], e[page.ids["s2"]]["number"]) == ("SYS.1.7", "SYS.1.7.1", "SYS.1.2")


async def test_two_documents_with_one_number(pages):  # noqa: F811
    page, f, js = await pages(crowded, "check")
    shared = f.locator("#ck-shared")
    await expect(shared).to_contain_text('UN.1 is also the number of "User Needs Document"')
    await expect(shared).to_contain_text("2 numbers inside move along.")
    await shared.get_by_role("button", name="Use UN.2").click()
    await save(f)
    e = page.store.E
    assert [e[page.ids[k]]["number"] for k in ("un", "n1", "un2", "b1", "b2")] == ["UN.1", "UN.1.1", "UN.2", "UN.2.1", "UN.2.2"]


async def test_number_a_document_again(pages):  # noqa: F811
    page, f, js = await pages(untidy, "check")
    order = f.locator("#nm-again")
    await order.get_by_label("What to number again").select_option(str(page.ids["sys"]))
    pairs = await js.evaluate("() => [...document.querySelectorAll('.nm-list > li')].map(l => [...l.children].filter(c => !c.matches('svg, .sr-only')).map(c => c.textContent))")
    assert ["SYS.1.2.1", "SYS.1.3.1", "Loud tone"] in pairs and ["No number", "SYS.1.9", "Mute"] in pairs, pairs
    await order.get_by_role("button", name=f"Change {len(pairs)} numbers in draft").click()
    await expect(f.locator("#bar")).to_contain_text(f"{len(pairs)} changes in draft")
    numbers = await js.evaluate("async sys => { const m = await connector.model(), g = Graph.build(Draft.apply(m.items), m.schema); return g.lists.system.filter(e => g.docOf(e)?.id === sys).map(e => e.number); }", page.ids["sys"])
    assert len(set(numbers)) == len(numbers) and {f"SYS.1.{n}" for n in range(1, 10)} <= set(numbers), numbers
    await f.get_by_role("button", name="Undo", exact=True).click()
    await expect(f.locator("#bar")).to_be_hidden()


async def new_requirements(f, js, page, *texts) -> None:
    """New system requirements in the draft, numbered by the page."""
    cls = page.store.class_id["Requirement"]
    rel = page.store.rel
    for n, t in enumerate(texts, 4):
        await js.evaluate("([classId, number, t, rel, back, doc]) => { const k = Draft.add({ classId, number, name: t, html: `<p>${t}</p>` }); Draft.link(k, rel, doc, back); }",
                          [cls, f"SYS.1.{n}", t, rel["sourced by"], rel["source of"], page.ids["sys"]])


async def test_a_number_that_was_taken_since_the_preview(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "system")
    s = page.store
    await new_requirements(f, js, page, "The system shall dim the screen.", "The system shall ring twice.")
    token = (await js.evaluate("() => connector.previewChanges(Draft.forSave())"))["token"]
    teammate(s, "Requirement", "SYS.1.4", "Store the log", "The system shall store the log.", [("sourced by", page.ids["sys"])])
    told = await js.evaluate("t => connector.saveChanges(Draft.forSave(), t).catch(e => ({ stale: e.stale, message: e.message, renumber: e.renumber.map(r => r[1]) }))", token)
    assert told == {"stale": True, "renumber": ["SYS.1.5", "SYS.1.6"], "message": 'teammate used SYS.1.4 for "Store the log". Your 2 items now have the numbers SYS.1.5 to SYS.1.6. Nothing is saved yet.'}
    assert s.posts == []


async def test_the_preview_shows_the_next_free_number(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "system")
    s = page.store
    await new_requirements(f, js, page, "The system shall dim the screen.")
    await js.evaluate("() => dispatchEvent(new PopStateEvent('popstate', { state: { view: 'system', params: {} } }))")
    await f.locator("#save").click()
    await expect(f.get_by_role("button", name="Save to Innoslate")).to_be_enabled()
    teammate(s, "Requirement", "SYS.1.4", "Store the log", "The system shall store the log.", [("sourced by", page.ids["sys"])])
    await f.get_by_role("button", name="Save to Innoslate").click()
    sheet = f.locator("dialog[open]")
    await expect(sheet).to_contain_text('teammate used SYS.1.4 for "Store the log". Yours is SYS.1.5 now. Nothing is saved yet.')
    await expect(sheet.locator(".list")).to_contain_text("SYS.1.5")
    assert s.posts == []
    await f.get_by_role("button", name="Save to Innoslate").click()
    await f.get_by_role("heading", name="Saved", exact=True).wait_for()
    assert sorted(e["number"] for e in s.E.values() if e["number"].startswith("SYS.1.")) == [f"SYS.1.{n}" for n in range(1, 6)]


async def test_both_saved_at_the_same_moment(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "system")
    s, once = page.store, page.store.save
    await new_requirements(f, js, page, "The system shall dim the screen.")

    def save_beside_a_teammate(*a, **k):
        s.save, out = once, once(*a, **k)
        teammate(s, "Requirement", "SYS.1.4", "Store the log", "The system shall store the log.", [("sourced by", page.ids["sys"])])
        return out
    s.save = save_beside_a_teammate
    r = await js.evaluate("async () => { const c = Draft.forSave(); return connector.saveChanges(c, (await connector.previewChanges(c)).token); }")
    assert r["problems"] == ['teammate used SYS.1.4 for "Store the log" at the same moment, so two items now have that number. Open "Check the project" to give one of them the next free number.']
    await js.evaluate("() => { while (Draft.canUndo()) Draft.undo(); }")
    await js.evaluate(GRAPH)
    assert [x[2] for v in (await js.evaluate(FOUND)).values() for x in v if x[0] == "taken"] == ["SYS.1.5"], "the fix is ready"


async def test_the_writing_page_says_who_took_the_number(pages):  # noqa: F811
    page, _, js = await pages(samples.chain, "check")
    s, i = page.store, page.ids
    form = {"needs": [], "rows": [{"text": "The system shall ring twice.", "kind": "Functional Requirement", "rationale": "", "need": str(i["n1"])}], "un_doc": i["un"], "sr_doc": i["sr"]}
    p = await js.evaluate("f => connector.preview(f)", form)
    assert [x["number"] for x in p["items"]] == ["SR.1.4"]
    teammate(s, "Requirement", "SR.1.4", "Store the log", "The system shall store the log.", [("sourced by", i["sr"])])
    told = await js.evaluate("f => connector.save(f).catch(e => ({ stale: e.stale, message: e.message }))", {**form, "confirm": p["token"]})
    assert told == {"stale": True, "message": 'teammate used SR.1.4 for "Store the log". Nothing was saved. Yours is SR.1.5 now. Check the preview again, then save.'} and s.posts == []
    once = s.save

    def save_beside_a_teammate(*a, **k):
        s.save, out = once, once(*a, **k)
        teammate(s, "Requirement", "SR.1.5", "Print the log", "The system shall print the log.", [("sourced by", i["sr"])])
        return out
    s.save = save_beside_a_teammate
    r = await js.evaluate("async f => connector.save({ ...f, confirm: (await connector.preview(f)).token })", form)
    assert not r["ok"] and r["problems"][0].startswith('teammate used SR.1.5 for "Print the log" at the same moment')
