"""How a test gets to a page of the dashboard."""
from __future__ import annotations

TABS = {"gaps": "check", "docs": "check", "checker": "check", "matrix": "story", "chain": "story", "spider": "story", "sdg": "story", "measures": "story", "screens": "guide", "flows": "functions", "connections": "parts", "amounts": "parts", "all": "documents"}   # pages that are a tab of another one
# The same from inside the page, for windows where the list is behind a button. EVERY: all pages the list leads to.
GO = "n => { const q = s => document.querySelector(s), h = Flow.homeOf(n); q(`[data-page=${h}]`).click(); if (h !== n) q(`[data-tab=${n}]`).click(); }"
EVERY = "() => [...document.querySelectorAll('[data-page]')].flatMap(b => (Flow.TABS[b.dataset.page] ?? [[b.dataset.page]]).map(t => t[0]))"


async def open_stage(frame, page: str) -> None:
    """The line of a page shows once its stage is open."""
    head = frame.locator(f".stages:has([data-page={page}]) .stage[aria-expanded=false]")
    if await head.count():
        await head.click()


async def go(frame, page: str) -> None:
    """To a page, the way a person gets there: its line in the list, then its tab."""
    if await frame.locator("#menu").is_visible() and await frame.locator("#menu").get_attribute("aria-expanded") != "true":   # a narrow window
        await frame.locator("#menu").click()
    home = TABS.get(page, page)
    await open_stage(frame, home)
    await frame.locator(f"[data-page={home}]").click()
    if home != page:
        await frame.locator(f"[data-tab={page}]").click()
