"""Shared desktop-only device detection and enforcement for Axios auth and APIs."""

from __future__ import annotations

import json
import re
from collections.abc import Mapping

from fastapi import HTTPException, Request

DESKTOP_REQUIRED_CODE = "desktop_access_required"
DESKTOP_REQUIRED_DETAIL = (
    "Desktop access required. Axios is currently available on desktop devices only. "
    "Please continue on your computer."
)

_MOBILE_UA_RE = re.compile(
    r"(?:android|iphone|ipad|ipod|mobile|tablet|iemobile|windows phone|webos|"
    r"blackberry|opera mini|silk/|kindle|playbook|bb10|crios|fxios|edgios|"
    r"samsungbrowser|ucbrowser|miuibrowser|huaweibrowser)",
    re.IGNORECASE,
)
_MOBILE_PLATFORMS = frozenset({"android", "ios", "ipados", "windows phone"})


def _parse_client_signals(raw: str | None) -> dict[str, object]:
    if not raw or len(raw) > 512:
        return {}
    try:
        parsed = json.loads(raw)
    except ValueError:
        return {}
    return parsed if isinstance(parsed, dict) else {}


def _as_bool(value: object) -> bool:
    return value is True


def _as_int(value: object) -> int:
    return value if isinstance(value, int) and not isinstance(value, bool) else 0


def classify_request_device(headers: Mapping[str, str]) -> tuple[bool, str]:
    """Return (is_mobile, reason) from User-Agent, Client Hints, and capability signals."""
    lowered = {k.lower(): v for k, v in headers.items()}

    ch_mobile = lowered.get("sec-ch-ua-mobile", "").strip().lower()
    if ch_mobile in {"?1", "1", "true"}:
        return True, "client_hint_mobile"

    ch_platform = lowered.get("sec-ch-ua-platform", "").strip().strip('"').lower()
    if ch_platform in _MOBILE_PLATFORMS:
        return True, "client_hint_platform"

    user_agent = lowered.get("user-agent", "")
    if user_agent and _MOBILE_UA_RE.search(user_agent):
        return True, "user_agent"

    signals = _parse_client_signals(lowered.get("x-axios-device-signals"))
    if not signals:
        return False, "desktop"

    if _as_bool(signals.get("ua_mobile")) or _as_bool(signals.get("ch_mobile")):
        return True, "client_mobile_hint"

    sig_ch_platform = str(signals.get("ch_platform", "")).strip().lower()
    if sig_ch_platform in _MOBILE_PLATFORMS:
        return True, "client_ch_platform"

    platform = str(signals.get("platform", "")).strip().lower()
    touch_points = _as_int(signals.get("touch_points"))
    coarse_pointer = _as_bool(signals.get("coarse_pointer"))
    no_hover = _as_bool(signals.get("no_hover"))
    fine_pointer = _as_bool(signals.get("fine_pointer"))
    has_orientation = _as_bool(signals.get("has_orientation"))
    screen_min = _as_int(signals.get("screen_min"))

    # iPadOS / iOS "Request Desktop Website" reports MacIntel with multi-touch.
    if platform == "macintel" and touch_points > 1:
        return True, "ipados_desktop_mode"

    # Mobile & tablet browsers in desktop mode lack a fine pointer and hover capability.
    if coarse_pointer and no_hover and not fine_pointer:
        return True, "touch_only_capabilities"

    if has_orientation and touch_points > 0 and not fine_pointer:
        return True, "mobile_orientation_touch"

    if 0 < screen_min <= 820 and touch_points > 0 and no_hover:
        return True, "small_touch_screen"

    return False, "desktop"


def enforce_desktop_access(request: Request) -> None:
    """Reject mobile/tablet requests with 403 desktop_access_required."""
    is_mobile, _reason = classify_request_device(request.headers)
    if is_mobile:
        raise HTTPException(
            status_code=403,
            detail=DESKTOP_REQUIRED_DETAIL,
            headers={"X-Axios-Policy-Code": DESKTOP_REQUIRED_CODE},
        )
