"""Requirement wording checks that run before anything is written.

Based on the usual INCOSE / course-guide rules: one binding verb (shall, must, or should for a goal) per requirement, one sentence,
no vague or unverifiable words, no escape clauses, no invented numbers without a source.
Innoslate's own Quality Check runs later in the UI (innoslate_quality_check); this one is
local, instant and explains each finding.
"""
from __future__ import annotations

import re

RULES: list[tuple[str, str, str]] = [
    # (regex, severity, why)
    (r"\bshould\b", "warning", "states a goal. If the system has to do it, write \"shall\" or \"must\""),
    (r"\bwill\b", "error", "states a fact. A requirement says \"shall\" or \"must\""),
    (r"\bmay\b|\bmight\b|\bcould\b|\bought\b", "error", "only says it's allowed or possible; a requirement says \"shall\" or \"must\""),
    (r"\bcan\b|\bbe able to\b", "warning", "write \"shall <verb>\" directly so this can be tested"),
    (r"\bas (often|soon|much|far) as possible\b|\bas appropriate\b|\bas needed\b|\bas required\b|\bif possible\b|\bwhere practicable\b|\bif necessary\b",
     "error", "leaves a way out; drop it so this can be tested"),
    (r"\buser[- ]friendly\b|\beasy\b|\beasily\b|\bintuitive\b|\bfast\b|\bquick(ly)?\b|\befficient(ly)?\b|\brobust\b|\bseamless(ly)?\b|\bflexible\b|\bsimple\b|\bmodern\b|\bstate[- ]of[- ]the[- ]art\b|\bminimi[sz]e\b|\bmaximi[sz]e\b|\boptimi[sz]e\b|\badequate\b|\bsufficient\b|\breasonable\b|\bappropriate\b|\bnormal\b|\bsignificant\b",
     "error", "too vague; add a number, condition, or TBD"),
    (r"\bat least\b(?!\s+(\d|tbd\b))|\bapproximately\b|\babout\b|\baround\b|\bseveral\b|\bmany\b|\bfew\b|\bsome\b|\bmost\b",
     "warning", "not an exact amount; use \"at least <value or TBD>\""),
    (r"\b100 ?%|\balways\b|\bnever\b|\bevery time\b|\ball the time\b", "warning", "nobody can test this for every case; set a limit you can measure"),
    (r"\betc\.?|\band so on\b|\band/or\b|\bincluding but not limited to\b|\bsuch as\b", "error", "this list has no end; name every item you need"),
    (r"\bit\b|\bthey\b|\bthem\b|\bthis\b|\bthat one\b", "warning", "not clear what this stands for; name the thing"),
    (r"\bnot\b.*\bshall\b|\bshall not\b", "warning", "negative wording; say what the system shall do, or make sure it can be tested"),
    (r"\bsupport(s|ed)?\b|\bhandle(s|d)?\b|\bprovide(s|d)? for\b", "warning", "weak verb; say what the system actually does"),
]

VERB = re.compile(r"\b(shall|must|should)\b", re.I)
UNIT = re.compile(r"\b\d+(\.\d+)?\s*(s|sec|seconds?|ms|minutes?|mins?|hours?|hrs?|%|percent|kb|mb|gb|tb|fps|hz|khz|mhz|days?|weeks?|months?|years?|m|km|kg|users?)\b", re.I)


def _list(verbs: list[str]) -> str:
    return " and ".join(f'"{v}"' for v in dict.fromkeys(verbs))


def lint_items(items: list[dict], extra_banned: dict[str, str] | None = None, require_tbd_source: bool = True) -> dict:
    """items: [{number, name, text, rationale?}]. Returns findings grouped per item."""
    out = []
    seen_text: dict[str, str] = {}
    seen_num: dict[str, int] = {}
    rules = list(RULES) + [(pat, "error", why) for pat, why in (extra_banned or {}).items()]
    for it in items:
        num = str(it.get("number") or it.get("name") or "?")
        text = " ".join(str(it.get("text") or it.get("description") or "").split())
        name = str(it.get("name") or "")
        f: list[dict] = []

        def add(sev: str, msg: str) -> None:
            f.append({"severity": sev, "message": msg})

        if not text:
            add("error", "requirement text is empty")
        else:
            verbs = [v.lower() for v in VERB.findall(text)]
            if not verbs and not re.search(r"\b(will|may|might|could|ought)\b", text, re.I):   # those say what is wrong themselves
                add("error", "missing \"shall\" or \"must\"")
            elif len(verbs) > 1:
                add("error", f"says {_list(verbs)}; use one of them, once" if len(set(verbs)) > 1 else f"has \"{verbs[0]}\" {len(verbs)} times; split it into {len(verbs)} requirements")
            sentences = [s for s in re.split(r"(?<=[.;!?])\s+", text) if s.strip()]
            if len(sentences) > 1 or ";" in text:
                add("error", "use one sentence per requirement")
            if re.search(r"\b(shall|must|should)\b[^.]*\b(and|or)\b[^.]*\b(shall|must|should|display|allow|record|send|store|show|provide|generate|notify)\b", text, re.I):
                add("warning", "\"and\"/\"or\" may combine two requirements; split them if you'd test them separately")
            words = len(text.split())
            if words > 40:
                add("warning", f"{words} words; cut it to 40 or fewer")
            low = text.lower()
            for pat, sev, why in rules:
                m = re.search(pat, low)
                if m:
                    add(sev, f"'{m.group(0)}': {why}")
            for m in UNIT.finditer(text):
                if require_tbd_source and not it.get("rationale"):
                    add("warning", f"Say under \"Why?\" where \"{m.group(0)}\" comes from. If nobody knows yet, write TBD.")
            if re.search(r"\btbd\b", low) and not it.get("rationale"):
                add("warning", "TBD has no rationale; add an open question for it")
            if not re.match(r"^(the|each|every|all|when|while|if|where|upon|after|before|during|in)\b", low):
                add("warning", "start with the subject (\"The system shall ...\") or a condition (\"When ..., the system shall ...\")")
        if len(name.split()) > 8:
            add("warning", "name is too long; use a short label")
        if text:
            key = re.sub(r"\W+", " ", text.lower()).strip()
            if key in seen_text:
                add("error", f"duplicate of {seen_text[key]}")
            seen_text.setdefault(key, num)
        seen_num[num] = seen_num.get(num, 0) + 1
        out.append({"number": num, "name": name, "findings": f})
    for row in out:
        if seen_num.get(row["number"], 0) > 1:
            row["findings"].append({"severity": "error", "message": "number used more than once"})
    errors = sum(1 for r in out for x in r["findings"] if x["severity"] == "error")
    warnings = sum(1 for r in out for x in r["findings"] if x["severity"] == "warning")
    return {
        "checked": len(out),
        "errors": errors,
        "warnings": warnings,
        "clean": [r["number"] for r in out if not r["findings"]],
        "items": [r for r in out if r["findings"]],
    }
