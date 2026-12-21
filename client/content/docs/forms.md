# Forms service

The separately launched auth application handles website demo, contact and career submissions. Live workspace sign-in runs through the gateway's identity modules.

## Follow a submission

A permitted website form passes through the gateway proxy over HTTP. The forms router validates its payload, inserts an inquiry in the application database and commits before acknowledging the submission. Treat these records as personal data.

The [evaluation form](/docs/quickstart) has a different path. A gateway module records intake and returns a receipt. The browser starts a local preview only after success. The receipt grants no organizational membership.

## Configure storage

The launcher uses `shared/auth/app/main.py`. Configure `AUTH_DATABASE_URL` and the corresponding private service key. SQLite initialization runs for SQLite configurations. Provision the form tables and limited insert privileges before using PostgreSQL. If a submission fails, check upstream health and table access independently of [WorkOS](/docs/identity).
