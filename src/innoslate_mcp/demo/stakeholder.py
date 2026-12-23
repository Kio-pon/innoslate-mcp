"""Turns what a student typed into an engine plan, and into a Word document.

The student never types a number, a label or a relation. This module decides them:
  * needs become UN.x.n Statements, requirements become SR.x.n Requirements
  * numbering continues after what the document already holds
  * every requirement is "traced from" its user need
"""
from __future__ import annotations

import io
import re
from typing import Any

from ..api import InnoslateAPI, num_key, strip_html
from ..lint import lint_items

DOCS = {"SR": "Stakeholder Requirements Document", "UN": "User Needs Document"}
DOC_LABEL = "Requirements Document"   # Innoslate's Documents page hides documents without a document label
NAME_LIMIT = 120


class FormError(ValueError):
    """Something the student has to fix. The message is shown as is."""


def _text(v: Any) -> str:
    return " ".join(str(v or "").split())


def _dicts(form: dict, key: str) -> list[dict]:
    return [x for x in form.get(key) or [] if isinstance(x, dict)]


_DANGLING = {"a", "an", "the", "of", "to", "in", "on", "at", "for", "with", "by", "from", "and", "or", "each", "every", "within",
             "when", "that", "which", "if", "is", "are", "was", "were", "be", "has", "have", "its", "their"}


def short_name(text: str, words: int = 8) -> str:
    """A readable entity name from a sentence, without the boilerplate in front."""
    t = re.sub(r"^(the\s+)?(system|product|solution)\s+shall\s+", "", _text(text), flags=re.I)
    w = t.rstrip(".").split()
    cut, w = len(w) > words, w[:words]
    if cut and len(w) > 1 and re.fullmatch(r"[0-9][0-9.,]*%?", w[-1]):
        w.pop()   # "within 1" without its unit says less than nothing
    while len(w) > 1 and w[-1].lower().strip(",;") in _DANGLING:
        w.pop()
    s = " ".join(w).rstrip(",;")[:NAME_LIMIT]
    return (s[:1].upper() + s[1:]) if s else ""


def next_index(doc_number: str, numbers: list[str]) -> int:
    rx = re.compile(rf"^{re.escape(doc_number)}\.(\d+)$")
    return max([int(m.group(1)) for n in numbers if (m := rx.match(n or ""))], default=0) + 1


async def load(api: InnoslateAPI) -> dict:
    """What the page needs to know about the project."""
    sch = await api.schema(refresh=True)
    arts = await api.search_all("class:Artifact", cap=5000)
    docs: dict[str, list[dict]] = {"SR": [], "UN": []}
    for a in arts:
        num = a.get("number") or ""
        m = re.match(r"^(SR|UN)\.\d+$", num)
        if m:
            docs[m.group(1)].append(a)
    traced = sch.relation_id("traced from")
    out: dict[str, Any] = {}
    for prefix, found in docs.items():
        rows = []
        for a in sorted(found, key=lambda e: (num_key(e.get("number") or ""), e["id"])):
            full = await api.get(a["id"]) or a
            members = [e for _, e in await api.document_members(full)]
            rows.append({"id": a["id"], "number": a["number"], "name": a.get("name") or "",
                         "next": next_index(a["number"], [e.get("number") or "" for e in members]),
                         "items": [{"id": e["id"], "number": e.get("number") or "", "name": e.get("name") or "",
                                    "text": strip_html(e.get("description")) or e.get("name") or "",
                                    "kind": next((sch.label_name(l) for l in e.get("labelIds") or []), ""),
                                    "from": [r["targetId"] for r in e.get("rels", []) if r.get("relationId") == traced]}
                                   for e in sorted(members, key=lambda e: num_key(e.get("number") or ""))]})
        out[prefix] = {"docs": rows, "new_number": f"{prefix}.{next_index(prefix, [d['number'] for d in rows])}"}
    req = sch.class_id("Requirement")
    kinds = [l for l in sch.labels_for_class(req) if l.endswith("Requirement") and not l.startswith("Verification")]
    info = await api.project_info()
    return {"project": (info or {}).get("name") or api.p.key, "requirements": out["SR"], "needs": out["UN"],
            "kinds": kinds or ["Functional Requirement"]}


def _has_label(sch: Any, name: str, class_id: int) -> bool:
    try:
        sch.label_id(name, class_id)
        return True
    except LookupError:
        return False


def _doc_spec(sch: Any, prefix: str, key: str, chosen: dict, new_number: str) -> tuple[Any, str, dict | None]:
    """(reference for the plan, document number, entity spec when the document is new)."""
    if chosen:
        return chosen["id"], chosen["number"], None
    spec = {"key": key, "class": "Artifact", "number": new_number, "name": DOCS[prefix]}
    if _has_label(sch, DOC_LABEL, sch.class_id("Artifact")):
        spec["labels"] = [DOC_LABEL]
    return key, new_number, spec


def clean(form: dict) -> dict:
    needs = [{"key": _text(n.get("key")), "text": _text(n["text"])} for n in _dicts(form, "needs") if _text(n.get("text"))]
    rows = [{k: _text(r.get(k)) for k in ("text", "kind", "rationale", "need")} for r in _dicts(form, "rows")]
    rows = [r for r in rows if r["text"] or r["rationale"]]
    return {"needs": needs, "rows": rows, "sr_doc": form.get("sr_doc"), "un_doc": form.get("un_doc")}


async def build_plan(api: InnoslateAPI, form: dict) -> dict:
    """Numbers are worked out from the live project, never taken from the page."""
    f = clean(form)
    if not f["rows"] and not f["needs"]:
        raise FormError("Add a user need or requirement first.")
    for i, r in enumerate(f["rows"], 1):
        if not r["text"]:
            raise FormError(f"Requirement {i} in your list has no text.")
        if not r["need"]:
            raise FormError(f"Requirement {i} in your list does not say which user need it comes from.")
    live = await load(api)
    sch = await api.schema()

    def pick(group: dict, doc_id: Any, what: str) -> dict:
        if doc_id in (None, "", "new"):
            return {}
        for d in group["docs"]:
            if str(d["id"]) == str(doc_id):
                return d
        raise FormError(f"The {what} document you picked is no longer in the project. Reload the project.")

    sr, un = pick(live["requirements"], f["sr_doc"], "requirements"), pick(live["needs"], f["un_doc"], "user needs")
    entities: list[dict] = []
    refs: dict[str, Any] = {str(i["id"]): i["id"] for d in live["needs"]["docs"] for i in d["items"]}

    if f["needs"]:
        ref, number, spec = _doc_spec(sch, "UN", "un-doc", un, live["needs"]["new_number"])
        if spec:
            entities.append(spec)
        for n, need in enumerate(f["needs"], un.get("next", 1)):
            key = f"need-{need['key']}"
            refs[need["key"]] = key
            entities.append({"key": key, "class": "Statement", "number": f"{number}.{n}", "name": short_name(need["text"]),
                             "description": need["text"], "document": ref})

    if not f["rows"]:
        return {"entities": entities}
    ref, number, spec = _doc_spec(sch, "SR", "sr-doc", sr, live["requirements"]["new_number"])
    if spec:
        entities.append(spec)
    for n, r in enumerate(f["rows"], sr.get("next", 1)):
        if r["need"] not in refs:
            raise FormError(f"“{short_name(r['text'])}” points to a user need that is empty or no longer exists.")
        e = {"key": f"req-{n}", "class": "Requirement", "number": f"{number}.{n}", "name": short_name(r["text"]),
             "description": r["text"], "document": ref, "relations": {"traced from": [refs[r["need"]]]}}
        if r["kind"] and r["kind"] in live["kinds"]:
            e["labels"] = [r["kind"]]
        if r["rationale"]:
            e["attributes"] = {"Rationale": r["rationale"]}
        entities.append(e)
    return {"entities": entities}


def check(form: dict) -> list[list[dict]]:
    """Findings per row, in the order of form['rows'] (empty rows included)."""
    raw = _dicts(form, "rows")
    items = [{"number": _text(r.get("number")) or f"row {i}", "name": short_name(r.get("text")), "text": _text(r.get("text")),
              "rationale": _text(r.get("rationale"))} for i, r in enumerate(raw, 1)]
    found = {i["number"]: i["findings"] for i in lint_items([it for it in items if it["text"]])["items"]}
    out = []
    for it, r in zip(items, raw):
        notes = [{"level": x["severity"], "text": x["message"]}
                 for x in (found.get(it["number"], []) if it["text"] else [])]
        if it["text"] and not _text(r.get("need")):
            notes.insert(0, {"level": "error", "text": "select a user need to link to"})
        out.append(notes)
    return out


def word(form: dict, project: str) -> bytes:
    """The Canvas submission: requirements table, then the traceability table."""
    from docx import Document
    from docx.shared import Inches, Pt

    rows = [r for r in _dicts(form, "rows") if _text(r.get("text"))]
    needs = [n for n in _dicts(form, "needs") if _text(n.get("text"))]
    if not rows:
        raise FormError("Write at least one requirement first.")
    d = Document()
    d.styles["Normal"].font.name, d.styles["Normal"].font.size = "Calibri", Pt(11)
    d.add_heading(DOCS["SR"], 0)
    if project:
        d.add_paragraph(f"Project: {_text(project)}")

    def table(head: list[str], body: list[list[str]], widths: list[float]) -> None:
        t = d.add_table(rows=1, cols=len(head), style="Table Grid")
        t.autofit = False
        for c, h in zip(t.rows[0].cells, head):
            c.paragraphs[0].add_run(h).bold = True
        for line in body:
            for c, v in zip(t.add_row().cells, line):
                c.text = v
        for col, w in zip(t.columns, widths):
            col.width = Inches(w)
            for c in col.cells:
                c.width = Inches(w)

    def sources(r: dict) -> list[str]:
        return [str(k) for k in r.get("from") or [r.get("need")] if k]

    number = {str(n.get("key")): _text(n.get("number")) for n in needs}
    d.add_heading("Requirements", 1)
    table(["Number", "Requirement", "Type", "Rationale", "User need"],
          [[_text(r.get("number")), _text(r.get("text")), _text(r.get("kind")).removesuffix(" Requirement"),
            _text(r.get("rationale")), ", ".join(number[k] for k in sources(r) if k in number)] for r in rows], [0.85, 2.35, 0.95, 1.1, 0.75])
    d.add_heading("Traceability", 1)
    d.add_paragraph("Each user need and the requirements that come from it.")
    table(["User need", "Statement", "Requirements"],
          [[_text(n.get("number")), _text(n.get("text")),
            ", ".join(_text(r.get("number")) for r in rows if str(n.get("key")) in sources(r)) or "None yet"] for n in needs], [0.9, 3.8, 1.3])
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()
