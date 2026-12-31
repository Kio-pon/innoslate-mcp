"""The stage report: writing it, two people at once, a frozen stage, and its place in the file for a gate."""
from __future__ import annotations

import io

import docx
import samples
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_project_files import download

LATER = 1893456000000


def box(frame, number: str):
    return frame.locator(f"[id='rp-t-REP.{number}']")


def part(frame, number: str):
    return frame.locator(f"[id='rp-REP.{number}']")


def items(store, number: str) -> list[dict]:
    return [e for e in store.E.values() if e["number"] == number]


def text(store, number: str) -> str:
    [e] = items(store, number)
    return e["description"]


def put(store, number: str, words: str, doc: int, by: str = "student") -> int:
    """A saved section, with a paragraph for each line."""
    eid = store.add("Statement", number, "Section", "x", links=[("sourced by", doc)], by=by)
    store.E[eid]["description"] = "".join(f"<p>{p}</p>" for p in words.split("\n"))
    return eid


def written(store) -> dict:
    """A project where the team wrote two sections of stage 1 and one of stage 2."""
    ids = samples.chain(store) or {}
    for stage, sections in {1: {1: "Fires start at night.\nNobody hears the alarm.\nPeople lose their homes.", 4: "SR.1.1 shapes the design most."}, 2: {1: "We compared three designs."}}.items():
        doc = store.add("Artifact", f"REP.{stage}", f"Stage {stage} report", labels=["Project Management Plan Document"])
        for n, words in sections.items():
            ids[f"REP.{stage}.{n}"] = put(store, f"REP.{stage}.{n}", words, doc)
    return ids


async def report(frame) -> None:
    await go(frame, "handin")
    await frame.locator("[data-tab=report]").click()
    await frame.get_by_role("heading", name="Stage report", exact=True).wait_for()


async def test_write_save_reload_and_continue(pages):  # noqa: F811
    page, frame, _ = await pages(samples.chain, "handin")
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await expect(part(frame, "1.1")).to_contain_text("Not written yet")
    await box(frame, "1.1").click()
    await page.keyboard.type("Fires start at night.")
    await page.keyboard.press("Enter")
    await page.keyboard.type("Nobody hears them.")
    await expect(box(frame, "1.1")).to_be_focused()   # typing never draws the page again
    await expect(part(frame, "1.1").locator(".status")).to_have_text("Written")
    await expect(frame.locator("#bar")).to_contain_text("1 report section in draft")
    await save(frame)
    assert text(page.store, "REP.1.1") == "<p>Fires start at night.</p><p>Nobody hears them.</p>"
    [doc], [e] = items(page.store, "REP.1"), items(page.store, "REP.1.1")
    assert any(r["targetId"] == doc["id"] and r["relationId"] == page.store.rel["sourced by"] for r in e["rels"])
    await page.reload()
    page, frame, _ = await pages.again("handin")
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await expect(box(frame, "1.1")).to_have_value("Fires start at night.\nNobody hears them.")
    await box(frame, "1.1").press("Control+End")
    await page.keyboard.type(" We asked them.")
    await box(frame, "1.2").fill("Families.")
    await save(frame)
    assert text(page.store, "REP.1.1").endswith("<p>Nobody hears them. We asked them.</p>") and text(page.store, "REP.1.2") == "<p>Families.</p>"
    assert len(items(page.store, "REP.1")) == 1


async def test_one_visit_is_one_undo_and_an_emptied_section_is_no_change(pages):  # noqa: F811
    page, frame, _ = await pages(samples.chain, "handin")
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await box(frame, "1.1").press_sequentially("Fire")
    await frame.get_by_role("button", name="Undo", exact=True).click()
    await expect(box(frame, "1.1")).to_have_value("")
    await expect(frame.locator("#bar")).to_be_hidden()
    await box(frame, "1.1").press_sequentially("Fire")
    await box(frame, "1.1").fill("")
    await expect(frame.locator("#bar")).to_be_hidden()


async def test_two_people_in_different_paragraphs(pages):  # noqa: F811
    page, frame, _ = await pages(written, "handin")
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await box(frame, "1.1").fill("Fires start at night.\nNobody hears the alarm.\nPeople lose everything.")
    page.store.rewrite(page.ids["REP.1.1"], LATER, description="<p>Most fires start at night.</p><p>Nobody hears the alarm.</p><p>People lose their homes.</p>")
    await frame.locator("#save").click()
    await frame.get_by_text("Somebody edited this project").wait_for()
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await frame.get_by_role("heading", name="Saved", exact=True).wait_for()
    assert text(page.store, "REP.1.1") == "<p>Most fires start at night.</p><p>Nobody hears the alarm.</p><p>People lose everything.</p>"


async def clash(page, frame) -> None:
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await box(frame, "1.1").fill("My own words.")
    page.store.rewrite(page.ids["REP.1.1"], LATER, description="<p>Words of a teammate.</p>")
    await frame.locator("#save").click()
    await frame.get_by_text("Both texts are kept", exact=False).or_(frame.get_by_text("both texts are kept", exact=False)).first.wait_for()
    assert await frame.get_by_role("button", name="Save to Innoslate").is_hidden()
    assert text(page.store, "REP.1.1") == "<p>Words of a teammate.</p>"
    await frame.get_by_role("button", name="Compare the two texts").click()
    await expect(part(frame, "1.1")).to_contain_text("Words of a teammate.")
    await expect(box(frame, "1.1")).to_have_value("My own words.")


async def test_two_people_in_the_same_words_choose(pages):  # noqa: F811
    page, frame, _ = await pages(written, "handin")
    await clash(page, frame)
    await frame.get_by_role("button", name="Keep both texts").click()
    await save(frame)
    assert text(page.store, "REP.1.1") == "<p>Words of a teammate.</p><p>My own words.</p>"


async def test_the_choice_waits_when_the_page_is_opened_again(pages):  # noqa: F811
    page, frame, _ = await pages(written, "handin")
    await clash(page, frame)
    await page.reload()
    page, frame, _ = await pages.again("handin")
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await expect(box(frame, "1.1")).to_have_value("My own words.")
    await frame.get_by_role("button", name="Use only theirs").click()
    await expect(box(frame, "1.1")).to_have_value("Words of a teammate.")
    await expect(frame.locator("#bar")).to_be_hidden()


async def test_two_people_start_the_same_section(pages):  # noqa: F811
    page, frame, _ = await pages(samples.chain, "handin")
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await box(frame, "1.1").fill("Mine.")
    await box(frame, "1.2").fill("Families.")
    doc = page.store.add("Artifact", "REP.1", "Stage 1 report", labels=["Project Management Plan Document"], by="teammate")
    page.store.rewrite(put(page.store, "REP.1.1", "Theirs.", doc, by="teammate"), LATER)
    await frame.locator("#save").click()
    await frame.get_by_role("button", name="Compare the two texts").click()
    await frame.get_by_role("button", name="Keep both texts").click()
    await save(frame)
    assert text(page.store, "REP.1.1") == "<p>Theirs.</p><p>Mine.</p>" and text(page.store, "REP.1.2") == "<p>Families.</p>"
    assert len(items(page.store, "REP.1")) == 1 and not items(page.store, "REP.1.3")


async def test_a_section_a_teammate_deleted_keeps_my_text(pages):  # noqa: F811
    page, frame, _ = await pages(written, "handin")
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await box(frame, "1.4").fill("My new words.")
    page.store.delete(page.ids["REP.1.4"], LATER)
    await frame.locator("#save").click()
    await frame.get_by_text("Somebody edited this project").wait_for()
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await frame.get_by_role("heading", name="Saved", exact=True).wait_for()
    assert text(page.store, "REP.1.4") == "<p>My new words.</p>"


async def test_two_texts_for_one_section_both_show(pages):  # noqa: F811
    def twice(store):
        ids = written(store)
        put(store, "REP.1.1", "Saved in the same second.", items(store, "REP.1")[0]["id"])
        return ids
    page, frame, _ = await pages(twice, "handin")
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await expect(part(frame, "1.1")).to_contain_text("Two people saved this section")
    await expect(box(frame, "1.1")).to_have_value("Fires start at night.\nNobody hears the alarm.\nPeople lose their homes.")
    await expect(frame.locator("[id='rp-t-REP.1.1-1']")).to_have_value("Saved in the same second.")


async def test_formatted_text_is_left_alone(pages):  # noqa: F811
    def formatted(store):
        ids = written(store)
        store.E[ids["REP.1.1"]]["description"] = "<p>Fires <b>kill</b>.</p>"
        return ids
    page, frame, _ = await pages(formatted, "handin")
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await expect(part(frame, "1.1")).to_contain_text("This text uses Innoslate formatting")
    assert not await box(frame, "1.1").count()


async def test_nobody_approves_yet_and_an_approved_stage_is_read_only(pages):  # noqa: F811
    page, frame, inner = await pages(written, "handin")
    await report(frame)
    await frame.locator("#rp-s-1").click()
    await frame.get_by_text("The course hasn't decided yet who approves a stage").wait_for()
    await inner.evaluate("window.Report.approved = (app, stage) => stage === 1 ? { by: 'Dr. Coach', date: 1893456000000 } : null")
    await frame.locator("#rp-s-2").click()
    await expect(box(frame, "2.1")).to_be_editable()
    await frame.locator("#rp-s-1").click()
    await frame.get_by_text("Approved by Dr. Coach").wait_for()
    assert not await frame.locator("#view textarea").count()
    await expect(part(frame, "1.1")).to_contain_text("Nobody hears the alarm.")


async def gate(page, frame, number: int, want: str = "Download Word") -> tuple:
    await go(frame, "handin")
    await frame.locator(f"#gate-{number}").click()
    await frame.locator("#gate-file").click()
    dialog = frame.locator("dialog.hi-file")
    _, data = await download(page, lambda: dialog.get_by_role("button", name=want).click())
    return dialog, data


async def test_the_gate_file_grows_and_its_lists_are_appendices(pages):  # noqa: F811
    page, frame, _ = await pages(written, "handin")
    dialog, data = await gate(page, frame, 3)
    d = docx.Document(io.BytesIO(data))
    parts = [p.text for p in d.paragraphs if p.style.name == "Heading 1"]
    assert parts[:2] == ["Stage 1: requirements and functions", "Stage 2: system concept"] and parts[2].startswith("Appendix A: 2.")
    words = [p.text for p in d.paragraphs]
    assert words.index("Fires start at night.") < words.index("We compared three designs.")
    assert [p.text for p in d.paragraphs if p.style.name == "Heading 2"][:2] == ["Contents", "The problem"]
    early = dialog.locator("details", has_text="Add lists from earlier gates")
    assert await early.locator("input").count() == 5 and not await early.locator("input:checked").count()


async def test_an_item_named_in_the_text_is_explained(pages):  # noqa: F811
    page, frame, _ = await pages(written, "handin")
    _, data = await gate(page, frame, 2)
    d = docx.Document(io.BytesIO(data))
    assert "SR.1.1 shapes the design most." in [p.text for p in d.paragraphs]


async def test_without_a_text_the_file_has_no_report(pages):  # noqa: F811
    page, frame, _ = await pages(samples.chain, "handin")
    dialog, data = await gate(page, frame, 2)
    assert await dialog.locator("[data-line=report] input").is_disabled()
    parts = [p.text for p in docx.Document(io.BytesIO(data)).paragraphs if p.style.name == "Heading 1"]
    assert not any(p.startswith(("Stage", "Appendix")) for p in parts)


async def test_the_text_in_word_stands_upright_beside_a_wide_table(pages):  # noqa: F811
    page, frame, _ = await pages(written, "handin")
    _, data = await gate(page, frame, 3)
    d = docx.Document(io.BytesIO(data))
    wide = [s.page_width > s.page_height for s in d.sections]
    assert not wide[0] and any(wide)


async def test_a_long_list_is_counted_and_points_to_its_appendix(pages):  # noqa: F811
    def many(store):
        ids = written(store)
        for n in range(2, 14):
            store.add("Statement", f"UN.1.{n + 10}", "", f"People need thing number {n}.")
        return ids
    page, frame, _ = await pages(many, "handin")
    _, data = await gate(page, frame, 2)
    words = [p.text for p in docx.Document(io.BytesIO(data)).paragraphs]
    assert "The project has 16 user needs. The full list is in Appendix A." in words
    assert "Appendix A: 1.1 Stakeholders and user needs" in words
