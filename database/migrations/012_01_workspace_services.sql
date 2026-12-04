BEGIN;
SET LOCAL lock_timeout='5s';
CREATE SCHEMA voice;
CREATE SCHEMA issues;
CREATE SCHEMA notify;
REVOKE ALL ON SCHEMA voice,issues,notify FROM PUBLIC;
GRANT USAGE ON SCHEMA voice,issues,notify TO axios_runtime;

CREATE TABLE voice.preferences (
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, owner_id uuid NOT NULL REFERENCES identity.principals,
 retain_days smallint NOT NULL DEFAULT 0 CHECK(retain_days IN (0,7,30)),
 PRIMARY KEY(tenant_id,workspace_id,owner_id),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id)
);
CREATE TABLE voice.sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, workspace_id uuid NOT NULL,
 owner_id uuid NOT NULL REFERENCES identity.principals, conversation_id uuid NOT NULL UNIQUE,
 consent_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 FOREIGN KEY(tenant_id,workspace_id,conversation_id) REFERENCES knowledge.conversations(tenant_id,workspace_id,id) ON DELETE CASCADE,
 CHECK(expires_at<=consent_at+interval '30 days')
);
CREATE INDEX voice_expiry ON voice.sessions(expires_at);
ALTER TABLE voice.preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice.sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY voice_pref ON voice.preferences TO axios_runtime USING(
 owner_id=identity.actor() AND knowledge.in_scope(tenant_id,workspace_id));
CREATE POLICY voice_owner ON voice.sessions TO axios_runtime USING(
 owner_id=identity.actor() AND knowledge.in_scope(tenant_id,workspace_id))
 WITH CHECK(owner_id=identity.actor() AND knowledge.in_scope(tenant_id,workspace_id)
 AND EXISTS(SELECT FROM knowledge.conversations c WHERE c.id=conversation_id AND c.owner_id=identity.actor()));
GRANT SELECT, INSERT, UPDATE(retain_days) ON voice.preferences TO axios_runtime;
GRANT SELECT, INSERT ON voice.sessions TO axios_runtime;
CREATE OR REPLACE FUNCTION knowledge.own_chat(c uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM knowledge.conversations WHERE id=c AND owner_id=identity.actor() AND NOT archived
 AND knowledge.in_scope(tenant_id,workspace_id)
 AND NOT EXISTS(SELECT FROM voice.sessions v WHERE v.conversation_id=c AND v.expires_at<=now()))
$$;
CREATE FUNCTION voice.prune(limit_count integer DEFAULT 20) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ids uuid[];
BEGIN
 SELECT array_agg(s.conversation_id) INTO ids FROM (
   SELECT conversation_id FROM voice.sessions WHERE expires_at<=now() ORDER BY expires_at
   LIMIT greatest(1,least(limit_count,50)) FOR UPDATE SKIP LOCKED
 ) s;
 DELETE FROM knowledge.citations x USING knowledge.messages m WHERE x.message_id=m.id AND m.conversation_id=any(ids);
 DELETE FROM knowledge.messages WHERE conversation_id=any(ids);
 DELETE FROM knowledge.conversations WHERE id=any(ids);
 RETURN coalesce(cardinality(ids),0);
END $$;
REVOKE ALL ON FUNCTION voice.prune(integer) FROM PUBLIC;
GRANT USAGE ON SCHEMA voice TO axios_index_worker;
GRANT EXECUTE ON FUNCTION voice.prune(integer) TO axios_index_worker;
CREATE FUNCTION voice.expire_session(target uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE voice.sessions SET expires_at=least(now(),expires_at)
 WHERE id=target AND owner_id=identity.actor() AND knowledge.in_scope(tenant_id,workspace_id);
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION voice.expire_session(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION voice.expire_session(uuid) TO axios_runtime;

CREATE TABLE issues.tickets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, workspace_id uuid NOT NULL,
 reporter uuid NOT NULL DEFAULT identity.actor() REFERENCES identity.principals,
 assignee uuid REFERENCES identity.principals, request_key uuid NOT NULL,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
 details text NOT NULL CHECK(length(details)<=6000),
 priority text NOT NULL CHECK(priority IN ('low','normal','high','critical')),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','resolved','closed')),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 private boolean NOT NULL DEFAULT false,
 asset_id uuid, attachment_id uuid,
 compliance_id uuid, maintenance_id uuid, message_id uuid REFERENCES knowledge.messages(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,workspace_id,id), UNIQUE(tenant_id,workspace_id,reporter,request_key),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id),
 FOREIGN KEY(tenant_id,workspace_id,asset_id) REFERENCES assets.registry(tenant_id,workspace_id,id),
 FOREIGN KEY(tenant_id,workspace_id,attachment_id) REFERENCES knowledge.versions(tenant_id,workspace_id,id),
 FOREIGN KEY(tenant_id,workspace_id,compliance_id) REFERENCES compliance.assessments(tenant_id,workspace_id,id) ON DELETE SET NULL (compliance_id),
 FOREIGN KEY(maintenance_id) REFERENCES maintenance.assessments(id),
 CHECK(message_id IS NULL OR private), CHECK(NOT private OR assignee IS NULL OR assignee=reporter)
);
CREATE INDEX ticket_scope ON issues.tickets(tenant_id,workspace_id,updated_at DESC,id);
CREATE TABLE issues.comments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, workspace_id uuid NOT NULL,
 issue_id uuid NOT NULL, author uuid NOT NULL DEFAULT identity.actor() REFERENCES identity.principals,
 request_key uuid NOT NULL, body text NOT NULL CHECK(length(body) BETWEEN 1 AND 4000),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(issue_id,author,request_key),
 FOREIGN KEY(tenant_id,workspace_id,issue_id) REFERENCES issues.tickets(tenant_id,workspace_id,id)
);
CREATE INDEX issue_comments ON issues.comments(issue_id,created_at,id);
CREATE TABLE issues.activity (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,
 issue_id uuid NOT NULL, actor_id uuid NOT NULL REFERENCES identity.principals,
 kind text NOT NULL, previous_status text, current_status text,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,workspace_id,issue_id) REFERENCES issues.tickets(tenant_id,workspace_id,id)
);
CREATE INDEX issue_timeline ON issues.activity(issue_id,id DESC);
ALTER TABLE issues.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE issues.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE issues.activity ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION issues.visible_links(asset uuid,attachment uuid,compliance_ref uuid,maintenance_ref uuid,message_ref uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT (asset IS NULL OR EXISTS(SELECT FROM assets.registry a WHERE a.id=asset))
 AND (attachment IS NULL OR knowledge.visible_version(attachment))
 AND (compliance_ref IS NULL OR EXISTS(SELECT FROM compliance.assessments a WHERE a.id=compliance_ref))
 AND (maintenance_ref IS NULL OR EXISTS(SELECT FROM maintenance.assessments a WHERE a.id=maintenance_ref))
 AND (message_ref IS NULL OR knowledge.message_safe(message_ref))
$$;
REVOKE ALL ON FUNCTION issues.visible_links(uuid,uuid,uuid,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION issues.visible_links(uuid,uuid,uuid,uuid,uuid) TO axios_runtime;
CREATE POLICY issue_read ON issues.tickets FOR SELECT TO axios_runtime USING(
 knowledge.in_scope(tenant_id,workspace_id) AND (NOT private OR reporter=identity.actor())
 AND issues.visible_links(asset_id,attachment_id,compliance_id,maintenance_id,message_id));
CREATE POLICY issue_insert ON issues.tickets FOR INSERT TO axios_runtime WITH CHECK(
 knowledge.in_scope(tenant_id,workspace_id) AND reporter=identity.actor() AND access.allowed('documents.upload')
 AND issues.visible_links(asset_id,attachment_id,compliance_id,maintenance_id,message_id));
CREATE POLICY issue_update ON issues.tickets FOR UPDATE TO axios_runtime USING(
 knowledge.in_scope(tenant_id,workspace_id) AND (NOT private OR reporter=identity.actor())
 AND (reporter=identity.actor() OR assignee=identity.actor() OR access.allowed('organization.manage'))
 AND issues.visible_links(asset_id,attachment_id,compliance_id,maintenance_id,message_id));
CREATE POLICY comment_read ON issues.comments FOR SELECT TO axios_runtime USING(
 EXISTS(SELECT FROM issues.tickets t WHERE t.id=issue_id));
CREATE POLICY comment_write ON issues.comments FOR INSERT TO axios_runtime WITH CHECK(
 author=identity.actor() AND access.allowed('documents.upload') AND EXISTS(SELECT FROM issues.tickets t WHERE t.id=issue_id));
CREATE POLICY activity_read ON issues.activity FOR SELECT TO axios_runtime USING(
 EXISTS(SELECT FROM issues.tickets t WHERE t.id=issue_id));
GRANT SELECT,INSERT ON issues.tickets,issues.comments TO axios_runtime;
GRANT UPDATE(status,assignee,priority,revision,updated_at) ON issues.tickets TO axios_runtime;
GRANT SELECT ON issues.activity TO axios_runtime;

CREATE FUNCTION issues.assignable(candidate uuid DEFAULT NULL)
RETURNS TABLE(id uuid,email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.id,p.email FROM identity.principals p
 WHERE p.active AND (candidate IS NULL OR p.id=candidate)
 AND (p.id=identity.actor() OR (access.allowed('organization.manage') AND EXISTS(
   SELECT FROM organizations.memberships m JOIN tenancy.tenants t ON t.organization_id=m.organization_id
   WHERE t.id=tenancy.selected() AND m.principal_id=p.id AND m.active)))
 ORDER BY p.email,p.id LIMIT 100
$$;
REVOKE ALL ON FUNCTION issues.assignable(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION issues.assignable(uuid) TO axios_runtime;

CREATE FUNCTION issues.activity_log() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ticket uuid; action text; before_status text; after_status text;
BEGIN
 IF TG_TABLE_NAME='comments' THEN ticket:=NEW.issue_id; action:='comment';
 ELSE
   ticket:=NEW.id;
   after_status:=NEW.status;
   IF TG_OP='INSERT' THEN action:='created';
   ELSIF NEW.revision=OLD.revision THEN RETURN NEW;
   ELSE action:='updated'; before_status:=OLD.status;
   END IF;
 END IF;
 INSERT INTO issues.activity(tenant_id,workspace_id,issue_id,actor_id,kind,previous_status,current_status)
 VALUES(NEW.tenant_id,NEW.workspace_id,ticket,identity.actor(),action,before_status,after_status);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION issues.activity_log() FROM PUBLIC;
CREATE TRIGGER ticket_activity AFTER INSERT OR UPDATE ON issues.tickets FOR EACH ROW EXECUTE FUNCTION issues.activity_log();
CREATE TRIGGER comment_activity AFTER INSERT ON issues.comments FOR EACH ROW EXECUTE FUNCTION issues.activity_log();

CREATE TABLE notify.preferences (
 tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,recipient uuid NOT NULL REFERENCES identity.principals,
 muted text[] NOT NULL DEFAULT '{}',PRIMARY KEY(tenant_id,workspace_id,recipient),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id)
);
CREATE TABLE notify.inbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,
 recipient uuid NOT NULL REFERENCES identity.principals,
 kind text NOT NULL CHECK(kind IN ('ingestion','compliance','maintenance','approval','integration','membership','assignment')),
 severity text NOT NULL CHECK(severity IN ('info','warning','high')),
 subject_id uuid NOT NULL, event_key text NOT NULL, delivered_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz,
 UNIQUE (tenant_id,workspace_id,recipient,event_key),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id)
);
CREATE INDEX notify_owner ON notify.inbox(tenant_id,workspace_id,recipient,delivered_at DESC,id);
ALTER TABLE notify.preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notify.inbox ENABLE ROW LEVEL SECURITY;
CREATE POLICY notify_preferences ON notify.preferences TO axios_runtime USING(
 recipient=identity.actor() AND knowledge.in_scope(tenant_id,workspace_id));
CREATE POLICY inbox_visibility ON notify.inbox TO axios_runtime USING(
 recipient=identity.actor() AND knowledge.in_scope(tenant_id,workspace_id) AND (
   CASE kind
    WHEN 'ingestion' THEN knowledge.visible_version(subject_id)
    WHEN 'compliance' THEN EXISTS(SELECT FROM compliance.assessments a WHERE a.id=subject_id)
    WHEN 'maintenance' THEN EXISTS(SELECT FROM maintenance.assessments a WHERE a.id=subject_id)
    WHEN 'approval' THEN EXISTS(SELECT FROM integrations.runs r WHERE r.id=subject_id)
    WHEN 'integration' THEN EXISTS(SELECT FROM knowledge.sources s WHERE s.id=subject_id)
    WHEN 'assignment' THEN EXISTS(SELECT FROM issues.tickets t WHERE t.id=subject_id AND t.assignee=identity.actor())
    ELSE true
   END
 ));
GRANT SELECT,INSERT,UPDATE(muted) ON notify.preferences TO axios_runtime;
GRANT SELECT,UPDATE(read_at) ON notify.inbox TO axios_runtime;

CREATE FUNCTION notify.enqueue(t uuid,w uuid,p uuid,k text,level text,subject uuid,dedupe text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 INSERT INTO notify.inbox(tenant_id,workspace_id,recipient,kind,severity,subject_id,event_key)
 SELECT t,w,p,k,level,subject,dedupe WHERE p IS NOT NULL
 AND NOT EXISTS(SELECT FROM notify.preferences x WHERE (x.tenant_id,x.workspace_id,x.recipient)=(t,w,p) AND k=any(x.muted))
 ON CONFLICT DO NOTHING
$$;
REVOKE ALL ON FUNCTION notify.enqueue(uuid,uuid,uuid,text,text,uuid,text) FROM PUBLIC;
CREATE FUNCTION notify.domain_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p uuid; tenant uuid; workspace uuid;
BEGIN
 CASE TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME
 WHEN 'knowledge.jobs' THEN
   IF NEW.operation='index' AND NEW.state='succeeded' AND OLD.state IS DISTINCT FROM NEW.state THEN
     SELECT creator INTO p FROM knowledge.versions WHERE id=NEW.version_id;
     PERFORM notify.enqueue(NEW.tenant_id,NEW.workspace_id,p,'ingestion','info',NEW.version_id,'index:'||NEW.id);
   END IF;
 WHEN 'compliance.assessments' THEN
   PERFORM notify.enqueue(NEW.tenant_id,NEW.workspace_id,identity.actor(),'compliance','info',NEW.id,'compliance:'||NEW.id);
 WHEN 'maintenance.assessments' THEN
   IF NEW.assessment='anomaly' THEN
     PERFORM notify.enqueue(NEW.tenant_id,NEW.workspace_id,identity.actor(),'maintenance','warning',NEW.id,'anomaly:'||NEW.id);
   END IF;
 WHEN 'integrations.runs' THEN
   IF NEW.state='awaiting_approval' AND OLD.state IS DISTINCT FROM NEW.state THEN
     PERFORM notify.enqueue(NEW.tenant_id,NEW.workspace_id,NEW.owner_id,'approval','info',NEW.id,'approval:'||NEW.id||':'||NEW.next_step);
   END IF;
 WHEN 'knowledge.sources' THEN
   IF NEW.state='failed' AND OLD.state IS DISTINCT FROM NEW.state THEN
     PERFORM notify.enqueue(NEW.tenant_id,NEW.workspace_id,NEW.owner_id,'integration','warning',NEW.id,'source-error:'||NEW.id||':'||NEW.updated_at);
   END IF;
 WHEN 'issues.tickets' THEN
   IF NEW.assignee IS DISTINCT FROM OLD.assignee THEN
     PERFORM notify.enqueue(NEW.tenant_id,NEW.workspace_id,NEW.assignee,'assignment','info',NEW.id,'assignment:'||NEW.id||':'||NEW.revision);
   END IF;
 WHEN 'organizations.memberships' THEN
   IF NEW.active THEN
     SELECT t.id,w.id INTO tenant,workspace FROM tenancy.tenants t JOIN tenancy.workspaces w ON w.tenant_id=t.id
     WHERE t.organization_id=NEW.organization_id ORDER BY w.created_at,w.id LIMIT 1;
     IF workspace IS NOT NULL THEN
       PERFORM notify.enqueue(tenant,workspace,NEW.principal_id,'membership','info',NEW.organization_id,'membership:'||NEW.organization_id);
     END IF;
   END IF;
 ELSE NULL;
 END CASE;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION notify.domain_event() FROM PUBLIC;
CREATE TRIGGER index_notice AFTER UPDATE OF state ON knowledge.jobs FOR EACH ROW EXECUTE FUNCTION notify.domain_event();
CREATE TRIGGER compliance_notice AFTER INSERT ON compliance.assessments FOR EACH ROW EXECUTE FUNCTION notify.domain_event();
CREATE TRIGGER maintenance_notice AFTER INSERT ON maintenance.assessments FOR EACH ROW EXECUTE FUNCTION notify.domain_event();
CREATE TRIGGER approval_notice AFTER UPDATE OF state ON integrations.runs FOR EACH ROW EXECUTE FUNCTION notify.domain_event();
CREATE TRIGGER source_notice AFTER UPDATE OF state ON knowledge.sources FOR EACH ROW EXECUTE FUNCTION notify.domain_event();
CREATE TRIGGER assignment_notice AFTER UPDATE OF assignee ON issues.tickets FOR EACH ROW EXECUTE FUNCTION notify.domain_event();
CREATE TRIGGER membership_notice AFTER INSERT ON organizations.memberships FOR EACH ROW EXECUTE FUNCTION notify.domain_event();
COMMIT;
