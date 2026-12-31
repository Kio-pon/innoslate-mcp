"""The demo (demo/): the dashboard on an invented project in the browser, and the guides that play on it. Every guide is played to its end here, so one whose place is gone cannot stay."""
from __future__ import annotations

import functools
import http.server
import importlib.util
import threading
from pathlib import Path

import pytest
from playwright.async_api import Error, async_playwright, expect

DEMO = Path(__file__).resolve().parent.parent / "demo"
FILES = sorted(p.name for p in (DEMO / "guides").glob("*.js"))
LAPTOP, PHONE = {"width": 1536, "height": 722}, {"width": 390, "height": 844}
STEP = "n => document.querySelector('.foot')?.textContent.includes(`Step ${n} of`) && document.querySelector('#mark.on')"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@pytest.fixture(scope="module")
def site(tmp_path_factory):
    """The built demo, two folders down on a web server, because nobody knows yet where it will stand."""
    spec = importlib.util.spec_from_file_location("demo_build", DEMO / "build.py")
    made = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(made)
    root = tmp_path_factory.mktemp("site")
    made.build(root / "some where" / "demo")
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_address[1]}/some%20where/demo/"
    server.shutdown()
    server.server_close()


@pytest.fixture
async def opened(site):
    """page, frame = await opened(size). At the end nothing may have gone wrong in the page or been asked of another address."""
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel="chromium")
        wrong = []

        async def start(size=LAPTOP, **more):
            ctx = await browser.new_context(viewport=size, **more)
            page = await ctx.new_page()
            page.set_default_timeout(10000)
            page.on("pageerror", lambda e: wrong.append(str(e)))
            page.on("console", lambda m: wrong.append(m.text) if m.type == "error" else None)
            page.on("request", lambda r: wrong.append(f"asked {r.url}") if not r.url.startswith((site, "data:", "blob:")) else None)
            page.wrong = wrong
            await page.goto(site)
            frame = page.frame_locator("#stage iframe")
            await frame.locator("#work").wait_for()
            return page, frame
        yield start
        assert not wrong, wrong
        await browser.close()


async def at(page, n):
    await page.wait_for_function(STEP, arg=n)


@pytest.mark.parametrize("size", [LAPTOP, PHONE], ids=["laptop", "phone"])
@pytest.mark.parametrize("file", FILES)
async def test_every_guide_plays_to_its_end(opened, file, size):
    page, _ = await opened(size)
    mine = await page.evaluate("async file => { const all = Demo.guides.map(g => g.id), text = await (await fetch('guides/' + file)).text(); return all.filter(id => text.includes(`'${id}'`)); }", file)
    assert mine, f"{file} has no guide"
    failed = []
    for guide in mine:
        try:
            await page.evaluate("id => Demo.open(id)", guide)
            while place := await page.evaluate("Demo.place()"):
                assert place["say"].strip() and place["width"] > 0 and place["height"] > 0
                await page.evaluate("Demo.next()")
        except Error as e:
            failed.append(e.message.splitlines()[0])
    assert not failed, "\n".join(failed)


async def test_a_place_that_is_gone_is_named(opened):
    page, _ = await opened()
    await page.evaluate("Demo.guide({ id: 'gone', page: 'Help', title: 'Gone', why: 'x', steps: [{ do: 'click', at: '[data-page=needs]', say: 'Open it.' }, { do: 'click', at: { role: 'button', name: 'No such button' }, say: 'Press it.' }], ends: 'x' })")
    await page.evaluate("Demo.open('gone')")
    await page.evaluate("Demo.next()")
    with pytest.raises(Error, match=r'Guide gone, step 2 \(Press it\.\): button "No such button" is not on the page'):
        await page.evaluate("Demo.place()")


async def test_show_me_points_at_every_place_without_covering_it(opened):
    page, frame = await opened(PHONE, reduced_motion="reduce")
    await page.get_by_role("button", name="Take needs for two documents").click()
    await page.get_by_role("button", name="Show me").click()
    total = await page.evaluate("Demo.guides.find(g => g.id === 'notes-two-documents').steps.length")
    for n in range(1, total + 1):
        await at(page, n)
        over = await page.evaluate("() => { const [a, b, p] = ['ring', 'call', 'guide'].map(id => document.getElementById(id).getBoundingClientRect()), hit = (x, y) => x.width && y.width && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1; return hit(a, b) || hit(a, p); }")
        assert not over, f"step {n} is covered"
        await page.get_by_role("button", name="Next step").click()
    await expect(page.get_by_role("heading", name="Done", exact=True)).to_be_focused()
    await expect(frame.get_by_text("1 user need", exact=True)).to_be_visible()


async def test_the_ring_is_gone_before_the_press_changes_the_page(opened):
    page, _ = await opened()
    await page.get_by_role("button", name="Make a second user needs").click()
    await page.get_by_role("button", name="Show me").click()
    await at(page, 1)
    await page.evaluate("""() => { window.onAtPress = []; document.querySelector('iframe').contentWindow.addEventListener('click', ev => ev.isTrusted || onAtPress.push(document.querySelector('#mark').classList.contains('on')), true); }""")
    await page.get_by_role("button", name="Next step").click()
    await at(page, 2)
    assert await page.evaluate("onAtPress") == [False]


async def test_pressing_the_page_pauses_and_going_back_works(opened):
    page, frame = await opened()
    await page.get_by_role("button", name="Make a second user needs").click()
    await page.get_by_role("button", name="Show me").click()
    await at(page, 1)
    await frame.locator("[data-page=risks]").click()
    await expect(page.locator(".help")).to_contain_text("Paused. Press Play to go on.")
    await expect(frame.get_by_role("heading", name="Risks and open questions", level=1)).to_be_visible()
    await page.get_by_label("Speed").select_option(label="Fast")
    await page.get_by_role("button", name="Play").click()
    await at(page, 3)
    await page.get_by_role("button", name="Pause").click()
    await page.get_by_role("button", name="Back").click()
    await at(page, 2)
    await expect(page.get_by_role("button", name="Play")).to_be_visible()   # it waits there
    await expect(frame.locator("dialog[open]")).to_have_count(0)
    await page.get_by_role("button", name="Stop").click()
    await expect(page.get_by_role("button", name="Make a second user needs")).to_be_focused()


async def test_let_me_try_waits_and_helps(opened):
    page, frame = await opened()
    aid = page.locator(".help")
    await page.get_by_role("button", name="Make a second user needs").click()
    await page.get_by_role("button", name="Let me try").click()
    await at(page, 1)
    await frame.locator("[data-page=risks]").click()
    await expect(aid).to_contain_text('Press "User needs", where the ring is.')
    await frame.locator("[data-page=needs]").click()
    await at(page, 2)
    await frame.get_by_role("button", name="Add several").click()
    await expect(aid).to_contain_text("Close its window to go on.")
    await expect(page.locator("#mark.on")).to_have_count(0)   # the place is behind the window
    await frame.get_by_role("button", name="Cancel").click()
    await at(page, 2)
    await expect(aid).to_be_empty()
    await frame.get_by_role("button", name="New document").click()
    await at(page, 3)
    await frame.get_by_role("textbox", name="Name").press_sequentially("Night shift needs")   # other words than the guide's
    await at(page, 4)
    await page.get_by_role("button", name="Go on").click()
    await frame.get_by_role("button", name="Add document").click()
    await at(page, 6)
    await page.get_by_role("button", name="Go on").click()
    await at(page, 7)
    await frame.get_by_role("textbox", name="What do they need?").fill("Operators need gloves.")
    await frame.locator("dialog[open]").get_by_role("button", name="Add user need", exact=True).click()   # at once, without waiting for the ring
    await at(page, 9)
    await page.get_by_role("button", name="Do it for me").click()
    await at(page, 10)
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await at(page, 11)
    await frame.get_by_role("button", name="Done", exact=True).click()
    await expect(page.get_by_role("heading", name="Done", exact=True)).to_be_visible()
    await expect(page.get_by_role("heading", name="Next guide")).to_have_count(0 if await page.evaluate("Demo.guides.at(-1).id === 'needs-second-document'") else 1)


async def test_what_is_saved_stays_until_start_over(opened):
    page, frame = await opened()
    await page.evaluate("Demo.open('needs-second-document')")
    while await page.evaluate("Demo.place()"):
        await page.evaluate("Demo.next()")
    needs = frame.locator("[data-page=needs] .n").first
    await expect(needs).to_have_text("5")
    await page.reload()
    await expect(needs).to_have_text("5")
    await page.get_by_role("button", name="Start over").click()
    await expect(needs).to_have_text("4")
    await expect(page.locator(".help")).to_contain_text("Started over.")


async def test_nothing_leaves_the_browser(opened):
    page, frame = await opened()
    inner = next(f for f in page.frames if "overview.html" in f.url)
    for place in (page, inner):
        assert await place.evaluate("fetch('https://example.com/').then(() => 'sent', () => 'refused')") == "refused"
    page.wrong[:] = [w for w in page.wrong if "example.com" not in w]   # the two that were tried just now
    assert await page.evaluate("Object.keys(localStorage).length") == 0
    await frame.get_by_role("link", name="Open ALERT-3 in Jira").first.click()
    await expect(page.locator(".help")).to_contain_text("In your own project this opens Jira.")
    await frame.get_by_role("button", name="Back to Innoslate").click()
    await expect(page.locator(".help")).to_contain_text("In your own project this opens Innoslate.")
    await page.get_by_role("button", name="Hide the guides").click()
    await expect(page.locator("#guide")).to_contain_text("Practice project")


@pytest.mark.parametrize("who", ["student", "instructor"])
async def test_every_page_opens(opened, who):
    page, frame = await opened()
    await page.evaluate("as => Demo.load({ as })", who)
    inner = next(f for f in page.frames if "overview.html" in f.url)
    if who == "instructor":
        await expect(frame.locator("[data-page=review]")).to_be_visible()
    seen = await inner.evaluate("""async () => { const out = [], wait = () => new Promise(r => setTimeout(r, 60));
        for (const id of [...document.querySelectorAll('#pages [data-page]')].map(b => b.dataset.page)) { document.querySelector(`#pages [data-page="${id}"]`).click(); await wait(); const tabs = [...document.querySelectorAll('[data-tab]')].map(t => t.dataset.tab);
          for (const t of tabs.length ? tabs : [id]) { document.querySelector(`[data-tab="${t}"]`)?.click(); await wait(); out.push([t, document.getElementById('view').dataset.view, document.querySelector('#view h1')?.textContent]); } } return out; }""")
    assert len(seen) > 20
    assert not [s for s in seen if s[0] != s[1] or not s[2] or "Couldn't open" in s[2]], seen


async def test_files_come_out(opened):
    page, frame = await opened()
    await frame.locator("[data-page=documents]").click()
    async with page.expect_download() as got:
        await frame.get_by_role("button", name="Download INT_Night-shift.txt").click()
    assert "I cannot hear the alarm" in Path(await (await got.value).path()).read_text()
    for kind, first in (("Word", b"PK"), ("PDF", b"%PDF")):
        await frame.get_by_role("button", name="Download UN.1 Supervisor needs").click()
        async with page.expect_download() as got:
            await frame.locator(":popover-open").get_by_role("button", name=kind).click()
        assert Path(await (await got.value).path()).read_bytes().startswith(first)


async def test_a_guide_can_drag_and_start_on_one_item(opened):
    page, frame = await opened()
    await page.evaluate("""Demo.guide({ id: 'drag', page: 'Diagrams', title: 'Drag', why: 'x', start: { page: 'draw', params: { item: 'ACT.1.1', type: 'action' } }, ends: 'x',
        steps: [{ do: 'drag', at: { css: '.dw-box', name: /Notice the stop/ }, to: { css: '.dw-box', name: /Confirm the alert/ }, onto: 'Confirm the alert', say: 'Put it last.' }] })""")
    await page.evaluate("Demo.open('drag')")
    assert (await page.evaluate("Demo.place()"))["call"] == 'Drag this to "Confirm the alert"'
    await expect(frame.locator("#bar")).to_be_hidden()
    await page.evaluate("Demo.next()")
    await expect(frame.locator("#bar")).to_contain_text("in draft")


async def test_a_guide_can_press_a_box_and_a_tool_once(opened):
    """A box in a drawing is a shape without a click of its own, and a tool adds a second step when a press looks like the Enter key."""
    page, frame = await opened()
    await page.evaluate("""Demo.guide({ id: 'press', page: 'Diagrams', title: 'Press', why: 'x', start: { page: 'draw', params: { item: 'ACT.1.1', type: 'action' } },
        steps: [{ do: 'click', at: { css: '.dw-box', name: /Send the alert/ }, say: 'Pick it.' }, { do: 'click', at: { role: 'button', name: 'Step' }, say: 'Add one.' }] })""")
    await page.evaluate("Demo.open('press')")
    await page.evaluate("Demo.next()")
    await expect(frame.get_by_role("button", name="Take away Alert server")).to_be_visible()
    await page.evaluate("Demo.next()")
    await expect(frame.locator(".dw-box[aria-label*='no name yet']")).to_have_count(1)
    await page.get_by_role("button", name="Stop").click()
    await page.locator("[data-guide=press]").click()
    await page.get_by_role("button", name="Let me try").click()
    await at(page, 1)
    await frame.locator(".dw-box", has_text="Send the alert").click()
    await at(page, 2)


async def test_the_inside_of_a_part_is_not_called_a_context_diagram(opened):
    page, frame = await opened()
    await page.evaluate("Demo.load({ page: 'draw', params: { item: 'C.1', type: 'parts' } })")
    await expect(frame.locator("#view")).to_contain_text("Input and output diagram of C.1.")


@pytest.mark.parametrize("by", ["mouse", "keyboard"])
async def test_do_it_for_me_goes_on_inside_an_open_list(opened, by):
    """The button is outside the dashboard. A list there closes when the keyboard leaves it, and the next step picks from it."""
    page, frame = await opened()
    await page.get_by_role("button", name="Ask a teammate to change something").click()
    await page.get_by_role("button", name="Let me try").click()
    for n in range(1, 6):
        await at(page, n)
        go = page.get_by_role("button", name="Do it for me")
        await (go.click() if by == "mouse" else go.press("Enter"))
    await at(page, 6)
    await expect(frame.locator("dialog[open]")).to_contain_text("SR.1.2")
