"""Local web page on top of the engine.

It listens on 127.0.0.1 only. The page can write to the student's Innoslate project, so every
call needs a token that is made at start-up and only given to the page itself, and requests
for any other host name are refused.
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import os
import secrets
import sys
import tempfile
import webbrowser
from contextlib import asynccontextmanager, nullcontext
from pathlib import Path
from typing import Any

from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.requests import Request
from starlette.responses import HTMLResponse, JSONResponse, Response
from starlette.routing import Route

from .. import workspace as wsp
from ..api import InnoslateAPI
from ..browser import BrowserSession, InnoslateError, NotLoggedIn
from ..plan import PlanError, Planner, confirm_token
from ..urls import Project, parse_project_url
from . import stakeholder as sr

log = logging.getLogger("innoslate_mcp.demo")
PAGE = Path(__file__).with_name("page.html")
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


class Demo:
    def __init__(self, session: Any, practice_url: str = ""):
        self.session = session
        self.practice_url = practice_url
        self.token = secrets.token_urlsafe(24)
        self.project: Project | None = None
        self.state, self.message = "idle", ""       # idle | waiting | ready | failed
        self.task: asyncio.Task | None = None
        self.write_lock = asyncio.Lock()

    def api(self) -> InnoslateAPI:
        if self.project is None or self.state != "ready":
            raise sr.FormError("Connect to your Innoslate project first.")
        return InnoslateAPI(self.session, self.project)

    async def connect(self, url: str) -> None:
        project = parse_project_url(url)
        if self.task and not self.task.done():
            self.task.cancel()
        self.project, self.state, self.message = project, "waiting", ""
        self.task = asyncio.create_task(self._login(project))

    async def _login(self, project: Project) -> None:
        try:
            r = await self.session.login(project, 300)
            if r.get("logged_in"):
                self.state, self.message = "ready", ""
            else:
                self.state, self.message = "failed", ("The login did not finish. Connect again, and check that this account "
                                                      "can open the project.")
        except Exception as e:
            log.warning("login failed: %s", type(e).__name__)
            self.state, self.message = "failed", f"Could not open Innoslate ({type(e).__name__})."


def build_app(session: Any, practice_url: str = "") -> Starlette:
    demo = Demo(session, practice_url)

    def guarded(fn):
        async def run(request: Request) -> Response:
            if not secrets.compare_digest(request.headers.get("x-demo-token", ""), demo.token):
                return JSONResponse({"error": "This page is from an earlier run. Reload it."}, 403)
            try:
                body = await request.json() if request.method == "POST" else {}
                if not isinstance(body, dict):
                    raise sr.FormError("Unexpected request.")
                return await fn(body)
            except NotLoggedIn:
                demo.state, demo.message = "failed", "Innoslate logged you out. Connect again."
                return JSONResponse({"error": demo.message, "reconnect": True}, 401)
            except PlanError as e:
                return JSONResponse({"error": "Innoslate cannot take this yet.", "details": e.problems}, 400)
            except (sr.FormError, ValueError, LookupError) as e:
                return JSONResponse({"error": str(e)}, 400)
            except InnoslateError as e:
                return JSONResponse({"error": str(e)}, 502)
        return run

    async def page(request: Request) -> Response:
        nonce = secrets.token_urlsafe(12)
        html = (PAGE.read_text(encoding="utf-8").replace("__TOKEN__", demo.token).replace("__NONCE__", nonce)
                .replace("__PRACTICE__", demo.practice_url))
        return HTMLResponse(html, headers={
            "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": f"default-src 'none'; script-src 'nonce-{nonce}'; style-src 'nonce-{nonce}'; "
                                       "connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"})

    async def status(_: dict) -> Response:
        return JSONResponse({"state": demo.state, "message": demo.message, "practice": bool(demo.practice_url)})

    async def connect(b: dict) -> Response:
        await demo.connect(str(b.get("url") or ""))
        return JSONResponse({"state": demo.state})

    async def project(_: dict) -> Response:
        return JSONResponse(await sr.load(demo.api()))

    async def check(b: dict) -> Response:
        return JSONResponse({"rows": sr.check(b)})

    async def compile_form(b: dict):
        api = demo.api()
        plan = await sr.build_plan(api, b)
        planner = Planner(api, api.p.pid)
        return api, plan, planner, await planner.compile(plan)

    async def preview(b: dict) -> Response:
        api, plan, planner, compiled = await compile_form(b)
        rep = planner.report(compiled)
        return JSONResponse({"token": confirm_token(api.p.key, plan), "items": rep["items"], "warnings": rep["warnings"]})

    async def save(b: dict) -> Response:
        async with demo.write_lock:
            api, plan, planner, compiled = await compile_form(b)
            token = confirm_token(api.p.key, plan)
            if b.get("confirm") != token:
                return JSONResponse({"error": "The project or your list changed since the preview. Look at the new preview, then save.",
                                     "stale": True}, 409)
            summary = planner.report(compiled)["summary"]
            result = await planner.commit(compiled)
        items = [{"key": i.key, "id": i.entity["id"], "number": i.entity["number"]} for i in compiled.items]
        wsp.audit(api.p, "guided-page", token=token, summary=summary, id_map=result["id_map"],
                  verify_ok=result["verify"]["ok"], problems=result["verify"]["problems"])
        kind = "sr" if any(i["key"].startswith("req-") for i in items) else "un"      # needs can be saved on their own
        doc_id = next((i["id"] for i in items if i["key"] == f"{kind}-doc"), b.get(f"{kind}_doc"))
        return JSONResponse({"ok": result["verify"]["ok"], "problems": result["verify"]["problems"], "items": items,
                             "open": api.p.document_url(int(doc_id))})

    async def word(b: dict) -> Response:
        return Response(sr.word(b, str(b.get("project") or "")), media_type=DOCX,
                        headers={"Content-Disposition": 'attachment; filename="Stakeholder-Requirements.docx"'})

    @asynccontextmanager
    async def lifespan(_app):
        yield
        if demo.task:
            demo.task.cancel()
        await session.close()

    app = Starlette(lifespan=lifespan, middleware=[Middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])], routes=[
        Route("/", page), Route("/api/status", guarded(status)),
        *[Route(f"/api/{fn.__name__}", guarded(fn), methods=["POST"]) for fn in (connect, project, check, preview, save, word)]])
    app.state.demo = demo
    return app


def _practice() -> Any:
    """The stand-in Innoslate from the tests, so the page can be shown without a real account."""
    tests = Path(__file__).resolve().parents[3] / "tests"
    if not (tests / "fake_innoslate.py").exists():
        sys.exit("Practice mode needs the full repository (tests/fake_innoslate.py).")
    sys.path.insert(0, str(tests))
    from fake_innoslate import PASSWORD, USER, FakeInnoslate
    os.environ.update(INNOSLATE_MCP_HOME=tempfile.mkdtemp(prefix="innoslate-practice-"), INNOSLATE_HEADLESS="1",
                      INNOSLATE_USERNAME=USER, INNOSLATE_PASSWORD=PASSWORD)
    os.environ.pop("INNOSLATE_CDP_URL", None)
    return FakeInnoslate()


def main(argv: list[str] | None = None) -> None:
    import uvicorn
    ap = argparse.ArgumentParser(prog="innoslate-demo", description="Guided page for Stakeholder Requirements (demo).")
    ap.add_argument("--practice", action="store_true", help="use a built-in practice copy instead of the real Innoslate")
    ap.add_argument("--port", type=int, default=8790)
    ap.add_argument("--no-open", action="store_true", help="do not open the page in your browser")
    a = ap.parse_args(argv)
    logging.basicConfig(level=logging.WARNING, stream=sys.stderr)
    fake = _practice() if a.practice else None
    os.environ.setdefault("INNOSLATE_FRESH_BROWSER", "1")
    app = build_app(BrowserSession(), fake.project_url if fake else "")
    url = f"http://127.0.0.1:{a.port}/"
    print(f"Guided page: {url}   (Ctrl+C to stop)" + ("   Practice copy, nothing reaches Innoslate" if fake else ""), flush=True)
    if not a.no_open:
        webbrowser.open(url)
    with fake or nullcontext():
        uvicorn.run(app, host="127.0.0.1", port=a.port, log_level="warning")
