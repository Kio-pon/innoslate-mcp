"""After Gate 4: each phase of the test plan says what has to be true before the team leaves it, as the standard's table has it."""
from __future__ import annotations

import pytest
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401  the fixture

DAY = 86400000
FIRST, BUILD, END = "#ph-final", "section:has(> .ph-head h2:text-is('TS.1.1 Development, Integration, Verification'))", "section:has(> .ph-head h2:text-is('TS.1.2 System Validation'))"


def says(store, test: str, **said) -> None:
    """What somebody wrote on a test in Innoslate."""
    prop = {p["name"]: str(p["id"]) for p in store.schema["properties"] if p.get("classId") in store.family(store.class_id["Test Case"])}
    store.E[test]["attrs"] |= {prop[n.replace("_", " ")]: v for n, v in said.items()}


def ran(store):
    """Everything was run: one test passed, the validation failed, and a requirement changed after the test."""
    i = standard.clean(store)
    says(store, i["t1"], Status="Passed"), says(store, i["t2"], Status="Failed")
    store.E[i["s1"]]["modified"] = store.E[i["t1"]]["modified"] + DAY
    return i


async def test_before_building(pages):  # noqa: F811
    _, f, _ = await pages(standard.clean, "phases")
    await expect(f.locator(f"{FIRST} .ph-head")).to_contain_text("Ready to leave")
    await expect(f.locator(f"{FIRST} .row")).to_have_text(["No requirement says TBD", "No link is missing", "Every check has a test", "Every test has its setup and expected result", "Every test is in a phase"])
    await expect(f.locator(BUILD)).to_contain_text("1 test is not finished")
    await expect(f.locator(END)).to_contain_text("1 validation is not finished")
    await expect(f.locator("#ph-proven dd")).to_have_text(["0 of 4 checks", "0 of 3 checks", "0 of 2 checks"])


async def test_what_is_missing_comes_from_the_faults(pages):  # noqa: F811
    _, f, _ = await pages(standard.faulty, "phases")
    first = f.locator(FIRST)
    for words in ("2 requirements still say TBD", "1 check has no test", "1 test has no setup or no expected result"):
        await expect(first).to_contain_text(words)
    await first.locator(".row", has_text="check has no test").get_by_role("button", name="Show them").click()
    await expect(f.get_by_role("heading", level=1)).to_contain_text("Missing links")


async def test_after_the_runs(pages):  # noqa: F811
    _, f, _ = await pages(ran, "phases")
    build, end = f.locator(BUILD), f.locator(END)
    await expect(f.locator("#ph-proven dd")).to_have_text(["4 of 4 checks", "3 of 3 checks", "0 of 2 checks"])
    await expect(build).to_contain_text("Every test has been run")
    await expect(build).to_contain_text("1 test passed with no evidence")
    await expect(build).to_contain_text("have no design file")
    again = build.locator(".row", has_text="1 test may have to run again")
    await expect(again).to_contain_text("SYS.1.1 Detection rate")
    await expect(again.get_by_role("button", name="Open TS.1.1.1 Carry ten items through in Innoslate")).to_be_visible()
    await expect(end).to_contain_text("1 failure has no decision")


async def test_a_stand_in_is_no_pass(pages):  # noqa: F811
    def fill(store):
        i = ran(store)
        says(store, i["t1"], Set_Up="Ten tagged items, and a stand-in for the office computer.")
        return i
    _, f, _ = await pages(fill, "phases")
    await expect(f.locator(BUILD)).to_contain_text("1 interface test passed with a stand-in")


def changed(*keys):
    """Both tests passed, and then only these items changed."""
    def fill(store):
        i = standard.clean(store)
        says(store, i["t1"], Status="Passed"), says(store, i["t2"], Status="Passed")
        same = store.E[i["t1"]]["modified"] = store.E[i["t2"]]["modified"]
        for e in store.E.values():
            e["modified"] = same
        for k in keys:
            store.E[i[k]]["modified"] = same + DAY
        return i
    return fill


@pytest.mark.parametrize("key, name", [("n1", "UN.1.1 Loader: load without stopping"), ("x1", "EX.1.1 If I have to"), ("src", "ART.1 INT_Loader_2026-01-14")])
async def test_a_changed_need_or_source_names_its_tests(pages, key, name):  # noqa: F811
    _, f, _ = await pages(changed(key), "phases")
    for phase, test in ((BUILD, "TS.1.1.1"), (END, "TS.1.2.1")):
        again = f.locator(phase).locator(".row", has_text="1 test may have to run again")
        await expect(again).to_contain_text(test)
        await expect(again).to_contain_text(f"changed since: {name}")


async def test_a_changed_report_names_only_the_tests_of_its_number(pages):  # noqa: F811
    _, f, _ = await pages(changed("report"), "phases")
    await expect(f.locator(BUILD).locator(".row", has_text="1 test may have to run again")).to_contain_text("ART.4 Sizing of the reader")
    await expect(f.locator(END)).to_contain_text("Nothing changed after a test passed")


async def test_a_change_outside_the_chain_asks_for_nothing(pages):  # noqa: F811
    """A new item changes the date of its document, and that is no reason to test again."""
    _, f, _ = await pages(changed("un", "sr", "sys", "sub", "ex", "sd", "risk", "dec1"), "phases")
    for phase in (BUILD, END):
        await expect(f.locator(phase)).to_contain_text("Nothing changed after a test passed")


async def test_an_empty_project(pages):  # noqa: F811
    _, f, _ = await pages(standard.empty, "phases")
    await expect(f.locator(FIRST)).to_contain_text("No checks yet")
    await expect(f.get_by_text("No tests in this phase yet").first).to_be_visible()
    await go(f, "tests")
    await expect(f.get_by_role("heading", level=1)).to_contain_text("Tests")
