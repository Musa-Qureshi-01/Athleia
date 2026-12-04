BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE notify.preferences ADD COLUMN email_enabled boolean NOT NULL DEFAULT false;
GRANT UPDATE(email_enabled) ON notify.preferences TO axios_runtime;

CREATE TABLE notify.deliveries (
 inbox_id uuid PRIMARY KEY REFERENCES notify.inbox(id) ON DELETE CASCADE,
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','sending','sent','failed','cancelled')),
 attempts smallint NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 next_at timestamptz NOT NULL DEFAULT now(),
 lease uuid,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX delivery_work ON notify.deliveries(next_at,inbox_id) WHERE state IN ('queued','sending');
ALTER TABLE notify.deliveries ENABLE ROW LEVEL SECURITY;
CREATE POLICY delivery_read ON notify.deliveries FOR SELECT TO axios_runtime USING (
 EXISTS(SELECT FROM notify.inbox n WHERE n.id=inbox_id)
);
GRANT SELECT ON notify.deliveries TO axios_runtime;

CREATE FUNCTION notify.schedule_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO notify.deliveries(inbox_id)
 SELECT NEW.id FROM notify.preferences p
 WHERE (p.tenant_id,p.workspace_id,p.recipient)=(NEW.tenant_id,NEW.workspace_id,NEW.recipient)
 AND p.email_enabled;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION notify.schedule_email() FROM PUBLIC;
CREATE TRIGGER email_delivery AFTER INSERT ON notify.inbox FOR EACH ROW EXECUTE FUNCTION notify.schedule_email();

CREATE FUNCTION notify.claim_email() RETURNS TABLE(id uuid,token uuid)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 WITH candidate AS (
   SELECT d.inbox_id,
     CASE WHEN d.attempts=5 THEN 'failed'
          WHEN n.delivered_at<now()-interval '2 days' THEN 'cancelled'
          ELSE 'sending' END AS outcome
   FROM notify.deliveries d JOIN notify.inbox n ON n.id=d.inbox_id
   WHERE d.state IN ('queued','sending') AND d.next_at<=now()
   ORDER BY d.next_at,d.inbox_id LIMIT 1 FOR UPDATE OF d SKIP LOCKED
 ), claimed AS (
   UPDATE notify.deliveries d SET state=c.outcome,
   attempts=d.attempts+(c.outcome='sending')::integer,
   lease=CASE WHEN c.outcome='sending' THEN gen_random_uuid() END,
   next_at=now()+interval '2 minutes',updated_at=now()
   FROM candidate c WHERE d.inbox_id=c.inbox_id RETURNING d.inbox_id,d.lease
 ) SELECT inbox_id,lease FROM claimed WHERE lease IS NOT NULL
$$;
CREATE FUNCTION notify.email_recipient(target uuid,token uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.email FROM notify.deliveries d JOIN notify.inbox n ON n.id=d.inbox_id
 JOIN notify.preferences f USING(tenant_id,workspace_id,recipient)
 JOIN identity.principals p ON p.id=n.recipient
 JOIN tenancy.tenants t ON t.id=n.tenant_id
 WHERE d.inbox_id=target AND d.lease=token AND d.state='sending' AND d.next_at>now()
 AND p.active AND f.email_enabled AND NOT n.kind=any(f.muted)
 AND (EXISTS(SELECT FROM organizations.memberships m JOIN organizations.organizations o ON o.id=m.organization_id
             WHERE m.organization_id=t.organization_id AND m.principal_id=p.id AND m.active AND o.active)
      OR EXISTS(SELECT FROM consumer.accounts a WHERE a.id=t.account_id AND a.principal_id=p.id AND a.status='active'))
$$;
CREATE FUNCTION notify.finish_email(target uuid,token uuid,result text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF result IS NULL OR result NOT IN ('sent','cancelled','retry','failed') THEN RETURN false; END IF;
 UPDATE notify.deliveries SET
 state=CASE WHEN result='retry' THEN CASE WHEN attempts=5 THEN 'failed' ELSE 'queued' END ELSE result END,
 lease=NULL, next_at=now()+make_interval(secs=>60*attempts*attempts),updated_at=now()
 WHERE inbox_id=target AND lease=token AND state='sending' AND next_at>now();
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION notify.claim_email(),notify.email_recipient(uuid,uuid),notify.finish_email(uuid,uuid,text) FROM PUBLIC;
GRANT USAGE ON SCHEMA notify TO axios_index_worker;
GRANT EXECUTE ON FUNCTION notify.claim_email(),notify.email_recipient(uuid,uuid),notify.finish_email(uuid,uuid,text) TO axios_index_worker;
COMMIT;
