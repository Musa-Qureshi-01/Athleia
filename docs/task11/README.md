# Task 11 workspace services

Voice, Issues & Requests and Notification Center run through the scoped Axios gateway. PostgreSQL holds durable records. Redis supplies the existing rate limiter and short-lived realtime room bindings. Offline Evaluation remains a browser-only preview.

## Voice

The loopback speech worker runs faster-whisper 1.2.1 with an explicitly provisioned local model, bounded CPU concurrency and audio size and duration limits. It does not persist audio. Push-to-talk provides an editable transcript and local browser playback. Optional realtime transport uses LiveKit, Deepgram, ElevenLabs and Silero VAD. See the [realtime provider setup](voice-providers.md).

The gateway routes Voice through existing authorization, query budgets, retrieval and Assistant reasoning. Temporary spoken turns pass only bounded conversation context and are not saved. Saved sessions reuse Assistant messages and citations. The default retention is off. Saved sessions expire after the selected 7 or 30 days and can be deleted early. The index worker prunes expired transcripts in bounded batches.

## Issues and Requests

Issues support status and priority filters, text search, membership-checked assignment, comments, document attachments and an activity timeline. References use existing asset, maintenance, compliance, document and Assistant evidence identifiers. Source permission loss also hides the dependent issue and its activity. Assistant-linked issues are private. The Assistant generates a reviewed draft link, and the integration runner can execute `create_issue` only after its existing exact-argument approval workflow.

## Notifications

Document indexing, compliance assessments, maintenance anomaly findings, workflow approvals, source synchronization failures, memberships and issue assignments emit persisted recipient-scoped events. Event and recipient deduplication is transactional with the producing record. The Console shows unread counts, read state, event preferences and email delivery history. Issue reassignment and revocation affect subsequent visibility.

In-app is enabled without external credentials. To enable optional email, set `AXIOS_NOTIFICATION_EMAIL_ENABLED=1` in the Axios runtime, provision `AXIOS_SMTP_HOST`, `AXIOS_SMTP_FROM` and optional `AXIOS_SMTP_PORT` (default 465), `AXIOS_SMTP_USER` and `AXIOS_SMTP_PASSWORD` for the worker, then opt in from Notification Center. The worker uses implicit TLS, fenced PostgreSQL leases and up to five attempts with increasing backoff. It rechecks active membership and notification preferences before delivery and sends a generic inbox prompt. SMTP server acceptance may be duplicated if the worker stops after submission and before its database acknowledgement. External connected-channel delivery remains unavailable.

## API contracts

All user endpoints inherit WorkOS session and selected workspace authorization. The internal realtime turn endpoint additionally requires the private Voice service credential and a live room binding.

| Path under `/api/v1` | Methods and contract |
| --- | --- |
| `voice/status`, `voice/transcribe` | GET speech readiness. POST audio/wav, webm, ogg or mp4 up to 3 MiB |
| `voice/preferences` | GET, PUT retention days |
| `voice/sessions`, `voice/sessions/{id}` | GET, POST session list and creation. GET or DELETE individual transcripts |
| `voice/answer` | POST question, optional saved session, optional prior question. Requires UUID idempotency key |
| `voice/rtc/status`, `voice/rtc`, `voice/rtc/{id}` | GET realtime readiness. POST room token. DELETE room binding |
| `issues`, `issues/assignees` | GET filtered list or active assignable members. POST issue with a UUID request key |
| `issues/{id}`, `issues/{id}/comments` | GET details. PATCH with expected revision. POST comment with UUID request key |
| `notifications`, `notifications/preferences` | GET scoped inbox and unread count. GET or PUT event and email preferences |
| `notifications/{id}/read`, `notifications/read-all` | PATCH one or POST all visible read markers |

## Database operations

Apply `012_01_workspace_services.sql` and `012_02_notification_delivery.sql` in order after Task 10. Both are additive, transactional and bound lock acquisition to five seconds. Keep either schema during application rollback to preserve history. Back up the schemas together with the core Axios authority. See the [master ERD](../database/master-erd.md) and [ownership matrix](../database/ownership.md).

## Local speech measurements

On the workstation, the isolated faster-whisper worker transcribed four synthetic Windows speech recordings with the CPU tiny.en model, weights hash prefix `1a5afae06a4d`. Times were 2,770 ms for the first utterance and 664, 591 and 587 ms for the next three. Two transcripts formatted spoken numbers as digits. Raw whitespace-token word error rate was 5/29. Normalizing the two expected number forms gave 0/26 edits. This corpus tests the local path and supplies no estimate for real operators, noisy equipment rooms or the realtime providers.

## Regression results

The foundation, WorkOS, ingestion and retrieval suites finished with 56 passed and 9 skipped. The workspace service tests exercised cross-tenant isolation, scoped issue assignment, duplicate comments, concurrent revision checks, notification deduplication and muting, transcript consent and pruning, and temporary SMTP failure, lease expiry and opt-out. SMTP tests used an in-process delivery double. The Console production build and targeted lint passed.
