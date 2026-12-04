# Desktop-Only Authentication & Workspace Policy

Axios enforces a **desktop-only** policy for authentication and workspace access across both **Evaluation** and **Organizational** accounts, while keeping public marketing pages and login pages viewable on mobile devices.

---

## 1. Architecture (Defense-in-Depth)

### Frontend (`client/`)
- **Single Detection Module ([`client/lib/device-policy.ts`](../client/lib/device-policy.ts)):** Combines:
  - `navigator.userAgent` (Android phones/tablets, iPhone, iPad, iPod, mobile browsers).
  - Client Hints (`navigator.userAgentData.mobile`, `navigator.userAgentData.platform`), requested via `Accept-CH` in [`client/next.config.ts`](../client/next.config.ts) and [`gateway/app/middleware/security_headers.py`](../gateway/app/middleware/security_headers.py).
  - Hardware/capability signals: `MacIntel` + `maxTouchPoints > 1` (iPadOS/iOS "Request Desktop Website"), `(pointer: coarse)` + `(hover: none)` + `!(any-pointer: fine)` (Android/iOS desktop mode), `window.orientation` + touch without fine pointer, and small touch screens (`<= 820px` + `hover: none`).
  - Preserves legitimate desktop & touchscreen laptops (Windows/macOS/Linux laptops with `(any-pointer: fine)` and hover capability are allowed, even at narrow browser widths).
- **Sleek Minimal Warning ([`client/components/auth/DesktopRequiredNotice.tsx`](../client/components/auth/DesktopRequiredNotice.tsx)):** Displays:
  > **Desktop access required**  
  > Axios is currently available on desktop devices only. Please continue on your computer.
- **Guarded Surfaces:**
  - [`client/components/auth/AccountLogin.tsx`](../client/components/auth/AccountLogin.tsx) (`/login`, `/login/organization`, `/login/org`, `/login/enterprise`): Remains viewable on mobile; blocks SSO and form authentication and shows the notice.
  - [`client/app/login/evaluation/page.tsx`](../client/app/login/evaluation/page.tsx) (`/login/evaluation`): Remains viewable on mobile; blocks evaluation intake submission and `startEvaluation()`.
  - [`client/app/auth/callback/page.tsx`](../client/app/auth/callback/page.tsx) (`/auth/callback`): Blocks OAuth code exchange on mobile.
  - [`client/app/workspace/layout.tsx`](../client/app/workspace/layout.tsx) (`/workspace/*`): Blocks workspace shell/data rendering even when a valid `axios_token` or session cookie exists.
  - [`client/lib/foundation.ts`](../client/lib/foundation.ts) & [`client/lib/api.ts`](../client/lib/api.ts): Attach `X-Axios-Device-Signals` on auth and API requests.

### Backend (`shared/auth/device_policy.py` & `gateway/`)
- **Shared Enforcement ([`shared/auth/device_policy.py`](../shared/auth/device_policy.py)):** Evaluates `Sec-CH-UA-Mobile`, `Sec-CH-UA-Platform`, `User-Agent`, and `X-Axios-Device-Signals`, raising `HTTP 403` with `X-Axios-Policy-Code: desktop_access_required`.
- **Gateway Middleware ([`gateway/app/policy/authority.py`](../gateway/app/policy/authority.py)):** Enforces `enforce_desktop_access` on all `/api/v1/auth/*` endpoints (except `/api/v1/auth/logout`), `/api/v1/forms/evaluation`, and all protected APIs (`policy.realm != "public"`), preventing existing sessions from bypassing mobile restrictions.
- **Route-Level Defense-in-Depth:** [`shared/auth/foundation/routes.py`](../shared/auth/foundation/routes.py) and [`shared/auth/foundation/evaluation_intake.py`](../shared/auth/foundation/evaluation_intake.py) also call `enforce_desktop_access(request)` directly.

---

## 2. Verification Summary

- **Backend Policy & Gateway Suite ([`tests/test_desktop_only_policy.py`](../tests/test_desktop_only_policy.py)):** Passed (`2 passed`):
  - Verified Android phones, iOS iPhones, iPads, Android tablets, iPadOS/iOS desktop mode (`MacIntel` + `touch_points > 1`), Android desktop mode (`coarse_pointer` + `no_hover` + `!fine_pointer`), and spoofed desktop UAs with `Sec-CH-UA-Mobile: ?1` / `Sec-CH-UA-Platform: "Android"` are all blocked with `403`.
  - Verified existing Bearer/cookie sessions on `/api/v1/auth/context`, `/api/v1/retrieve/search`, and `/api/v1/organizations/members` are blocked with `403` on mobile.
  - Verified legitimate Windows, macOS, and touchscreen laptop desktops pass.
- **TypeScript Check:** `npx tsc --noEmit` in `client/` exited with `0`.

---

## 3. Remaining Detection Limitations

1. **Direct Raw HTTP / CLI Clients with Spoofed Headers:** A non-browser HTTP client (e.g., `curl`, custom script) that sends a valid desktop `User-Agent`, omits `Sec-CH-UA-*` mobile hints, and omits or fabricates `X-Axios-Device-Signals` cannot be distinguished from a desktop browser by HTTP headers alone.
2. **External Bluetooth Keyboard/Mouse Attached to a Tablet:** An iPad or Android tablet paired with an external mouse/trackpad may report `(any-pointer: fine)` and hover support; iPadOS still triggers `MacIntel` + `maxTouchPoints > 1`, whereas an Android tablet in desktop mode with an external mouse and suppressed `Sec-CH-UA-Platform` may appear identical to a Linux touchscreen laptop.
3. **First-Request Client Hints:** Browsers only send `Sec-CH-UA-Platform` after receiving `Accept-CH` on an earlier HTTPS/localhost response, so the very first navigation relies on `User-Agent` and client-side capability signals (`X-Axios-Device-Signals`).
