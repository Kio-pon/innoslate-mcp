"""Makes the Word document from the guides: plays each one, takes a picture where the page changes, rings and numbers the places in it.
    python demo/tutorial.py out.docx [part of a guide's id]
Needs the packages of the project, and LibreOffice with pdftotext for the page numbers in the contents.
"""
from __future__ import annotations

import asyncio
import functools
import http.server
import io
import re
import subprocess
import sys
import tempfile
import threading
from datetime import datetime, timezone
from pathlib import Path

from docx import Document
from docx.enum.text import WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor
from playwright.async_api import async_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402

SIZE, SHARP, WIDTH = {"width": 1100, "height": 760}, 1.6, 16   # width in cm on the paper
TITLE, INTRO = "Project dashboard guide", "The pictures show a made-up project about alerts in a factory. The numbers in a picture are the numbers of the steps."
INK, QUIET = RGBColor(0x1F, 0x23, 0x2B), RGBColor(0x5B, 0x62, 0x70)

# Runs in the page. shoot(): the step that is on now joins the picture before it while all its places can still be seen.
RINGS = """() => {
  const layer = document.body.appendChild(Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;z-index:9;pointer-events:none' })), frame = () => document.querySelector('#stage iframe'), doc = () => frame().contentDocument;
  let places = [];
  const box = n => { const f = frame().getBoundingClientRect(), b = n.getBoundingClientRect(); return { x: f.x + b.x, y: f.y + b.y, w: b.width, h: b.height }; };
  const same = (n, p) => { const b = box(n); return Math.abs(b.x - p.x) + Math.abs(b.y - p.y) + Math.abs(b.w - p.width) + Math.abs(b.h - p.height) < 2; };
  const under = p => doc().elementFromPoint(p.x + p.width / 2, p.y + p.height / 2);
  const free = n => { if (!n.isConnected) return false; const b = box(n), seen = (i, j) => { const hit = doc().elementFromPoint(b.x + b.w * i, b.y + b.h * j); return !!hit && (n.contains(hit) || hit.contains(n)); }; return b.y >= 0 && b.y + b.h <= innerHeight && seen(.5, .5) && seen(.1, .2) && seen(.9, .2) && seen(.1, .8) && seen(.9, .8); };
  const around = l => { const x = Math.min(...l.map(b => b.x)), y = Math.min(...l.map(b => b.y)); return { x, y, w: Math.max(...l.map(b => b.x + b.w)) - x, h: Math.max(...l.map(b => b.y + b.h)) - y }; };
  /* How much there is to read or press where the number would go. */
  const busy = (x, y, wide) => [0, .5, 1].flatMap(i => [.2, .5, .8].map(j => [i, j])).filter(([i, j]) => {
    const at = [x + wide * i, y + 28 * j], n = doc().elementFromPoint(...at); if (!n) return true; if (n.closest('button, a, input, select, textarea, summary, svg')) return true;
    return [...n.childNodes].some(k => { if (k.nodeType !== 3 || !k.data.trim()) return false; const range = doc().createRange(); range.selectNodeContents(k); return [...range.getClientRects()].some(c => at[0] > c.left - 2 && at[0] < c.right + 2 && at[1] > c.top && at[1] < c.bottom); });
  }).length;
  /* The same picture once the text is in. */
  window.again = () => places.every(q => free(q.n)) ? draw() : null;
  /* What fades or slides has to be over first. */
  window.still = () => Promise.race([Promise.allSettled(doc().getAnimations().map(a => a.finished)), new Promise(done => setTimeout(done, 700))]).then(() => {});
  window.shoot = p => {
    let n = under(p); for (let up = n; up; up = up.parentElement) if (same(up, p)) { n = up; break; }
    const joins = places.length > 0 && places.every(q => free(q.n)) && (b => b.w < 900 && b.h < 560)(around([...places.map(q => box(q.n)), box(n)]));
    places = [...joins ? places : [], { n, at: p.n + 1 }];
    return { joins, clip: draw() };
  };
  const draw = () => {
    const window_ = [...doc().querySelectorAll('dialog[open]')].at(-1), rings = around(places.map(q => box(q.n))), all = window_ ? around([rings, box(window_)]) : rings;
    if (all.h > 480) Object.assign(all, { y: rings.y - 60, h: rings.h + 120 });   // of a tall window only what is around the places
    /* A window with a little around it, or the page without the list beside it, or the list. */
    const list = doc().getElementById('pages')?.getBoundingClientRect().right ?? 0, into = (v, max) => Math.max(0, Math.min(v, max)), w = window_ ? Math.min(innerWidth, Math.max(700, all.w + 60)) : all.x >= list ? innerWidth - list : 800;
    const h = Math.min(innerHeight, Math.max(window_ ? 0 : 260, all.h + (window_ ? 40 : 130))), clip = { x: window_ ? into(all.x + all.w / 2 - w / 2, innerWidth - w) : all.x >= list ? list : 0, y: into(all.y + all.h / 2 - h / 2, innerHeight - h), width: w, height: h };
    layer.replaceChildren(...places.flatMap(q => {
      const b = box(q.n), l = Math.max(clip.x + 3, b.x - 5), t = Math.max(clip.y + 3, b.y - 5), r = Math.min(clip.x + w - 3, b.x + b.w + 5), d = Math.min(clip.y + h - 3, b.y + b.h + 5), wide = q.at > 9 ? 27 : 15, mid = (t + d) / 2 - 14;
      const spots = [[r + 4, mid], [l - wide - 4, mid], [r - wide, t - 27], [r - wide, d + 1], [l, d + 1]].filter(([x, y]) => x > clip.x && x + wide < clip.x + w && y > clip.y && y + 28 < clip.y + h).map(([x, y]) => [x, y, busy(x, y, wide)]).sort((a, b) => a[2] - b[2]);
      const [x, y] = spots.length && (!spots[0][2] || r - l < 90) ? spots[0] : [r - wide - 6, mid];   // inside only where there is room beside the words
      const ring = document.createElement('div'), number = document.createElement('b');
      ring.style = `position:absolute;left:${l}px;top:${t}px;width:${r - l}px;height:${d - t}px;box-sizing:border-box;border:3px solid #c2410c;border-radius:9px`;
      number.textContent = q.at; number.style = `position:absolute;left:${x}px;top:${y}px;font:700 22px/28px sans-serif;color:#c2410c;-webkit-text-stroke:5px #fff;paint-order:stroke fill`;
      return [ring, number];
    }));
    return clip;
  };
  window.fresh = () => { places = []; layer.replaceChildren(); };
}"""


async def pictures(only: str) -> list[dict]:
    """Every guide with its steps in groups: { page, title, why, ends, groups: [{ steps, picture }] }"""
    with tempfile.TemporaryDirectory() as tmp:
        site = build.build(Path(tmp) / "demo")
        quiet = type("Quiet", (http.server.SimpleHTTPRequestHandler,), {"log_message": lambda *a: None})
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(quiet, directory=str(site)))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            async with async_playwright() as pw:
                browser = await pw.chromium.launch(channel="chromium")

                async def tab():
                    page = await (await browser.new_context(viewport=SIZE, device_scale_factor=SHARP, reduced_motion="reduce", color_scheme="light")).new_page()
                    await page.goto(f"http://127.0.0.1:{server.server_address[1]}/")
                    await page.evaluate(RINGS)
                    return page
                first = await tab()
                guides = await first.evaluate("only => Demo.guides.filter(g => g.id.includes(only)).map(({ id, page, title, why, ends }) => ({ id, page, title, why: [why].flat().filter(Boolean), ends }))", only)
                left = iter(guides)

                async def work(page):
                    for g in left:
                        g["groups"] = await one(page, g["id"])
                await asyncio.gather(work(first), *[work(await tab()) for _ in range(2)])
                await browser.close()
        finally:
            server.shutdown()
            server.server_close()
    return guides


async def one(page, guide: str) -> list[dict]:
    await page.evaluate("id => { fresh(); return Demo.open(id, { bare: true }); }", guide)
    groups: list[dict] = []
    while place := await page.evaluate("Demo.place()"):
        await page.evaluate("still()")
        shot = await page.evaluate("p => shoot(p)", place)
        if not shot["joins"]:
            groups.append({"steps": []})
        groups[-1]["steps"].append(place)
        groups[-1]["opens"] = await page.evaluate("([id, n]) => { const at = Demo.guides.find(g => g.id === id).steps[n].at; return typeof at === 'string' && at.startsWith('[data-page='); }", [guide, place["n"]])
        groups[-1]["picture"] = await page.screenshot(clip=shot["clip"])
        await page.evaluate("Demo.next()")
        if place["do"] in ("type", "pick") and (clip := await page.evaluate("again()")):
            groups[-1]["picture"] = await page.screenshot(clip=clip)
        if groups[-1]["opens"]:
            await page.evaluate("fresh()")   # the page behind the list is another one now
    return groups


def field(p, code: str):
    """The start of a field. Whoever calls adds the end."""
    for kind in ("begin", None, "separate"):
        r = p.add_run()
        if kind:
            c = OxmlElement("w:fldChar")
            c.set(qn("w:fldCharType"), kind)
        else:
            c = OxmlElement("w:instrText")
            c.set(qn("xml:space"), "preserve")
            c.text = code
        r._r.append(c)


def end(p):
    c = OxmlElement("w:fldChar")
    c.set(qn("w:fldCharType"), "end")
    p.add_run()._r.append(c)


def write(guides: list[dict], out: Path, numbers: dict[str, int]):
    doc = Document()
    s = doc.sections[0]
    s.page_width, s.page_height, s.left_margin, s.right_margin, s.top_margin, s.bottom_margin = Cm(21), Cm(29.7), Cm(2.5), Cm(2.5), Cm(2.2), Cm(2.2)
    doc.core_properties.title, doc.core_properties.author, doc.core_properties.comments = TITLE, "", ""
    doc.core_properties.created = doc.core_properties.modified = datetime.now(timezone.utc)
    for name, size, before, after in (("Normal", 10.5, 0, 6), ("Title", 24, 0, 6), ("Heading 1", 18, 0, 8), ("Heading 2", 13, 20, 4), ("Heading 3", 12, 12, 4)):
        st = doc.styles[name]
        st.font.name, st.font.size, st.font.color.rgb, st.font.bold = "Arial", Pt(size), INK, name != "Normal"
        fonts = st.element.get_or_add_rPr().get_or_add_rFonts()
        for a in list(fonts.attrib):
            if a.endswith("Theme"):
                del fonts.attrib[a]
        fonts.set(qn("w:hAnsi"), "Arial")
        st.paragraph_format.space_before, st.paragraph_format.space_after, st.paragraph_format.keep_with_next = Pt(before), Pt(after), name != "Normal"
    for border in doc.styles["Title"].element.iter(qn("w:pBdr")):
        border.getparent().remove(border)
        break
    doc.styles["Heading 1"].paragraph_format.page_break_before = True

    doc.add_paragraph(TITLE, "Title")
    doc.add_paragraph(INTRO)
    heads = []
    for n, g in enumerate(guides):
        if not n or guides[n - 1]["page"] != g["page"]:
            heads.append((1, g["page"]))
        heads.append((2, g["title"]))
    for n, (level, words) in enumerate(heads):   # the contents: a field Word can update, filled in already
        p = doc.add_paragraph()
        f = p.paragraph_format
        f.space_before, f.space_after, f.left_indent = Pt(8 if level == 1 else 0), Pt(2), Cm(0 if level == 1 else .6)
        f.tab_stops.add_tab_stop(Cm(16), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
        if not n:
            field(p, 'TOC \\o "1-2" \\h \\z \\u')
        link = OxmlElement("w:hyperlink")
        link.set(qn("w:anchor"), f"_Toc{n}")
        r = p.add_run(f"{words}\t{numbers.get(f'_Toc{n}', '')}")
        r.bold = level == 1
        link.append(r._r)
        p._p.append(link)
        if n == len(heads) - 1:
            end(p)

    at, last = 0, None

    def head(words, level):
        nonlocal at
        h = doc.add_heading(words, level)
        for tag in ("w:bookmarkStart", "w:bookmarkEnd"):
            b = OxmlElement(tag)
            b.set(qn("w:id"), str(at))
            if tag.endswith("Start"):
                b.set(qn("w:name"), f"_Toc{at}")
                h._p.insert(1, b)
            else:
                h._p.append(b)
        at += 1
    for g in guides:
        opened = g["page"] == last   # the first guide of a page shows where the page is
        if not opened:
            head(g["page"], 1)
            last = g["page"]
        head(g["title"], 2)
        for words in g["why"]:
            doc.add_paragraph(words).paragraph_format.keep_with_next = True
        for group in g["groups"]:
            for step in group["steps"]:
                p = doc.add_paragraph()
                f = p.paragraph_format
                f.left_indent, f.first_line_indent, f.space_after = Cm(.9), Cm(-.9), Pt(3)
                f.tab_stops.add_tab_stop(Cm(.9))
                p.add_run(f"{step['n'] + 1}\t").bold = True
                p.add_run(step["say"])
                f.keep_with_next = True
            if group["opens"] and opened:
                continue
            opened = opened or group["opens"]
            p = doc.add_paragraph()
            p.paragraph_format.space_before, p.paragraph_format.space_after = Pt(4), Pt(12)
            picture = p.add_run().add_picture(io.BytesIO(group["picture"]), width=Cm(WIDTH))
            line = parse_xml(f'<a:ln {nsdecls("a")} w="6350"><a:solidFill><a:srgbClr val="C9CDD4"/></a:solidFill></a:ln>')   # a picture of a white page needs an edge on white paper
            picture._inline.graphic.graphicData.pic.spPr.append(line)
            picture._inline.docPr.set("descr", " ".join(step["say"] for step in group["steps"]))
            p.paragraph_format.keep_with_next = bool(g["ends"]) and group is g["groups"][-1]
        if g["ends"]:
            doc.add_paragraph(g["ends"])
    foot = s.footer.paragraphs[0]
    foot.alignment = 2
    field(foot, "PAGE")
    foot.add_run("1")
    end(foot)
    for r in foot.runs:
        r.font.size, r.font.color.rgb = Pt(9), QUIET
    doc.save(out)


def pages(out: Path, guides: list[dict]) -> dict[str, int]:
    """On which page LibreOffice puts each heading."""
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["soffice", "--headless", f"-env:UserInstallation=file://{tmp}/office", "--convert-to", "pdf", "--outdir", tmp, str(out)], check=True, capture_output=True, timeout=300)
        text = subprocess.run(["pdftotext", "-layout", str(Path(tmp) / (out.stem + ".pdf")), "-"], check=True, capture_output=True, text=True).stdout
    sheets, clean = [[re.sub(r"\s+", " ", line).strip() for line in sheet.split("\n")] for sheet in text.split("\f")], lambda t: re.sub(r"\s+", " ", t).strip()
    found, at, sheet, last = {}, 0, 0, None
    for g in guides:
        for words in ([g["page"]] if g["page"] != last else []) + [g["title"]]:
            sheet = next(i for i in range(sheet, len(sheets)) if clean(words) in sheets[i])
            found[f"_Toc{at}"], at = sheet + 1, at + 1
        last = g["page"]
    return found


if __name__ == "__main__":
    out = Path(sys.argv[1]).resolve()
    made = asyncio.run(pictures(sys.argv[2] if len(sys.argv) > 2 else ""))
    write(made, out, {})
    write(made, out, pages(out, made))
    print(f"{out}: {len(made)} guides, {sum(len(g['groups']) for g in made)} pictures, {out.stat().st_size // 1024} KB")
