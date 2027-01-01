"""Connect Jira: one ticket for one item whatever goes wrong, and a sign-in that stays inside the extension. Atlassian is a stand-in here, never the real one."""
from __future__ import annotations

import asyncio
import copy
import json
import re
import time
from types import SimpleNamespace

import pytest
from fake_innoslate import PASSWORD, USER, FakeInnoslate
from fake_jira import DEFAULT_FIELDS, SPRINT_FIELD, FakeJira, JiraStore, required
from page_list import go
from playwright.async_api import async_playwright, expect
from test_extension import builder

POST_ISSUE = r"/rest/api/3/issue$"
LOOK = re.compile(r"/rest/api/3/(search/jql|issue/bulkfetch)$")
SITE = "https://fake.atlassian.net"
expect.set_options(timeout=15000)   # after a lost answer the extension looks for the ticket for 7 seconds


def questions(store) -> dict:
    a = store.add
    i = {"dec": a("Decision", "DEC.1", "Use 4 MB", "Four is enough.")}
    i["iss"] = a("Issue", "ISS.1", "Event memory size", attrs={"Status": "Open"})
    store.E[i["iss"]]["description"] = "<p>How big must the <b>memory</b> be?</p><ul><li>1 MB</li><li>4 MB</li></ul>"
    i["risk"] = a("Risk", "RSK.1", "Sensor drift", "It may drift when hot.", attrs={"Status": "Open"})
    i["settled"] = a("Risk", "RSK.2", "Settled risk", "Settled by a decision.", attrs={"Status": "Open"}, links=[("resolved by", i["dec"])])
    i["answered"] = a("Issue", "ISS.2", "Answered question", "Answered.", attrs={"Status": "Open"}, links=[("results in", i["dec"])])
    return i


class World(SimpleNamespace):
    """One student, with the extension, on a stand-in Innoslate and a stand-in Jira."""

    async def open(self, to: str, page=None):
        page = page or self.page
        await page.goto(self.innoslate.project_url)
        button = page.get_by_role("button", name="Project overview")
        await button.or_(page.locator("input[type=password]")).first.wait_for()
        if await page.locator("input[type=password]").count():
            await page.fill("input[type=password]", PASSWORD)
            await page.locator("input:visible:not([type=password])").first.fill(USER)
            await page.keyboard.press("Enter")
        await button.click()
        frame = page.frame_locator("iframe[title='Project overview']")
        await frame.locator("#work").or_(frame.locator("#gate-in")).first.wait_for()
        if await frame.locator("#gate-in").count():   # the dashboard opens after signing in
            await frame.locator("#gate-in").click()
            await frame.locator("#work").wait_for()
        await go(frame, to)
        inner = next(f for f in page.frames if f.url.startswith("chrome-extension://"))
        if page is self.page:
            self.frame, self.inner = frame, inner
        return frame

    async def out(self):
        """Signed out of Jira, in front of the dashboard."""
        await go(self.frame, "jira")
        await self.frame.get_by_role("button", name="Disconnect Jira").click()
        await self.frame.locator("#jira-out").click()
        await self.frame.locator("#gate-in").wait_for()

    async def without(self):
        """In the dashboard and not signed in to Jira, because that did not work today."""
        await self.out()
        self.jira.inject(r"/token$", method="POST", status=503, body={})
        await self.frame.locator("#gate-in").click()
        await self.frame.get_by_role("button", name="Skip Jira this time").click()
        await self.frame.locator("#work").wait_for()

    async def become(self, email: str, to: str):
        """The dashboard opened again, by whoever has this address in Innoslate."""
        self.store.email = email
        await self.open("overview")
        await expect(self.frame.locator(".view-as")).to_contain_text("Student view" if "@st." in email else "Coach view, because your Innoslate account has a staff address.")
        await go(self.frame, to)

    async def connect(self, project: str = "CAP"):
        """The real sign-in window of the browser, on the stand-in's address."""
        if await self.frame.locator("#gate-in").is_visible():
            await self.frame.locator("#gate-in").click()
            await self.frame.locator("#work").wait_for()
            await go(self.frame, "jira")
        if await self.frame.locator("#jira-connect").count():
            await self.frame.locator("#jira-connect").click()
        await self.frame.locator("#jira-connection").wait_for()
        if await self.frame.locator("#jira-change").count():   # signed in again: the project picked before is still there
            return
        await self.frame.get_by_role("combobox", name="Jira project").select_option(project)
        await self.frame.get_by_role("button", name="Use this project").click()
        await self.frame.get_by_text("Tickets now go to").wait_for()

    async def ticket_window(self, item: int, frame=None):
        await (frame or self.frame).locator(f"#jira-{item}").click()
        d = (frame or self.frame).locator("dialog[open]")
        await expect(d.locator(".acts .main")).to_be_enabled()
        return d

    async def ask(self, job: str, **args):
        """What the page would be told: the value, or the error as the student would read it."""
        return await self.inner.evaluate("async ([job, args]) => { try { return await Jira.ask(job, args); } catch (e) { return { error: e.message, gone: !!e.gone, unsure: !!e.unsure }; } }", [job, args])

    async def kept(self, key: str = "jira-tokens"):
        return await self.worker.evaluate("async k => (await chrome.storage.local.get(k))[k] ?? null", key)

    async def home(self) -> str:
        """The project's address, as the extension keeps the choice of Jira project under it."""
        return next(k for k in await self.worker.evaluate("async () => Object.keys(await chrome.storage.local.get(null))") if k.startswith("jira-use:"))[len("jira-use:"):]

    async def keep(self, **change):
        await self.worker.evaluate("async c => { const t = (await chrome.storage.local.get('jira-tokens'))['jira-tokens']; await chrome.storage.local.set({ 'jira-tokens': { ...t, ...c } }); }", change)

    def made(self) -> list[dict]:
        return [r for r in self.jira.requests if r["method"] == "POST" and r["path"].endswith("/rest/api/3/issue")]

    def teammate(self, item: int, **change):
        """Somebody else saves this item."""
        e = copy.deepcopy(self.store.E[item])
        self.store.save([e | change], "teammate")


@pytest.fixture
async def door(tmp_path):
    """The browser with the extension. Nothing is opened yet, and nobody is signed in to Jira."""
    with FakeInnoslate(schema="full") as inno, FakeJira() as jira:
        ext = builder.build(tmp_path / "ext", for_tests=True, jira={"clientId": "test", "server": jira.base, "auth": jira.base, "api": jira.base})
        async with async_playwright() as pw:
            async def launch():
                ctx = await pw.chromium.launch_persistent_context(str(tmp_path / "profile"), channel="chromium", headless=True, viewport={"width": 1360, "height": 860},
                                                                  args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"])
                w.context, w.page = ctx, ctx.pages[0]
                w.worker = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
                w.page.set_default_timeout(15000)
                w.page.on("pageerror", lambda e: w.errors.append(str(e)))
            w = World(innoslate=inno, store=inno.store, jira=jira.store, server=jira, errors=[], launch=launch, ids=questions(inno.store))
            await launch()
            yield w
            await w.context.close()
            assert not w.errors


@pytest.fixture
async def world(door):
    """Signed in to Jira, on its page, with no project picked."""
    await door.open("jira")
    return door


@pytest.fixture
async def ready(world):
    """Signed in, with a project picked, on the page with the open questions."""
    await world.connect()
    await go(world.frame, "risks")
    return world


# ------------------------------------------------------------ one ticket for one item

@pytest.mark.parametrize("fault", [{"drop": True}, {"status": 502, "body": {}}, {"status": 201, "body": {}}], ids=["no answer", "bad gateway", "an answer without a key"])
async def test_a_ticket_whose_answer_got_lost_is_found_again(ready, fault):
    w = ready
    w.jira.seed_issue("CAP", "An older ticket")
    w.jira.index_lag = 3600   # the search does not know the new ticket yet
    w.jira.inject(POST_ISSUE, method="POST", after_handle=True, **fault)
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert len(w.made()) == 1 and list(w.jira.issues) == ["CAP-1", "CAP-2"]
    assert w.store.E[w.ids["iss"]]["description"].startswith(f"<p>{SITE}/browse/CAP-2</p>")
    assert list(w.jira.remotelinks) == ["CAP-2"]


async def test_nothing_is_made_twice_until_the_student_has_looked(ready):
    w = ready
    w.jira.inject(POST_ISSUE, method="POST", drop=True, after_handle=True)
    w.jira.down = LOOK   # and Jira cannot be asked about it either
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("may or may not have gone through")
    await expect(d.get_by_role("link", name="Look in Jira")).to_have_attribute("href", re.compile(r"^https://fake\.atlassian\.net/issues/\?jql="))
    assert len(w.jira.issues) == 1
    for _ in range(2):   # pressing it again only looks again
        await d.get_by_role("button", name="Try again").click()
        await expect(d.locator(".acts .main")).to_be_enabled()
        assert len(w.made()) == 1
    # the page is closed and opened again: it still knows
    await w.open("risks")
    d = await w.ticket_window(w.ids["iss"])
    await expect(d).to_contain_text("Jira didn't answer last time.")
    w.jira.down = None
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert list(w.jira.issues) == ["CAP-1"] and len(w.made()) == 1
    assert "CAP-1" in w.store.E[w.ids["iss"]]["description"]


async def test_a_ticket_that_was_never_made_is_made_when_the_student_says_so(ready):
    w = ready
    w.jira.inject(POST_ISSUE, method="POST", drop=True)
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    sure = d.get_by_label("I looked in Jira, and ISS.1 has no ticket there. Create a new one.")
    await sure.wait_for()
    await d.get_by_role("button", name="Try again").click()
    await expect(d.locator(".acts .main")).to_be_enabled()
    assert not w.jira.issues and len(w.made()) == 1
    await sure.check()
    await d.get_by_role("button", name="Try again").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert list(w.jira.issues) == ["CAP-1"]


async def test_a_ticket_jira_refused_leaves_nothing_behind(ready):
    w = ready
    w.jira.inject(POST_ISSUE, method="POST", status=400, body={"errors": {"summary": "That word is not allowed."}})
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("That word is not allowed.")
    await expect(d.locator(".jira-again")).to_be_hidden()
    assert not w.jira.issues
    await d.get_by_role("button", name="Try again").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert list(w.jira.issues) == ["CAP-1"]


async def test_a_ticket_that_already_carries_the_number_is_offered_first(ready):
    w = ready
    w.jira.index_lag = 0
    w.jira.seed_issue("CAP", "ISS.10 Not this one")
    w.jira.seed_issue("CAP", "ISS.1 An old one", status="Done")
    w.jira.seed_issue("CAP", "ISS.1 Memory, typed by hand")
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("CAP-3 in Jira already starts with ISS.1.")
    await expect(d.get_by_label("Or link an open ticket")).to_have_value("CAP-3")
    assert not w.made()
    await d.get_by_role("button", name="Try again").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert not w.made() and w.jira.issues["CAP-3"]["summary"] == "ISS.1 Memory, typed by hand"
    # and it is not in the way when it is about something else
    w.jira.seed_issue("CAP", "RSK.1 Another team's risk")
    await d.get_by_role("button", name="Done").click()
    d = await w.ticket_window(w.ids["risk"])
    await d.get_by_role("button", name="Create ticket").click()
    await d.get_by_label("CAP-4 is about something else. Create a new ticket.").check()
    await d.get_by_role("button", name="Try again").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert w.jira.issues["CAP-5"]["summary"] == "RSK.1 Sensor drift"


async def test_two_windows_make_one_ticket(ready):
    w = ready
    other = await w.context.new_page()
    other.on("pageerror", lambda e: w.errors.append(str(e)))
    second = await w.open("risks", other)
    w.jira.slow = [(re.compile(POST_ISSUE), 1.0)]
    a, b = await w.ticket_window(w.ids["iss"]), await w.ticket_window(w.ids["iss"], second)
    await a.get_by_role("button", name="Create ticket").click()
    await b.get_by_role("button", name="Create ticket").click()
    for d in (a, b):
        await expect(d.locator(".acts").get_by_role("button", name="Done")).to_be_visible(timeout=20000)
        await expect(d).to_contain_text(re.compile("Everything is linked both ways."))
    assert list(w.jira.issues) == ["CAP-1"]
    assert w.store.E[w.ids["iss"]]["description"].count("/browse/CAP-1") == 1


async def test_two_people_at_the_same_moment_are_told_which_ticket_is_extra(ready):
    w = ready
    w.jira.slow = [(re.compile(POST_ISSUE), 1.5)]
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Talking to Jira")
    for _ in range(50):
        await asyncio.sleep(0.1)
        if any(k["path"].endswith("bulkfetch") for k in w.jira.requests):
            break
    theirs = w.jira.seed_issue("CAP", "ISS.1 Event memory size")
    w.teammate(w.ids["iss"], description=f"<p>{SITE}/browse/{theirs}</p>" + w.store.E[w.ids["iss"]]["description"])
    await expect(d).to_contain_text("Somebody else created CAP-1 for it at the same moment. CAP-2 is one too many, so close it in Jira.")
    await expect(d).not_to_contain_text("Everything is linked both ways.")
    assert w.store.E[w.ids["iss"]]["description"].count("/browse/CAP-") == 1


async def test_a_shared_ticket_is_never_called_one_too_many(ready):
    w = ready
    shared = w.jira.seed_issue("CAP", "RSK.9 Shared by several items")
    w.jira.slow = [(re.compile(r"/remotelink$"), 1.5)]
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_label("Or link an open ticket").fill(shared)
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Talking to Jira")
    await asyncio.sleep(0.8)
    w.teammate(w.ids["iss"], description=f"<p>{SITE}/browse/CAP-7</p>" + w.store.E[w.ids["iss"]]["description"])
    await expect(d).to_contain_text("Somebody else linked it to CAP-7 at the same moment. Remove ISS.1 from the title of CAP-1 in Jira.")
    await expect(d).not_to_contain_text("close it")


async def test_a_teammates_edit_in_between_is_kept(ready):
    w = ready
    w.jira.slow = [(re.compile(POST_ISSUE), 1.5)]
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Talking to Jira")
    await asyncio.sleep(0.6)
    w.teammate(w.ids["iss"], description="<p>Changed by a teammate.</p>")
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert w.store.E[w.ids["iss"]]["description"] == f"<p>{SITE}/browse/CAP-1</p><p>Changed by a teammate.</p>" and len(w.jira.issues) == 1


# ------------------------------------------------------------ the ticket an item names

async def test_only_an_address_on_the_first_line_is_the_ticket(ready):
    w = ready
    names = await w.inner.evaluate("""() => {
        const of = html => { const e = { id: 1, name: '', number: 'ISS.9', html, attrs: {}, rels: [] }; return [Jira.ticketOf(e)?.key ?? null, Jira.wordsOf(e)]; }, a = 'https://x.atlassian.net/browse/CAP-7';
        return [`<p>${a}</p><p>Two</p><p>Three</p>`, `<p>See ${a} first.</p>`, `<p>Words</p><p>${a}</p>`, `<p>${a} and more words</p>`, `<p>${a}?focusedId=3</p><p>Words</p>`, `<p>https://evil.example/browse/CAP-7</p>`].map(of);
    }""")
    assert names[0] == ["CAP-7", "Two\nThree"] and names[4] == ["CAP-7", "Words"]
    assert [n[0] for n in names[1:4]] == [None, None, None] and names[5][0] is None
    assert names[2][1] == "Words\nhttps://x.atlassian.net/browse/CAP-7"   # nothing the student wrote is dropped
    # The question of this project has several lines, and an address of another Jira in the last one
    before = w.store.E[w.ids["iss"]]["description"] + "<p>See https://other.atlassian.net/browse/OTH-9 for the sums.</p>"
    w.teammate(w.ids["iss"], description=before)
    await w.open("risks")
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_label("Owner").select_option("acc-2")
    await d.get_by_label("Resolve by").fill("2027-02-01")
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    t = w.jira.issues["CAP-1"]
    assert (t["summary"], t["assignee"], t["duedate"]) == ("ISS.1 Event memory size", "acc-2", "2027-02-01")
    assert w.made()[0]["body"]["fields"]["assignee"] == {"id": "acc-2"}   # as in Atlassian's own example
    assert "OTH-9" in json.dumps(t["description"]) and "How big must the memory be?" in json.dumps(t["description"])
    assert w.store.E[w.ids["iss"]]["description"] == f"<p>{SITE}/browse/CAP-1</p>" + before


async def test_a_settled_question_offers_no_ticket(ready):
    w = ready
    await w.frame.locator(f"#jira-{w.ids['iss']}").wait_for()
    await expect(w.frame.locator(f"#jira-{w.ids['settled']}")).to_have_count(0)    # a Risk, through "resolved by"
    await expect(w.frame.locator(f"#jira-{w.ids['answered']}")).to_have_count(0)   # an Issue, through "results in"
    await go(w.frame, "jira")
    left = w.frame.locator(".jira-page .list li")
    await expect(left).to_have_count(2)


async def test_a_ticket_does_not_become_the_name_of_an_item(ready):
    w = ready
    w.teammate(w.ids["risk"], name="", description=f"<p>{SITE}/browse/CAP-1</p><p>It may drift when hot.</p>")
    w.jira.seed_issue("CAP", "RSK.1 Drift")
    await w.open("risks")
    await w.frame.locator(".jira-line").wait_for()
    await expect(w.frame.locator(f"#open-{w.ids['risk']}")).to_contain_text("It may drift when hot.")
    assert "atlassian.net" not in await w.frame.locator("#view").inner_text()


async def test_a_moved_and_a_deleted_ticket(ready):
    w = ready
    for item, name in (("iss", "ISS.1 Memory"), ("risk", "RSK.1 Drift")):
        key = w.jira.seed_issue("CAP", name, assignee_id="acc-1")
        w.teammate(w.ids[item], description=f"<p>{SITE}/browse/{key}</p><p>Words.</p>")
    w.jira.move("CAP-1", "ALT")
    w.jira.delete("CAP-2")
    await w.open("risks")
    lines = w.frame.locator(".jira-line")
    await expect(lines.filter(has_text="CAP-1")).to_contain_text("now ALT-1, Test Student, To Do")
    await expect(lines.filter(has_text="CAP-2")).to_contain_text("not found in Jira, or hidden from your account")


async def test_a_ticket_of_another_jira_site_is_not_joined(ready):
    w = ready
    w.jira.seed_issue("CAP", "Size the memory")
    d = await w.ticket_window(w.ids["iss"])
    box, go = d.get_by_label("Or link an open ticket"), d.locator(".acts .main")
    await box.fill("https://other.atlassian.net/browse/CAP-1")
    await go.click()
    await expect(d).to_contain_text("That ticket is on another Jira site. This project uses fake.atlassian.net.")
    assert w.jira.issues["CAP-1"]["summary"] == "Size the memory"
    await box.fill(f"{SITE}/browse/CAP-1")
    await go.click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert w.jira.issues["CAP-1"]["summary"] == "ISS.1 Size the memory" and not w.made()


async def test_a_failed_link_back_is_not_called_done(ready):
    w = ready
    w.jira.inject(r"/remotelink$", method="POST", status=403, body={"errorMessages": ["Issue linking is off."]})
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("CAP-1 is in Jira, but the link back to Innoslate couldn't be added to it. Issue linking is off.")
    await expect(d).not_to_contain_text("Everything is linked both ways.")


# ------------------------------------------------------------ what Jira can refuse

@pytest.mark.parametrize("status, body, words", [
    (401, {}, "Sign in again"), (403, {}, "isn't allowed"), (404, {}, "couldn't find"), (429, {}, "busy right now"), (400, {"errorMessages": ["Bad word."]}, "Jira said: Bad word."), (503, {}, "may or may not have gone through")])
async def test_every_refusal_is_told_and_makes_nothing(ready, status, body, words):
    w = ready
    for _ in range(2):   # a 401 is tried once more with a new sign-in
        w.jira.inject(POST_ISSUE, method="POST", status=status, body=body)
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d.locator(".acts .main")).to_be_enabled()
    await expect(d).to_contain_text(re.compile(words, re.I))
    await expect(d).to_contain_text("1 ticket still to do.")
    assert not w.jira.issues and "atlassian.net/browse/CAP" not in w.store.E[w.ids["iss"]]["description"]


async def test_a_required_field_of_the_jira_project(ready):
    w = ready
    w.jira.type_fields[("CAP", "10001")] = [*DEFAULT_FIELDS, required("Team Label", "customfield_99"), required("Task Size", "customfield_98", default=True)]
    mine = w.jira.seed_issue("CAP", "Made in Jira")
    await w.frame.locator(f"#jira-{w.ids['iss']}").click()
    d = w.frame.locator("dialog[open]")
    await expect(d).to_contain_text("This kind of ticket also needs Team Label, and this page can't fill that in.")
    create, join = d.get_by_role("button", name="Create ticket"), d.get_by_label("Or link an open ticket")
    await expect(create).to_be_disabled()
    await d.get_by_label("Resolve by").fill("2027-01-15")
    await expect(create).to_be_disabled()
    # a ticket that is there already can still be joined
    await join.fill(mine)
    await expect(create).to_be_enabled()
    await join.fill("")
    await expect(create).to_be_disabled()
    await join.fill(mine)
    await create.click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert not w.made() and w.jira.issues[mine]["summary"] == "ISS.1 Made in Jira"


async def test_a_field_with_a_default_does_not_block(ready):
    w = ready
    w.jira.type_fields[("CAP", "10001")] = [*DEFAULT_FIELDS, required("Task Size", "customfield_98", default=True)]
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert len(w.made()) == 1


async def test_a_required_owner_and_date_are_asked_for(ready):
    w = ready
    w.jira.type_fields[("CAP", "10001")] = [*(f for f in DEFAULT_FIELDS if f["fieldId"] not in ("assignee", "duedate")), required("Assignee", "assignee"), required("Due date", "duedate")]
    await w.frame.locator(f"#jira-{w.ids['iss']}").click()
    d = w.frame.locator("dialog[open]")
    await expect(d).to_contain_text("This kind of ticket needs an owner and a date to resolve it by, so fill that in first.")
    create = d.get_by_role("button", name="Create ticket")
    await expect(create).to_be_disabled()
    await d.get_by_label("Owner").select_option("acc-2")
    await expect(create).to_be_disabled()
    await d.get_by_label("Resolve by").fill("2027-01-15")
    await expect(create).to_be_enabled()
    await create.click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert (w.jira.issues["CAP-1"]["assignee"], w.jira.issues["CAP-1"]["duedate"]) == ("acc-2", "2027-01-15")


async def test_the_picker_says_which_kinds_of_ticket_jira_would_refuse(world):
    w = world
    w.jira.projects[0]["types"] = [{"id": "1", "name": "Epic", "subtask": False}, {"id": "2", "name": "Planned Task", "subtask": False}, {"id": "3", "name": "Unplanned Task", "subtask": False}]
    w.jira.type_fields[("CAP", "1")] = [*DEFAULT_FIELDS, required("Components", "components")]
    w.jira.type_fields[("CAP", "2")] = [*DEFAULT_FIELDS[:-1], required("Due date", "duedate"), required("Components", "components"), required("Parent", "parent"), required("Task Size", "customfield_98", default=True)]
    await w.connect()
    await w.frame.get_by_role("button", name="Change project").click()
    kind, page = w.frame.get_by_label("Kind of ticket"), w.frame.locator(".jira-page")
    await expect(kind.locator("option")).to_have_text(["Epic (needs Components)", "Planned Task (needs Components and Parent)", "Unplanned Task"])
    await expect(kind).to_have_value("3")   # the first one that works
    await expect(page).not_to_contain_text("this page can't fill that in")
    await kind.select_option("2")
    await expect(page).to_contain_text("Planned Task also needs Components and Parent, and this page can't fill that in.")
    await w.frame.get_by_role("button", name="Use this project").click()
    await expect(page).to_contain_text("as Planned Task.")
    await w.frame.get_by_role("button", name="Change project").click()
    await expect(kind).to_have_value("2")   # what is in use now
    await kind.select_option("3")
    await expect(page).not_to_contain_text("this page can't fill that in")


async def test_only_projects_that_take_new_tickets_are_listed(world):
    w = world
    w.jira.projects.append({"key": "SEE", "name": "Only to look at", "types": w.jira.projects[0]["types"], "actions": ["view", "browse"]})
    await w.connect()
    await w.frame.get_by_role("button", name="Change project").click()
    await expect(w.frame.get_by_role("combobox", name="Jira project").locator("option")).to_have_text(["Backup Project (ALT)", "Capstone Project (CAP)"])


@pytest.mark.parametrize("first, second", [("MP.ISS.1", "MP.ISS.2"), ("ISS.1", "ISS.2"), ("ISS.1", "MP.ISS.2.1")])
async def test_a_shared_ticket_carries_every_number_once(ready, first, second):
    w = ready
    key, home = w.jira.seed_issue("CAP", "First thing"), await w.home()
    for number in (first, second, first, second):
        said = await w.ask("join", home=home, item={"number": number, "name": "An item", "text": "", "url": f"{w.innoslate.project_url}/database/entity/{number}"}, key=key)
        assert said.get("key") == key, said
    assert w.jira.issues[key]["summary"] == f"{first}, {second} First thing"


@pytest.mark.parametrize("title", ["U.S. power plugs", "MP.ISS notes", "Node.js 2.4 update", "A.B test 3.1"])
async def test_an_ordinary_title_is_not_taken_for_a_number(ready, title):
    w = ready
    key = w.jira.seed_issue("CAP", title)
    await w.ask("join", home=await w.home(), item={"number": "MP.ISS.1", "name": "An item", "text": "", "url": f"{w.innoslate.project_url}/database/entity/1"}, key=key)
    assert w.jira.issues[key]["summary"] == f"MP.ISS.1 {title}"


def sprint(n: int, state: str, start: str | None = None) -> dict:
    return {"id": n, "name": f"MIDAS Sprint {n}", "state": state, "boardId": 1, **({"startDate": f"{start}T04:00:00.000Z", "endDate": f"{start}T04:00:00.000Z"} if start else {})}


@pytest.mark.parametrize("sprints, shown", [
    ([sprint(5, "future"), sprint(4, "active", "2026-12-20"), sprint(3, "closed", "2026-12-06")], "MIDAS Sprint 4"),
    ([sprint(3, "closed", "2026-12-06"), sprint(2, "closed", "2026-11-22")], "MIDAS Sprint 3"),
    ([sprint(4, "closed", "2026-12-20"), sprint(5, "future")], "MIDAS Sprint 5"),
    (None, None)], ids=["active", "latest closed", "still to come", "none"])
async def test_the_ticket_line_shows_the_sprint(ready, sprints, shown):
    w = ready
    w.jira.site_fields.append(SPRINT_FIELD)
    key = w.jira.seed_issue("CAP", "ISS.1 Memory", assignee_id="acc-1", duedate="2027-01-15")
    w.jira.issues[key]["custom"] = {SPRINT_FIELD["id"]: sprints, "customfield_10020": "Not a sprint"}
    w.teammate(w.ids["iss"], description=f"<p>{SITE}/browse/{key}</p><p>Words.</p>")
    await w.open("risks")
    line = w.frame.locator(".jira-line")
    await expect(line).to_contain_text(f"Test Student, To Do, {shown}, due" if shown else "Test Student, To Do, due")


async def test_a_site_without_sprints_still_shows_its_tickets(ready):
    w = ready
    key = w.jira.seed_issue("CAP", "ISS.1 Memory", assignee_id="acc-1")
    w.teammate(w.ids["iss"], description=f"<p>{SITE}/browse/{key}</p><p>Words.</p>")
    for fault in (True, False):   # a Jira that does not say, then no such field
        if fault:
            w.jira.inject(r"/rest/api/3/field$", method="GET", status=403, body={})
        await w.open("risks")
        await expect(w.frame.locator(".jira-line")).to_have_text(f"Jira {key}, Test Student, To Do")


@pytest.mark.parametrize("raw, group, shown", [("07 - BACKLOG UNPROCESSED", None, "to do"), ("03 - WITH LAB", "doing", "in progress"), ("99 - SHIPPED", "done", "done")])
async def test_the_raw_status_says_what_it_counts_as(ready, raw, group, shown):
    w = ready
    w.jira.p = {**w.jira.p, **({group: {raw}} if group else {})}
    key = w.jira.seed_issue("CAP", "ISS.1 Memory", status=raw, assignee_id="acc-1")
    w.teammate(w.ids["iss"], description=f"<p>{SITE}/browse/{key}</p><p>Words.</p>")
    await w.open("risks")
    await expect(w.frame.locator(".jira-line")).to_contain_text(f"Test Student, {raw} ({shown})")


async def test_an_account_that_cannot_assign(ready):
    w = ready
    w.jira.can_assign = False
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_label("Owner").select_option("acc-1")
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("You do not have permission to assign issues.")
    await d.get_by_label("Owner").select_option("")
    await d.get_by_role("button", name="Try again").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert len(w.jira.issues) == 1
    # Jira may also refuse the list of people. The ticket can still be made.
    await d.get_by_role("button", name="Done").click()
    w.jira.inject(r"/user/assignable/search$", method="GET", status=403, body={})
    d = await w.ticket_window(w.ids["risk"])
    await expect(d.get_by_label("Owner")).to_have_count(0)
    await expect(d).to_contain_text("Jira didn't say who's on the team")
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Everything is linked both ways.")


async def test_teammates_are_found_on_a_big_site(ready):
    w = ready
    w.jira.strangers = 400
    d = await w.ticket_window(w.ids["iss"])
    await expect(d.get_by_label("Owner").locator("option")).to_have_text(["No owner yet", "Test Student", "Second Member"])


async def test_a_project_without_a_right_to_make_tickets(world):
    w = world
    w.jira.projects.append({"key": "LOCK", "name": "Locked Project", "types": []})
    w.jira.inject(r"/createmeta/LOCK/issuetypes$", method="GET", status=200, body={"issueTypes": [], "total": 0})
    await go(w.frame, "jira")
    await w.frame.get_by_role("combobox", name="Jira project").select_option("LOCK")
    await expect(w.frame.locator(".jira-page")).to_contain_text("You can't create tickets in this project.")
    await expect(w.frame.get_by_role("button", name="Use this project")).to_be_disabled()
    await w.frame.get_by_role("combobox", name="Jira project").select_option("CAP")
    await expect(w.frame.get_by_role("button", name="Use this project")).to_be_enabled()
    await expect(w.frame.locator(".jira-page")).not_to_contain_text("You can't create tickets in this project.")


# ------------------------------------------------------------ the sign-in

async def test_a_sign_in_that_would_end_within_the_hour_is_refused(world):
    w = world
    await w.out()
    w.jira.token_behavior = {"no_refresh": True}
    await w.frame.locator("#gate-in").click()
    await expect(w.frame.locator("#gate [role=status]")).to_contain_text("didn't give a sign-in that lasts")
    assert await w.kept() is None
    await w.connect()


async def test_closing_the_sign_in_window(world):
    w = world
    await w.out()
    w.jira.auth_behavior = {"page": True}
    async with w.context.expect_page() as opened:
        await w.frame.locator("#gate-in").click()
    window = await opened.value
    await window.get_by_role("heading", name="Allow Innoslate").wait_for()
    await window.close()
    await expect(w.frame.locator("#gate [role=status]")).to_have_text("The Jira sign-in window was closed before it finished.")
    w.jira.auth_behavior = {"error": "access_denied"}
    await w.frame.locator("#gate-in").click()
    await expect(w.frame.locator("#gate [role=status]")).to_contain_text("access wasn't allowed")
    assert await w.kept() is None
    await w.connect()


async def test_what_the_sign_in_asks_for(world):
    from urllib.parse import parse_qs
    await world.connect()
    q = {k: v[0] for k, v in parse_qs(next(r for r in world.jira.requests if r["path"] == "/authorize")["query"]).items()}
    assert set(q["scope"].split()) == {"read:jira-work", "write:jira-work", "read:jira-user", "offline_access"}
    assert (q["audience"], q["response_type"], q["prompt"], q["client_id"]) == ("api.atlassian.com", "code", "consent", "test") and len(q["state"]) > 20
    assert q["redirect_uri"] == "https://fhcihnaedklnciajedmokaajogbmamjn.chromiumapp.org/jira"


async def test_one_refresh_for_many_requests(ready):
    """A refresh token works once. A second refresh with the same one would sign the student out."""
    w = ready
    home = await w.home()
    w.jira.seed_issue("CAP", "One")
    w.jira.expire_access_tokens()   # Jira ended the sign-in before its time was over, so every request gets a 401
    w.jira.refresh_calls = 0
    w.jira.slow = [(re.compile(r"/issue/CAP-1$"), 0.8)]   # this 401 comes back after the others have renewed
    out = await asyncio.gather(*[w.ask("tickets", home=home, keys=["CAP-1"]) for _ in range(4)],
                               w.inner.evaluate("async h => { try { return await Jira.ask('join', { home: h, item: { number: 'ISS.1', name: 'x', text: 'y', url: 'http://127.0.0.1/x' }, key: 'CAP-1' }); } catch (e) { return { error: e.message }; } }", home))
    assert w.jira.refresh_calls == 1 and all("CAP-1" in o for o in out[:4]) and out[4]["key"] == "CAP-1"
    assert (await w.kept())["refresh"] in w.jira.refresh_tokens


async def test_disconnecting_while_a_refresh_is_on_its_way(ready):
    w = ready
    await w.keep(until=0)
    w.jira.slow = [(re.compile(r"^/refresh$"), 1.0)]
    late = asyncio.create_task(w.ask("sites"))
    await asyncio.sleep(0.4)
    await w.ask("disconnect")
    assert (await late).get("gone") and await w.kept() is None


async def test_a_sign_in_that_was_taken_back(ready):
    w = ready
    w.teammate(w.ids["iss"], description=f"<p>{SITE}/browse/CAP-1</p><p>Words.</p>")
    w.jira.expire_access_tokens()
    w.jira.revoke_refresh_tokens()
    await w.open("risks")
    await expect(w.frame.locator(".jira-line")).to_contain_text("connect Jira to see who owns it")
    assert await w.kept() is None
    await go(w.frame, "jira")
    await w.connect()   # and it is mended by signing in again


async def test_a_page_that_asks_before_the_server_is_back_stays_signed_in(ready):
    w = ready
    await w.keep(until=0)
    w.jira.down = re.compile(r"^/refresh$")
    first = await w.ask("sites")
    assert first["error"] and not first["gone"] and not first["unsure"] and await w.kept()
    w.jira.down = None
    assert len(await w.ask("sites")) == 1


async def test_several_jira_sites(world):
    w = world
    two = w.jira.others["cloud-2"] = JiraStore()
    two.projects = [{"key": "TWO", "name": "Second Project", "types": w.jira.projects[0]["types"]}]
    w.jira.sites.append({"id": "cloud-2", "name": "Second Jira", "url": "https://second.atlassian.net", "scopes": w.jira.sites[0]["scopes"]})
    w.teammate(w.ids["risk"], description=f"<p>{SITE}/browse/CAP-1</p><p>Made on the first site.</p>")
    await w.open("jira")
    await w.frame.get_by_label("Jira site").select_option("cloud-2")
    await expect(w.frame.get_by_role("combobox", name="Jira project").locator("option")).to_have_text(["Second Project (TWO)"])
    await expect(w.frame.get_by_role("button", name="Use this project")).to_be_enabled()
    await w.frame.get_by_role("button", name="Use this project").click()
    await w.frame.get_by_text("Tickets now go to Second Project.").wait_for()
    await go(w.frame, "risks")
    await expect(w.frame.locator(".jira-line")).to_contain_text("on another Jira site")
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert list(two.issues) == ["TWO-1"] and not w.jira.issues
    assert w.store.E[w.ids["iss"]]["description"].startswith("<p>https://second.atlassian.net/browse/TWO-1</p>")


async def test_the_sign_in_cannot_be_read_from_the_innoslate_page(ready):
    """Not by the page, and not by the extension's own script inside it, which a page could try to misuse. Also not after the browser was closed and opened."""
    w = ready
    kept = await w.kept()
    assert kept["access"] and kept["refresh"]
    for again in (False, True):
        if again:
            await w.context.close()
            await w.launch()
            await w.open("risks")
            assert await w.kept() == kept
        cdp, worlds = await w.context.new_cdp_session(w.page), []
        cdp.on("Runtime.executionContextCreated", lambda e: worlds.append(e["context"]))
        await cdp.send("Runtime.enable")
        await asyncio.sleep(0.3)
        ours = next(c for c in worlds if c["auxData"].get("type") == "isolated" and "chrome-extension" in c["origin"])

        async def run(code):
            r = await cdp.send("Runtime.evaluate", {"contextId": ours["id"], "expression": f"(async () => {{ try {{ return JSON.stringify(await ({code})) ?? 'nothing'; }} catch (e) {{ return 'refused: ' + e.message; }} }})()", "awaitPromise": True, "returnByValue": True})
            return r["result"]["value"]
        assert await run("chrome.runtime.id") == '"fhcihnaedklnciajedmokaajogbmamjn"'   # this really is the extension's own script
        assert (await run("chrome.storage.local.get(null)")).startswith("refused")
        for job in ("status", "sites", "tickets", "disconnect"):
            said = await asyncio.wait_for(run(f"Promise.race([chrome.runtime.sendMessage({{ jira: '{job}', with: {{ home: '' }} }}), new Promise(r => setTimeout(r, 1000, 'no answer'))])"), 5)
            assert "value" not in said and "fake-" not in said, (job, said)
        assert await w.kept() == kept
        assert await w.page.evaluate("() => typeof chrome === 'undefined' || !chrome.storage")
        everything = await w.page.evaluate("() => JSON.stringify([localStorage, sessionStorage, document.documentElement.outerHTML])") + await w.inner.evaluate("() => JSON.stringify([localStorage, sessionStorage, document.documentElement.outerHTML])")
        assert kept["access"] not in everything and kept["refresh"] not in everything


# ------------------------------------------------------------ trouble in the middle of making one

async def test_the_sign_in_ends_in_the_middle(ready):
    """What was picked stays in the window, and after signing in there the ticket is made once."""
    w = ready
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_label("Owner").select_option("acc-2")
    w.jira.expire_access_tokens()
    w.jira.revoke_refresh_tokens()
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Your Jira sign-in ended. Sign in again. What you picked in this window stays.")
    assert not w.jira.issues
    await d.get_by_role("button", name="Sign in and try again").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert [i["assignee"] for i in w.jira.issues.values()] == ["acc-2"]


async def test_the_sign_in_ended_before_the_window_opened(ready):
    w = ready
    w.jira.expire_access_tokens()
    w.jira.revoke_refresh_tokens()
    await w.frame.locator(f"#jira-{w.ids['iss']}").click()
    d = w.frame.locator("dialog[open]")
    await d.get_by_role("button", name="Sign in with Jira").click()
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert len(w.jira.issues) == 1


async def test_jira_is_busy_when_the_ticket_is_made(ready):
    w = ready
    d = await w.ticket_window(w.ids["iss"])
    w.jira.rest_until = time.time() + 40
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text(re.compile(r"busy right now\. Try again in \d+ seconds\."))
    assert not w.jira.issues
    w.jira.rest_until = 0
    await w.worker.evaluate("() => { const now = Date.now; Date.now = () => now() + 60000; }")   # a minute later
    await d.get_by_role("button", name="Try again").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert len(w.jira.issues) == 1


async def test_the_jira_project_is_gone(ready):
    w = ready
    w.jira.projects = w.jira.projects[1:]
    await w.frame.locator(f"#jira-{w.ids['iss']}").click()
    d = w.frame.locator("dialog[open]")
    await expect(d).to_contain_text("Your account can't create a Task in Capstone Project.")
    await expect(d.locator(".acts .main")).to_be_disabled()


async def test_the_jira_project_goes_while_the_window_is_open(ready):
    w = ready
    d = await w.ticket_window(w.ids["iss"])
    await d.get_by_label("Owner").select_option("acc-2")
    kept, w.jira.projects = w.jira.projects, w.jira.projects[1:]
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Project does not exist.")
    assert not w.jira.issues
    w.jira.projects = kept   # and once it is back, what was picked is still there
    await d.get_by_role("button", name="Try again").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert [i["assignee"] for i in w.jira.issues.values()] == ["acc-2"]
