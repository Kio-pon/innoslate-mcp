"""The browser extension: a button in Innoslate opens the guided page, which must do exactly what the local server does."""
from __future__ import annotations

import os
import copy
import importlib.util
from pathlib import Path

import pytest
from fake_innoslate import PASSWORD, USER, FakeInnoslate
from playwright.async_api import async_playwright, expect
from test_demo import Session

from innoslate_mcp.api import InnoslateAPI
from innoslate_mcp.demo import stakeholder as sr
from innoslate_mcp.plan import Planner
from innoslate_mcp.urls import parse_project_url
from page_list import GO, go

SPEC = importlib.util.spec_from_file_location("build_extension", Path(__file__).parents[1] / "extension" / "build.py")
builder = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(builder)

SENTENCES = [
    "The system shall notify the supervisor within 5 seconds of a machine stopping.", "It should be fast and easy to use.", "X",
    "When a camera fails, the system shall show the camera name and store the time; it may retry.", "The system shall be 100% reliable, etc.",
    "The system shall support at least 20 users and/or guests as soon as possible.", "The system shall not lose data for TBD days.",
    "The system shall\u00a0notify\u202fthe supervisor.", "نگرانوں کو معلوم ہونا چاہیے", "The system shall log <b>A & B</b> \"quoted\" 3.5 kg. Then stop!", "the SYSTEM shall SHALL do it",
    "The system shall " + "keep every single word of this long sentence " * 8, "The system shall notify the supervisor within 5 seconds of a machine stopping!",
]
FORM = {
    "needs": [{"key": "n1", "text": "Managers need <weekly> totals & \"reasons\"."}, {"key": "n2", "text": "  "}],
    "rows": [{"key": "r0", "text": "", "need": "", "kind": "Functional Requirement", "rationale": ""},
             {"key": "r1", "text": "The system shall  send a weekly total to each manager.", "need": "n1", "kind": "Functional Requirement", "rationale": "Asked for in the interview."},
             {"key": "r2", "text": "The system shall show <the> time & place each alert was confirmed.", "need": "2102", "kind": "Performance Requirement", "rationale": ""}],
}


def shape(store) -> list:
    """Everything in the project, with ids swapped for numbers so that two stores can be compared."""
    name = {i: f"{e['number']}|{e['name']}|{e['createdBy']}" for i, e in store.E.items()}
    rows = []
    for e in copy.deepcopy(list(store.E.values())):
        e["rels"] = sorted((r["relationId"], name[r["targetId"]], str(r.get("attrs"))) for r in e["rels"])
        rows.append(sorted((k, str(v)) for k, v in e.items() if k not in ("id", "globalId", "created", "modified")))
    return sorted(rows)


@pytest.fixture
async def innoslate(fake, tmp_path):
    ext = builder.build(tmp_path / "ext", for_tests=True)
    async with async_playwright() as pw:
        ctx = await pw.chromium.launch_persistent_context(str(tmp_path / "profile"), channel="chromium", headless=True, viewport={"width": 1360, "height": 860},
                                                          args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"])
        page = ctx.pages[0]
        page.set_default_timeout(30000 if os.environ.get("CI") else 10000)
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        await page.goto(fake.project_url)
        await page.fill("input[type=password]", PASSWORD)
        await page.locator("input:visible:not([type=password])").first.fill(USER)
        await page.keyboard.press("Enter")
        await page.get_by_role("button", name="Project overview").wait_for()
        yield page
        if os.environ.get("CI"):   # shown only when the test failed
            for f in page.frames:
                print(f.url, page.errors, (await f.evaluate("document.body?.innerText ?? ''"))[:1500])
        await ctx.close()


async def drawn(page):
    """The dashboard's frame is on the screen. On a slow Mac a click before that is lost, which nobody can do by hand: there is nothing to see yet."""
    f = next(f for f in page.frames if f.url.startswith("chrome-extension://"))
    await f.evaluate("() => Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise(r => setTimeout(r, 3000))])")
    if os.environ.get("CI"):
        await page.wait_for_timeout(700)
    return f


async def open_page(page):
    """The earlier page for writing requirements. It opens only for a student who left something unsaved there."""
    await page.get_by_role("button", name="Project overview").click()
    await page.frame_locator("iframe[title='Project overview']").locator("#work").wait_for()
    await next(f for f in page.frames if f.url.startswith("chrome-extension://")).evaluate("connector.switchTo('page.html')")
    frame = page.frame_locator("iframe[title='Write requirements']")
    await frame.locator("#work").wait_for()
    return frame, await drawn(page)


@pytest.mark.parametrize("docs", [{"un_doc": "new", "sr_doc": "new"}, {"un_doc": 2001, "sr_doc": 1002}, {"un_doc": "new", "sr_doc": "new", "rows": []}])
async def test_same_result_as_the_local_server(fake, innoslate, docs):
    form = {**FORM, **docs}
    _, frame = await open_page(innoslate)
    rows = [{"text": t, "rationale": "source" if i % 3 == 0 else "", "need": "1" if i % 2 else "", "number": f"SR.9.{i}"} for i, t in enumerate(SENTENCES)]
    assert (await frame.evaluate("f => connector.check(f)", {"rows": rows}))["rows"] == sr.check({"rows": rows})

    with FakeInnoslate() as other:
        session = Session(other.base)
        await session.login(None)
        api = InnoslateAPI(session, parse_project_url(other.project_url))
        theirs, mine = await sr.load(api), await frame.evaluate("connector.project()")
        for group in ("needs", "requirements"):
            for d in theirs[group]["docs"]:
                for item in d["items"]:
                    item.pop("kind")
        assert mine == theirs
        planner = Planner(api, api.p.pid)
        compiled = await planner.compile(await sr.build_plan(api, form))
        assert (await planner.commit(compiled))["verify"]["ok"]
        saved = await frame.evaluate("async f => connector.save({...f, confirm: (await connector.preview(f)).token})", form)
        assert saved["ok"], saved
        assert shape(fake.store) == shape(other.store)


async def test_write_save_and_go_back(fake, innoslate):
    page = innoslate
    await page.evaluate("document.body.style.background = '#000'")
    frame, inner = await open_page(page)
    assert await inner.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(22, 21, 19)", "follow Innoslate's dark mode"
    assert await frame.locator("#title").evaluate("n => n === document.activeElement")
    await frame.locator("#addreq").click()
    await frame.locator("#reqs textarea").fill("The system shall list every open alert.")
    await page.keyboard.press("Escape")                                          # must not close the page
    await frame.get_by_role("button", name="Back to Innoslate").click()          # unsaved work: ask first
    await frame.get_by_text("1 item in draft").wait_for()
    await frame.get_by_role("button", name="Leave without saving").click()
    await page.locator("iframe").wait_for(state="detached")

    frame, _ = await open_page(page)                                             # the draft is still there
    assert await frame.locator("#reqs textarea").input_value() == "The system shall list every open alert."
    await frame.locator("#reqs select[id^=n-]").select_option("2102")
    await frame.get_by_role("button", name="Preview and save").click()
    assert not fake.store.posts
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await frame.get_by_text("Saved 1 requirement").wait_for()
    await frame.locator("dialog").get_by_role("button", name="Back to Innoslate").click()
    new = next(e for e in fake.store.E.values() if e["number"] == "SR.2")
    await page.wait_for_url(f"**/documents/{new['id']}")
    assert not page.errors


async def test_save_user_needs_without_requirements(fake, innoslate):
    page = innoslate
    frame, _ = await open_page(page)
    await frame.locator("#addneed").click()
    await frame.locator("#needs textarea").fill("Supervisors need to know the time.")
    await frame.get_by_role("button", name="Preview and save").click()
    await frame.get_by_text("User needs go into UN.1").wait_for()
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await frame.get_by_text("Saved 1 user need").wait_for()
    await frame.locator("dialog").get_by_role("button", name="Back to Innoslate").click()
    await page.wait_for_url("**/documents/2001")
    assert not [e for e in fake.store.E.values() if e["number"] == "SR.2"]


def full_reads(store) -> int:
    return sum(path.endswith("/schema") for path in store.gets)


async def teammate_adds_a_requirement(fake) -> None:
    session = Session(fake.base)
    await session.login(None)
    api = InnoslateAPI(session, parse_project_url(fake.project_url))
    planner = Planner(api, api.p.pid)
    await planner.commit(await planner.compile(await sr.build_plan(api, {"rows": [FORM["rows"][2]], "un_doc": 2001, "sr_doc": 1002})))


async def test_the_project_is_read_once(fake, innoslate):
    fake.store.gets.clear()
    for n in range(2):                                                           # the second time it is opened again
        frame, inner = await open_page(innoslate)
        await frame.locator("#addneed").click()
        await frame.locator("#needs textarea").fill(f"Supervisors need report {n}.")
        await frame.get_by_role("button", name="Preview and save").click()
        await frame.get_by_role("button", name="Save to Innoslate").click()
        await frame.get_by_text("Saved 1 user need").wait_for()
        await frame.get_by_role("button", name="Add more").click()
        await frame.get_by_text(f"Supervisors need report {n}.").first.wait_for()
        await frame.locator("#back").click()
        await innoslate.wait_for_url("**/documents/*")
        await innoslate.get_by_role("button", name="Project overview").wait_for()
    assert full_reads(fake.store) == 1


@pytest.mark.parametrize("docs", [{"un_doc": "new", "sr_doc": "new"}, {"un_doc": 2001, "sr_doc": 1002}])
async def test_what_it_remembers_equals_a_new_read(fake, innoslate, docs):
    _, frame = await open_page(innoslate)
    await frame.evaluate("async f => connector.save({...f, confirm: (await connector.preview(f)).token})", {**FORM, **docs})
    before = full_reads(fake.store)
    remembered = await frame.evaluate("connector.project({})")
    assert full_reads(fake.store) == before, "this one must come from memory"
    assert remembered == await frame.evaluate("connector.project({fresh: true})")


async def test_notices_a_teammate(fake, innoslate):
    _, frame = await open_page(innoslate)
    form = {"needs": [], "rows": [FORM["rows"][2]], "un_doc": 2001, "sr_doc": 1002}
    token = (await frame.evaluate("f => connector.preview(f)", form))["token"]
    await teammate_adds_a_requirement(fake)
    result = await frame.evaluate("f => connector.save(f).catch(e => ({stale: e.stale}))", {**form, "confirm": token})
    assert result["stale"] and [i["number"] for i in (await frame.evaluate("f => connector.preview(f)", form))["items"]] == ["SR.1.3"]

    save = fake.store.save                                                       # and one who saves at the same moment as us

    def save_then_teammate(*a, **k):
        out = save(*a, **k)
        fake.store.changes.insert(0, {"id": 999, "username": "teammate", "date": fake.store.changes[0]["date"] + 1, "type": "CREATE"})
        return out
    fake.store.save = save_then_teammate
    await frame.evaluate("async f => connector.save({...f, confirm: (await connector.preview(f)).token})", form)
    before = full_reads(fake.store)
    await frame.evaluate("connector.project({})")
    assert full_reads(fake.store) == before + 1


async def test_search_that_lags_behind(fake, innoslate):
    _, frame = await open_page(innoslate)
    search, old = fake.store.search, copy.deepcopy(fake.store.E)

    def stale_search(query):
        now, fake.store.E = fake.store.E, old
        try:
            return search(query)
        finally:
            fake.store.E = now
    await teammate_adds_a_requirement(fake)
    fake.store.search = stale_search
    form = {"needs": [], "rows": [FORM["rows"][2]], "un_doc": 2001, "sr_doc": 1002}
    assert [i["number"] for i in (await frame.evaluate("f => connector.preview(f)", form))["items"]] == ["SR.1.3"], "SR.1.2 is taken"


async def test_a_teammate_saved_first(fake, innoslate):
    _, frame = await open_page(innoslate)
    form = {"needs": [], "rows": [FORM["rows"][2]], "un_doc": 2001, "sr_doc": 1002}
    token = (await frame.evaluate("f => connector.preview(f)", form))["token"]
    await frame.evaluate("async f => connector.save(f)", {**form, "confirm": token})
    again = await frame.evaluate("f => connector.save(f).catch(e => ({stale: e.stale, message: e.message}))", {**form, "confirm": token})
    assert again["stale"] and sum(e["number"] == "SR.1.2" for e in fake.store.E.values()) == 1


async def test_logged_out(fake, innoslate):
    frame, inner = await open_page(innoslate)
    fake.store.sessions.clear()
    await frame.get_by_role("button", name="Reload project").click()
    await frame.get_by_text("Your Innoslate login expired").wait_for()
    assert await frame.get_by_role("button", name="Back to Innoslate").is_visible()


async def open_overview(page):
    await page.get_by_role("button", name="Project overview").click()
    frame = page.frame_locator("iframe[title='Project overview']")
    await frame.locator("#work").wait_for()
    await drawn(page)
    await go(frame, "overview")   # a new browser opens on the welcome page
    return frame, next(f for f in page.frames if f.url.startswith("chrome-extension://"))


async def test_innoslate_gets_one_button(innoslate):
    names = await innoslate.evaluate("""() => [...document.querySelectorAll('*')].filter(e => e.shadowRoot).flatMap(e => [...e.shadowRoot.querySelectorAll('button')].map(b => b.textContent))""")
    assert names == ["Project overview"]


@pytest.mark.parametrize("kept, left, lost", [
    ('{"create":[{"key":"new:3","classId":STATEMENT,"number":"UN.1.9","name":"Kept need","html":"<p>Kept need</p>","labelIds":[],"attrs":{}},{"key":"new:4","title":"older shape"}],"update":{"1":2},"link":[["a",1,"b"]],"seq":4}', 1, 2),
    ("not json at all", 0, 1),
    ("[]", 0, 1),
])
async def test_a_draft_from_another_version_keeps_what_still_fits(fake, innoslate, kept, left, lost):
    frame, inner = await open_overview(innoslate)
    key = await inner.evaluate("'project-draft:' + new URLSearchParams(location.search).get('home').match(/^.*?[/]p[/][0-9]+/)[0]")
    kept = kept.replace("STATEMENT", str(fake.store.class_id["Statement"]))
    await inner.evaluate("([k, v]) => localStorage.setItem(k, v)", [key, kept])
    await inner.evaluate("location.reload()")
    frame = innoslate.frame_locator("iframe[title='Project overview']")
    await frame.locator("#work").wait_for()
    await frame.get_by_text(f"Couldn't open {lost} change{'s' if lost > 1 else ''} from an older draft.").wait_for()
    await frame.get_by_role("button", name="OK").click()
    if left:
        await frame.get_by_text(f"{left} user need in draft").wait_for()
        await go(frame, "needs")
        await frame.get_by_text("Kept need").first.wait_for()
    else:
        await expect(frame.locator("#bar")).to_be_hidden()
    inner = next(f for f in innoslate.frames if f.url.startswith("chrome-extension://"))
    assert await inner.evaluate("k => localStorage.getItem(k + ':unread')", key) == kept, "what could not be opened is not thrown away"
    assert not innoslate.errors


async def test_a_fault_of_ours_is_told_in_plain_words_and_try_again_reads_everything(fake, innoslate):
    frame, inner = await open_overview(innoslate)
    before = full_reads(fake.store)
    await inner.evaluate("""() => { const real = Graph.build; let n = 0; Graph.build = (...a) => { if (!n++) throw new TypeError("Cannot read properties of undefined (reading 'map')"); return real(...a); }; }""")
    await frame.locator("#reload").click()
    await expect(frame.locator("#cmsg")).to_contain_text("Couldn't open your project")
    await expect(frame.locator("body")).not_to_contain_text("undefined")
    await frame.locator("#retry").click()
    await frame.locator("#work").wait_for()
    assert full_reads(fake.store) == before + 2, "the reload and the try again each read the whole project"

    await inner.evaluate("() => { const real = Views.risks; Views.risks = () => { Views.risks = real; throw new TypeError('x is not a function'); }; }")
    await go(frame, "risks")
    await frame.get_by_role("heading", name="Couldn't open this page").wait_for()
    await expect(frame.locator("#view")).not_to_contain_text("function")
    await go(frame, "needs")
    await frame.get_by_role("heading", name="User needs", exact=True, level=1).wait_for()


async def test_an_answer_that_never_comes(fake, innoslate):
    fake.store.silent = ("/schema", "once")
    frame, _ = await open_overview(innoslate)   # asked again by itself
    fake.store.silent = ("/schema",)
    await frame.locator("#reload").click()
    await expect(frame.locator("#cmsg")).to_have_text("Innoslate didn't answer. Check your internet connection, then try again.", timeout=15000)
    fake.store.silent = None
    await frame.locator("#retry").click()
    await frame.locator("#work").wait_for()


async def test_a_copy_kept_by_an_older_version_is_not_used(fake, innoslate):
    _, inner = await open_overview(innoslate)
    await inner.evaluate("""async () => {
        await connector.project({});
        await new Promise(done => setTimeout(done, 100));
        const { home, newest, schema } = JSON.parse(sessionStorage.getItem('project'));
        const old = JSON.stringify({ home, newest, schema, view: { project: 'Old', requirements: { docs: [] }, needs: { docs: [] }, kinds: [] } });
        addEventListener('pagehide', () => sessionStorage.setItem('project', old));
    }""")
    before = full_reads(fake.store)
    await inner.evaluate("location.reload()")
    await innoslate.frame_locator("iframe[title='Project overview']").locator("#work").wait_for()
    assert full_reads(fake.store) == before + 1


async def test_overview_counts_missing_and_navigation(fake, innoslate):
    from fake_innoslate import INV, _ent

    # Seed an unlinked clean requirement (SR.1.2) and a linked clean requirement (SR.1.3 -> UN.1.1 / 2101)
    with fake.store.lock:
        for eid, num, name, desc, need_id in [
            (1151, "SR.1.2", "Orphan log", "The system shall record every alert with a timestamp.", None),
            (1152, "SR.1.3", "Live view", "The system shall display live activity for each area.", 2101),
        ]:
            fake.store.E[eid] = _ent(eid, "Requirement", num, name, desc, [103], by="student")
            fake.store.E[eid]["rels"].append({"relationId": 78, "targetId": 1002, "attrs": {}})
            fake.store.E[1002]["rels"].append({"relationId": INV[78], "targetId": eid, "attrs": {}})
            if need_id:
                fake.store.E[eid]["rels"].append({"relationId": 81, "targetId": need_id, "attrs": {}})
                fake.store.E[need_id]["rels"].append({"relationId": INV[81], "targetId": eid, "attrs": {}})

    fake.store.gets.clear()
    frame, inner = await open_overview(innoslate)
    assert full_reads(fake.store) == 1

    # 3 of 5 user needs have no requirement. UN.1.1 is split up, and its part counts through it. SR.1.2 comes from no need.
    assert "3 missing" in await frame.locator('[data-stage="requirements"]').inner_text()
    steps = await frame.locator("#next-list li").all_inner_texts()
    assert len(steps) == 3 and "5 user needs have no source." in steps[0] and steps[1].startswith("Link SR.1.2") and "3 user needs have no stakeholder requirement." in steps[2]

    # The wording of SR.1.1 has a "should" in it. A new item in Innoslate shows up after a reload.
    await go(frame, "requirements")
    await frame.get_by_role("button", name="Wording (1)").click()
    text = await frame.locator("#view .lk").inner_text()
    assert "SR.1.1" in text and "should" in text and "SR.1.2" not in text and "SR.1.3" not in text
    with fake.store.lock:
        fake.store.E[1003] = _ent(1003, "Artifact", "SR.2", "Second document", "", [22], by="student")
        fake.store.changes.insert(0, {"id": 1003, "username": "student", "date": 9_999_999_999_999, "type": "CREATE"})
    await go(frame, "overview")
    await frame.locator("#reload").click()
    await expect(frame.locator("#reload")).to_be_enabled()
    await go(frame, "documents")
    await expect(frame.locator("#view")).to_contain_text("SR.2 Second document")
    fake.store.gets.clear()

    # Going to the writing page does not read the project again
    await inner.evaluate("connector.switchTo('page.html')")
    write_frame = innoslate.frame_locator("iframe[title='Write requirements']")
    await write_frame.locator("#work").wait_for()
    assert full_reads(fake.store) == 0, "switching pages must reuse the cached project"

    # Switch back to Project overview via top bar switcher (still only 1 full read)
    await write_frame.get_by_role("button", name="Project overview").click()
    ov_frame = innoslate.frame_locator("iframe[title='Project overview']")
    await ov_frame.locator("#work").wait_for()
    assert full_reads(fake.store) == 0

    # Opening a document goes to that document in Innoslate
    await go(ov_frame, "documents")
    await ov_frame.get_by_role("button", name="Open SR.1 ").and_(ov_frame.locator(".icon-btn")).first.click()
    await innoslate.wait_for_url("**/documents/1002")
    assert not fake.store.posts, "overview must be strictly read-only"
    assert not innoslate.errors


async def test_overview_empty_project_and_dark_mode(fake, innoslate):
    with fake.store.lock:
        fake.store.E.clear()
    await innoslate.evaluate("document.body.style.background = '#000'")
    frame, inner = await open_overview(innoslate)
    assert await inner.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(22, 21, 19)"
    await frame.get_by_role("heading", name="This project is empty. Start with one user need.").wait_for()
    await inner.evaluate("connector.switchTo('page.html')")
    write_frame = innoslate.frame_locator("iframe[title='Write requirements']")
    await write_frame.locator("#work").wait_for()
    assert not fake.store.posts and not innoslate.errors


async def test_overview_large_project_long_text_and_narrow_window(fake, innoslate):
    from fake_innoslate import INV, _ent

    with fake.store.lock:
        fake.store.E.clear()
        fake.store.E[5001] = _ent(5001, "Artifact", "UN.1", "User Needs Document", "", [22], by="student")
        fake.store.E[5002] = _ent(5002, "Artifact", "SR.1", "Stakeholder Requirements Document", "", [22], by="student")
        need_ids = []
        for i in range(1, 201):
            eid = 6000 + i
            desc = ("Supervisors need continuous status telemetry " + "without_any_breaks_" * 16) if i == 1 else f"Operators need status update {i}."
            fake.store.E[eid] = _ent(eid, "Statement", f"UN.1.{i}", f"Need {i}", desc, [120], by="student")
            fake.store.E[eid]["rels"].append({"relationId": 78, "targetId": 5001, "attrs": {}})
            fake.store.E[5001]["rels"].append({"relationId": INV[78], "targetId": eid, "attrs": {}})
            need_ids.append(eid)
        # 1,000 requirements: first 150 needs covered (50 uncovered), 10 unlinked, 25 failing wording checks
        for i in range(1, 1001):
            eid = 7000 + i
            desc = f"The system should be fast for item {i}." if i <= 25 else f"The system shall monitor sensor {i} continuously."
            fake.store.E[eid] = _ent(eid, "Requirement", f"SR.1.{i}", f"Req {i}", desc, [103], by="student")
            fake.store.E[eid]["rels"].append({"relationId": 78, "targetId": 5002, "attrs": {}})
            fake.store.E[5002]["rels"].append({"relationId": INV[78], "targetId": eid, "attrs": {}})
            if i > 10:
                nid = need_ids[(i - 11) % 150]
                fake.store.E[eid]["rels"].append({"relationId": 81, "targetId": nid, "attrs": {}})
                fake.store.E[nid]["rels"].append({"relationId": INV[81], "targetId": eid, "attrs": {}})

    await innoslate.set_viewport_size({"width": 390, "height": 844})
    frame, inner = await open_overview(innoslate)
    assert "50 missing" in await frame.locator('[data-stage="requirements"]').inner_text()
    assert await frame.locator("#next-list li").count() == 3
    # A long list starts with 50 rows, and nothing is wider than a phone
    await inner.evaluate(GO, "needs")
    await frame.get_by_role("button", name="No stakeholder requirement (50)").wait_for()
    assert await frame.locator("#view article").count() == 50
    await expect(frame.get_by_role("button", name="Show 50 more (150 left)")).to_be_visible()   # the heading of the document is not an item
    overflow = await inner.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    assert overflow <= 1, f"Horizontal overflow on narrow viewport: {overflow}px"
    assert not fake.store.posts and not innoslate.errors
