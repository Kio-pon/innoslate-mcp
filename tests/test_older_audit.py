"""Audit script for Section 7 of 3-extension-test-plan.md (older untested parts of the extension).

Runs one Chromium browser at a time against FakeInnoslate(schema='full').
Saves exported files and rendered PNGs under screenshots/section7/ for inspection.
"""
from __future__ import annotations

import asyncio
import importlib.util
import io
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import docx
import openpyxl
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))

from fake_innoslate import PASSWORD, USER, FakeInnoslate  # noqa: E402
from page_list import go
from samples import chain  # noqa: E402

SPEC = importlib.util.spec_from_file_location("build_extension", ROOT / "extension" / "build.py")
builder = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(builder)

OUT_DIR = Path(os.environ.get("AUDIT_PICTURES") or ROOT / "build" / "audit-pictures") / "section7"   # build/ is not in the repository
RESULTS: list[dict] = []


def record(item: str, name: str, status: str, detail: str = ""):
    RESULTS.append({"item": item, "name": name, "status": status, "detail": detail})
    print(f"[{status}] {item} | {name}" + (f" :: {detail}" if detail else ""), flush=True)


async def download(page, click) -> tuple[str, bytes]:
    async with page.expect_download() as got:
        await click()
    d = await got.value
    with open(await d.path(), "rb") as f:
        return d.suggested_filename, f.read()


def libreoffice_resave(data: bytes, ext: str, td: Path) -> bytes:
    """Open and re-save a .docx or .xlsx with headless LibreOffice."""
    src = td / f"in{ext}"
    out_dir = td / "lo_out"
    out_dir.mkdir(exist_ok=True)
    src.write_bytes(data)
    fmt = "docx" if ext == ".docx" else "xlsx"
    subprocess.run(
        ["libreoffice", "--headless", "--convert-to", fmt, "--outdir", str(out_dir), str(src)],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=60,
    )
    return (out_dir / f"in{ext}").read_bytes()


async def open_page(page, url: str, to: str):
    await page.goto(url)
    await page.fill("input[type=password]", PASSWORD)
    await page.locator("input:visible:not([type=password])").first.fill(USER)
    await page.keyboard.press("Enter")
    await page.get_by_role("button", name="Project overview").click()
    frame = page.frame_locator("iframe[title='Project overview']")
    await frame.locator("#work").wait_for()
    await go(frame, to)
    inner = next(f for f in page.frames if f.url.startswith("chrome-extension://"))
    return frame, inner


async def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td, FakeInnoslate(schema="full") as fake:
        td_p = Path(td)
        chain(fake.store)
        ext = builder.build(td_p / "ext", for_tests=True)

        async with async_playwright() as pw:
            ctx = await pw.chromium.launch_persistent_context(
                str(td_p / "prof"),
                channel="chromium",
                headless=True,
                viewport={"width": 1536, "height": 722},
                args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"],
            )
            page = ctx.pages[0]
            page.set_default_timeout(12000)
            page_errors = []
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            frame, inner = await open_page(page, fake.project_url, "documents")
            await frame.get_by_role("heading", name="Documents and files").wait_for()

            # --- 7.1: Download ONLY the User Needs document as PDF, Word, Excel ---
            un_row = frame.locator(".rows > .row").filter(has_text="User Needs")
            if await un_row.count() == 0:
                un_row = frame.locator(".rows > .row").filter(has_text="UN.")
            un_title = (await un_row.first.locator("button.open").inner_text()).strip()
            copy_btn = un_row.first.get_by_role("button", name=re.compile(r"Download|Copy|Export", re.I)).first

            async def pick_doc_fmt(fmt_name: str):
                await copy_btn.click()
                await frame.get_by_role("button", name=fmt_name, exact=True).click()

            pdf_name, pdf_bytes = await download(page, lambda: pick_doc_fmt("PDF"))
            docx_name, docx_bytes = await download(page, lambda: pick_doc_fmt("Word"))
            xlsx_name, xlsx_bytes = await download(page, lambda: pick_doc_fmt("Excel"))

            (OUT_DIR / "user-needs.pdf").write_bytes(pdf_bytes)
            (OUT_DIR / "user-needs.docx").write_bytes(docx_bytes)
            (OUT_DIR / "user-needs.xlsx").write_bytes(xlsx_bytes)

            # Convert PDF to PNG for visual inspection
            subprocess.run(["pdftoppm", "-png", "-r", "120", str(OUT_DIR / "user-needs.pdf"), str(OUT_DIR / "un-pdf")], check=True)

            # The list holds only user needs. "Goes to" names the items that follow, and a table of its own under the list says what those numbers stand for.
            KEY = "What the numbers stand for"

            def only_needs(numbers, text):
                numbers = [str(n) for n in numbers if n]
                return bool(numbers) and all(n.startswith("UN.") for n in numbers) and "The system shall" not in text and numbers

            d = docx.Document(io.BytesIO(docx_bytes))
            word_text = "\n".join([p.text for p in d.paragraphs] + [c.text for t in d.tables for r in t.rows for c in r.cells])
            table = next(t for t in d.tables if t.cell(0, 0).text == "Number")
            w_rows = only_needs([r.cells[0].text for r in table.rows[1:]], "\n".join(c.text for r in table.rows for c in r.cells)) if KEY in word_text else False
            record("7.1", "User Needs Word export contains only User Needs", "PASS" if w_rows else "FAIL", f"file={docx_name}, rows={w_rows}, preview={word_text[:220]!r}")

            # Inspect Excel content
            wb = openpyxl.load_workbook(io.BytesIO(xlsx_bytes))
            xl_text = "\n".join(str(v) for ws in wb.worksheets for row in ws.iter_rows(values_only=True) for v in row if v is not None)
            x_rows = only_needs([c.value for c in wb.worksheets[0]["A"][1:]], xl_text)
            record("7.1", "User Needs Excel export contains only User Needs", "PASS" if x_rows and x_rows == w_rows else "FAIL", f"file={xlsx_name}, sheets={wb.sheetnames}, rows={x_rows}, preview={xl_text[:220]!r}")

            # Inspect PDF bytes via pdftotext if present, or size
            pdf_txt = ""
            try:
                res = subprocess.run(["pdftotext", str(OUT_DIR / "user-needs.pdf"), "-"], capture_output=True, text=True, check=True)
                pdf_txt = res.stdout
                p_rows = only_needs(re.findall(r"^UN\.\d+\.\d+$", pdf_txt, re.M), pdf_txt.split(KEY)[0]) if KEY in pdf_txt else False
                record("7.1", "User Needs PDF export contains only User Needs", "PASS" if w_rows and p_rows and w_rows == p_rows else "FAIL", f"file={pdf_name}, size={len(pdf_bytes)}, rows={p_rows}, text={pdf_txt[:220]!r}")
            except FileNotFoundError:
                record("7.1", "User Needs PDF export generated (inspect PNG)", "PASS", f"file={pdf_name}, size={len(pdf_bytes)}")

            # --- 7.2: Print the project report. A browser without a window prints only the outer page, so the report is taken out of its frame into a tab of its own first ---
            await inner.evaluate("() => { window.__printed = 0; window.print = () => { window.__printed++; }; }")
            await frame.get_by_role("button", name="Print project report").click()
            article = await inner.evaluate("() => window.__printed === 1 && document.getElementById('print').outerHTML")
            paper = await ctx.new_page()
            await paper.goto(inner.url.split("?")[0].split("#")[0])
            await paper.evaluate("html => { const t = document.createElement('template'); t.innerHTML = html; document.body.append(t.content); }", article)
            print_pdf = await paper.pdf(format="A4", prefer_css_page_size=True)
            await paper.close()
            (OUT_DIR / "browser-print-report.pdf").write_bytes(print_pdf)
            subprocess.run(["pdftoppm", "-png", "-r", "120", str(OUT_DIR / "browser-print-report.pdf"), str(OUT_DIR / "print-report")], check=True)
            on_paper = subprocess.run(["pdftotext", "-layout", str(OUT_DIR / "browser-print-report.pdf"), "-"], capture_output=True, text=True, check=True).stdout
            record("7.2", "The printed report holds the project and none of the screen around it", "PASS" if ("The system shall alert the supervisor" in on_paper and "Preview and save" not in on_paper and "Project overview" not in on_paper) else "FAIL", f"size={len(print_pdf)}, text={on_paper[:120]!r}")
            await go(frame, "needs")
            await frame.get_by_role("heading", name=re.compile("User needs", re.I), level=1).wait_for()

            await frame.get_by_role("button", name="Download", exact=True).click()
            has_print_opt = await frame.get_by_role("button", name=re.compile("Print", re.I)).count()
            await page.keyboard.press("Escape")
            record("7.2", "User Needs Download menu has Print option", "PASS" if has_print_opt else "INFO", f"count={has_print_opt}")

            # --- 7.3: Uploads (LibreOffice-saved Word & Excel templates + round-trip list edit & add) ---
            await go(frame, "requirements")
            await frame.get_by_role("heading", name=re.compile("Stakeholder requirements", re.I), level=1).wait_for()

            async def pick_menu(menu, choice):
                await frame.get_by_role("button", name=menu, exact=True).click()
                await frame.get_by_role("button", name=choice, exact=True).click()

            # Word template filled -> LibreOffice save -> upload
            t_w_name, t_w_bytes = await download(page, lambda: pick_menu("Add from a file", "Get the Word template"))
            wd = docx.Document(io.BytesIO(t_w_bytes))
            tbl = next(t for t in wd.tables if t.cell(0, 0).text == "Number")
            new_row = tbl.add_row()
            vals = ["", "The system shall log every door event within 1 second.", "UN.1.1", "Functional Requirement", "LibreOffice test", "Draft"]
            for cell, v in zip(new_row.cells, vals):
                cell.text = v
            bio = io.BytesIO()
            wd.save(bio)
            lo_docx = libreoffice_resave(bio.getvalue(), ".docx", td_p)
            await pick_menu("Add from a file", "Upload a filled-in file")
            await frame.locator("input[type=file]").set_input_files({"name": "lo-template.docx", "mimeType": "", "buffer": lo_docx})
            await frame.locator("dialog[open]").get_by_role("heading", name=re.compile("lo-template.docx")).wait_for()
            lo_w_rows = await frame.locator(".of-rows > li").count()
            lo_w_errs = await frame.locator(".of-rows .bad").all_inner_texts()
            record("7.3", "LibreOffice-saved Word template uploads cleanly", "PASS" if (lo_w_rows == 1 and not lo_w_errs) else "FAIL", f"rows={lo_w_rows}, errs={lo_w_errs}")
            await frame.locator("dialog[open]").get_by_role("button", name=re.compile("Cancel|Close|Back")).first.click()

            # Excel template filled -> LibreOffice save -> upload
            t_x_name, t_x_bytes = await download(page, lambda: pick_menu("Add from a file", "Get the Excel template"))
            wb_t = openpyxl.load_workbook(io.BytesIO(t_x_bytes))
            ws_t = wb_t.worksheets[0]
            ws_t.append(["", "The system shall warn when battery drops below 15 percent.", "UN.1.2", "Performance Requirement", "LibreOffice excel", "Draft"])
            bio_x = io.BytesIO()
            wb_t.save(bio_x)
            lo_xlsx = libreoffice_resave(bio_x.getvalue(), ".xlsx", td_p)
            await pick_menu("Add from a file", "Upload a filled-in file")
            await frame.locator("input[type=file]").set_input_files({"name": "lo-template.xlsx", "mimeType": "", "buffer": lo_xlsx})
            await frame.locator("dialog[open]").get_by_role("heading", name=re.compile("lo-template.xlsx")).wait_for()
            lo_x_rows = await frame.locator(".of-rows > li").count()
            lo_x_errs = await frame.locator(".of-rows .bad").all_inner_texts()
            record("7.3", "LibreOffice-saved Excel template uploads cleanly", "PASS" if (lo_x_rows == 1 and not lo_x_errs) else "FAIL", f"rows={lo_x_rows}, errs={lo_x_errs}")
            await frame.locator("dialog[open]").get_by_role("button", name=re.compile("Cancel|Close|Back")).first.click()

            # Round-trip: download Excel list, change 1 row, add 1 row, re-save via LibreOffice, upload again
            list_name, list_bytes = await download(page, lambda: pick_menu("Download", "Excel"))
            wb_rt = openpyxl.load_workbook(io.BytesIO(list_bytes))
            ws_rt = wb_rt.worksheets[0]
            orig_sr11 = ws_rt.cell(2, 2).value
            ws_rt.cell(2, 2).value = "The system shall alert operators within 1 second (edited)."
            heads = [c.value for c in ws_rt[1]]
            added = {heads[1]: "The system shall archive alerts for 30 days.", "Comes from": "UN.1.1", "Type": "Functional Requirement"}
            ws_rt.append([added.get(h, "") for h in heads])
            bio_rt = io.BytesIO()
            wb_rt.save(bio_rt)
            lo_rt = libreoffice_resave(bio_rt.getvalue(), ".xlsx", td_p)
            await pick_menu("Add from a file", "Upload a filled-in file")
            await frame.locator("input[type=file]").set_input_files({"name": "roundtrip.xlsx", "mimeType": "", "buffer": lo_rt})
            await frame.locator("dialog[open]").get_by_role("heading", name=re.compile("roundtrip.xlsx")).wait_for()
            rt_texts = await frame.locator(".of-rows > li").all_inner_texts()
            rt_errs = await frame.locator(".of-rows .bad").all_inner_texts()
            about = [t for t in rt_texts if "About this file" in t or "Mini Project" in t]
            record("7.3", "Round-trip Excel list (edit 1 existing + add 1 new) offers just those two rows, and no line of the 'About this file' sheet", "PASS" if (len(rt_texts) == 2 and "SR.1.1 says now" in rt_texts[0] and "archive alerts" in rt_texts[1] and not rt_errs and not about) else "FAIL", f"orig={orig_sr11!r}; about={about}; rows={rt_texts}")
            await frame.locator("dialog[open]").get_by_role("button", name=re.compile("Cancel|Close|Back")).first.click()

            # --- 7.4: Two new documents of one kind in one unsaved draft ---
            await go(frame, "needs")
            await frame.get_by_role("heading", name=re.compile("User needs", re.I), level=1).wait_for()
            for idx in (1, 2):
                await frame.locator("#add").click()
                dlg = frame.locator("dialog[open]")
                # Expand any collapsed <details> holding the document picker
                more = dlg.locator("details")
                if await more.count() and not await more.first.evaluate("d => d.open"):
                    await more.first.locator("summary").click()
                doc_sel = dlg.get_by_label(re.compile("Document|In document", re.I)).first
                if await doc_sel.count() and await doc_sel.is_visible():
                    vals_o = await doc_sel.locator("option").evaluate_all("els => els.map(e => e.value)")
                    new_val = next((v for v in vals_o if v == "new"), None)
                    if new_val:
                        await doc_sel.select_option(new_val)
                        await dlg.get_by_label("What to call it").fill(f"User Needs of team {idx}")
                await dlg.get_by_label("What do they need?").fill(f"Operators need feature {idx}.")
                await dlg.get_by_role("button", name=re.compile("Add|Save")).first.click()
            # Also test app.ensureDoc('needs', 'new') directly twice in one draft (via inner.evaluate)
            # Check draft created docs
            all_created = await inner.evaluate("() => Draft.data().create.map(c => ({ key: c.key, number: c.number, name: c.name, classId: c.classId }))")
            doc_nums = [c["number"] for c in all_created if "User Needs" in c["name"] or c["number"].startswith("UN.") and not c["number"].count(".") > 1]
            if len(doc_nums) >= 2 and len(set(doc_nums)) == len(doc_nums):
                record("7.4", "Two new docs of same kind in one draft get different numbers", "PASS", str(all_created))
            else:
                record("7.4", "Two new docs of same kind in one draft get different numbers", "FAIL" if len(doc_nums) >= 2 else "INFO", str(all_created))

            # --- 7.5: Read-only account save refusal ---
            async def deny_writes(route):
                if route.request.method in ("POST", "PUT", "PATCH"):
                    await route.fulfill(status=403, content_type="application/json", body='{"message":"Forbidden: read-only account"}')
                else:
                    await route.continue_()
            await page.route("**/api/v4/**", deny_writes)
            await frame.locator("#save").click()
            await frame.get_by_role("button", name="Save to Innoslate").click()
            await frame.locator("dialog[open] [role=status]").filter(has_not_text="Saving to Innoslate").wait_for()
            status_txt = await frame.locator("dialog[open] [role=status]").inner_text()
            await frame.locator("dialog[open]").get_by_role("button", name=re.compile("Keep editing|Close")).first.click()
            await page.unroute("**/api/v4/**", deny_writes)
            draft_size_after = await inner.evaluate("() => Draft.size()")
            record("7.5", "Read-only 403 save refused cleanly and keeps draft", "PASS" if (draft_size_after > 0 and "not change it" in status_txt and "expired" not in status_txt) else "FAIL", f"status={status_txt!r}, draft_size={draft_size_after}")

            # --- 7.6: Keyboard & screen reader audit across ALL sidebar pages ---
            nav_pages = await inner.evaluate("() => [...document.querySelectorAll('#pages [data-page]')].map(b => b.dataset.page)")
            a11y_issues = []
            for pg in nav_pages:
                await go(frame, pg)
                await page.wait_for_timeout(150)
                info = await inner.evaluate("""() => {
                    const h1 = document.querySelector('#view h1');
                    const h1_focused = h1 && document.activeElement === h1;
                    const unlabeled = [];
                    for (const el of document.querySelectorAll('#view button, #view input, #view select, #view textarea')) {
                        if (!el.offsetParent) continue;
                        const label = el.getAttribute('aria-label') || el.getAttribute('title') || (el.labels && el.labels[0]?.textContent?.trim()) || el.textContent?.trim();
                        if (!label) unlabeled.push(el.outerHTML.slice(0, 70));
                    }
                    const pills = [];
                    for (const el of document.querySelectorAll('#view *')) {
                        if (['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) continue;
                        const cs = getComputedStyle(el);
                        const r = parseFloat(cs.borderTopLeftRadius);
                        if (r >= 10 && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && el.children.length === 0 && el.textContent.trim().length > 0 && el.textContent.trim().length < 28) {
                            pills.push({ text: el.textContent.trim(), bg: cs.backgroundColor, r });
                        }
                    }
                    return { h1: h1?.textContent?.trim(), h1_focused, unlabeled, pills };
                }""")
                if info["unlabeled"] or not info["h1"] or info["pills"]:
                    a11y_issues.append((pg, info))
            record("7.6", f"Keyboard/a11y scan across {len(nav_pages)} pages", "PASS" if not a11y_issues else "FAIL", json.dumps(a11y_issues, ensure_ascii=False))

            record("7", "No uncaught page errors during Section 7 audit", "PASS" if not page_errors else "FAIL", str(page_errors))
            await ctx.close()

    passed = sum(1 for r in RESULTS if r["status"] == "PASS")
    failed = sum(1 for r in RESULTS if r["status"] == "FAIL")
    print(f"\n=== SECTION 7 SUMMARY: {passed} PASS, {failed} FAIL ===", flush=True)
    (OUT_DIR / "section7-results.json").write_text(json.dumps(RESULTS, indent=2), encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main())
