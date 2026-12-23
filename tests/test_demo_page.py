"""The guided page in a real browser, from login to a saved requirement."""
from __future__ import annotations

import threading
import time

import pytest
import uvicorn
from playwright.async_api import async_playwright
from test_demo import GOOD, Session

from innoslate_mcp.demo.app import build_app


@pytest.fixture
def page_url(fake):
    server = uvicorn.Server(uvicorn.Config(build_app(Session(fake.base), fake.project_url), port=0, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    while not server.started:
        time.sleep(0.02)
    yield f"http://127.0.0.1:{server.servers[0].sockets[0].getsockname()[1]}/"
    server.should_exit = True
    thread.join(10)


async def test_write_undo_and_save(fake, page_url):
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        p = await browser.new_page()
        errors: list[str] = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        await p.goto(page_url)
        await p.click("#go")
        texts, needs = p.locator("#reqs textarea"), p.locator("#reqs select[id^=n-]")
        await p.click("#preview")
        assert "Nothing to save yet" in await p.inner_text("#tally")
        await p.click("#addreq")                                  # the first row stays blank
        await p.click("#preview")
        assert "or remove it" in await p.inner_text("#tally")
        await p.click("#addreq")
        await texts.nth(1).fill(GOOD)
        assert await p.locator("#reqs .num").all_inner_texts() == ["New requirement", "SR.2.1"]

        await p.locator("#reqs button", has_text="Remove").nth(0).click()
        texts, needs = p.locator("#reqs textarea"), p.locator("#reqs select[id^=n-]")
        await p.click("#preview")                                 # no need picked: go to that field, do not open a preview
        assert "SR.2.1 needs a user need" in await p.inner_text("#tally")
        assert await needs.nth(0).evaluate("n => n === document.activeElement")
        await needs.nth(0).select_option("2102")

        await p.locator("#reqs button", has_text="Remove").nth(0).click()
        await p.keyboard.press("Enter")                           # focus is on Undo
        assert await texts.nth(0).input_value() == GOOD and await needs.nth(0).input_value() == "2102"

        await p.click("#preview")
        await p.locator("#dtitle", has_text="This will be added").wait_for()
        await p.keyboard.press("Enter")                           # a second Enter must not save
        assert not fake.store.posts
        await p.get_by_role("button", name="Save to Innoslate").click()
        await p.locator("#dtitle", has_text="Saved 1 requirement").wait_for()
        await p.get_by_role("button", name="Done").click()
        await p.get_by_text("Saved in Innoslate. Comes from UN.1.2.").wait_for()
        await browser.close()
    assert not errors
    assert [e["number"] for e in fake.store.E.values() if e["createdBy"] == "student" and e["number"].startswith("SR.2.")] == ["SR.2.1"]
