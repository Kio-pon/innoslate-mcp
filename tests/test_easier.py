"""Small things that stopped or confused somebody who used the dashboard for the first time."""
from __future__ import annotations

import samples
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401  the fixture


async def test_a_source_says_which_need_it_is_for(pages):  # noqa: F811
    page, f, js = await pages(samples.empty, "overview")
    await f.get_by_role("button", name="Add first user need").click()
    await f.locator("dialog.sheet[open] textarea").first.fill("Nurses need to see which bed is free.")
    await f.locator("dialog.sheet[open] .main").click()
    await f.get_by_role("button", name="Link a source").click()
    d = f.locator("dialog.sheet[open]")
    await expect(d).to_contain_text("Where UN.1.1 Nurses need to see which bed is free comes from")
    await expect(d.get_by_label("Document", exact=True)).to_be_hidden()   # still under More, for who wants another one
    await d.locator("textarea").first.fill("I walk round twice to find a free bed.")
    await d.locator(".main").click()
    await save(f)
    e = {x["number"]: x for x in page.store.E.values()}   # what is written is the same as before
    assert e["EX.1"]["name"] == "Interview and Source Notes" and e["EX.1.1"]["id"] in {r["targetId"] for r in e["UN.1.1"]["rels"]}


async def test_upload_an_interview_asks_for_the_file(pages):  # noqa: F811
    page, f, _ = await pages(samples.empty, "overview")
    async with page.expect_file_chooser() as c:
        await f.get_by_role("button", name="Upload an interview").click()
    await (await c.value).set_files({"name": "Interview nurse.txt", "mimeType": "text/plain", "buffer": b"We never know."})
    box = f.locator("dialog.fl[open]")
    await expect(box.get_by_label("What kind of file is it?")).to_have_value("INT")
    await box.get_by_label("Who was interviewed?").fill("Night nurse")
    await box.get_by_role("button", name="Upload file").click()
    await expect(f.locator("#view")).to_contain_text("1 file uploaded")
    await expect(f.locator("#view")).to_contain_text("INT_Night_nurse_")


async def test_the_keyboard_goes_on_from_the_page_after_a_window(pages):  # noqa: F811
    page, f, js = await pages(samples.empty, "overview")
    await f.get_by_role("button", name="Add first user need").focus()
    await page.keyboard.press("Enter")
    await f.locator("dialog.sheet[open] textarea").first.fill("Nurses need to see which bed is free.")
    await f.locator("dialog.sheet[open] .main").press("Enter")
    await expect(f.locator("#view h1")).to_be_focused()   # the button is gone, the project is no longer empty
    await page.keyboard.press("Tab")
    assert await js.evaluate("!!document.activeElement.closest('#view')")
    await f.locator("#save").press("Enter")
    await f.get_by_role("button", name="Save to Innoslate").press("Enter")
    await f.get_by_role("button", name="Done", exact=True).press("Enter")
    await expect(f.locator("#view h1")).to_be_focused()   # the bar with the save button is gone as well


async def test_a_saved_answer_says_that_the_comment_is_still_open(pages):  # noqa: F811
    def fill(store):
        i = samples.chain(store)
        store.comment([{"entityId": i["r1"], "description": "How do you measure this?"}], "instructor")
        return i
    page, f, _ = await pages(fill, "overview")
    for item, words in (("SR.1.1", "The comment on SR.1.1 is still open."), ("SR.1.2", "Every change is in Innoslate.")):
        await f.locator("[data-page=requirements]").click()
        await f.locator(f"[data-id='{page.ids['r1' if item == 'SR.1.1' else 'r2']}']").get_by_role("button", name="Edit").first.click()
        await f.locator("dialog.sheet[open] textarea").first.fill(f"The system shall answer {item} within 5 seconds.")
        await f.locator("dialog.sheet[open] .main").click()
        await f.locator("#save").click()
        await f.get_by_role("button", name="Save to Innoslate").click()
        await expect(f.locator("dialog[open]")).to_contain_text(words)
        await f.get_by_role("button", name="Done", exact=True).click()
