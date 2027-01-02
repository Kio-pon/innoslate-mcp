"""Rounds of testing: each round beside the live plan, what was fixed and what broke, and no page that says nothing was tested because Innoslate emptied the plan."""
from __future__ import annotations

import csv
import io

import docx
import openpyxl
import pytest
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401  the fixture
from samples import chain, ran, rounds
from samples_standard import clean
from test_project_files import download, pick, upload

DAY = 86_400_000
AT = 1_785_000_000_000   # 25 July 2026


async def shown(frame) -> list[str]:
    """The lines of the section, each as "name | counts"."""
    await frame.locator(".rd h2").wait_for()
    return [" | ".join([await li.locator("h3").inner_text(), await li.locator("p.tabular").inner_text()]) for li in await frame.locator(".rd .rd-list > li:not(.rd-more)").all()]


async def words(box) -> str:
    return " ".join((await box.inner_text()).split())


async def ready(inner) -> None:
    await inner.evaluate("() => Rounds.ready()")


def status(page, frame, key: str):
    return frame.locator(f'[data-id="{page.ids[key]}"] .status').first


def tables(data: bytes) -> list[list[list[str]]]:
    return [[[c.text for c in r.cells] for r in t.rows] for t in docx.Document(io.BytesIO(data)).tables]


async def as_word(page, frame, name: str) -> bytes:
    """The Word copy behind one of the download icons."""
    await frame.get_by_role("button", name=f"Download {name}", exact=True).click()
    return (await download(page, lambda: frame.locator(":popover-open").get_by_role("button", name="Word", exact=True).click()))[1]


# ---------------------------------------------------------------- the section
async def test_without_a_round_there_is_only_the_way_to_make_one(pages):  # noqa: F811
    page, frame, inner = await pages(chain, "tests")
    await ready(inner)
    assert await frame.locator(".rd").count() == 0
    assert "Keep these results as a round first" in await frame.locator(".rd-offer").inner_text()
    await go(frame, "overview")
    assert await frame.locator(".rd, .rd-offer").count() == 0


async def test_nothing_is_offered_before_a_test_has_a_result(pages):  # noqa: F811
    def fill(store):
        i = clean(store)
        store.baseline("Gate 2", i["plan"], AT)   # a baseline of the plan is no round
        return i
    page, frame, inner = await pages(fill, "tests")
    await ready(inner)
    assert await frame.locator(".rd, .rd-offer").count() == 0


async def test_each_round_with_its_counts_then_the_live_plan(pages):  # noqa: F811
    page, frame, inner = await pages(lambda s: rounds(s, 3), "tests")
    assert await shown(frame) == ["Round 1 | 1 passed, 1 failed, 1 not run", "Round 2 | 3 passed", "Round 3 | 2 passed, 1 failed", "Now | No test run since the last round"]
    assert await frame.locator(".rd li p.small").first.inner_text() == await inner.evaluate(f"() => Kit.day({AT + 7 * DAY})") + ", by student"
    assert await frame.locator(".rd .sechead + p").inner_text() == "TC.2 went from failed to passed, but TC.3 passed before and failed the last time it ran."
    assert await frame.get_by_role("button", name="Make a round").count() == 0   # there is nothing to keep
    await go(frame, "validation")   # its suite has no round, but its test has a result
    assert await frame.locator(".rd").count() == 0 and await frame.locator(".rd-offer").count() == 1


async def test_a_new_result_in_the_live_plan_counts_before_the_rounds(pages):  # noqa: F811
    def fill(store):
        i = rounds(store, 3)
        ran(store, i["t3"], "Passed", "Both rang again.")
        ran(store, i["t1"], "In Progress")
        return i
    page, frame, _ = await pages(fill, "tests")
    assert (await shown(frame))[-1] == "Now | 1 passed, 1 in progress, 1 not run"
    assert await frame.locator(".rd .sechead + p").inner_text() == "TC.2 and TC.3 went from failed to passed."
    assert [await status(page, frame, k).inner_text() for k in ("t1", "t2", "t3")] == ["In progress", "Passed in Round 3", "Passed"]


async def test_twelve_rounds_are_folded(pages):  # noqa: F811
    page, frame, _ = await pages(lambda s: rounds(s, 12), "tests")
    assert [x.split(" | ")[0] for x in await shown(frame)] == ["Round 10", "Round 11", "Round 12", "Now"]
    await frame.get_by_role("button", name="Show 9 earlier rounds").click()
    assert len(await shown(frame)) == 13


# ---------------------------------------------------------------- one test
async def test_a_test_says_what_happened_in_each_round(pages):  # noqa: F811
    page, frame, _ = await pages(lambda s: rounds(s, 2), "tests")
    await frame.locator(".rd").get_by_role("button", name="TC.2").click()
    tries = frame.locator("#view .rd-tries")
    assert "Failed, then Passed. Not run since Round 2." in await tries.inner_text()
    first, second = [await words(li) for li in await tries.locator("li").all()]
    assert first.startswith("Round 1") and first.endswith("Failed The summary was 14 minutes short.") and second.endswith("Passed Differs by 20 seconds.")
    await frame.locator("#item-edit").click()
    assert await frame.locator("dialog").get_by_label("Actual result").input_value() == ""   # what can be edited is the live plan, not the round
    await frame.locator("dialog").evaluate("d => d.close()")
    await go(frame, "validation")
    await frame.locator(f'[data-id="{page.ids["u1"]}"] button.open').first.click()
    await frame.locator("#item-edit").wait_for()
    assert await frame.locator("#view .rd-tries").count() == 0


async def test_recording_starts_from_the_live_plan_and_shows_the_last_time(pages):  # noqa: F811
    page, frame, _ = await pages(lambda s: rounds(s, 1), "tests")
    await shown(frame)
    await frame.get_by_role("button", name="Record result for TC.2 Summary against the log").click()
    d = frame.locator("dialog[open]")
    assert await d.locator("input[value='Not Run']").is_checked() and await d.get_by_label("Actual result").input_value() == ""
    await expect(d.locator(".run-says")).to_contain_text("Last time")
    await expect(d.locator(".run-says")).to_contain_text("Failed in Round 1. The summary was 14 minutes short.")
    await d.locator("input[value='Passed']").check()
    await d.get_by_label("Actual result").fill("Differs by 10 seconds.")
    await d.get_by_role("button", name="Save to draft").click()
    await frame.get_by_text("went from failed to passed.").wait_for()   # a draft counts like everywhere else
    await save(frame)
    e, old = page.store.E[page.ids["t2"]], next(x for x in page.store.snapshots[540] if x["id"] == page.ids["t2"])
    assert {"Passed", "Differs by 10 seconds."} <= set(e["attrs"].values()) and "Failed" in old["attrs"].values()
    assert "Not Run" in page.store.E[page.ids["t1"]]["attrs"].values()   # the result of a round is never written back


# ---------------------------------------------------------------- the rest of the dashboard
async def test_no_page_says_that_nothing_was_tested_after_a_round(pages):  # noqa: F811
    page, frame, inner = await pages(lambda s: rounds(s, 1), "overview")
    await ready(inner)
    await frame.locator("#so-far-4").click()   # the tests are in the last stage
    assert "1 failed in Round 1" in await words(frame.locator("[data-stage=tests]"))
    home = await frame.locator("#view").inner_text()
    assert "TC.2 Summary against the log failed in Round 1" in home and "14 minutes short" in home
    await go(frame, "story")
    assert "TC.2 failed in Round 1" in await frame.locator(f'[data-need="{page.ids["n2"]}"]').inner_text()
    await go(frame, "measures")
    numbers = await words(frame.locator(".subgroup", has_text="tests passed"))
    assert "1 of 3 tests passed" in numbers and "Failed 1 Not run 1" in numbers and "2 results are from Round 1. Those tests were not run again since." in numbers
    await go(frame, "check")
    assert "In Round 1. The summary was 14 minutes short." in await frame.locator("#ck-failed").inner_text()
    assert await frame.locator("#ck-bare").count() == 0
    await go(frame, "handin")
    await frame.locator("#gate-3").click()
    rows = [r for t in tables(await as_word(page, frame, "Verification plan for system requirements")) for r in t]
    assert any(r[-2:] == ["Failed in Round 1", "The summary was 14 minutes short."] for r in rows) and any("Passed in Round 1" in r for r in rows)
    assert ["TC.2 Summary against the log", "Round 1: Failed. The summary was 14 minutes short."] in rows


async def test_a_plan_that_passed_in_its_last_round_is_complete(pages):  # noqa: F811
    page, frame, inner = await pages(lambda s: rounds(s, 2), "overview")
    await ready(inner)
    await frame.locator("#so-far-4").click()   # the tests are in the last stage
    assert "Complete in Round 2" in await words(frame.locator("[data-stage=tests]"))


async def test_groups_are_not_counted_and_validations_stand_on_their_own_page(pages):  # noqa: F811
    def fill(store):
        i = clean(store)
        i["t3"] = store.add("Test Case", "TS.1.1.2", "Carry nothing through", links=[("decomposes", i["g1"]), ("verifies", i["vs1"])])
        ran(store, i["t1"], "Failed", "Nine lines.")
        ran(store, i["t3"], None)
        ran(store, i["t2"], "Passed", "The clerk found all of them.")
        store.cycle("TEST Cycle 2", i["plan"], AT)
        i["group"] = [v for e in store.snapshots[540] if e["id"] == i["g1"] for v in e["attrs"].values()]
        return i
    page, frame, _ = await pages(fill, "tests")
    assert page.ids["group"] == ["Failed"]   # the stand-in rolls the status up, as Innoslate does
    assert (await shown(frame))[0] == "TEST Cycle 2 | 1 failed, 1 not run"
    await go(frame, "validation")
    assert await shown(frame) == ["TEST Cycle 2 | 1 passed", "Now | No validation run since the last round"]


async def test_a_test_that_holds_others_is_not_counted_in_a_round(pages):  # noqa: F811
    def fill(store):
        i = chain(store)
        i["a"], i["b"] = (store.add("Test Case", f"TC.2.{n}", name, links=[("decomposes", i["t2"])]) for n, name in ((1, "Minutes of the day"), (2, "Minutes of the week")))
        ran(store, i["t1"], "Passed", "4 seconds.")
        ran(store, i["a"], "Passed", "Equal.")
        ran(store, i["b"], "Failed", "14 minutes short.")
        store.cycle("Round 1", i["suite"], AT)
        i["rolled"] = [v for e in store.snapshots[540] if e["id"] == i["t2"] for v in e["attrs"].values()]
        return i
    page, frame, _ = await pages(fill, "tests")
    assert "Failed" in page.ids["rolled"]   # the round holds a result for TC.2 too, made from the two inside it
    assert (await shown(frame))[0] == "Round 1 | 2 passed, 1 failed"
    await go(frame, "measures")
    assert "2 of 3 tests passed" in await words(frame.locator(".subgroup", has_text="tests passed"))


async def test_a_blocked_test_is_not_called_not_run(pages):  # noqa: F811
    def fill(store):
        i = rounds(store, 2)
        ran(store, i["t1"], "Blocked", "No machine.")
        return i
    page, frame, inner = await pages(fill, "overview")
    await ready(inner)
    await frame.locator("#so-far-4").click()   # the tests are in the last stage
    assert "1 not passed yet" in await words(frame.locator("[data-stage=tests]"))
    await go(frame, "story")
    assert "TC.1 blocked" in await frame.locator(f'[data-need="{page.ids["n1"]}"]').inner_text()


# ---------------------------------------------------------------- odd projects
async def test_several_suites_same_names_and_tests_that_came_and_went(pages):  # noqa: F811
    def fill(store):
        i = chain(store)
        i["other"] = store.add("Artifact", "TS.3", "Battery Tests", labels=["Test Suite"])
        i["b1"] = store.add("Test Case", "TC.8", "One week on a charge", links=[("references", i["other"])])
        i["b2"] = store.add("Test Case", "TC.9", "Charge in the rain", links=[("references", i["other"])])
        store.cycle("Round 1", i["suite"], AT)
        ran(store, i["b1"], "Blocked", "No charger.")
        ran(store, i["b2"], "Failed", "It got wet.")
        store.cycle("Round 1", i["other"], AT + DAY)
        store.delete(i["b2"], AT + 2 * DAY)
        i["late"] = store.add("Test Case", "TC.4", "Alert at night", links=[("references", i["suite"])])
        ran(store, i["t1"], "Passed", "4 seconds.")
        ran(store, i["late"], "Passed", "It rang.")
        store.cycle("Round 1", i["suite"], AT + 5 * DAY)   # somebody forgot to count
        return i
    page, frame, inner = await pages(fill, "tests")
    assert await shown(frame) == ["Round 1 | 1 passed, 1 failed", "Round 1 | 1 failed, 1 blocked", "Round 1 | 2 passed, 1 not run", "Now | No test run since the last round"]
    small = [await p.inner_text() for p in await frame.locator(".rd li p.small").all()]
    assert "TS.1 Verification Tests" in small[0] and small[1].endswith("TS.3 Battery Tests. 1 test deleted since")
    assert await status(page, frame, "t2").inner_text() == f"Failed in Round 1 ({await inner.evaluate(f'() => Kit.day({AT})')})"   # two rounds of one suite with one name are told apart by their day
    assert await status(page, frame, "b1").inner_text() == "Blocked in Round 1"
    await frame.locator(f'[data-id="{page.ids["late"]}"] button.open').first.click()
    await frame.locator("#view .rd-tries").wait_for()
    assert await frame.locator("#view .rd-tries li").count() == 1   # it was not there in the first one


async def test_the_rounds_of_a_copied_project_say_nothing_about_this_one(pages):  # noqa: F811
    def fill(store):
        i = rounds(store, 1)
        store.baselines[0] |= {"key": "77", "entityIds": [77, 78]}
        store.baselines += [{**store.baselines[0], "id": 998, "key": str(i["suite"]), "description": None}, {**store.baselines[0], "id": 999, "key": str(i["suite"]), "description": "Copied on Monday"}]   # and two that are no round
        return i
    page, frame, inner = await pages(fill, "tests")
    await ready(inner)
    assert await frame.locator(".rd").count() == 0
    assert "3 not run yet" in (await frame.locator("[data-page=tests]").text_content())


@pytest.mark.parametrize("way", ["refused", "silent"])
async def test_opening_does_not_wait_for_the_rounds(pages, way):  # noqa: F811
    def fill(store):
        if way == "refused":
            store.refuse = "/baselines"
        else:
            store.silent = ("/baselines",)
        return rounds(store, 2)
    page, frame, inner = await pages(fill, "tests")
    warn = frame.get_by_text("Couldn't read the test rounds from Innoslate")
    if way == "silent":
        assert await warn.count() == 0   # the page is there while the question is still open
    await warn.wait_for(timeout=25000)
    assert "3 not run in the live plan" in await frame.locator("[data-page=tests]").text_content()
    page.store.refuse, page.store.silent = "", None
    await frame.get_by_role("button", name="Try again").click()
    assert (await shown(frame))[1] == "Round 2 | 3 passed" and await warn.count() == 0


@pytest.mark.parametrize("n", [0, 2])
async def test_home_claims_nothing_while_the_rounds_are_read(pages, n):  # noqa: F811
    def fill(store):
        store.silent = ("/baselines", "held")
        i = rounds(store, n)
        for t in ("t1", "t2", "t3"):
            ran(store, i[t], "Not Run")
        return i
    page, frame, inner = await pages(fill, "overview")
    await frame.locator("#so-far-4").click()   # the tests are in the last stage
    tests = frame.locator("[data-stage=tests]")
    assert "Reading results" in await tests.inner_text() and "not run" not in await frame.locator("#view").inner_text()
    assert "Record the result" not in await frame.locator("#view").inner_text()   # it would say that the test was never run
    high = await frame.locator("#stages").bounding_box()
    await go(frame, "story")
    assert "Reading the result of TC." in await frame.locator("#view").inner_text() and "not run" not in await frame.locator("#view").inner_text()
    await go(frame, "tests")
    await expect(frame.locator("#next-here")).to_have_text("Reading results")
    await go(frame, "overview")
    page.store.silent = None
    await expect(tests).to_contain_text("Complete in Round 2" if n else "not run yet")
    assert (await frame.locator("#stages").bounding_box())["y"] == high["y"]   # nothing moved


async def test_one_round_that_cannot_be_read_leaves_the_others(pages):  # noqa: F811
    def fill(store):
        store.refuse = "/540/"
        return rounds(store, 2)
    page, frame, _ = await pages(fill, "tests")
    assert await shown(frame) == ["Round 1 | Couldn't read its results from Innoslate.", "Round 2 | 3 passed", "Now | No test run since the last round"]


async def test_a_round_is_read_once(pages):  # noqa: F811
    page, frame, _ = await pages(lambda s: rounds(s, 2), "tests")
    await shown(frame)

    def asked():
        return [g for g in page.store.gets if g.endswith("/snapshot")]
    assert len(asked()) == 2
    ran(page.store, page.ids["t1"], "Passed", "3 seconds.")
    page.store.cycle("Round 3", page.ids["suite"], AT + 40 * DAY)
    await page.reload()   # back from Innoslate, where the next round was made
    page, frame, _ = await pages.again("tests")
    await frame.get_by_role("heading", name="Round 3").wait_for()
    assert (await shown(frame))[2] == "Round 3 | 1 passed, 2 not run" and len(asked()) == 3


async def test_a_late_answer_does_not_take_the_words_from_under_your_hands(pages):  # noqa: F811
    def fill(store):
        store.silent = ("/baselines", "once")
        return rounds(store, 1)
    page, frame, inner = await pages(fill, "tests")
    await frame.locator("#add").click()
    box = frame.locator("#cp-text")
    await box.fill("Half a sentence")
    await inner.evaluate("() => new Promise(r => { const t = setInterval(() => { if (Object.keys(sessionStorage).some(k => k.startsWith('project-rounds:'))) { clearInterval(t); setTimeout(r, 1500); } }, 100); })")
    assert await frame.locator(".rd").count() == 0 and await box.input_value() == "Half a sentence" and await inner.evaluate("() => document.activeElement.id") == "cp-text"
    await box.evaluate("e => e.blur()")
    await shown(frame)
    assert await frame.locator("#cp-text").input_value() == "Half a sentence"


# ---------------------------------------------------------------- making one
async def test_making_a_round_warns_first_and_then_goes_to_innoslate(pages):  # noqa: F811
    page, frame, _ = await pages(chain, "tests")
    await frame.get_by_role("button", name="Make a round").click()
    d = frame.locator("dialog[open]")
    said = await d.inner_text()
    assert "Every status goes back to Not Run" in said and '"New Test Cycle"' in said and 'for example "Round 1"' in said and "in draft" not in said
    await d.get_by_role("button", name="Open in Innoslate").click()
    await page.wait_for_url(f"**/test-center/{page.ids['suite']}")
    assert not page.store.baselines and not page.store.posts   # the dashboard makes none itself


async def test_a_draft_is_saved_before_a_round(pages):  # noqa: F811
    page, frame, _ = await pages(chain, "tests")
    await frame.get_by_role("button", name="Record result for TC.2 Summary against the log").click()
    await frame.locator("dialog[open] input[value='Passed']").check()
    await frame.locator("dialog[open]").get_by_role("button", name="Save to draft").click()
    await frame.get_by_role("button", name="Make a round").click()
    d = frame.locator("dialog[open]")
    assert "You have 1 change in draft. Save first" in await d.inner_text()
    assert await d.locator("button.main").all_inner_texts() == ["Preview and save"]
    await d.locator("button.main").click()
    await frame.get_by_role("button", name="Save to Innoslate").wait_for()


async def test_with_two_suites_the_right_one_is_opened(pages):  # noqa: F811
    def fill(store):
        i = rounds(store, 1)
        ran(store, i["t1"], "Passed", "4 seconds.")
        i["other"] = store.add("Artifact", "TS.3", "Battery Tests", labels=["Test Suite"])
        ran(store, store.add("Test Case", "TC.8", "One week on a charge", links=[("references", i["other"])]), "Passed", "Eight days.")
        return i
    page, frame, _ = await pages(fill, "tests")
    await shown(frame)
    await frame.get_by_role("button", name="Make a round").click()
    d = frame.locator("dialog[open]")
    assert 'for example "Round 2"' in await d.inner_text()
    await d.get_by_label("Test plan or suite").select_option(label="TS.3 Battery Tests")
    assert 'for example "Round 1"' in await d.inner_text() and "every test in TS.3 Battery Tests" in await d.inner_text()
    await d.get_by_role("button", name="Open in Innoslate").click()
    await page.wait_for_url(f"**/test-center/{page.ids['other']}")


# ---------------------------------------------------------------- what changed, and files
async def test_a_round_is_no_milestone_and_emptying_the_plan_is_no_change(pages):  # noqa: F811
    def fill(store):
        i = chain(store)
        store.baseline("Gate 2", i["sr"], AT)
        store.cycle("Gate 3 test round", i["suite"], AT + DAY)
        ran(store, i["t1"], "Passed", "Longest time was 4.1 seconds.")
        ran(store, i["t2"], "Passed", "Differs by 20 seconds.")
        store.cycle("Round 2", i["suite"], AT + 3 * DAY)
        return i
    page, frame, _ = await pages(fill, "handin")
    await frame.locator("[data-tab=changes]").click()
    await frame.locator(".ch-say h2").wait_for()
    assert (await words(frame.locator(".ch-say h2"))).startswith("1 changed since Gate 2, ")
    choices = await frame.locator("section[aria-label='Compare with'] option").all_text_contents()
    assert any("Gate 2" in c for c in choices) and not any("ound" in c for c in choices)
    lists = await words(frame.locator(".ch-lists"))
    assert "TC.2" in lists and "in Round 2" in lists and "Differs by 20 seconds" in lists and "Not Run" not in lists and "TC.1" not in lists


async def test_the_rounds_are_in_the_downloads_and_an_upload_skips_them(pages):  # noqa: F811
    page, frame, _ = await pages(lambda s: rounds(s, 2), "tests")
    await shown(frame)
    _, data = await download(page, pick(frame, "Download", "Word"))
    found = {t[0][0]: t for t in tables(data)}
    counts = found["Test round"]
    assert counts[0] == ["Test round", "Date", "Made by", "Passed", "Failed", "Not run"] and [[r[0], *r[3:]] for r in counts[1:]] == [["Round 1", "1", "1", "1"], ["Round 2", "3", "0", "0"]]
    assert ["TC.2 Summary against the log", "Round 1: Failed. The summary was 14 minutes short.\nRound 2: Passed. Differs by 20 seconds."] in found["Test in these rounds"]
    assert any("Passed in Round 2" in r for r in found["Number"])
    assert any("TC.2 went from failed to passed." in p.text for p in docx.Document(io.BytesIO(data)).paragraphs)
    _, sheet = await download(page, pick(frame, "Download", "Excel"))
    book = openpyxl.load_workbook(io.BytesIO(sheet))
    assert "Test rounds" in book.sheetnames and not any("Round" in str(c.value) for r in book.worksheets[0].iter_rows() for c in r)   # the list to work with keeps the live plan
    _, text = await download(page, pick(frame, "Download", "CSV"))
    assert "Test rounds" in [r[0] for r in csv.reader(io.StringIO(text.decode("utf-8-sig"))) if r]
    rows = list(csv.reader(io.StringIO(text.decode("utf-8-sig"))))
    semicolons = "Our project, tests of July\n" + "".join(";".join(f'"{c}"' if ";" in c or "\n" in c else c for c in r) + "\n" for r in rows)   # Excel with European settings leaves the comma in the title bare
    for name, raw in (("tests.docx", data), ("tests.xlsx", sheet), ("tests.csv", text), ("semicolons.csv", semicolons.encode()), ("title.csv", b'"Our project, tests; July"\n' + text.removeprefix(b"\xef\xbb\xbf"))):
        said = await offered(frame, name, raw)
        assert "All 3 rows are already in the project, word for word." in said and "could not be read" not in said, (name, said)


async def offered(frame, name: str, raw: bytes) -> str:
    """What the upload window says about a file."""
    await upload(frame, name, raw)
    d = frame.locator("dialog[open]")
    await d.locator("h2", has_text=name).wait_for()
    said = await words(d)
    await d.evaluate("d => d.close()")
    return said


def edited(data: bytes, test: str, cells: dict[str, str]) -> bytes:
    """A Word copy in which somebody typed over cells of one test."""
    d = docx.Document(io.BytesIO(data))
    t = next(t for t in d.tables if t.cell(0, 0).text == "Number")
    heads, row = [c.text for c in t.rows[0].cells], next(r for r in t.rows if r.cells[0].text == test)
    for head, words_ in cells.items():
        row.cells[heads.index(head)].text = words_
    out = io.BytesIO()
    d.save(out)
    return out.getvalue()


async def test_an_upload_takes_edits_and_never_the_result_of_a_round(pages):  # noqa: F811
    page, frame, _ = await pages(lambda s: rounds(s, 2), "tests")
    await shown(frame)
    _, data = await download(page, pick(frame, "Download", "Word"))
    said = await offered(frame, "status.docx", edited(data, "TC.2", {"Status": "Failed"}))   # a new status in plain words, with the text of the round still beside it
    assert "1 row is different" in said and "Status: Passed in Round 2 to Failed" in said and "still the one from Round 2" in said and "Actual result: empty to" not in said
    said = await offered(frame, "renamed.docx", edited(data, "TC.2", {"Status": "Passed in Round two"}))
    assert 'Status is "Passed in Round two". The results of a test round can\'t be changed' in said and "All 3 rows are already in the project." in said and "different" not in said
    said = await offered(frame, "actual.docx", edited(data, "TC.2", {"Actual result": "Differs by 2 seconds."}))
    assert "The results of a test round can't be changed" in said and "word for word" not in said and "Actual result: empty to" not in said
    said = await offered(frame, "new.docx", edited(data, "TC.2", {"Number": "TC.9", "Name": "Another one", "Description": "Another one"}))
    assert "can't be changed" in said and "Differs by" not in said   # also not with a new item
    await upload(frame, "both.docx", edited(data, "TC.2", {"Status": "Failed", "Actual result": "Differs by 9 minutes."}))
    d = frame.locator("dialog[open]")
    await d.get_by_role("button", name="Change it").click()
    await d.get_by_role("button", name="Change 1 in draft").click()
    await save(frame)
    assert {"Failed", "Differs by 9 minutes."} <= set(page.store.E[page.ids["t2"]]["attrs"].values())
    assert not {"Passed", "Both rang."} & set(page.store.E[page.ids["t3"]]["attrs"].values())


async def test_the_gate_file_and_the_project_report_hold_the_rounds(pages):  # noqa: F811
    page, frame, inner = await pages(lambda s: rounds(s, 2), "handin")
    await ready(inner)
    await frame.locator("#gate-3").click()
    await frame.locator("#gate-file").click()
    _, data = await download(page, lambda: frame.get_by_role("button", name="Download Word").click())
    rows = [r for t in tables(data) for r in t]
    assert any(r[0] == "Round 1" for r in rows) and any(r[-1].startswith("Round 1: Failed.") for r in rows)
    assert any("TC.2 went from failed to passed." in p.text for p in docx.Document(io.BytesIO(data)).paragraphs)
    await frame.locator("dialog[open]").evaluate("d => d.close()")
    await go(frame, "documents")
    rows = [r for t in tables(await as_word(page, frame, "project report")) for r in t]
    assert any(r[0] == "Round 2" for r in rows) and any(r[-2:] == ["Passed in Round 2", "Differs by 20 seconds."] for r in rows)
