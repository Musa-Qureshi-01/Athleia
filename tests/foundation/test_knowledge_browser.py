"""Run after the Console production build. Browser transport is bridged to the production ASGI gateway."""

from concurrent.futures import ThreadPoolExecutor
import json
import os
import socket
import subprocess
import time
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlsplit
import httpx
import pytest
from fastapi.testclient import TestClient
from test_knowledge_flow import library
from test_graph_intelligence import service as graph_service

pytestmark = pytest.mark.skipif(
    os.getenv("AXIOS_KNOWLEDGE_BROWSER") != "1", reason="opt-in browser capture"
)


def audit_console(page, origin, root):
    """Exercise each primary workspace route and capture browser-only findings."""
    directories = sorted(
        path.name for path in (root / "client/app/workspace").iterdir()
        if (path / "page.tsx").is_file()
    )
    suffixes = ["/workspace", *["/workspace/" + path for path in directories]]
    suffixes.extend("/workspace/data-intelligence/" + path for path in
                    ("catalog", "lineage", "quality", "glossary", "governance"))
    axe = root / "client/node_modules/axe-core/axe.min.js"
    measurements = []
    for scale in ((1440, 960), (390, 844)):
        page.set_viewport_size({"width": scale[0], "height": scale[1]})
        for path in suffixes:
            reply = page.goto(origin + path, wait_until="domcontentloaded")
            page.locator("main#console-content").wait_for()
            page.locator("main#console-content h1").first.wait_for()
            bound = page.evaluate("({scroll: document.documentElement.scrollWidth, viewport: innerWidth})")
            entry = {
                "path": path, "width": scale[0], "status": reply.status if reply else None,
                "heading": page.locator("main#console-content h1").first.text_content(),
                "horizontal_overflow_px": max(0, bound["scroll"] - bound["viewport"]),
            }
            if axe.exists() and scale[0] == 1440:
                page.add_script_tag(path=axe)
                entry["axe_violations"] = page.evaluate(
                    """async () => (await axe.run({runOnly:{type:'tag',
                       values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations
                       .map(v => ({id:v.id, impact:v.impact, affected:v.nodes.length,
                         nodes:v.nodes.map(node => ({target:node.target,
                           details:node.any.map(rule => rule.data)}))}))"""
                )
            measurements.append(entry)
    for path in ("/login", "/login/organization"):
        reply = page.goto(origin + path, wait_until="domcontentloaded")
        page.get_by_role("heading", level=1).first.wait_for()
        measurements.append({"path": path, "width": 390, "status": reply.status,
                             "heading": page.get_by_role("heading", level=1).first.text_content()})
    return measurements


def verify_metadata_keyboard(page, origin):
    page.set_viewport_size({"width": 1440, "height": 960})
    page.goto(origin + "/workspace/data-intelligence")
    navigation = page.locator("nav[aria-label='Console navigation']")
    group = navigation.locator(".ax-metadata-nav")
    summary = group.locator("summary")
    summary.wait_for()
    navigation.locator("a:has(+ .ax-metadata-nav)").focus()
    page.keyboard.press("Tab")
    assert summary.evaluate("""node => node === document.activeElement
        && node.matches(':focus-visible') && getComputedStyle(node).outlineStyle !== 'none'""")
    page.keyboard.press("Enter")
    assert group.get_attribute("open") is None
    page.keyboard.press("Space")
    page.keyboard.press("Tab")
    assert group.locator("a").first.evaluate("node => node === document.activeElement")
    page.keyboard.press("Tab")
    page.keyboard.press("Enter")
    page.wait_for_url("**/workspace/data-intelligence/catalog")
    assert group.get_by_role("link", name="Data Catalog").get_attribute("aria-current") == "page"


def test_console_upload_and_refresh(library, accounts, monkeypatch, request):
    import jwt
    import psycopg
    from cryptography.hazmat.primitives.asymmetric import rsa
    from playwright.sync_api import sync_playwright
    from app.main import app
    from shared.auth.foundation import provider
    from shared.knowledge import worker

    capture = os.getenv("AXIOS_GRAPH_CAPTURE")
    platform_report = os.getenv("AXIOS_PLATFORM_BROWSER_REPORT")
    graph = request.getfixturevalue("graph_service") if capture else None
    root = Path(__file__).resolve().parents[2]
    with psycopg.connect(request.getfixturevalue("knowledge_db")[0], autocommit=True) as db:
        if not db.execute("select to_regclass('integrations.mcp_servers')").fetchone()[0]:
            migration = root / "database/migrations/011_01_integrations.sql"
            db.execute(migration.read_text(encoding="utf-8"))
        if platform_report:
            for pattern in ("010_*.sql", "012_*.sql", "013_*.sql", "014_*.sql"):
                for migration in sorted((root / "database/migrations").glob(pattern)):
                    db.execute(migration.read_text(encoding="utf-8"))
            db.execute(
                """insert into access.application_entitlements
                   select t.id,'data-intelligence' from tenancy.tenants t
                   join organizations.organizations o on o.id=t.organization_id
                   where o.created_by=%s""", (accounts["owner"][1],),
            )
            # This inventory navigates dozens of pages through one test principal.
            # Production rate windows are exercised by the gateway and k6 suites.
            db.execute(
                """update governance.rate_limit_policies set max_requests=500
                   where category in ('principal','organization','account','personal')"""
            )
    screenshots = Path(
        os.getenv("AXIOS_BROWSER_CAPTURE_DIR", root / "docs/task04/screenshots")
    )
    screenshots.mkdir(exist_ok=True)
    client = TestClient(app)
    origin = os.getenv("AXIOS_BROWSER_CONSOLE_ORIGIN")
    use_existing_console = bool(origin)
    if use_existing_console:
        parsed = urlsplit(origin)
        assert parsed.scheme == "http" and parsed.hostname in {"127.0.0.1", "localhost"}
        assert not parsed.path and not parsed.query and not parsed.fragment
    else:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        origin = f"http://127.0.0.1:{port}"
    monkeypatch.setenv("AXIOS_CONSOLE_ORIGINS", origin)
    monkeypatch.setenv("AXIOS_REDIS_URL", os.environ["AXIOS_TEST_REDIS_URL"])
    monkeypatch.setenv("WORKOS_ORGANIZATIONAL_CLIENT_ID", "client_BrowserFixture")
    monkeypatch.setenv("WORKOS_ORGANIZATIONAL_ISSUER", "https://fixture.invalid")
    monkeypatch.setenv("WORKOS_EVOLUTION_CLIENT_ID", "client_BrowserPersonal")
    monkeypatch.setenv("WORKOS_EVOLUTION_ISSUER", "https://fixture.invalid")
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    session = accounts["owner"][0]
    keys = SimpleNamespace(
        get_signing_key_from_jwt=lambda _: SimpleNamespace(key=private.public_key())
    )
    monkeypatch.setattr(provider, "trust", lambda _: (session.issuer, keys))
    token = jwt.encode(
        {
            "iss": session.issuer,
            "sid": session.sid,
            "sub": session.subject,
            "client_id": "client_BrowserFixture",
            "exp": int(time.time()) + 600,
        },
        private,
        algorithm="RS256",
    )
    server = None if use_existing_console else subprocess.Popen(
        [
            "node",
            "node_modules/next/dist/bin/next",
            "start",
            "-H",
            "127.0.0.1",
            "-p",
            str(port),
        ],
        cwd=root / "client",
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(70):
            try:
                if httpx.get(origin + "/workspace/documents", timeout=1).is_success:
                    break
            except httpx.HTTPError:
                pass
            if server and server.poll() is not None:
                pytest.fail("Local Next.js server exited. Use a current release build or the loopback Console test origin.")
            time.sleep(0.25)
        else:
            pytest.fail("Console did not become reachable on the loopback test origin.")
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                channel=os.getenv("AXIOS_BROWSER_CHANNEL", "msedge"), headless=True
            )
            page = browser.new_page(
                viewport={"width": 1440, "height": 1050}, device_scale_factor=1
            )
            page.add_init_script(
                "localStorage.setItem('axios_token','workos-cookie:fixture');localStorage.setItem('axios_session_type','organizational')"
            )

            def bridge(route):
                req = route.request
                target = urlsplit(req.url)
                if target.path.startswith("/api/v1/"):
                    headers = {
                        **req.headers,
                        "authorization": "Bearer " + token,
                        "origin": origin,
                    }
                    r = client.request(
                        req.method,
                        target.path + ("?" + target.query if target.query else ""),
                        headers=headers,
                        content=req.post_data_buffer,
                    )
                    route.fulfill(
                        status=r.status_code,
                        headers={
                            **dict(r.headers),
                            "access-control-allow-origin": origin,
                            "access-control-allow-credentials": "true",
                        },
                        body=r.content,
                    )
                elif target.netloc == urlsplit(origin).netloc:
                    route.continue_()
                else:
                    route.abort()

            page.route("**/*", bridge)
            page.goto(origin + "/workspace/documents")
            page.get_by_role("button", name="New collection").click()
            page.get_by_role("textbox", name="Collection name").fill(
                "Station operations"
            )
            page.get_by_role("button", name="Create private collection").click()
            page.get_by_role("option", name="Station operations").wait_for(
                state="attached"
            )
            page.get_by_label("Upload source file").set_input_files(
                {
                    "name": "Pump inspection.txt",
                    "mimeType": "text/plain",
                    "buffer": b"Inspection log for P-101. Gauge PT-101 was inspected at station six.",
                }
            )
            page.get_by_text(
                "Pump inspection.txt stored. Indexing is queued."
            ).wait_for()
            with ThreadPoolExecutor(max_workers=1) as worker_thread:
                assert worker_thread.submit(worker.run_one, library[1]).result(
                    timeout=180
                )
            page.reload()
            page.get_by_role("button", name="Pump inspection.txt", exact=True).click()
            page.get_by_role("button", name="Preview", exact=True).click()
            page.get_by_text("Inspection log for P-101.", exact=False).wait_for()
            page.screenshot(path=screenshots / "document-version.png", full_page=True)
            page.goto(origin + "/workspace/assistant")
            page.get_by_text("No saved conversations.", exact=True).wait_for()
            question = "Which gauge appears in the inspection log?"
            page.get_by_placeholder("Ask about a document, process or asset…").fill(
                question
            )
            with page.expect_response(
                lambda response: response.url.endswith("/assistant/chat")
            ) as outcome:
                page.get_by_role("button", name="Send question").click()
            assert outcome.value.status == 503
            page.reload()
            page.get_by_role("button", name=question).click()
            page.get_by_text("Generation failed.", exact=True).wait_for()
            page.screenshot(
                path=screenshots / "conversation-library.png", full_page=True
            )
            page.keyboard.press("Control+k")
            box = page.get_by_role("combobox", name="Search the console")
            with page.expect_response(
                lambda r: r.url.endswith("/retrieve/suggest")
            ) as suggests:
                box.fill("PT-101")
            assert suggests.value.status == 200
            page.get_by_role("option").filter(
                has_text="Pump inspection.txt"
            ).first.click()
            page.get_by_role("heading", name="Source preview").wait_for()
            page.get_by_label("Retrieval method").select_option("EXACT")
            page.get_by_label("File format").select_option("txt")
            page.get_by_role("link", name="Open source version").wait_for()
            assert "doc=" in page.get_by_role(
                "link", name="Open source version"
            ).get_attribute("href")
            if os.getenv("AXIOS_SEARCH_CAPTURE"):
                page.screenshot(path=os.environ["AXIOS_SEARCH_CAPTURE"], full_page=True)
            page.get_by_role("link", name="Ask Axios about this query").click()
            assert (
                page.get_by_placeholder(
                    "Ask about a document, process or asset\u2026"
                ).input_value()
                == "PT-101"
            )
            if capture:
                consumer, _, graph_dsn = graph
                with ThreadPoolExecutor(max_workers=1) as pool:
                    while pool.submit(consumer.run_one, graph_dsn).result(timeout=90):
                        pass
                page.goto(origin + "/workspace/knowledge")
                explorer = page.get_by_role("region", name="Knowledge Explorer")
                explorer.get_by_label("Document", exact=True).select_option(
                    label="Pump inspection.txt"
                )
                explorer.get_by_role("button", name="P-101", exact=True).first.click()
                explorer.get_by_role("button", name="Explore connections").click()
                explorer.get_by_text("Show document graph", exact=True).wait_for()
                explorer.screenshot(path=capture)
            page.goto(origin + "/workspace/integrations")
            page.get_by_role("heading", name="Source connections").wait_for()
            page.get_by_text("No sources are connected to your workspace account.").wait_for()
            meeting = page.get_by_role("button", name="Meeting Notes", exact=True)
            assert meeting.locator("img").count() == 2
            slack = page.get_by_role("button", name="Slack MCP", exact=True)
            slack.click()
            assert slack.locator("img").evaluate("(img) => img.complete && img.naturalWidth > 0")
            assert page.get_by_role("heading", name="Slack MCP").locator("img").count() == 1
            page.screenshot(path=screenshots / "integration-marks.png", full_page=True)
            if platform_report:
                rows = audit_console(page, origin, root)
                Path(platform_report).write_text(json.dumps(rows, indent=2), encoding="utf-8")
                if os.getenv("AXIOS_METADATA_ACCESSIBILITY") == "1":
                    assert all(
                        violation["id"] != "color-contrast"
                        for row in rows if row["path"].startswith("/workspace/data-intelligence")
                        for violation in row.get("axe_violations", [])
                    )
                    verify_metadata_keyboard(page, origin)
                session = accounts["personal"][0]
                token = jwt.encode({
                    "iss": session.issuer, "sid": session.sid, "sub": session.subject,
                    "client_id": "client_BrowserPersonal", "exp": int(time.time()) + 600,
                }, private, algorithm="RS256")
                personal = browser.new_page(viewport={"width": 390, "height": 844})
                personal.add_init_script(
                    "localStorage.setItem('axios_token','workos-cookie:evaluation:fixture');"
                    "localStorage.setItem('axios_session_type','evolution')"
                )
                personal.route("**/*", bridge)
                personal.goto(origin + "/workspace/data-intelligence")
                personal.get_by_role("heading", name="Access restricted").wait_for()
                rows.append({"path": "/workspace/data-intelligence", "width": 390,
                             "realm": "personal", "heading": "Access restricted"})
                Path(platform_report).write_text(json.dumps(rows, indent=2), encoding="utf-8")
            browser.close()
    finally:
        if server:
            server.terminate()
            server.wait(timeout=15)
