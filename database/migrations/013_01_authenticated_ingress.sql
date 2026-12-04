BEGIN;

INSERT INTO governance.rate_limit_policies (category, max_requests, seconds)
VALUES ('authenticated_edge', 3600, 60)
ON CONFLICT (category) DO NOTHING;

COMMIT;
