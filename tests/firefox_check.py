"""The extension in a real Firefox: sign in, make a ticket, open every page. A script, since the other tests drive Chromium.
    pip install selenium && python tests/firefox_check.py
It needs Firefox 140 or newer. Pictures go to build/firefox-pictures."""
from __future__ import annotations

import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "tests"), str(ROOT / "src"), str(ROOT / "extension")]
import build as builder  # noqa: E402
from fake_innoslate import PASSWORD, USER, FakeInnoslate  # noqa: E402
from fake_jira import FakeJira  # noqa: E402
from page_list import EVERY, GO  # noqa: E402
from selenium import webdriver  # noqa: E402
from selenium.webdriver.common.by import By  # noqa: E402
from selenium.webdriver.common.keys import Keys  # noqa: E402
from test_jira_tickets import questions  # noqa: E402

SHOTS = ROOT / "build" / "firefox-pictures"
HOST = "return [...document.querySelectorAll('*')].map(n => n.shadowRoot?.querySelector(arguments[0])).find(Boolean)"


def until(what, find, seconds=20):
    end, last = time.time() + seconds, None
    while time.time() < end:
        try:
            if got := find():
                return got
        except Exception as e:  # noqa: BLE001   not there yet, or drawn again meanwhile
            last = e
        time.sleep(.1)
    raise AssertionError(f"never happened: {what} ({type(last).__name__}: {str(last)[:300]})")


def main():
    SHOTS.mkdir(parents=True, exist_ok=True)
    options = webdriver.FirefoxOptions()
    options.add_argument("-headless")
    with FakeInnoslate(schema="full") as inno, FakeJira() as jira, tempfile.TemporaryDirectory() as tmp:
        ids = questions(inno.store)
        ext = builder.build(Path(tmp) / "ext", for_tests=True, firefox=True, jira={"clientId": "test", "server": jira.base, "auth": jira.base, "api": jira.base})
        d = webdriver.Firefox(options=options, service=webdriver.FirefoxService(service_args=["--allow-system-access"]))   # to read Firefox's own list of errors
        shot = lambda name: d.save_screenshot(str(SHOTS / f"{name}.png"))  # noqa: E731
        see = lambda css: next((n for n in d.find_elements(By.CSS_SELECTOR, css) if n.is_displayed()), None)  # noqa: E731
        button = lambda words, inside="": next((n for n in d.find_elements(By.CSS_SELECTOR, f"{inside} button") if n.is_displayed() and n.is_enabled() and n.text.strip() == words), None)  # noqa: E731
        text = lambda: d.execute_script("return document.body.innerText")  # noqa: E731

        def step(name):
            print("PASS", name, flush=True)

        try:
            print("Firefox", d.capabilities["browserVersion"])
            d.set_window_size(1360, 900)
            d.install_addon(str(ext), temporary=True)
            d.get(inno.project_url)
            until("the login page", lambda: see("input[type=password]")).send_keys(PASSWORD)
            next(n for n in d.find_elements(By.CSS_SELECTOR, "input:not([type=password])") if n.is_displayed()).send_keys(USER, Keys.ENTER)
            until("the button inside Innoslate", lambda: d.execute_script(HOST, "button")).click()
            step("the button is in Innoslate")

            d.switch_to.frame(until("the dashboard's frame", lambda: d.execute_script(HOST, "iframe")))
            until("the sign-in page", lambda: see("#gate-in"))
            shot("1-sign-in")
            see("#gate-in").click()
            until("the dashboard after signing in", lambda: see("#work"))
            step("signed in to Jira through Firefox's own window")
            until("the student view", lambda: "Student view" in see(".view-as").text)
            assert d.execute_script("return localStorage.getItem('dashboard-role')") == "student"
            step("the Jira account decides the view")

            d.execute_script(f"({GO})('jira')")
            until("the Jira projects", lambda: d.find_element(By.CSS_SELECTOR, "option[value=CAP]")).click()
            until("a project to use", lambda: button("Use this project")).click()
            until("the project is kept", lambda: "Tickets now go to" in text())
            d.execute_script(f"({GO})('risks')")
            until("the ticket button", lambda: see(f"#jira-{ids['iss']}")).click()
            until("the ticket window", lambda: button("Create ticket", "dialog[open]")).click()
            until("the ticket is linked both ways", lambda: "Everything is linked both ways." in text())
            assert len(jira.store.issues) == 1 and "/browse/CAP-1" in inno.store.E[ids["iss"]]["description"]
            shot("2-ticket")
            step("a ticket is made in Jira and linked in Innoslate")
            d.find_element(By.CSS_SELECTOR, "body").send_keys(Keys.ESCAPE)
            until("the window is closed", lambda: not see("dialog[open]"))

            d.execute_script("window.faults = []; addEventListener('error', e => faults.push(e.message)); addEventListener('unhandledrejection', e => faults.push(String(e.reason)))")
            if more := see("#all-pages"):
                more.click()
            pages = d.execute_script(f"return ({EVERY})()")
            assert len(pages) > 10, pages
            for n, page in enumerate(pages):
                d.execute_script(f"({GO})(arguments[0])", page)
                until(f"the page {page}", lambda: see("#view h1"))
                time.sleep(.4)
                shot(f"page-{n:02}-{page}")
                wide = d.execute_script("return document.documentElement.scrollWidth - innerWidth")
                assert wide <= 1, (page, "is wider than the window by", wide)
            assert not (faults := d.execute_script("return window.faults")), faults
            step(f"{len(pages)} pages open without a fault: {' '.join(pages)}")
        except BaseException:
            shot("failed")
            with d.context("chrome"):
                said = d.execute_script("return Services.console.getMessageArray().map(m => { try { const e = m.QueryInterface(Ci.nsIScriptError); return `${e.errorMessage} (${e.sourceName}:${e.lineNumber}:${e.columnNumber})`; } catch { return String(m.message); } })")
            for line in [x for x in said if "moz-extension" in x or "Error" in x][-25:]:
                print("SAYS", line[:400])
            raise
        finally:
            d.quit()


if __name__ == "__main__":
    main()
