"""Opens the project pages of the extension on a fake Innoslate, for the tests of those pages."""
from __future__ import annotations

import pytest
from fake_innoslate import PASSWORD, USER, FakeInnoslate
from page_list import go
from playwright.async_api import async_playwright
from test_extension import builder


@pytest.fixture
async def pages(tmp_path):
    """Opens the project pages on a project that the test fills first: page, frame = await pages(fill)"""
    with FakeInnoslate(schema="full") as fake:
        ext = builder.build(tmp_path / "ext", for_tests=True)
        async with async_playwright() as pw:
            ctx = await pw.chromium.launch_persistent_context(str(tmp_path / "profile"), channel="chromium", headless=True, viewport={"width": 1360, "height": 860},
                                                              args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"])
            page = ctx.pages[0]
            page.set_default_timeout(10000)
            page.errors = []
            page.on("pageerror", lambda e: page.errors.append(str(e)))

            async def start(fill, to):
                page.ids = fill(fake.store)
                page.store = fake.store
                await page.goto(fake.project_url)
                await page.fill("input[type=password]", PASSWORD)
                await page.locator("input:visible:not([type=password])").first.fill(USER)
                await page.keyboard.press("Enter")
                return await again(to)

            async def again(to):
                await page.get_by_role("button", name="Project overview").click()
                frame = page.frame_locator("iframe[title='Project overview']")
                await frame.locator("#work").wait_for()
                await go(frame, to)
                return page, frame, next(f for f in page.frames if f.url.startswith("chrome-extension://"))
            start.again = again
            yield start
            assert not page.errors, page.errors
            await ctx.close()


async def save(frame):
    await frame.locator("#save").click()
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await frame.get_by_role("heading", name="Saved", exact=True).wait_for()
    await frame.get_by_role("button", name="Done", exact=True).click()
