"""The browser extension: a button in Innoslate opens the guided page, which must do exactly what the local server does."""
from __future__ import annotations

import copy
import importlib.util
from pathlib import Path

import pytest
from fake_innoslate import PASSWORD, USER, FakeInnoslate
from playwright.async_api import async_playwright
from test_demo import Session

from innoslate_mcp.api import InnoslateAPI
from innoslate_mcp.demo import stakeholder as sr
from innoslate_mcp.plan import Planner
from innoslate_mcp.urls import parse_project_url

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
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        await page.goto(fake.project_url)
        await page.fill("input[type=password]", PASSWORD)
        await page.locator("input:visible:not([type=password])").first.fill(USER)
        await page.keyboard.press("Enter")
        await page.get_by_role("button", name="Write requirements").wait_for()
        yield page
        await ctx.close()


async def open_page(page):
    await page.get_by_role("button", name="Write requirements").click()
    frame = page.frame_locator("iframe[title='Write requirements']")
    await frame.locator("#work").wait_for()
    return frame, next(f for f in page.frames if f.url.startswith("chrome-extension://"))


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
    assert await inner.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(16, 21, 24)", "follow Innoslate's dark mode"
    assert await frame.locator("#title").evaluate("n => n === document.activeElement")
    await frame.locator("#addreq").click()
    await frame.locator("#reqs textarea").fill("The system shall list every open alert.")
    await page.keyboard.press("Escape")                                          # must not close the page
    await frame.get_by_role("button", name="Back to Innoslate").click()          # unsaved work: ask first
    await frame.get_by_text("1 item is not in Innoslate yet").wait_for()
    await frame.get_by_role("button", name="Go back without saving").click()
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
        await frame.get_by_role("button", name="Write more").click()
        await frame.get_by_text(f"Supervisors need report {n}.").first.wait_for()
        await frame.locator("#back").click()
        await innoslate.wait_for_url("**/documents/*")
        await innoslate.get_by_role("button", name="Write requirements").wait_for()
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
    await frame.get_by_text("Your Innoslate login has ended").wait_for()
    assert await frame.get_by_role("button", name="Back to Innoslate").is_visible()
