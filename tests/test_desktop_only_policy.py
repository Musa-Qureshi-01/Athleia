"""Tests for desktop-only authentication and workspace API enforcement."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(ROOT / "gateway") not in sys.path:
    sys.path.insert(0, str(ROOT / "gateway"))

from gateway.app.policy.authority import Authority, POLICIES  # noqa: E402
from shared.auth.device_policy import (  # noqa: E402
    DESKTOP_REQUIRED_CODE,
    classify_request_device,
)


def _desktop_signals(**overrides: object) -> str:
    payload = {
        "ua_mobile": False,
        "ch_mobile": False,
        "ch_platform": "Windows",
        "platform": "Win32",
        "touch_points": 0,
        "coarse_pointer": False,
        "no_hover": False,
        "fine_pointer": True,
        "has_orientation": False,
        "screen_min": 1080,
    }
    payload.update(overrides)
    return json.dumps(payload)


def _build_gateway_probe_app() -> FastAPI:
    app = FastAPI()
    app.add_middleware(Authority)

    @app.get("/api/v1/auth/{realm}/authorize")
    def _auth_authorize(realm: str):
        return {"ok": True, "realm": realm}

    @app.post("/api/v1/auth/{realm}/{action}")
    def _auth_post(realm: str, action: str):
        return {"ok": True, "realm": realm, "action": action}

    @app.post("/api/v1/forms/{form}")
    def _forms(form: str):
        return {"ok": True, "form": form}

    @app.get("/api/v1/auth/context")
    def _context():
        return {"ok": True}

    @app.post("/api/v1/auth/logout")
    def _logout():
        return {"revoked": True}

    @app.post("/api/v1/retrieve/search")
    def _search():
        return {"results": []}

    @app.get("/api/v1/organizations/members")
    def _members():
        return {"members": []}

    return app


def test_device_classification_blocks_mobile_tablets_and_desktop_mode() -> None:
    cases = [
        (
            "android_phone",
            {
                "User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"
            },
            True,
        ),
        (
            "ios_iphone",
            {
                "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1"
            },
            True,
        ),
        (
            "ipad_tablet",
            {
                "User-Agent": "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1"
            },
            True,
        ),
        (
            "android_tablet",
            {
                "User-Agent": "Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
            },
            True,
        ),
        (
            "ipad_desktop_mode_spoofed_mac_ua",
            {
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
                "X-Axios-Device-Signals": _desktop_signals(
                    platform="MacIntel",
                    ch_platform="macOS",
                    touch_points=5,
                    coarse_pointer=True,
                    no_hover=True,
                    fine_pointer=False,
                    screen_min=820,
                ),
            },
            True,
        ),
        (
            "android_desktop_mode_spoofed_linux_ua",
            {
                "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
                "X-Axios-Device-Signals": _desktop_signals(
                    platform="Linux armv8l",
                    ch_platform="",
                    touch_points=5,
                    coarse_pointer=True,
                    no_hover=True,
                    fine_pointer=False,
                    has_orientation=True,
                    screen_min=412,
                ),
            },
            True,
        ),
        (
            "spoofed_desktop_ua_with_mobile_client_hint",
            {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
                "Sec-CH-UA-Mobile": "?1",
            },
            True,
        ),
        (
            "spoofed_desktop_ua_with_android_platform_hint",
            {
                "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
                "Sec-CH-UA-Platform": '"Android"',
            },
            True,
        ),
        (
            "legitimate_desktop_windows",
            {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
                "Sec-CH-UA-Mobile": "?0",
                "Sec-CH-UA-Platform": '"Windows"',
                "X-Axios-Device-Signals": _desktop_signals(),
            },
            False,
        ),
        (
            "legitimate_touchscreen_laptop",
            {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
                "Sec-CH-UA-Mobile": "?0",
                "Sec-CH-UA-Platform": '"Windows"',
                "X-Axios-Device-Signals": _desktop_signals(
                    touch_points=10,
                    coarse_pointer=False,
                    no_hover=False,
                    fine_pointer=True,
                    screen_min=1080,
                ),
            },
            False,
        ),
        (
            "legitimate_macos_desktop",
            {
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
                "X-Axios-Device-Signals": _desktop_signals(
                    platform="MacIntel",
                    ch_platform="macOS",
                    touch_points=0,
                ),
            },
            False,
        ),
    ]

    for name, headers, expected_mobile in cases:
        is_mobile, reason = classify_request_device(headers)
        assert is_mobile is expected_mobile, f"{name}: got ({is_mobile}, {reason})"


def test_gateway_authority_enforces_desktop_only_across_auth_and_protected_apis(monkeypatch) -> None:
    import gateway.app.policy.authority as authority_mod

    monkeypatch.setattr(authority_mod, "check_ingress", lambda request, policy: None)
    app = _build_gateway_probe_app()
    client = TestClient(app)

    mobile_headers = {
        "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"
    }
    desktop_mode_headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15",
        "X-Axios-Device-Signals": _desktop_signals(
            platform="MacIntel",
            touch_points=5,
            coarse_pointer=True,
            no_hover=True,
            fine_pointer=False,
        ),
    }

    # Public marketing form remains accessible on mobile
    demo_resp = client.post("/api/v1/forms/demo", headers=mobile_headers, json={})
    assert demo_resp.status_code != 403 or demo_resp.headers.get("X-Axios-Policy-Code") != DESKTOP_REQUIRED_CODE

    # Both evaluation and organizational auth endpoints + evaluation intake must return 403 on mobile & desktop-mode mobile
    for hdrs in (mobile_headers, desktop_mode_headers):
        for method, path in (
            ("GET", "/api/v1/auth/evaluation/authorize?state=" + ("a" * 32) + "&challenge=" + ("b" * 43)),
            ("GET", "/api/v1/auth/organizational/authorize?state=" + ("a" * 32) + "&challenge=" + ("b" * 43)),
            ("POST", "/api/v1/auth/evaluation/password"),
            ("POST", "/api/v1/auth/organizational/password"),
            ("POST", "/api/v1/auth/evaluation/verify-email"),
            ("POST", "/api/v1/auth/organizational/verify-email"),
            ("POST", "/api/v1/auth/evaluation/callback"),
            ("POST", "/api/v1/auth/organizational/callback"),
            ("POST", "/api/v1/forms/evaluation"),
        ):
            resp = client.request(method, path, headers=hdrs)
            assert resp.status_code == 403, f"{method} {path} returned {resp.status_code}"
            assert resp.headers.get("X-Axios-Policy-Code") == DESKTOP_REQUIRED_CODE

        # Existing session cookie / Bearer token must NOT bypass mobile restriction on /auth/context or workspace APIs
        for method, path in (
            ("GET", "/api/v1/auth/context"),
            ("POST", "/api/v1/retrieve/search"),
            ("GET", "/api/v1/organizations/members"),
        ):
            authed = {**hdrs, "Authorization": "Bearer existing.desktop.session.token"}
            resp = client.request(method, path, headers=authed)
            assert resp.status_code == 403, f"Existing session bypassed on {method} {path}: {resp.status_code}"
            assert resp.headers.get("X-Axios-Policy-Code") == DESKTOP_REQUIRED_CODE

    assert ("GET", "/api/v1/auth/context") in POLICIES
