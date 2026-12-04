# Task 14B.1 — Authentication & Authorization Security Audit

## 1. Executive Summary
A targeted security audit of Axios's dual-authentication (`evaluation` / `organizational`) and authorization architecture confirmed that the **Gateway (`Authority` middleware + PostgreSQL RLS + `shared/auth/foundation`)** enforces strict server-side realm separation, positive route allowlisting, CSRF origin checks, restricted DB login validation (`RESTRICTED_LOGIN_SQL`), and role-hierarchy enforcement.

However, **five client-side identity and route-protection gaps** were identified in the Next.js workspace and remediated so that `localStorage` manipulation, stale session transitions, or direct URL navigation cannot spoof UI privileges or trigger unauthorized live API calls.

---

## 2. Vulnerabilities Identified & Remediated

| ID | Component | Root Cause | Remediation |
| --- | --- | --- | --- |
| **AUTH-01** | `client/app/workspace/layout.tsx` | `SessionGate` previously read `axios_eval_user` / `axios_user` and `axios_session_type` from `localStorage` for `role`, `organization`, and `isEval`, and did not reset `identity` when `token` changed. | `workos-cookie:` sessions now validate exclusively via `workspaceContext(token)` (`/api/v1/auth/context`); `isEval` and `admin` derive strictly from server-verified `realm` and `role`, and `identity`/`error` reset on token change. |
| **AUTH-02** | `client/app/workspace/admin/page.tsx` | `Administration()` only checked `if (identity.local)` before rendering `<LiveAdministration />`, allowing direct `/workspace/admin` navigation in non-local Evaluation or non-admin org sessions to render admin controls (which failed at the API with 403). | Added explicit guards for `identity.local || identity.evaluation` (read-only role preview only, zero admin API calls) and `!identity.admin` (`Access restricted`). |
| **AUTH-03** | `client/lib/auth.ts` | `getAuthSession()` read `localStorage.getItem("axios_session_type")` and `localStorage.getItem("axios_user")` for `role` and `organization`. | Derived `sessionType` strictly from the `workos-cookie:evaluation:` / `workos-cookie:organizational:` token prefix; removed `localStorage` profile/role trust. |
| **AUTH-04** | `client/lib/foundation.ts` | `identityHeaders(token)` fell back to `localStorage.getItem("axios_session_type")` when determining `X-Axios-Realm`. | Derived `X-Axios-Realm` strictly from `token.startsWith("workos-cookie:evaluation:")`. |
| **AUTH-05** | `client/app/workspace/compliance/page.tsx`, `client/app/workspace/maintenance/page.tsx` | Both pages only checked `identity.local` before mounting live operational components, causing non-local Evaluation or unauthorized users visiting those URLs to fire live API requests. | Gated live workspaces on `!identity.local && !identity.evaluation && identity.permissions.includes("operations.read")`, rendering read-only `Operations` preview otherwise. |

---

## 3. Platform-Wide Authorization Architecture Verified
- **Gateway Positive Allowlist (`gateway/app/policy/authority.py`):** Unclassified routes return `404 Route unavailable`; every route specifies `realm` (`public`, `shared`, `organizational`, `evaluation`), `permission`, and `application`.
- **Header Smuggling Prevention (`gateway/app/proxy/engine.py`):** Downstream requests forward only `accept` and `content-type` from the client and overwrite `x-axios-service`, `x-tenant-id`, and `x-principal-id` from server-verified `request.state`.
- **Cross-Tenant & Workspace Isolation (`shared/auth/foundation/store.py`):** `X-Workspace-Selection` and `X-Axios-Workspace` are validated against `tenancy.available()` and RLS-scoped `tenancy.workspaces`, returning `403 Workspace access denied` on mismatch.
- **CSRF & Origin Enforcement (`gateway/app/policy/authority.py`):** Cookie-authenticated writes (`POST`, `PUT`, `PATCH`, `DELETE`) without a matching `Origin` in `AXIOS_CONSOLE_ORIGINS` are rejected with `403`.
- **Role Hierarchy (`organizations.invite`, `organizations.change_member`):** `admin` cannot invite `owner` or `admin` or modify `owner` memberships (`403` / `42501`).

---

## 4. Role-Permission & Security Test Matrix

### Live API Regression Results (`http://localhost:8000`)
| Test Case | Expected | Observed |
| --- | --- | --- |
| Forged `Bearer` token on `/api/v1/auth/context`, `/organizations/members`, `/organizations/settings`, `/data-intelligence/connection` | `401` | `401` (all 4 endpoints) |
| Cross-tenant `X-Workspace-Selection` UUID (`founder@axiosai.xyz`) | `403` | `403` |
| Cross-workspace `X-Axios-Workspace` UUID (`founder@axiosai.xyz`) | `403` | `403` |
| Org cookie with `X-Axios-Realm: evaluation` on `/api/v1/account/preferences` | `401` | `401` |
| Cookie-authenticated `POST /api/v1/organizations/invitations` without `Origin` | `403` | `403` |
| `admin` (`support.axiosai@gmail.com`) inviting `admin` role | `403` | `403` |
| `owner` (`founder@axiosai.xyz`) & `admin` (`support.axiosai@gmail.com`) reading `/api/v1/organizations/members` | `200` | `200` |
| `POST /api/v1/auth/logout` followed by `GET /api/v1/auth/context` with same cookie | `200` → `401` | `200` → `401` |

### Role Permission Matrix (`access.role_permissions`)
| Role | Permissions |
| --- | --- |
| `owner` | `audit.read`, `documents.upload`, `members.manage`, `members.read`, `operations.read`, `operations.review`, `operations.write`, `organization.manage`, `policies.manage`, `query.run`, `workspace.read` (plus owner hierarchy) |
| `admin` | Same 11 permissions; blocked by DB policy from inviting/modifying `owner` or other `admin`s |
| `member` | `documents.upload`, `operations.read`, `operations.write`, `query.run`, `workspace.read` |
| `viewer` | `operations.read`, `workspace.read` |
| `evaluation` | `account.manage`, `workspace.read`, `documents.upload`, `query.run` (evaluation realm only; zero org/admin/data-intelligence access) |

---

## 5. Verification & Performance Preservation
- `npx tsc --noEmit` in `client/` passed with exit code `0` after all frontend security remediations.
- Backend gateway (`gateway/app/policy/authority.py`) required zero hot-path changes, preserving the established `39.78–39.92 RPS` (`0` drops, `0` unexpected) 40 RPS baseline documented in [capacity.md](capacity.md).
