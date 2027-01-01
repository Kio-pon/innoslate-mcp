"""The lists the standard reads at a standup and after gate 4: risks and issues nobody acts on, and what the tests still owe."""
from __future__ import annotations

import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401

ROWS = "at => [...document.querySelectorAll(`${at} article .num`)].map(n => n.textContent)"
RUN = {"Set Up": "Ten items at the door.", "Expected Result": "Ten lines."}


def ran(store) -> dict:
    """Runs in two phases with every kind of thing left undone, and risks and questions of different ages."""
    i, a = standard.clean(store), store.add
    log = a("Artifact", "", "TS.1.1.2 2026-02-03", links=[("sourced by", i["src"])])
    test = lambda n, group, name, status, *links, attrs=RUN: a("Test Case", n, name, attrs={**attrs, "Status": status, "Actual Result": "Seen." if status in ("Passed", "Failed", "Blocked") else ""}, links=[("decomposes", i[group]), ("verifies", i["vb1"]), *links])  # noqa: E731
    i["good"] = test("TS.1.1.2", "g1", "Read ten tags", "Passed", ("sourced by", log))
    i["bare"] = test("TS.1.1.3", "g1", "Read wet tags", "Passed")
    i["fail"] = test("TS.1.1.4", "g1", "Read far tags", "Failed")
    i["stop"] = test("TS.1.1.5", "g1", "Read cold tags", "Blocked")
    a("Issue", "ISS.2", "Where is the cold room?", "https://example.atlassian.net/browse/LD-9", links=[("caused by", i["stop"])])
    i["g3"] = a("Test Case", "TS.1.3", "Development, Integration, Verification 2", links=[("references", i["plan"])])
    test("TS.1.3.1", "g3", "Read through metal", "Not Run")
    i["later"] = test("TS.1.2.2", "g2", "One week with the clerk", "Not Run", attrs={"Expected Result": "The clerk uses the list."})
    i["risk2"] = a("Risk", "RSK.2", "Rain at the door", "https://example.atlassian.net/browse/LD-8", links=[("caused by", i["part"])])
    store.E[i["issue"]]["modified"] = store.E[i["issue"]].get("modified", 0)
    return i


async def test_what_the_tests_still_owe(pages):  # noqa: F811
    _, f, js = await pages(ran, "check")
    await expect(f.locator("#ck-proof")).to_contain_text("1 test passed with no evidence")
    await expect(f.locator("#ck-proof")).to_contain_text("TS.1.1.3")
    await expect(f.locator("#ck-unasked")).to_contain_text("1 failed or blocked test has no open question")
    await expect(f.locator("#ck-unasked")).to_contain_text("TS.1.1.4")
    await expect(f.locator("#ck-setup")).to_contain_text("TS.1.2.2")
    await f.locator("#ck-proof").get_by_role("button", name="Add evidence").first.click()
    box = f.locator("dialog.fl[open]")   # straight to the window that names the file after the test
    await expect(box).to_contain_text("Add file for TS.1.1.3")


async def test_tests_are_read_by_phase(pages):  # noqa: F811
    _, f, js = await pages(ran, "tests")
    if await f.get_by_role("button", name="List", exact=True).count():
        await f.get_by_role("button", name="List", exact=True).click()
    phase = f.get_by_label("Phase", exact=True)
    await expect(phase).to_be_visible()
    names = await phase.locator("option").all_text_contents()
    assert names[0] == "All phases" and [n.split()[0] for n in names[1:]] == ["TS.1.1", "TS.1.3"]
    await phase.select_option(index=2)
    await expect(f.get_by_role("button", name="Not run (1)")).to_be_visible()
    await expect(f.get_by_role("button", name="All (1)")).to_be_visible()
    await phase.select_option(index=1)
    await expect(f.get_by_role("button", name="Passed, no evidence (1)")).to_be_visible()


async def test_parts_without_a_design_file_are_listed_once_something_ran(pages):  # noqa: F811
    _, f, js = await pages(ran, "parts")
    await expect(f.get_by_role("button", name="No design file (3)")).to_be_visible()


async def test_risks_and_questions_nobody_acts_on(pages):  # noqa: F811
    page, f, js = await pages(ran, "risks")
    await f.get_by_role("button", name="Nothing reduces it (").click()
    await expect(f.locator("#rk-h")).to_contain_text("Nothing reduces these risks")
    left = await js.evaluate(ROWS, "[aria-labelledby=rk-h]")
    assert left == ["RSK.2"]
    await f.get_by_role("button", name="Show the others too").click()
    await expect(f.locator("#rk-h")).to_contain_text("All risks (2)")
    await expect(f.locator("[aria-labelledby=iss-h]")).to_contain_text("last changed")
