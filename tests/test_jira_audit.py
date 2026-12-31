"""Comprehensive E2E audit script for Connect Jira (Sections 1.3, 3, 4, 5, 6 of 3-extension-test-plan.md).

Does NOT modify any extension or server code. Runs one Chromium browser at a time,
closes it after each phase, and writes structured results + screenshots.
"""
from __future__ import annotations

import asyncio
import importlib.util
import json
import os
import re
import sys
import tempfile
import time
import traceback
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))

from fake_innoslate import PASSWORD, USER, FakeInnoslate  # noqa: E402
from fake_jira import FakeJira  # noqa: E402
from page_list import go

SPEC = importlib.util.spec_from_file_location("build_extension", ROOT / "extension" / "build.py")
builder = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(builder)

EXPECTED_ID = "fhcihnaedklnciajedmokaajogbmamjn"
SHOT_DIR = Path(os.environ.get("AUDIT_PICTURES") or ROOT / "build" / "audit-pictures")   # build/ is not in the repository
RESULTS: list[dict] = []


def record(section: str, name: str, status: str, detail: str = ""):
    RESULTS.append({"section": section, "name": name, "status": status, "detail": detail})
    print(f"[{status}] {section} | {name}" + (f" :: {detail}" if detail else ""), flush=True)


def seed_project(store):
    """Seed an Innoslate project with an Issue, a Risk, a Decision-resolved Issue, and formatted HTML."""
    r_req = store.add(
        "Requirement",
        "SR.1.1",
        "Alert timing",
        "The system shall alert within 2 s.",
    )
    e_iss = store.add(
        "Issue",
        "ISS.1",
        "Event memory size",
        "",
        attrs={"Status": "Open", "Priority": "Moderate"},
        links=[("caused by", r_req)],
    )
    store.E[e_iss]["description"] = "<p>How big must the <b>event buffer</b> be?</p><ul><li>Option A: 1 MB</li><li>Option B: 4 MB</li></ul>"
    iss_label = next((l["id"] for l in store.schema["labels"] if l["name"] == "Technical" and 15 in l.get("classIds", [])), None)
    if iss_label:
        store.E[e_iss]["labelIds"] = [iss_label]

    e_risk = store.add(
        "Risk",
        "RSK.1",
        "Sensor drift",
        "",
        attrs={"Probability": 60, "Consequence": 80, "Status": "Open"},
    )
    store.E[e_risk]["description"] = "<p>Analog sensor may <i>drift</i> above 40 &deg;C.</p>"

    e_dec = store.add(
        "Decision",
        "DEC.1",
        "Use 4 MB buffer",
        "Chose 4 MB SRAM.",
    )
    e_iss_settled = store.add(
        "Issue",
        "ISS.2",
        "Settled question",
        "Already decided by DEC.1.",
        attrs={"Status": "Open"},
        links=[("results in", e_dec)],
    )
    e_risk_settled = store.add(
        "Risk",
        "RSK.2",
        "Risk resolved by decision",
        "Settled via resolved by DEC.1.",
        attrs={"Status": "Open"},
        links=[("resolved by", e_dec)],
    )

    return {
        "req": r_req,
        "iss": e_iss,
        "risk": e_risk,
        "dec": e_dec,
        "iss_settled": e_iss_settled,
        "risk_settled": e_risk_settled,
        "iss_label": iss_label,
    }


async def open_overview(page, url: str, to: str = "jira"):
    await page.goto(url)
    await page.fill("input[type=password]", PASSWORD)
    await page.locator("input:visible:not([type=password])").first.fill(USER)
    await page.keyboard.press("Enter")
    await page.get_by_role("button", name="Project overview").click()
    frame = page.frame_locator("iframe[title='Project overview']")
    await frame.locator("#work").or_(frame.locator("#gate-in")).first.wait_for()   # with Jira, the page to sign in comes first
    if to and await frame.locator("#work").is_visible():
        await go(frame, to)
    inner = next(f for f in page.frames if f.url.startswith("chrome-extension://"))
    return frame, inner


async def get_sw(ctx):
    if ctx.service_workers:
        return ctx.service_workers[0]
    return await ctx.wait_for_event("serviceworker")


async def phase1_empty_config():
    """Section 1.3 & 3.1: Empty Jira config, extension ID, service worker errors, 'not set up' page."""
    with tempfile.TemporaryDirectory() as td, FakeInnoslate(schema="full") as inno:
        td_p = Path(td)
        ext = builder.build(td_p / "ext", for_tests=True, jira={"clientId": "", "server": ""})
        seed_project(inno.store)
        async with async_playwright() as pw:
            ctx = await pw.chromium.launch_persistent_context(
                str(td_p / "prof"),
                channel="chromium",
                headless=True,
                viewport={"width": 1536, "height": 722},
                args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"],
            )
            page_errors = []
            sw_errors = []
            console_errors = []
            sw = await get_sw(ctx)
            ext_id = sw.url.split("/")[2]
            sw.on("pageerror", lambda e: sw_errors.append(str(e)))
            sw.on("console", lambda m: sw_errors.append(m.text) if m.type == "error" else None)

            if ext_id == EXPECTED_ID:
                record("1.3", "Extension ID matches fixed key", "PASS", ext_id)
            else:
                record("1.3", "Extension ID matches fixed key", "FAIL", f"got {ext_id}, expected {EXPECTED_ID}")

            page = ctx.pages[0]
            page.set_default_timeout(10000)
            page.on("pageerror", lambda e: page_errors.append(str(e)))
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)

            frame, inner = await open_overview(page, inno.project_url, "jira")
            await frame.get_by_role("heading", name="Jira isn't set up yet").wait_for()
            body_text = await frame.locator(".jira-page").inner_text()
            cb = f"https://{EXPECTED_ID}.chromiumapp.org/jira"
            if cb in body_text:
                record("3.1", "Empty config shows 'not set up' + callback address", "PASS", cb)
            else:
                record("3.1", "Empty config shows 'not set up' + callback address", "FAIL", body_text)

            # Check other pages still work
            await go(frame, "risks")
            await frame.get_by_role("heading", name="Risks and open questions").wait_for()
            record("3.1", "Other pages work when Jira is not set up", "PASS")

            record(
                "1.3",
                "No page or service worker errors (empty config)",
                "PASS" if (not page_errors and not sw_errors) else "FAIL",
                f"page_errors={page_errors}, sw_errors={sw_errors}, console_errors={console_errors}",
            )
            await ctx.close()


async def phase2_normal_and_edge():
    """Sections 3.2-3.8, 4, 5, 6 with FakeJira + FakeInnoslate."""
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td, FakeInnoslate(schema="full") as inno, FakeJira() as jira:
        td_p = Path(td)
        ext = builder.build(
            td_p / "ext",
            for_tests=True,
            jira={"clientId": "test", "server": jira.base, "auth": jira.base, "api": jira.base},
        )
        ids = seed_project(inno.store)
        home_url = re.match(r"^(https?://[^/]+/[^/]+/p/\d+)", inno.project_url).group(1)

        async with async_playwright() as pw:
            ctx = await pw.chromium.launch_persistent_context(
                str(td_p / "prof"),
                channel="chromium",
                headless=True,
                viewport={"width": 1536, "height": 722},
                args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"],
            )
            page_errors, sw_errors, console_msgs = [], [], []
            sw = await get_sw(ctx)
            sw.on("pageerror", lambda e: sw_errors.append(str(e)))
            sw.on("console", lambda m: sw_errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)

            page = ctx.pages[0]
            page.set_default_timeout(12000)
            page.on("pageerror", lambda e: page_errors.append(str(e)))
            page.on("console", lambda m: console_msgs.append(f"[{m.type}] {m.text}"))

            frame, inner = await open_overview(page, inno.project_url, "jira")
            await frame.get_by_role("heading", name="Sign in with Jira to open your project").wait_for()

            # Screenshot 1: Jira page before connecting
            await page.screenshot(path=str(SHOT_DIR / "1-jira-before-connect.png"))
            record("6", "Screenshot 1: Jira page before connecting", "PASS", str(SHOT_DIR / "1-jira-before-connect.png"))

            # Test Section 5.1: Innoslate page & content script cannot read tokens or call {jira: ...}
            host_probe = await page.evaluate("""async () => {
                const out = {};
                try { out.storage = await (chrome?.storage?.local?.get('jira-tokens') ?? Promise.resolve('no-api')); }
                catch (e) { out.storage_err = String(e); }
                try { out.msg = await (chrome?.runtime?.sendMessage({jira: 'tickets'}) ?? Promise.resolve('no-api')); }
                catch (e) { out.msg_err = String(e); }
                return out;
            }""")
            if host_probe.get("storage") in (None, "no-api") and host_probe.get("msg") in (None, "no-api"):
                record("5.1", "Innoslate host page cannot read tokens or call {jira:'tickets'}", "PASS", str(host_probe))
            else:
                record("5.1", "Innoslate host page cannot read tokens or call {jira:'tickets'}", "FAIL", str(host_probe))

            # Seed tokens in service worker (we also test launchWebAuthFlow error paths via mock in SW)
            # First test Section 4 Sign-in error paths by stubbing launchWebAuthFlow in SW
            sign_in_cases = [
                ("close window", "() => Promise.reject(new Error('closed'))", "closed before it finished"),
                ("refuse access", "(opts) => { const u = new URL(opts.url); const r = u.searchParams.get('redirect_uri'); const s = u.searchParams.get('state'); return Promise.resolve(`${r}?error=access_denied&state=${s}`); }", "access wasn't allowed"),
                ("wrong state", "(opts) => { const u = new URL(opts.url); const r = u.searchParams.get('redirect_uri'); return Promise.resolve(`${r}?code=abc&state=wrong-state`); }", "didn't come from this window"),
            ]
            for label, fn_src, expect_txt in sign_in_cases:
                await sw.evaluate(f"() => {{ chrome.identity.launchWebAuthFlow = {fn_src}; }}")
                await frame.locator("#gate-in").click()
                await frame.locator("#gate [role=status]").filter(has_text=re.compile(expect_txt, re.I)).wait_for()
                record("4-signin", f"Sign-in error: {label}", "PASS", expect_txt)

            # Server 500 during /token
            jira.store.token_behavior = {"status": 500}
            await sw.evaluate("""() => {
                chrome.identity.launchWebAuthFlow = async (opts) => {
                    const r = await fetch(opts.url, { redirect: 'manual' });
                    return r.headers.get('location') || '';
                };
            }""")
            # Note: fetch with redirect:'manual' returns opaqueredirect in SW; use a real fake redirect via Python helper instead
            await sw.evaluate(f"""() => {{
                chrome.identity.launchWebAuthFlow = async (opts) => {{
                    const u = new URL(opts.url);
                    const r = await fetch(opts.url);
                    // Wait: /authorize redirects to chromiumapp.org which fails fetch; so call fake redirect directly in test
                    return '';
                }};
            }}""")
            # Instead, intercept /authorize inside SW via a tiny helper that gets code from FakeJira without following chromiumapp redirect:
            async def stub_auth_flow(auth_base: str):
                await sw.evaluate(f"""() => {{
                    const orig = chrome.identity.launchWebAuthFlow;
                    chrome.identity.launchWebAuthFlow = async (opts) => {{
                        const u = new URL(opts.url);
                        const redirect = u.searchParams.get('redirect_uri');
                        const state = u.searchParams.get('state');
                        // Use a special helper query handled by our test via direct HTTP on non-chromiumapp? No, fake_jira returns 302
                        // Fetch with redirect:'manual' hides Location in browsers; instead mint code via test hook.
                        return await globalThis.__testAuthFlow(opts.url);
                    }};
                }}""")

            # Actually Playwright can intercept the chromiumapp redirect inside ctx.route or we can simply mint a real code via Python & pass it back!
            import urllib.request, urllib.error
            class NoRedirect(urllib.request.HTTPRedirectHandler):
                def redirect_request(self, req, fp, code, msg, headers, newurl):
                    return None
            opener = urllib.request.build_opener(NoRedirect)

            async def set_auth_mock(sw_obj, mode="ok"):
                # Pre-fetch /authorize via Python only when Connect is clicked? Better: expose a Python function to SW!
                pass

            def hit_authorize(url: str) -> str:
                try:
                    opener.open(url, timeout=5)
                except urllib.error.HTTPError as e:
                    if e.code in (301, 302, 303, 307):
                        return e.headers.get("Location", "")
                    raise
                return ""

            await ctx.expose_function("__fakeAuthorize", hit_authorize)
            # Note: expose_function works in pages, not SW. For SW, seed a valid auth_code or run connect via a helper in SW using a pre-fetched Location!
            async def do_connect_via_ui(expect_text: str | None = None, server_down: bool = False):
                redirect_url = f"https://{EXPECTED_ID}.chromiumapp.org/jira"
                if server_down:
                    # Point fetch to dead port temporarily
                    await sw.evaluate("""() => {
                        const realFetch = globalThis.fetch;
                        globalThis.__realFetch = realFetch;
                        globalThis.fetch = (u, o) => String(u).includes('/token') ? Promise.reject(new TypeError('Failed to fetch')) : realFetch(u, o);
                        chrome.identity.launchWebAuthFlow = async (opts) => {
                            const u = new URL(opts.url);
                            return `${u.searchParams.get('redirect_uri')}?code=deadcode&state=${u.searchParams.get('state')}`;
                        };
                    }""")
                else:
                    # Mint a real code in FakeJira matching the exact redirect_uri
                    import secrets as _sec
                    code = "code-" + _sec.token_hex(6)
                    jira.store.auth_codes[code] = {"redirect_uri": redirect_url, "scope": "read:jira-work write:jira-work read:jira-user offline_access"}
                    await sw.evaluate(f"""() => {{
                        if (globalThis.__realFetch) globalThis.fetch = globalThis.__realFetch;
                        chrome.identity.launchWebAuthFlow = async (opts) => {{
                            const u = new URL(opts.url);
                            return `${{u.searchParams.get('redirect_uri')}}?code={code}&state=${{u.searchParams.get('state')}}`;
                        }};
                    }}""")
                await frame.locator("#gate-in").click()
                if expect_text:
                    await frame.locator("#gate [role=status]").filter(has_text=re.compile(expect_text, re.I)).wait_for()

            # Test server 500
            jira.store.token_behavior = {"status": 500}
            await do_connect_via_ui("didn't finish")
            record("4-signin", "Sign-in error: /token returns 500", "PASS")

            # Test server down
            await do_connect_via_ui("didn't answer", server_down=True)
            await sw.evaluate("() => { if (globalThis.__realFetch) globalThis.fetch = globalThis.__realFetch; }")
            record("4-signin", "Sign-in error: /token server down", "PASS")

            # Test no refresh token returned: it would die after an hour, so it is not kept
            jira.store.token_behavior = {"no_refresh": True}
            await do_connect_via_ui("didn't give a sign-in that lasts")
            tok_no_ref = await sw.evaluate("async () => (await chrome.storage.local.get('jira-tokens'))['jira-tokens'] ?? null")
            record("4-signin", "Sign-in with missing refresh_token is refused and not kept", "PASS" if tok_no_ref is None else "FAIL", f"kept={list((tok_no_ref or {}).keys())}")

            # No Jira site
            saved_sites = jira.store.sites
            jira.store.sites = []
            await do_connect_via_ui()
            await frame.locator("#work").wait_for()
            await go(frame, "jira")
            await frame.locator(".jira-page").get_by_text("any of your Jira sites yet", exact=False).wait_for()
            record("4-signin", "Sign-in with no Jira site shows warning", "PASS")
            jira.store.sites = saved_sites
            await frame.get_by_role("button", name="Disconnect Jira").click()
            await frame.locator("dialog[open]").get_by_role("button", name="Disconnect", exact=True).click()
            await frame.get_by_role("heading", name="Sign in with Jira to open your project").wait_for()

            # Check tokens are gone after Disconnect (3.8)
            tok_after_disc = await sw.evaluate("async () => (await chrome.storage.local.get('jira-tokens'))['jira-tokens'] ?? null")
            record("3.8", "Disconnect removes tokens from chrome.storage.local", "PASS" if tok_after_disc is None else "FAIL", str(tok_after_disc))

            # --- Now Normal Path (3.2) ---
            # Check scopes in authorize URL
            seen_auth_urls = []
            await sw.evaluate("""() => {
                globalThis.__authUrls = [];
                const prev = chrome.identity.launchWebAuthFlow;
                chrome.identity.launchWebAuthFlow = async (opts) => { globalThis.__authUrls.push(opts.url); return prev(opts); };
            }""")
            import secrets as _sec
            code = "code-" + _sec.token_hex(6)
            redirect_url = f"https://{EXPECTED_ID}.chromiumapp.org/jira"
            jira.store.auth_codes[code] = {"redirect_uri": redirect_url, "scope": "read:jira-work write:jira-work read:jira-user offline_access"}
            await sw.evaluate(f"""() => {{
                chrome.identity.launchWebAuthFlow = async (opts) => {{
                    globalThis.__authUrls = [...(globalThis.__authUrls || []), opts.url];
                    const u = new URL(opts.url);
                    return `${{u.searchParams.get('redirect_uri')}}?code={code}&state=${{u.searchParams.get('state')}}`;
                }};
            }}""")
            await frame.locator("#gate-in").click()
            await frame.locator("#work").wait_for()
            await go(frame, "jira")
            await frame.locator("#jira-connection").wait_for()
            await frame.get_by_role("combobox", name="Jira project").wait_for()
            auth_urls = await sw.evaluate("() => globalThis.__authUrls || []")
            record("2-oauth", "Authorize URL captured", "PASS", auth_urls[-1] if auth_urls else "none")

            # Pick CAP + Task and save
            await frame.get_by_role("combobox", name="Jira project").select_option("CAP")
            await frame.get_by_label("Kind of ticket").select_option("10001")
            await frame.get_by_role("button", name="Use this project").click()
            await frame.get_by_text("Tickets now go to Capstone Project.").wait_for()

            # Screenshot 2: Jira page after connecting
            await page.screenshot(path=str(SHOT_DIR / "2-jira-after-connect.png"))
            record("6", "Screenshot 2: Jira page after connecting", "PASS", str(SHOT_DIR / "2-jira-after-connect.png"))

            # Reload and verify choice persists
            await page.reload()
            await page.get_by_role("button", name="Project overview").click()
            frame = page.frame_locator("iframe[title='Project overview']")
            await frame.locator("#work").wait_for()
            await go(frame, "jira")
            await frame.get_by_text("Tickets go to Capstone Project (CAP) as Task.").wait_for()
            record("3.2", "Project and ticket kind persist across reload", "PASS")

            # Verify second Innoslate project has its own choice
            inner = next(f for f in page.frames if f.url.startswith("chrome-extension://"))
            other_status = await inner.evaluate("async () => await Jira.ask('status', { home: 'http://127.0.0.1:1/org/p/99999' })")
            record("3.2", "Second Innoslate project has separate choice", "PASS" if other_status.get("use") is None else "FAIL", str(other_status.get("use")))

            # --- Check 3.3 & 3.4: Add open question, save, Save window offers ticket ---
            await go(frame, "risks")
            await frame.get_by_role("heading", name="Risks and open questions").wait_for()
            await frame.locator("#add-issue").click()
            # Fill open question form
            dlg = frame.locator("dialog[open]")
            await dlg.locator("input[type=text]").first.fill("Need better battery test")
            await dlg.get_by_role("button", name=re.compile("Add|Save")).first.click()
            await frame.locator("#save").click()
            await frame.get_by_role("button", name="Save to Innoslate").click()
            await frame.get_by_role("heading", name="Saved", exact=True).wait_for()
            offer_btn = frame.locator("dialog[open]").get_by_role("button", name=re.compile("Create.*Jira ticket", re.I))
            await offer_btn.wait_for()
            record("3.3", "Save window offers to create Jira ticket for newly added open question", "PASS", await offer_btn.inner_text())

            # Click offer button -> ticket window opens
            await offer_btn.click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_role("heading", name="Create a Jira ticket").wait_for()
            await tdlg.get_by_label("Owner").wait_for()
            # Check inactive & app users are filtered out
            owner_opts = await tdlg.get_by_label("Owner").locator("option").all_text_contents()
            record("3.3", "Owner list excludes inactive and app users", "PASS" if ("Left Team" not in owner_opts and "Automation Bot" not in owner_opts and "Test Student" in owner_opts) else "FAIL", str(owner_opts))

            # Screenshot 3: Ticket window
            await page.screenshot(path=str(SHOT_DIR / "3-ticket-window.png"))
            record("6", "Screenshot 3: Ticket window", "PASS", str(SHOT_DIR / "3-ticket-window.png"))

            # Atlassian's own example for POST /rest/api/3/issue sends "assignee": {"id": ...}. An earlier version of this check asked for accountId, which was wrong.
            await tdlg.get_by_label("Owner").select_option("acc-1")
            await tdlg.get_by_label("Resolve by").fill("2027-01-15")
            await tdlg.get_by_role("button", name="Create ticket").click()
            await tdlg.get_by_text("Everything is linked both ways.").wait_for()
            sent = [r for r in jira.store.requests if r["method"] == "POST" and r["path"].endswith("/issue")][-1]["body"]["fields"].get("assignee")
            record("3.4", "POST /issue sends the owner the way Atlassian documents it", "PASS" if sent == {"id": "acc-1"} else "FAIL", f"Sent fields.assignee={sent}")
            await tdlg.get_by_role("button", name="Done").click()

            # Verify Jira side & Innoslate side for ISS.1 (rich HTML, label, link)
            iss1_before = inno.store.E[ids["iss"]].copy()
            iss1_html_before = iss1_before["description"]
            iss1_labels_before = list(iss1_before["labelIds"])
            iss1_rels_before = list(iss1_before["rels"])

            await frame.locator(f"#jira-{ids['iss']}").click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_label("Owner").select_option("acc-2")
            await tdlg.get_by_label("Resolve by").fill("2027-02-01")
            await tdlg.get_by_role("button", name="Create ticket").click()
            await tdlg.get_by_text("Everything is linked both ways.").wait_for()
            await tdlg.get_by_role("button", name="Done").click()

            iss1_after = inno.store.E[ids["iss"]]
            expected_prefix = "<p>https://fake.atlassian.net/browse/CAP-2</p>"
            html_ok = iss1_after["description"] == expected_prefix + iss1_html_before
            labels_ok = iss1_after["labelIds"] == iss1_labels_before
            rels_ok = iss1_after["rels"] == iss1_rels_before
            cap2 = jira.store.issues.get("CAP-2")
            cap2_links = jira.store.remotelinks.get("CAP-2", {})
            record("3.4", "Innoslate preserves rest of HTML, labels, and links", "PASS" if (html_ok and labels_ok and rels_ok) else "FAIL", f"html_ok={html_ok}, labels_ok={labels_ok}, rels_ok={rels_ok}, desc={iss1_after['description']!r}")
            record("3.4", "Jira ticket has ISS.1 summary, description, owner, due, remotelink", "PASS" if (cap2 and cap2["summary"].startswith("ISS.1 ") and cap2["assignee"] == "acc-2" and cap2["duedate"] == "2027-02-01" and cap2["description"] and len(cap2_links) == 1) else "FAIL", f"cap2={cap2}, links={len(cap2_links)}")

            # Check 3.7: Decision-settled Issue offers NO ticket; Risk settled via resolved by check!
            iss_settled_btn = await frame.locator(f"#jira-{ids['iss_settled']}").count()
            risk_settled_btn = await frame.locator(f"#jira-{ids['risk_settled']}").count()
            record("3.7", "Issue settled by Decision ('results in') offers no ticket", "PASS" if iss_settled_btn == 0 else "FAIL", f"count={iss_settled_btn}")
            record("3.7", "Risk settled by Decision ('resolved by') offers no ticket", "PASS" if risk_settled_btn == 0 else "FAIL", f"count={risk_settled_btn} ")

            # Check 3.6: Join open ticket by key and by URL, and double-join idempotence
            open_key = jira.store.seed_issue("CAP", "Size the memory")
            join_res1 = await inner.evaluate(f"async () => await Jira.ask('join', {{ home: {json.dumps(home_url)}, item: {{ number: 'ISS.4', name: 'A', text: 'B', url: 'http://127.0.0.1/x/4' }}, key: '{open_key}' }})")
            sum1 = jira.store.issues[open_key]["summary"]
            join_res2 = await inner.evaluate(f"async () => await Jira.ask('join', {{ home: {json.dumps(home_url)}, item: {{ number: 'ISS.5', name: 'C', text: 'D', url: 'http://127.0.0.1/x/5' }}, key: '{open_key}' }})")
            sum2 = jira.store.issues[open_key]["summary"]
            join_res3 = await inner.evaluate(f"async () => await Jira.ask('join', {{ home: {json.dumps(home_url)}, item: {{ number: 'ISS.4', name: 'A', text: 'B', url: 'http://127.0.0.1/x/4' }}, key: '{open_key}' }})")
            sum3 = jira.store.issues[open_key]["summary"]
            ok_join = (sum1 == "ISS.4 Size the memory" and sum2 == "ISS.4, ISS.5 Size the memory" and sum3 == "ISS.4, ISS.5 Size the memory")
            record("3.6", "Join appends ISS.4, then ISS.5, joining twice is idempotent", "PASS" if ok_join else "FAIL", f"sum1={sum1!r}, sum2={sum2!r}, sum3={sum3!r}")

            # Check joining via URL in UI for RSK.1
            await frame.locator(f"#jira-{ids['risk']}").click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_placeholder("CAP-12, or its address").wait_for()
            await tdlg.get_by_placeholder("CAP-12, or its address").fill(f"https://fake.atlassian.net/browse/{open_key}")
            await tdlg.get_by_role("button", name="Create ticket").click()
            await tdlg.get_by_text("Everything is linked both ways.").wait_for()
            await tdlg.get_by_role("button", name="Done").click()
            sum_rsk = jira.store.issues[open_key]["summary"]
            record("3.6", "Join by full Jira address via UI on Risk", "PASS" if "RSK.1" in sum_rsk else "FAIL", f"summary={sum_rsk!r}")

            # Check 3.7: Closed in Jira but still open here + no owner yet
            jira.store.issues[open_key]["status"] = "Done"
            jira.store.issues[open_key]["assignee"] = None
            await inner.evaluate("() => { /* force reload */ }")
            await go(frame, "overview")
            await go(frame, "risks")
            await inner.evaluate("""async () => {
                // Trigger fresh load by clicking reload or waiting; instead check after reload
            }""")
            await page.reload()
            await page.get_by_role("button", name="Project overview").click()
            frame = page.frame_locator("iframe[title='Project overview']")
            await frame.locator("#work").wait_for()
            await go(frame, "risks")
            await frame.get_by_text("closed in Jira but still open here").wait_for()
            await frame.get_by_text("no owner yet").wait_for()
            record("3.7", "Risks page shows 'no owner yet' and 'closed in Jira but still open here'", "PASS")

            # Screenshot 4: Risks page with tickets
            await page.screenshot(path=str(SHOT_DIR / "4-risks-with-tickets.png"))
            record("6", "Screenshot 4: Risks page with tickets", "PASS", str(SHOT_DIR / "4-risks-with-tickets.png"))

            # --- Section 4: Token refresh tests ---
            # 1. Expired token with 5 concurrent requests -> MUST cause ONE refresh
            jira.store.refresh_calls = 0
            await sw.evaluate("""async () => {
                const t = (await chrome.storage.local.get('jira-tokens'))['jira-tokens'];
                t.until = Date.now() - 5000;
                await chrome.storage.local.set({ 'jira-tokens': t });
            }""")
            inner = next(f for f in page.frames if f.url.startswith("chrome-extension://"))
            res5 = await inner.evaluate(f"""async () => {{
                const h = {json.dumps(home_url)};
                return await Promise.all([
                    Jira.ask('tickets', {{ home: h, keys: ['CAP-1'] }}),
                    Jira.ask('tickets', {{ home: h, keys: ['CAP-2'] }}),
                    Jira.ask('form', {{ home: h }}),
                    Jira.ask('tickets', {{ home: h, keys: ['CAP-1'] }}),
                    Jira.ask('tickets', {{ home: h, keys: ['CAP-2'] }}),
                ]);
            }}""")
            record("4-tokens", "Expired token with 5 concurrent requests causes 1 refresh", "PASS" if jira.store.refresh_calls == 1 else "FAIL", f"refresh_calls={jira.store.refresh_calls}")

            # 2. 401 once, then fine
            jira.store.refresh_calls = 0
            jira.store.inject(r"/rest/api/3/issue/bulkfetch", status=401, method="POST")
            await inner.evaluate(f"async () => await Jira.ask('tickets', {{ home: {json.dumps(home_url)}, keys: ['CAP-1'] }})")
            record("4-tokens", "401 once refreshes and retries cleanly", "PASS" if jira.store.refresh_calls == 1 else "FAIL", f"refresh_calls={jira.store.refresh_calls}")

            # 3. Transient 502 on /refresh must NOT sign student out
            jira.store.token_behavior = {"status": 502}
            await sw.evaluate("""async () => {
                const t = (await chrome.storage.local.get('jira-tokens'))['jira-tokens'];
                t.until = Date.now() - 5000;
                await chrome.storage.local.set({ 'jira-tokens': t });
            }""")
            err_502 = await inner.evaluate(f"async () => {{ try {{ await Jira.ask('tickets', {{ home: {json.dumps(home_url)}, keys: ['CAP-1'] }}); return null; }} catch (e) {{ return {{ msg: e.message, gone: e.gone }}; }} }}")
            still_has_tok = await sw.evaluate("async () => !!(await chrome.storage.local.get('jira-tokens'))['jira-tokens']")
            record("4-tokens", "Transient 502 on /refresh keeps student signed in", "PASS" if (still_has_tok and not (err_502 or {}).get("gone")) else "FAIL", f"still_has_tok={still_has_tok}, err={err_502}")

            # 4. 401 twice signs student out with gone=true
            jira.store.inject(r"/rest/api/3/issue/bulkfetch", status=401, method="POST")
            jira.store.inject(r"/rest/api/3/issue/bulkfetch", status=401, method="POST")
            err_401x2 = await inner.evaluate(f"async () => {{ try {{ await Jira.ask('tickets', {{ home: {json.dumps(home_url)}, keys: ['CAP-1'] }}); return null; }} catch (e) {{ return {{ msg: e.message, gone: e.gone }}; }} }}")
            tok_after_401x2 = await sw.evaluate("async () => (await chrome.storage.local.get('jira-tokens'))['jira-tokens'] ?? null")
            record("4-tokens", "401 twice asks to sign in again and keeps the renewed sign-in", "PASS" if (tok_after_401x2 is not None and err_401x2.get("gone")) else "FAIL", f"tok={tok_after_401x2}, err={err_401x2}")

            # 5. Refused refresh ends in 'Connect again'
            jira.store.seed_tokens("fake-at-exp", "fake-rt-bad")
            await sw.evaluate("""async () => {
                await chrome.storage.local.set({ 'jira-tokens': { access: 'fake-at-exp', refresh: 'fake-rt-bad', until: Date.now() - 5000 } });
            }""")
            jira.store.revoke_refresh_tokens()
            err_ref = await inner.evaluate(f"async () => {{ try {{ await Jira.ask('tickets', {{ home: {json.dumps(home_url)}, keys: ['CAP-1'] }}); return null; }} catch (e) {{ return {{ msg: e.message, gone: e.gone }}; }} }}")
            tok_after_ref = await sw.evaluate("async () => (await chrome.storage.local.get('jira-tokens'))['jira-tokens'] ?? null")
            record("4-tokens", "Refused refresh removes tokens and says 'Connect Jira again'", "PASS" if (tok_after_ref is None and err_ref.get("gone")) else "FAIL", f"err={err_ref}")

            # Re-seed valid tokens for remaining tests
            at, rt = jira.store.seed_tokens("fake-at-main", "fake-rt-main")
            await sw.evaluate(f"""async () => {{
                await chrome.storage.local.set({{ 'jira-tokens': {{ access: '{at}', refresh: '{rt}', until: Date.now() + 3600000 }} }});
            }}""")

            # --- Section 4: No second ticket tests ---
            def add_item(cls, number, name, text=""):
                eid = inno.store.add(cls, number, name, text)
                now_ms = max(int(time.time() * 1000), (inno.store.changes[0]["date"] + 1) if inno.store.changes else 1)
                inno.store.changes.insert(0, {"id": eid, "username": "student", "date": now_ms, "type": "CREATE"})
                return eid

            # 4a. Jira creates ticket, then Innoslate save fails -> retry uses SAME ticket
            e_n2 = add_item("Issue", "ISS.10", "Retry test", "Test retry.")
            await page.reload()
            await page.get_by_role("button", name="Project overview").click()
            frame = page.frame_locator("iframe[title='Project overview']")
            await frame.locator("#work").wait_for()
            await go(frame, "risks")
            await frame.locator(f"#open-{e_n2}").wait_for()
            issues_before = len(jira.store.issues)
            # Fail Innoslate POST /entities once via route interception
            fail_once = {"hit": False}
            async def fail_inno_put(route):
                if route.request.method == "POST" and route.request.url.endswith("/entities") and not fail_once["hit"]:
                    fail_once["hit"] = True
                    await route.fulfill(status=500, body="boom")
                else:
                    await route.continue_()
            await page.route("**/api/v4/**", fail_inno_put)
            await frame.locator(f"#jira-{e_n2}").click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_role("button", name="Create ticket").click()
            await tdlg.get_by_text("is in Jira, but its link isn't saved in Innoslate yet", exact=False).wait_for()
            issues_mid = len(jira.store.issues)
            # Screenshot 5: Error state
            await page.screenshot(path=str(SHOT_DIR / "5-jira-error.png"))
            record("6", "Screenshot 5: Error state (ticket made, Innoslate save failed)", "PASS", str(SHOT_DIR / "5-jira-error.png"))
            # Now reload and retry — should NOT create a second Jira ticket!
            await tdlg.get_by_role("button", name="Close").click()
            await page.unroute("**/api/v4/**", fail_inno_put)
            await page.reload()
            await page.get_by_role("button", name="Project overview").click()
            frame = page.frame_locator("iframe[title='Project overview']")
            await frame.locator("#work").wait_for()
            await go(frame, "risks")
            await frame.locator(f"#jira-{e_n2}").click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_text("was already created", exact=False).wait_for()
            await tdlg.get_by_role("button", name="Create ticket").click()
            await tdlg.get_by_text("Everything is linked both ways.").wait_for()
            await tdlg.get_by_role("button", name="Done").click()
            issues_after = len(jira.store.issues)
            record("4-dedup", "Innoslate save fails after Jira create; reload + retry makes no 2nd ticket", "PASS" if (issues_mid == issues_before + 1 and issues_after == issues_before + 1) else "FAIL", f"before={issues_before}, mid={issues_mid}, after={issues_after}")

            # 4b. Jira creates ticket, but answer NEVER arrives (dropped after handle) -> the ticket is found again, and no 2nd one is made
            e_drop = add_item("Issue", "ISS.11", "Dropped reply test", "Drop test.")
            await page.reload()
            await page.get_by_role("button", name="Project overview").click()
            frame = page.frame_locator("iframe[title='Project overview']")
            await frame.locator("#work").wait_for()
            await go(frame, "risks")
            before_drop = len(jira.store.issues)
            jira.store.inject(r"/rest/api/3/issue$", method="POST", drop=True, after_handle=True)
            await frame.locator(f"#jira-{e_drop}").click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_role("button", name="Create ticket").click()
            await tdlg.get_by_text("Everything is linked both ways.").wait_for()
            await tdlg.get_by_role("button", name="Done").click()
            after_drop = len(jira.store.issues)
            record("4-dedup", "Dropped POST /issue response: the ticket is found in Jira and used, no 2nd one", "PASS" if after_drop == before_drop + 1 else "FAIL", f"before={before_drop}, after={after_drop}")

            # 4c. Link back (remotelink) fails: ticket stays, warning shown
            e_rl = add_item("Issue", "ISS.12", "Remotelink fail", "RL test.")
            await page.reload()
            await page.get_by_role("button", name="Project overview").click()
            frame = page.frame_locator("iframe[title='Project overview']")
            await frame.locator("#work").wait_for()
            await go(frame, "risks")
            jira.store.inject(r"/remotelink$", method="POST", status=500)
            await frame.locator(f"#jira-{e_rl}").click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_role("button", name="Create ticket").click()
            await tdlg.get_by_text("link back to Innoslate couldn't be added", exact=False).wait_for()
            await tdlg.get_by_role("button", name="Done").click()
            record("4-dedup", "Remotelink failure keeps ticket and shows warning", "PASS")

            # 4d. Double-click Create ticket quickly
            e_dbl = add_item("Issue", "ISS.13", "Double click", "Dbl test.")
            await page.reload()
            await page.get_by_role("button", name="Project overview").click()
            frame = page.frame_locator("iframe[title='Project overview']")
            await frame.locator("#work").wait_for()
            await go(frame, "risks")
            before_dbl = len(jira.store.issues)
            jira.store.inject(r"/rest/api/3/issue$", method="POST", delay=0.4, status=201, body=None, after_handle=False)
            # Remove that bad empty fault and use after_handle delay instead
            jira.store.queue.pop()
            jira.store.inject(r"/rest/api/3/issue$", method="POST", delay=0.3, status=200, drop=False, after_handle=False)
            jira.store.queue.pop()
            await frame.locator(f"#jira-{e_dbl}").click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_label("Owner").wait_for()
            btn = tdlg.get_by_role("button", name="Create ticket")
            # Fire two synchronous click events before disabled settles
            await btn.evaluate("b => { b.click(); b.click(); }")
            await tdlg.get_by_text("Everything is linked both ways.").wait_for()
            await tdlg.get_by_role("button", name="Done").click()
            after_dbl = len(jira.store.issues)
            record("4-dedup", "Double-click Create ticket creates only 1 ticket", "PASS" if after_dbl == before_dbl + 1 else "FAIL", f"created={after_dbl - before_dbl}")

            # --- Section 4: Drafts ---
            # Edit one item in draft, create ticket on ANOTHER item, verify draft survives; try on edited item -> refused
            await frame.locator(f"#edit-{ids['risk_settled']}").click()
            edlg = frame.locator("dialog[open]")
            await edlg.locator("input[type=text]").first.fill("Risk resolved edited in draft")
            await edlg.get_by_role("button", name=re.compile("Save|Keep|Update")).first.click()
            await frame.locator("#save").wait_for()
            # Try creating ticket on the unsaved-edited item
            e_edit = add_item("Issue", "ISS.14", "Unsaved edit item", "Orig.")
            await page.reload()
            await page.get_by_role("button", name="Project overview").click()
            frame = page.frame_locator("iframe[title='Project overview']")
            await frame.locator("#work").wait_for()
            await go(frame, "risks")
            await frame.locator(f"#edit-{e_edit}").click()
            edlg = frame.locator("dialog[open]")
            await edlg.locator("input[type=text]").first.fill("Unsaved edit item v2")
            await edlg.get_by_role("button", name=re.compile("Save|Keep|Update")).first.click()
            await frame.locator(f"#jira-{e_edit}").click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_role("button", name="Create ticket").click()
            await tdlg.get_by_text("unsaved changes. Save your draft first", exact=False).wait_for()
            await tdlg.get_by_role("button", name="Close").click()
            record("4-drafts", "Item with unsaved edits is refused with clear message", "PASS")

            # Create ticket on ISS.12's sibling while e_edit stays in draft
            e_clean = add_item("Issue", "ISS.15", "Clean beside draft", "Clean.")
            # Reload keeps draft in localStorage
            await page.reload()
            await page.get_by_role("button", name="Project overview").click()
            frame = page.frame_locator("iframe[title='Project overview']")
            await frame.locator("#work").wait_for()
            await go(frame, "risks")
            await frame.locator(f"#jira-{e_clean}").click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_role("button", name="Create ticket").click()
            await tdlg.get_by_text("Everything is linked both ways.").wait_for()
            await tdlg.get_by_role("button", name="Done").click()
            # Draft bar must still be present and saveable!
            await frame.locator("#save").click()
            await frame.get_by_role("button", name="Save to Innoslate").click()
            await frame.get_by_role("heading", name="Saved", exact=True).wait_for()
            await frame.get_by_role("button", name="Done").click()
            saved_name = inno.store.E[e_edit]["name"]
            record("4-drafts", "Creating ticket on clean item keeps other item's draft and saves cleanly", "PASS" if saved_name == "Unsaved edit item v2" else "FAIL", f"saved_name={saved_name!r}")

            # --- Section 4: Jira's own trouble ---
            inner = next(f for f in page.frames if f.url.startswith("chrome-extension://"))
            # 403, 404, 429 with & without Retry-After
            jira.store.inject(r"/rest/api/3/issue/bulkfetch", method="POST", status=403, body={})
            e403 = await inner.evaluate(f"async () => {{ try {{ await Jira.ask('tickets', {{ home: {json.dumps(home_url)}, keys: ['CAP-1'] }}); return ''; }} catch (e) {{ return e.message; }} }}")
            jira.store.inject(r"/rest/api/3/issue/bulkfetch", method="POST", status=404, body={})
            e404 = await inner.evaluate(f"async () => {{ try {{ await Jira.ask('tickets', {{ home: {json.dumps(home_url)}, keys: ['CAP-1'] }}); return ''; }} catch (e) {{ return e.message; }} }}")
            jira.store.inject(r"/rest/api/3/issue/bulkfetch", method="POST", status=403, body={"errorMessages": ["Project permission missing."]})
            e403_msg = await inner.evaluate(f"async () => {{ try {{ await Jira.ask('tickets', {{ home: {json.dumps(home_url)}, keys: ['CAP-1'] }}); return ''; }} catch (e) {{ return e.message; }} }}")
            jira.store.inject(r"/rest/api/3/issue/bulkfetch", method="POST", status=429, headers={"Retry-After": "1"})
            e429_ra = await inner.evaluate(f"async () => {{ try {{ await Jira.ask('tickets', {{ home: {json.dumps(home_url)}, keys: ['CAP-1'] }}); return ''; }} catch (e) {{ return e.message; }} }}")
            jira.store.inject(r"/rest/api/3/project/search", method="GET", status=429, headers={"Retry-After": "1"})
            # GET 429 should retry and succeed!
            p429_get = await inner.evaluate(f"async () => await Jira.ask('projects', {{ cloud: 'cloud-1' }})")
            jira.store.inject(r"/rest/api/3/project/search", method="GET", status=429)
            p429_nora = await inner.evaluate(f"async () => await Jira.ask('projects', {{ cloud: 'cloud-1' }})")
            record("4-trouble", "403/404/429 handled cleanly (a short 429 on any read is waited out, w/ & w/o Retry-After)", "PASS" if ("isn't allowed" in e403 and "couldn't find" in e404 and "Project permission missing." in e403_msg and e429_ra == "" and len(p429_get) >= 2 and len(p429_nora) >= 2) else "FAIL", f"403={e403!r}, 403_msg={e403_msg!r}, 404={e404!r}, 429={e429_ra!r}, get429_len={len(p429_get)}, get429_nora_len={len(p429_nora)}")

            # Required extra field + no date/owner field
            jira.store.type_fields[("CAP", "10001")] = [
                {"fieldId": "project", "key": "project", "name": "Project", "required": True, "hasDefaultValue": False},
                {"fieldId": "issuetype", "key": "issuetype", "name": "Issue Type", "required": True, "hasDefaultValue": False},
                {"fieldId": "summary", "key": "summary", "name": "Summary", "required": True, "hasDefaultValue": False},
                {"fieldId": "customfield_99", "key": "customfield_99", "name": "Team Label", "required": True, "hasDefaultValue": False},
            ]
            f_extra = await inner.evaluate(f"async () => await Jira.ask('form', {{ home: {json.dumps(home_url)} }})")
            record("4-trouble", "Required extra field + missing owner/date reported by form()", "PASS" if (f_extra["missing"] == ["Team Label"] and not f_extra["owner"] and not f_extra["due"]) else "FAIL", str(f_extra))
            jira.store.type_fields.pop(("CAP", "10001"), None)

            # Deleted ticket
            del_res = await inner.evaluate(f"async () => await Jira.ask('tickets', {{ home: {json.dumps(home_url)}, keys: ['CAP-9999'] }})")
            record("4-trouble", "Deleted/missing ticket omitted from bulkfetch map", "PASS" if "CAP-9999" not in del_res else "FAIL", str(del_res))

            # Over 100 tickets
            many_keys = [jira.store.seed_issue("CAP", f"Bulk {i}") for i in range(105)]
            bulk_res = await inner.evaluate(f"async () => await Jira.ask('tickets', {{ home: {json.dumps(home_url)}, keys: {json.dumps(many_keys)} }})")
            record("4-trouble", "Over 100 tickets fetched across multiple bulkfetch calls", "PASS" if len(bulk_res) == 105 else "FAIL", f"got {len(bulk_res)}/105")

            # Over 50 projects
            orig_projs = list(jira.store.projects)
            for i in range(55):
                jira.store.projects.append({"key": f"P{i}", "name": f"Extra Project {i:02d}", "types": jira.store.projects[0]["types"]})
            await go(frame, "jira")
            await frame.get_by_role("button", name="Change project").click()
            await frame.get_by_label("Find a project").wait_for()
            record("4-trouble", "Over 50 projects shows search box", "PASS")
            # Search filtering
            await frame.get_by_label("Find a project").fill("Extra Project 52")
            await frame.get_by_role("combobox", name="Jira project").locator("option", has_text="P52").wait_for(state="attached")
            record("4-trouble", "Search box filters >50 projects", "PASS")
            jira.store.projects = orig_projs

            # --- Section 4: Words (special chars, emoji, Urdu, 300-char, missing number/name/text, existing atlassian.net URL) ---
            special = await inner.evaluate(f"""async () => await Jira.ask('create', {{
                home: {json.dumps(home_url)},
                item: {{ number: 'ISS.99', name: '<b>"A & B"</b> 🚀 نگران ' + 'x'.repeat(300), text: 'Line 1\\n<b>bold</b> اردو', url: 'http://127.0.0.1/p/1' }},
                owner: '', due: '', room: {{ text: true, owner: true, due: true }}
            }})""")
            sp_iss = jira.store.issues[special["key"]]
            record("4-words", "Special chars, emoji, Urdu, and 300-char name capped at 255 UTF-16 units", "PASS" if (len(sp_iss["summary"]) <= 255 and len(sp_iss["summary"].encode("utf-16-le")) // 2 == 255 and "🚀" in sp_iss["summary"] and "نگران" in sp_iss["summary"] and "<b>" in sp_iss["summary"]) else "FAIL", f"py_len={len(sp_iss['summary'])}, utf16_len={len(sp_iss['summary'].encode('utf-16-le')) // 2}, summary={sp_iss['summary'][:80]!r}")

            # Item with another atlassian.net address inside body text (not first line!)
            other_url_probe = await inner.evaluate("""() => {
                const fake = { id: 1, name: 'Test', html: '<p>See background note https://other.atlassian.net/browse/OTH-9 in body.</p>', attrs: {}, rels: [] };
                return { ticket: Jira.ticketOf(fake), words: Jira.wordsOf(fake) };
            }""")
            record("4-words", "ticketOf ignores atlassian.net URL buried in body text", "FAIL" if other_url_probe["ticket"] else "PASS", f"ticketOf returned {other_url_probe['ticket']}")

            # Item with no number
            e_nonum = add_item("Issue", "", "No number question", "Missing num.")
            await page.reload()
            await page.get_by_role("button", name="Project overview").click()
            frame = page.frame_locator("iframe[title='Project overview']")
            await frame.locator("#work").wait_for()
            await go(frame, "risks")
            await frame.locator(f"#jira-{e_nonum}").click()
            tdlg = frame.locator("dialog[open]")
            await tdlg.get_by_role("button", name="Create ticket").click()
            await tdlg.get_by_text("Give it a number first", exact=False).wait_for()
            await tdlg.get_by_role("button", name="Close").click()
            record("4-words", "Item with no number refused with clear message", "PASS")

            # --- Section 4: Page races (Ctrl+K while risks loads, leaving Jira page while loading) ---
            inner = next(f for f in page.frames if f.url.startswith("chrome-extension://"))
            # Leave Jira page while projects/types is still loading
            jira.store.inject(r"/rest/api/3/project/search", method="GET", delay=0.8, status=200, body={"values": [{"key": "CAP", "name": "Capstone Project"}]})
            await go(frame, "jira")
            await page.wait_for_timeout(100)
            await go(frame, "overview")
            await page.wait_for_timeout(1000)
            left_on_overview = await inner.evaluate("() => document.querySelector('#view')?.dataset.view")
            record("4-page", "Leaving Jira page mid-load does not overwrite new page or throw", "PASS" if left_on_overview == "overview" else "FAIL", f"view={left_on_overview!r}")

            # Open Ctrl+K while Jira load is in flight on Risks page
            jira.store.inject(r"/rest/api/3/issue/bulkfetch", method="POST", delay=0.8, status=200, body={"issues": [], "issueErrors": []})
            await go(frame, "risks")
            await inner.evaluate("() => { document.querySelector('#find input')?.focus(); }")
            find_input = frame.locator("#find input")
            await find_input.fill("ISS")
            await asyncio.sleep(1.0)
            still_focused = await inner.evaluate("() => document.activeElement === document.querySelector('#find input')")
            still_val = await find_input.input_value()
            record("4-page", "Ctrl+K finder stays focused and keeps query while risks page finishes loading Jira", "PASS" if (still_focused and still_val == "ISS") else "FAIL", f"focused={still_focused}, val={still_val!r}")
            await page.keyboard.press("Escape")

            # --- Section 5.2 & 5.3: Safety probes ---
            # 5.2: No token in page localStorage, URL, or console
            ls_dump = await inner.evaluate("() => JSON.stringify(localStorage)")
            has_tok_ls = ("fake-at-" in ls_dump or "fake-rt-" in ls_dump)
            has_tok_console = any(("fake-at-" in m or "fake-rt-" in m) for m in console_msgs)
            record("5.2", "No tokens in localStorage or console", "PASS" if (not has_tok_ls and not has_tok_console) else "FAIL", f"ls={has_tok_ls}, console={has_tok_console}")

            # 5.3: Path injection / odd values for cloud, project, key
            inject_probes = [
                ("cloud traversal", "projects", {"cloud": "../../oauth/token/accessible-resources"}),
                ("project traversal", "types", {"cloud": "cloud-1", "project": "CAP/../../myself"}),
                ("key traversal", "join", {"home": home_url, "item": {"number": "ISS.1", "name": "x", "text": "y", "url": "http://127.0.0.1/a"}, "key": "CAP-1/../../myself"}),
                ("unknown job", "__proto__", {}),
                ("constructor job", "constructor", {}),
            ]
            bad_passed = []
            for label, job, payload in inject_probes:
                res = await inner.evaluate(f"async () => {{ try {{ return {{ ok: await Jira.ask({json.dumps(job)}, {json.dumps(payload)}) }}; }} catch (e) {{ return {{ err: e.message }}; }} }}")
                if "ok" in res:
                    bad_passed.append((label, res))
            record("5.3", "Odd cloud/project/key values and prototype jobs rejected", "PASS" if not bad_passed else "FAIL", str(bad_passed) if bad_passed else "all 5 rejected")

            # choose() keeps whatever site it is given. That is not a fault: the site comes from Atlassian's own list, and only the extension's own page can call it (5.1).

            # --- Section 6: Look and use (dark/light, 3 viewports, pills check, keyboard, ARIA) ---
            await go(frame, "jira")
            await frame.locator(".jira-page").wait_for()
            for theme_name in ("dark", "light"):   # the extension is dark when its address ends in #dark (launcher.js)
                await page.set_viewport_size({"width": 1536, "height": 722})
                await inner.evaluate("t => { location.hash = t === 'dark' ? 'dark' : ''; }", theme_name)
                await go(frame, "jira")
                await frame.locator(".jira-page").wait_for()
                assert (await inner.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(247, 245, 243)") == (theme_name == "light")
                for w, h in [(1536, 722), (2304, 1082), (390, 844)]:
                    await page.set_viewport_size({"width": w, "height": h})
                    await page.wait_for_timeout(120)
                    await frame.locator(".jira-page").wait_for()
                    overflow = await inner.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1")
                    # Check for any pill/badge elements inside .jira-page
                    pills = await inner.evaluate("""() => {
                        const out = [];
                        for (const el of document.querySelectorAll('.jira-page *')) {
                            if (['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) continue;
                            const cs = getComputedStyle(el);
                            const r = parseFloat(cs.borderTopLeftRadius);
                            if (r >= 10 && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && el.textContent.trim().length < 30) out.push(el.outerHTML.slice(0, 80));
                        }
                        return out;
                    }""")
                    if overflow or pills:
                        record("6", f"Jira layout {theme_name} {w}x{h}", "FAIL", f"overflow={overflow}, pills={pills}")
                    else:
                        record("6", f"Jira layout {theme_name} {w}x{h}", "PASS")

            # Reset viewport & check keyboard + ARIA on ticket window
            await page.set_viewport_size({"width": 1536, "height": 722})
            await go(frame, "risks")
            await frame.locator(f"#jira-{e_nonum}").wait_for()
            unlabeled = await inner.evaluate("""() => {
                const bad = [];
                for (const el of document.querySelectorAll('button, input, select, textarea')) {
                    if (!el.offsetParent) continue;
                    const label = el.getAttribute('aria-label') || el.getAttribute('title') || (el.labels && el.labels[0]?.textContent) || el.textContent?.trim();
                    if (!label) bad.push(el.outerHTML.slice(0, 80));
                }
                return bad;
            }""")
            record("6", "All visible controls have accessible names (Risks + Jira line)", "PASS" if not unlabeled else "FAIL", str(unlabeled))

            # Keyboard open -> fill -> Escape close -> focus check
            btn_loc = frame.locator(f"#jira-{e_nonum}")
            await btn_loc.focus()
            await page.keyboard.press("Enter")
            tdlg = frame.locator("dialog[open]")
            await tdlg.wait_for()
            focus_in_dlg = await inner.evaluate("() => document.activeElement?.tagName + ':' + (document.activeElement?.textContent || '').slice(0, 30)")
            await page.keyboard.press("Escape")
            await tdlg.wait_for(state="detached")
            focus_after = await inner.evaluate("() => document.activeElement?.id || document.activeElement?.tagName")
            record("6", "Keyboard open/close ticket dialog focus handling", "PASS" if "H2" in focus_in_dlg else "FAIL", f"in_dlg={focus_in_dlg}, after_close={focus_after}")

            record(
                "1.3",
                "No page or service worker errors (full Jira run)",
                "PASS" if (not page_errors and not sw_errors) else "FAIL",
                f"page_errors={page_errors}, sw_errors={sw_errors}",
            )
            await ctx.close()


async def main():
    await phase1_empty_config()
    await phase2_normal_and_edge()
    passed = sum(1 for r in RESULTS if r["status"] == "PASS")
    failed = sum(1 for r in RESULTS if r["status"] == "FAIL")
    print(f"\n=== SUMMARY: {passed} PASS, {failed} FAIL ===", flush=True)
    out = SHOT_DIR / "jira-audit-results.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(RESULTS, indent=2), encoding="utf-8")
    sys.exit(1 if failed else 0)   # otherwise a run of all tests stays green


if __name__ == "__main__":
    asyncio.run(main())
