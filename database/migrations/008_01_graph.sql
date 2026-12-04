BEGIN;
SET LOCAL lock_timeout='5s';
CREATE SCHEMA graph;
REVOKE ALL ON SCHEMA graph FROM PUBLIC;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='axios_graph_worker') THEN CREATE ROLE axios_graph_worker NOLOGIN NOBYPASSRLS; END IF;
 IF EXISTS(SELECT FROM pg_roles WHERE rolname='axios_graph_worker' AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolcanlogin)) THEN RAISE EXCEPTION 'Unsafe graph worker role'; END IF;
END $$;
CREATE TABLE graph.sync (
 document_id uuid PRIMARY KEY REFERENCES knowledge.documents, revision bigint NOT NULL DEFAULT 1,
 applied bigint NOT NULL DEFAULT 0, token uuid, available_at timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0, last_error text, CHECK(applied<=revision));
CREATE INDEX sync_ready ON graph.sync(available_at,document_id) WHERE applied<revision AND attempts<8;
ALTER TABLE graph.sync ENABLE ROW LEVEL SECURITY;
CREATE TABLE graph.reviews (
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, chunk_id uuid NOT NULL, fact_id uuid NOT NULL,
 decision text NOT NULL CHECK(decision IN ('accepted','rejected')), reviewer uuid NOT NULL REFERENCES identity.principals,
 reviewed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(chunk_id,fact_id),
 FOREIGN KEY(tenant_id,workspace_id,chunk_id) REFERENCES knowledge.chunks(tenant_id,workspace_id,id) ON DELETE CASCADE);
ALTER TABLE graph.reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY visible_review ON graph.reviews FOR SELECT TO axios_runtime USING(knowledge.live_chunk(chunk_id));
CREATE FUNCTION graph.review(c uuid, f uuid, verdict text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM knowledge.require_writer();
 IF NOT knowledge.live_chunk(c) OR NOT(access.allowed('account.manage') OR access.allowed('organization.manage'))
 OR NOT EXISTS(SELECT FROM access.application_entitlements WHERE tenant_id=tenancy.selected() AND application='documents') THEN RAISE insufficient_privilege; END IF;
 INSERT INTO graph.reviews(tenant_id,workspace_id,chunk_id,fact_id,decision,reviewer)
 VALUES(tenancy.selected(),knowledge.space(),c,f,verdict,identity.actor())
 ON CONFLICT(chunk_id,fact_id) DO UPDATE SET decision=excluded.decision,reviewer=excluded.reviewer,reviewed_at=now();
 PERFORM governance.record('graph.relationship.reviewed',f::text);
END $$;
CREATE FUNCTION graph.enqueue(d uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 INSERT INTO graph.sync(document_id) VALUES(d) ON CONFLICT(document_id) DO UPDATE SET
 revision=graph.sync.revision+1,available_at=clock_timestamp(),token=NULL,attempts=0,last_error=NULL
$$;
CREATE FUNCTION graph.changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d uuid;
BEGIN
 IF TG_TABLE_SCHEMA='assets' THEN
 SELECT v.document_id INTO d FROM knowledge.entities e JOIN knowledge.chunks c ON c.id=e.evidence
 JOIN knowledge.versions v ON v.id=c.version_id WHERE e.id=NEW.entity_id;
 ELSE d:=NEW.id; END IF;
 IF d IS NOT NULL THEN PERFORM graph.enqueue(d); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER graph_document AFTER UPDATE ON knowledge.documents FOR EACH ROW WHEN
 ((OLD.active_version,OLD.active_generation,OLD.lifecycle) IS DISTINCT FROM (NEW.active_version,NEW.active_generation,NEW.lifecycle))
 EXECUTE FUNCTION graph.changed();
CREATE TRIGGER graph_asset AFTER INSERT ON assets.mentions FOR EACH ROW EXECUTE FUNCTION graph.changed();
INSERT INTO graph.sync(document_id) SELECT id FROM knowledge.documents WHERE active_version IS NOT NULL;
CREATE FUNCTION graph.claim() RETURNS TABLE(doc uuid,rev bigint,fence uuid) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 UPDATE graph.sync s SET token=gen_random_uuid(),available_at=clock_timestamp()+interval '5 minutes',attempts=attempts+1
 WHERE s.document_id=(SELECT document_id FROM graph.sync WHERE applied<revision AND attempts<8 AND available_at<=clock_timestamp()
 ORDER BY available_at,document_id LIMIT 1 FOR UPDATE SKIP LOCKED)
 RETURNING document_id,revision,token
$$;
CREATE FUNCTION graph.snapshot(d uuid,r bigint,f uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 WITH blocks AS MATERIALIZED (
 SELECT (b.ordinality-1)::int AS ref,b.item->>'kind' AS kind,(b.item->>'page')::int AS page,b.item ? 'image' AS has_image
 FROM knowledge.documents d0 JOIN knowledge.artifacts a0 ON a0.version_id=d0.active_version AND a0.generation=d0.active_generation
 CROSS JOIN LATERAL jsonb_array_elements(a0.structure->'blocks') WITH ORDINALITY b(item,ordinality)
 WHERE d0.id=d AND a0.kind='source-structure' AND d0.lifecycle='active')
 SELECT jsonb_build_object('document',x.id,'tenant',x.tenant_id,'workspace',x.workspace_id,'revision',r,'chunks',
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c.id,'version',c.version_id,'generation',c.generation,'page',c.page,
 'offset',c.start_offset,'section',c.section,'text',c.content,'block',c.source_ref,'kind',a.kind,
 'figures',coalesce((select jsonb_agg(ref) from (select ref from blocks where page=c.page and has_image order by ref limit 4) images),'[]'),
 'mentions',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,'asset',m.asset_id) order by e.name)
 FROM knowledge.entities e LEFT JOIN assets.mentions m ON m.entity_id=e.id WHERE e.evidence=c.id),'[]'),
 'legacy',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',l.id,'kind',l.kind,'confirmed',l.confirmed,'source',u.id,'target',v.id,
 'source_name',u.name,'target_name',v.name,'source_chunk',u.evidence,'target_chunk',v.evidence))
 FROM knowledge.edges l JOIN knowledge.entities u ON u.id=l.source_id JOIN knowledge.entities v ON v.id=l.target_id WHERE l.evidence=c.id),'[]'))
 ORDER BY c.ordinal) FROM knowledge.chunks c LEFT JOIN blocks a ON a.ref=c.source_ref
 WHERE c.version_id=x.active_version AND c.generation=x.active_generation AND x.lifecycle='active'),'[]'))
 FROM graph.sync s JOIN knowledge.documents x ON x.id=s.document_id WHERE (s.document_id,s.revision,s.token)=(d,r,f)
$$;
CREATE FUNCTION graph.renew(d uuid,r bigint,f uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 WITH held AS (UPDATE graph.sync SET available_at=clock_timestamp()+interval '5 minutes'
 WHERE (document_id,revision,token)=(d,r,f) AND available_at>clock_timestamp() RETURNING 1) SELECT EXISTS(SELECT FROM held)
$$;
CREATE FUNCTION graph.complete(d uuid,r bigint,f uuid,success boolean) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 UPDATE graph.sync SET applied=CASE WHEN success THEN r ELSE applied END,token=NULL,
 available_at=now()+make_interval(secs=>least(300,attempts*5)),last_error=CASE WHEN NOT success THEN 'projection_failed' END
 WHERE (document_id,revision,token)=(d,r,f)
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA graph FROM PUBLIC;
GRANT USAGE ON SCHEMA graph TO axios_runtime,axios_graph_worker;
GRANT SELECT ON graph.reviews TO axios_runtime;
GRANT EXECUTE ON FUNCTION graph.review(uuid,uuid,text) TO axios_runtime;
GRANT EXECUTE ON FUNCTION graph.claim(),graph.snapshot(uuid,bigint,uuid),graph.complete(uuid,bigint,uuid,boolean),graph.renew(uuid,bigint,uuid) TO axios_graph_worker;
COMMIT;
