# Axios Console design review

## Reference review before implementation

Foundry puts an organizational home, an application portal, recent resources and favorites within reach of application work. Its portal screenshot has a category index, application search, descriptions and a star on the row. Object Explorer separates finding a type from inspecting a record. Axios can use these interactions with a much smaller taxonomy. Custom application promotion and ontology authoring exceed the current product. [Portal screenshot inspected](https://www.palantir.com/docs/resources/foundry/getting-started/apps-portal.png) · [Orientation](https://www.palantir.com/docs/foundry/getting-started/orientation-and-nav) · [Carbon workspaces](https://www.palantir.com/docs/foundry/carbon/workspaces-overview) · [Explorer workflow](https://www.palantir.com/docs/foundry/object-explorer/getting-started) · [Explorer overview](https://www.palantir.com/docs/foundry/object-explorer/overview) · [Ontology navigation](https://www.palantir.com/docs/foundry/ontology-manager/navigation) · [Ontology applications](https://www.palantir.com/docs/foundry/ontology/applications/)

AWS gives the shell a persistent service selector and searches multiple content types. Recent services on Console Home reduce repeat navigation. Axios will share one registry between the launcher, catalog, shortcuts and search. Marketplace results, customizable monitoring widgets and an infrastructure service taxonomy would add noise. [Console](https://aws.amazon.com/console/) · [Features](https://aws.amazon.com/console/features/) · [User guide](https://docs.aws.amazon.com/awsconsolehelpdocs/latest/gsg/) · [Unified Search](https://docs.aws.amazon.com/awsconsolehelpdocs/latest/gsg/using-search.html) · [Services menu](https://docs.aws.amazon.com/awsconsolehelpdocs/latest/gsg/service-menu.html) · [Home widgets](https://docs.aws.amazon.com/awsconsolehelpdocs/latest/gsg/work-with-widgets.html) · [Home release](https://aws.amazon.com/about-aws/whats-new/2022/01/console-home-aws-management-console/)

Cloudflare’s account-home screenshot places the account name above resource tabs, search, starred filtering and a compact table. Its keyboard and unified-navigation releases keep account and product navigation connected. Axios will expose the verified account context, a consistent route back home and scoped resource actions. Traffic charts and account switching require data and membership contracts that Axios lacks. [Account Home screenshot inspected](https://developers.cloudflare.com/_astro/2025-03-26-account-home-updates.CcOsD1dD.png) · [Account hierarchy](https://developers.cloudflare.com/fundamentals/concepts/accounts-and-zones/) · [Account home](https://developers.cloudflare.com/changelog/post/2025-03-26-account-home-updates/) · [Keyboard shortcuts](https://developers.cloudflare.com/changelog/post/2026-05-04-keyboard-shortcuts/) · [Unified navigation](https://developers.cloudflare.com/changelog/post/2026-10-12-unified-dashboard-navigation/)

These observations use public material. The [Cloudflare dashboard](https://dash.cloudflare.com/) returned no authenticated interface, and the [AWS video](https://www.youtube.com/watch?v=i331jNgsL_4) could not be fetched. No signed-in competitor console was tested.

## Original route and feature inventory

| Route under /workspace | Existing behavior and limitation | New destination or treatment |
|---|---|---|
| root | Overview mixes shortcuts, Assistant input, gateway health, corpus and conversations | Console Home for discovery. Separate /overview for context and inventory |
| search | Hybrid/dense/sparse retrieval, result snippets, source preview, local fallback | Enterprise Search with explicit provenance and full discovery |
| documents | Browser corpus, search/type filter, drop/upload, preview and removal. Ingestion errors still simulate chunks | Library, selection, source inspection and truthful upload status |
| assistant | Conversation history/detail, chat, model/mode controls, context, citations, feedback. Some plugin switches cosmetic | Conversation workspace with explicit backend errors |
| knowledge | Package list, filters, import, lifecycle, audit and graph. Starts with fixtures and synthesizes missing source text | Package list and real relationship/details inspection |
| intelligence | Reasoning queries and citations with fabricated offline answer | Gateway reasoning and source evidence |
| maintenance, compliance | Findings, filters, analysis/scan, rule and record inspection. Defaults include invented scores/evidence | Evidence-first operational workspaces |
| investigations, telemetry | Static investigations, assets and traces | Isolated preview or unavailable live inventory |
| voice | Typed/recording simulation and browser speech synthesis | Browser playback, explicit availability for capture and reasoning |
| integrations | Local connector toggles, shared browser key | Configuration inventory and explicitly scoped evaluation preferences |
| issues | Create, filter, list local records | Clearly identified local workflow |
| settings | Theme, simulated policy sliders and mock admin fallback | Account details, preferences and verified administration entry |
| catalog | Technical service directory | Preserve deep link and distinguish technical reference from application catalog |
| admin | User list, role/status changes, delete, permission matrix and broadcast | Gate management with validated profile and retain server checks |
| new | — | /apps, /favorites, /recent, /overview |

The previous sidebar declared its own route groups. Top navigation and two search components had separate route indexes. The root layout validated sessions, then discarded the verified profile. Auth storage supplies only one context, with no membership enumeration. The local Evaluation token is an existing login feature. Unscoped corpus and issue storage cannot establish ownership of historical entries.

The gateway forwards requests. The checked-in retrieval search accepts a tenant header or a default tenant, and package search has no identity dependency. Attaching a bearer token to those endpoints alone cannot prove access. A deployed tenant-enforcing gateway remains a prerequisite for protected content. Platform discovery and clearly labeled sandbox resources can work independently.
