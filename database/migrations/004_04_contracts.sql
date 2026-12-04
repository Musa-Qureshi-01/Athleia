BEGIN;
ALTER POLICY collection_read ON knowledge.collections USING ((creator=identity.actor() AND NOT archived AND knowledge.in_scope(tenant_id,workspace_id)) OR knowledge.collection_access(id));
ALTER POLICY chat_read ON knowledge.conversations USING(owner_id=identity.actor() AND NOT archived AND knowledge.in_scope(tenant_id,workspace_id));
ALTER TABLE knowledge.conversations ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE FUNCTION knowledge.change_collection(c uuid,label text,descr text,vis text,closed boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM knowledge.require_writer();
 IF NOT knowledge.collection_access(c,true) OR (vis='workspace' AND NOT knowledge.can_publish(tenancy.selected())) THEN RAISE insufficient_privilege; END IF;
 UPDATE knowledge.collections SET name=coalesce(label,name),description=coalesce(descr,description),visibility=coalesce(vis,visibility),
 archived=coalesce(closed,archived),updated_at=now() WHERE id=c;
 PERFORM governance.record('collection.changed',c::text);
END $$;
CREATE FUNCTION knowledge.cancel_job(k uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d uuid;
BEGIN
 PERFORM knowledge.require_writer();
 SELECT v.document_id INTO d FROM knowledge.jobs j JOIN knowledge.versions v ON v.id=j.version_id WHERE j.id=k;
 IF NOT knowledge.doc_access(d,true) THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM knowledge.documents WHERE id=d FOR UPDATE;
 UPDATE knowledge.jobs SET state='cancelled',lease=NULL,updated_at=now() WHERE id=k AND operation='index' AND state IN ('pending','running');
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE knowledge.versions v SET state='stored' FROM knowledge.jobs j WHERE j.id=k AND v.id=j.version_id;
 RETURN true;
END $$;
CREATE FUNCTION knowledge.archive_chat(c uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT knowledge.own_chat(c) THEN RAISE insufficient_privilege; END IF;
 UPDATE knowledge.conversations SET archived=true,updated_at=now() WHERE id=c;
 PERFORM governance.record('conversation.archived',c::text);
END $$;
CREATE FUNCTION knowledge.start_turn(c uuid,k uuid,prompt text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE seq integer; mid uuid; t uuid:=tenancy.selected(); w uuid:=knowledge.space();
BEGIN
 IF NOT knowledge.own_chat(c) OR NOT access.allowed('query.run') THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM knowledge.conversations WHERE id=c FOR UPDATE;
 UPDATE knowledge.messages SET state='failed' WHERE conversation_id=c AND state='pending' AND created_at<now()-interval '2 minutes';
 IF EXISTS(SELECT FROM knowledge.messages WHERE conversation_id=c AND state='pending') THEN
  RAISE EXCEPTION 'Turn already running' USING ERRCODE='AX409';
 END IF;
 SELECT id INTO mid FROM knowledge.messages WHERE conversation_id=c AND request_key=k AND role='assistant';
 IF FOUND THEN RAISE EXCEPTION 'Duplicate turn' USING ERRCODE='AX409'; END IF;
 SELECT coalesce(max(ordinal),0)+1 INTO seq FROM knowledge.messages WHERE conversation_id=c;
 INSERT INTO knowledge.messages(tenant_id,workspace_id,conversation_id,ordinal,request_key,role,content,state) VALUES(t,w,c,seq,k,'user',prompt,'complete');
 INSERT INTO knowledge.messages(tenant_id,workspace_id,conversation_id,ordinal,request_key,role,content,state) VALUES(t,w,c,seq+1,k,'assistant','','pending') RETURNING id INTO mid;
 UPDATE knowledge.conversations SET updated_at=now() WHERE id=c;
 RETURN mid;
END $$;
CREATE TABLE knowledge.sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,owner_id uuid NOT NULL REFERENCES identity.principals,
 connector text NOT NULL,external_id text NOT NULL,configuration_ref uuid,credential_ref uuid,
 state text NOT NULL DEFAULT 'disconnected' CHECK(state IN ('disconnected','ready','syncing','failed')),
 checkpoint text,last_success timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,workspace_id,id),UNIQUE(tenant_id,workspace_id,connector,external_id),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id));
CREATE TABLE knowledge.external_resources(
 tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,source_id uuid NOT NULL,external_key text NOT NULL,
 document_id uuid NOT NULL,revision text NOT NULL,PRIMARY KEY(source_id,external_key),
 FOREIGN KEY(tenant_id,workspace_id,source_id) REFERENCES knowledge.sources(tenant_id,workspace_id,id),
 FOREIGN KEY(tenant_id,workspace_id,document_id) REFERENCES knowledge.documents(tenant_id,workspace_id,id));
ALTER TABLE knowledge.sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge.external_resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY source_read ON knowledge.sources FOR SELECT TO axios_runtime USING(knowledge.in_scope(tenant_id,workspace_id) AND owner_id=identity.actor());
CREATE POLICY mapping_read ON knowledge.external_resources FOR SELECT TO axios_runtime USING(knowledge.doc_access(document_id) AND EXISTS(SELECT FROM knowledge.sources s WHERE s.id=source_id));
GRANT SELECT ON knowledge.sources,knowledge.external_resources TO axios_runtime;
CREATE INDEX version_lookup ON knowledge.versions(tenant_id,workspace_id,document_id,ordinal DESC);
CREATE INDEX expired_uploads ON knowledge.versions(expires_at) WHERE state='uploading';
CREATE INDEX chunk_version ON knowledge.chunks(tenant_id,workspace_id,version_id);
CREATE INDEX citations_evidence ON knowledge.citations(chunk_id);
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA knowledge FROM PUBLIC;
GRANT EXECUTE ON FUNCTION knowledge.archive_chat(uuid),knowledge.start_turn(uuid,uuid,text),knowledge.cancel_job(uuid),knowledge.change_collection(uuid,text,text,text,boolean) TO axios_runtime;
COMMIT;
