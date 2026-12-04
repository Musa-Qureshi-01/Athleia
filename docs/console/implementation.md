# Axios Console implementation

Task 03 supersedes the authentication, Evaluation preview and gateway assumptions in this historical Console report. The current contracts and verification results are in [the foundation report](../task03/report.md).

## Navigation and product decisions

Signing in opens Console Home within the validated workspace. A requested workspace deep link takes precedence after login. The current identity contract supplies one organization. A membership switcher needs an authoritative list of memberships. Local Evaluation uses an opaque per-session identity so a second guest in the same browser starts with independent preferences.

This report records the original Console rollout. Signed-in workspaces now use persistent Issues, Notification Center and Integration Service routes. See the [current service inventory](../task11b/README.md) for ownership and verification.

The dark header keeps the launcher, quick search, account and help in the same location across applications. A mobile navigation drawer replaces the desktop rail. The rail links to five console destinations, management and the user's pins. The center of Home introduces discovery, three capability groups, previous visits and favorites. Organization Overview has a separate URL for inventory and account context.

The catalog, launcher and quick search share the [application registry](../../client/lib/console-registry.ts). Each record has a stable identifier, URL, name, icon, aliases, capability group, description, availability and any administrative visibility condition. The shell derives administrative visibility from the verified session response. Backend authorization remains responsible for every protected operation.

The [search providers](../../client/lib/console-search.ts) rank local destinations and actions synchronously. The overlay starts a cancellable, debounced passage request for terms of two or more characters. The results page accepts an explicit query, filters by type, supports source and relevance order, and inspects passages. Sending a question to Assistant opens a draft. Typing in discovery does not invoke a model.

## Route map

All paths below are relative to `/workspace`. Existing application paths are preserved.

| Destination | Route | Working interface |
|---|---|---|
| Console Home | root | Discovery, quick actions, capability groups, recent visits and pins |
| All Applications | `apps` | Search, category navigation, availability, launch and pin |
| Organization Overview | `overview` | Account context, session library and verified Evaluation allowance when supplied |
| Recent Activity and Favorites | `recent`, `favorites` | Workspace-scoped application and document links |
| Enterprise Search | `search` | Query URL, passage inspection, source context, filters and a handoff to Assistant |
| Document Intelligence | `documents` | Library, type and text filters, file selection and drop, original downloads, source passages, pinning and confirmed removal from the local list |
| Knowledge Explorer | `knowledge` | Packages, source documents, relationships, audit, OKF import and lifecycle operations where the service permits |
| Axios Assistant | `assistant` | History, conversation detail, drafts, document/text context, model and mode controls, citations, tool results, copy and feedback |
| Intelligence and Voice | `intelligence`, `voice` | Cited reasoning through the gateway, browser transcript playback and handoff |
| Industrial operations | `maintenance`, `compliance` | Findings, evidence, rule inspection and authorized analysis forms |
| Investigations and Telemetry | `investigations`, `telemetry` | Searchable Evaluation fixtures with inspectors and related destinations |
| Workspace management | `integrations`, `issues`, `settings` | Connector reference and Evaluation selections, local request creation and resolution, identity, dark appearance and density |
| Administration | `admin`, `catalog` | Verified organizational management and technical reference. Evaluation deep links show access restrictions |

## Data and integration boundaries

- The checked-in retrieval endpoint accepts a tenant header or defaults to a shared tenant. Protected retrieval, ingestion, knowledge and industrial workflows require a deployment whose gateway enforces identity and tenancy. `NEXT_PUBLIC_SCOPED_GATEWAY=true` advertises that deployment capability to the UI. The flag itself provides no authorization.
- The authenticated Assistant retains its user-scoped bearer-token contract. Organization directory reads, directory changes and broadcasts require a tenant-authorized gateway and backend permission checks. A scoped notification feed is shown only when its prerequisites are available.
- Preview passages and packages come from existing Evaluation fixtures. New local files receive a file handle and metadata. They acquire an ingestion state only following a gateway receipt. Local file handles and the session document list expire on reload. Source previews use available original files or actual passages.
- The repository has upload and per-document endpoints but lacks an authorized organization-wide document inventory. Connection activation, live telemetry, live investigations, voice transcription and organization-wide activity reporting also need backend contracts.
- Issue records are explicitly device-local. Evaluation connector selections do not establish connections. Pins, recent visits and appearance preferences use keys scoped to the identity and workspace. Legacy unscoped browser records have no reliable ownership information and are excluded.
- Account and Evaluation validation, registration, OTP and SSO continue to use their existing services. Existing login controls retain their mobile sign-in restriction. The mobile screenshots cover an authenticated session resized to the mobile viewport.

## Visual evidence

The original working tree was captured through the existing Evaluation login before modifying application source. [Original Overview](screenshots/before-home-1440.png) · [Original document library](screenshots/before-documents-1440.png) · [Research and original route inventory](reference-and-route-audit.md)

| Final Evaluation surface | 1920 × 1080 | 1440 × 900 | 1280 × 800 | 390 × 844 |
|---|---|---|---|---|
| Console Home | [PNG](screenshots/after-home-1920.png) | [PNG](screenshots/after-home-1440.png) | [PNG](screenshots/after-home-1280.png) | [PNG](screenshots/after-home-390.png) |
| All Applications | [PNG](screenshots/after-apps-1920.png) | [PNG](screenshots/after-apps-1440.png) | [PNG](screenshots/after-apps-1280.png) | [PNG](screenshots/after-apps-390.png) |
| Application launcher | [PNG](screenshots/after-launcher-1920.png) | [PNG](screenshots/after-launcher-1440.png) | [PNG](screenshots/after-launcher-1280.png) | [PNG](screenshots/after-launcher-390.png) |
| Universal Search | [PNG](screenshots/after-discovery-1920.png) | [PNG](screenshots/after-discovery-1440.png) | [PNG](screenshots/after-discovery-1280.png) | [PNG](screenshots/after-discovery-390.png) |
| Organization Overview | [PNG](screenshots/after-overview-1920.png) | [PNG](screenshots/after-overview-1440.png) | [PNG](screenshots/after-overview-1280.png) | [PNG](screenshots/after-overview-390.png) |
| Document Intelligence | [PNG](screenshots/after-documents-1920.png) | [PNG](screenshots/after-documents-1440.png) | [PNG](screenshots/after-documents-1280.png) | [PNG](screenshots/after-documents-390.png) |
| Enterprise Search | [PNG](screenshots/after-search-1920.png) | [PNG](screenshots/after-search-1440.png) | [PNG](screenshots/after-search-1280.png) | [PNG](screenshots/after-search-390.png) |
| Axios Assistant | [PNG](screenshots/after-assistant-1920.png) | [PNG](screenshots/after-assistant-1440.png) | [PNG](screenshots/after-assistant-1280.png) | [PNG](screenshots/after-assistant-390.png) |
| Knowledge Explorer | [PNG](screenshots/after-knowledge-1920.png) | [PNG](screenshots/after-knowledge-1440.png) | [PNG](screenshots/after-knowledge-1280.png) | [PNG](screenshots/after-knowledge-390.png) |
| Maintenance | [PNG](screenshots/after-maintenance-1920.png) | [PNG](screenshots/after-maintenance-1440.png) | [PNG](screenshots/after-maintenance-1280.png) | [PNG](screenshots/after-maintenance-390.png) |
| Settings | [PNG](screenshots/after-settings-1920.png) | [PNG](screenshots/after-settings-1440.png) | [PNG](screenshots/after-settings-1280.png) | [PNG](screenshots/after-settings-390.png) |

The comparison shows the old permanent application list and health dashboard giving way to workspace navigation, application discovery and record inspection. The launcher groups destinations like a service selector. Document and knowledge workspaces use filtered records with adjacent evidence, following the resource-oriented patterns described in the reference review.

## Modified file inventory

| Area | Files created, updated or retired by this work |
|---|---|
| Authentication and gateway | `client/app/login/page.tsx`, `client/app/auth/callback/page.tsx`, `client/lib/auth.ts`, `client/lib/api.ts`, `client/lib/workspace-return.ts` |
| Console routing and design | `client/app/workspace/layout.tsx`, `console.css`, `page.tsx` and the `page.tsx` file for each named route in the table above |
| Data and discovery | `client/lib/console-registry.ts`, `console-search.ts`, `console-api.ts`, `corpus-store.ts` |
| Shared workspace components | `client/components/workspace/` contains the updated Sidebar, TopNav, AttachedSearchBar and NotificationBell, and the new ConsoleContext, ConsoleDialog, ConsoleUI, RecordBrowser, SavedResources and Operations components |
| Replaced implementations | Removed the duplicate SearchModal, illustrative KnowledgeGraphVisualizer, DocumentViewerModal and OriginalDocumentViewer. The record inspector, original-file previews, and shared discovery dialog cover these workflows |
| Public and shared lint repairs | `client/components/ui/FloatingAssistantWidget.tsx`, `ThemeToggle.tsx`, `client/sections/HeroSection.tsx` and `ValuePropositionSection.tsx`. Changes address hydration, derived typing-animation text and TypeScript inference |
| Evidence | This report, the reference and route audit, the [Chrome verification script](qa/browser.mjs), and the linked PNG captures |

Existing unrelated working-tree edits predate this work. The inventory above describes the redesign and its lint repairs.

## Verification

| Check | Result |
|---|---|
| TypeScript | `tsc --noEmit` passed. The production build also checked types. |
| ESLint | Full-client check passed with zero errors and 109 warnings. Rules and ignores remained intact. |
| Production build | Next.js 16.2.10 generated 56 static pages. The root metadata configuration emitted a `metadataBase` warning. |
| Browser | Desktop Chrome, disposable profile, real Evaluation login, production server and existing offline fallback. No uncaught runtime exceptions during the interaction suite. |
| Layout | Eleven surfaces captured at each of four viewport sizes. The main content had no horizontal overflow at those sizes. Two baseline images and 44 final images have verified pixel dimensions. |
| Discovery and navigation | Opened the launcher and mobile drawer, dismissed with Escape, invoked Ctrl+K, entered a query, moved selection with an arrow key and opened a result with Enter. Category filtering, document links and full results were exercised. |
| Resources and account boundaries | Pinned an application and a document, checked recent activity, added a text file and verified its original download, created a local request, changed density, selected a preview connector, and tested direct access restrictions on admin and service-directory routes. |
| Session return | Signed out, requested a document deep link and signed in through Evaluation again. The requested document opened and the new guest's favorites were empty. |

The local auth gateway and direct auth service refused the Evolution token request, exercising the application's existing offline login path. The local server also returned 404 for the deployment-only Vercel Analytics script. No organizational credentials were supplied. Organizational sign-in, SSO, live administration, permission-denied responses from a deployed tenant gateway, real ingestion, retrieval, reasoning and industrial analyses were not exercised end to end.

The browser script uses Node's built-in WebSocket client and an isolated Chrome profile. Run `node docs/console/qa/browser.mjs after` against a running local console. `QA_ORIGIN` selects the server, and `CHROME_PATH` selects the Chrome executable. The suite writes only to its temporary browser profile and screenshot directory.
