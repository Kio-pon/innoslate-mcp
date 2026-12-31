"""How a test gets to a page of the dashboard."""
from __future__ import annotations

TABS = {"gaps": "check", "docs": "check", "matrix": "story", "measures": "story", "screens": "guide", "flows": "functions", "connections": "parts", "amounts": "parts", "all": "documents"}   # pages that are a tab of another one
# The same from inside the page, for windows where the list is behind a button. EVERY: all pages the list leads to.
GO = "n => { const q = s => document.querySelector(s), h = Flow.homeOf(n); if (!q(`[data-page=${h}]`)) q('#all-pages').click(); q(`[data-page=${h}]`).click(); if (h !== n) q(`[data-tab=${n}]`).click(); }"
EVERY = "() => [...document.querySelectorAll('[data-page]')].flatMap(b => (Flow.TABS[b.dataset.page] ?? [[b.dataset.page]]).map(t => t[0]))"


async def go(frame, page: str, every: bool = False) -> None:
    """To a page, the way a person gets there: its line in the list, then its tab. A page that is not in the list yet comes with "Show all pages", and so does one that is closed when every is asked for."""
    if every:
        await frame.get_by_role("button", name="Show all pages").click()
    if await frame.locator("#menu").is_visible() and await frame.locator("#menu").get_attribute("aria-expanded") != "true":   # a narrow window
        await frame.locator("#menu").click()
    home = TABS.get(page, page)
    if not await frame.locator(f"[data-page={home}]").count():
        await frame.locator("#all-pages").click()
    await frame.locator(f"[data-page={home}]").click()
    if home != page:
        await frame.locator(f"[data-tab={page}]").click()
