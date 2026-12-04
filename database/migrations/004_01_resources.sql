BEGIN;
CREATE SCHEMA knowledge;
REVOKE ALL ON SCHEMA knowledge FROM PUBLIC;
CREATE FUNCTION knowledge.space() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('axios.workspace',true),'')::uuid
$$;
CREATE FUNCTION knowledge.in_scope(t uuid,w uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT t=tenancy.selected() AND w=knowledge.space() AND access.allowed('workspace.read')
 AND EXISTS(SELECT FROM tenancy.workspaces WHERE (tenant_id,id)=(t,w))
$$;
CREATE TABLE knowledge.collections(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, workspace_id uuid NOT NULL,
 creator uuid NOT NULL REFERENCES identity.principals, name text NOT NULL CHECK(length(name) BETWEEN 1 AND 240),
 description text NOT NULL DEFAULT '', visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','workspace')),
 archived boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,workspace_id,id), FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id));
CREATE TABLE knowledge.documents(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, collection_id uuid,
 creator uuid NOT NULL REFERENCES identity.principals, title text NOT NULL CHECK(length(title) BETWEEN 1 AND 240),
 visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','workspace','collection')), active_version uuid,
 lifecycle text NOT NULL DEFAULT 'active' CHECK(lifecycle IN ('active','archived','deleted')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,workspace_id,id), CHECK(visibility!='collection' OR collection_id IS NOT NULL),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id),
 FOREIGN KEY(tenant_id,workspace_id,collection_id) REFERENCES knowledge.collections(tenant_id,workspace_id,id));
CREATE INDEX documents_list ON knowledge.documents(tenant_id,workspace_id,created_at DESC,id) WHERE lifecycle='active';
CREATE TABLE knowledge.grants(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, workspace_id uuid NOT NULL,
 document_id uuid, collection_id uuid, principal_id uuid REFERENCES identity.principals, org_role text REFERENCES access.roles,
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(num_nonnulls(document_id,collection_id)=1),
 CHECK(num_nonnulls(principal_id,org_role)=1),
 UNIQUE NULLS NOT DISTINCT(document_id,collection_id,principal_id,org_role),
 FOREIGN KEY(tenant_id,workspace_id,document_id) REFERENCES knowledge.documents(tenant_id,workspace_id,id),
 FOREIGN KEY(tenant_id,workspace_id,collection_id) REFERENCES knowledge.collections(tenant_id,workspace_id,id));
CREATE FUNCTION knowledge.collection_access(c uuid, manage boolean DEFAULT false) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM knowledge.collections k WHERE id=c AND knowledge.in_scope(tenant_id,workspace_id)
 AND (NOT archived OR manage) AND (creator=identity.actor() OR (NOT manage AND (visibility='workspace' OR EXISTS(
 SELECT FROM knowledge.grants g JOIN tenancy.available() a ON a.tenant_id=g.tenant_id
 WHERE g.collection_id=c AND (g.principal_id=identity.actor() OR g.org_role=a.role))))))
$$;
CREATE FUNCTION knowledge.doc_access(d uuid, manage boolean DEFAULT false) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM knowledge.documents x WHERE id=d AND knowledge.in_scope(tenant_id,workspace_id)
 AND lifecycle!='deleted' AND (lifecycle='active' OR manage)
 AND (collection_id IS NULL OR knowledge.collection_access(collection_id))
 AND (creator=identity.actor() OR (NOT manage AND (visibility IN ('workspace','collection') OR EXISTS(
 SELECT FROM knowledge.grants g JOIN tenancy.available() a ON a.tenant_id=g.tenant_id WHERE g.document_id=d
 AND (g.principal_id=identity.actor() OR g.org_role=a.role))))))
$$;
CREATE FUNCTION knowledge.can_publish(t uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM tenancy.available() WHERE tenant_id=t AND organization_id IS NOT NULL)
$$;
CREATE TABLE knowledge.versions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, document_id uuid NOT NULL,
 ordinal integer NOT NULL CHECK(ordinal>0), creator uuid NOT NULL REFERENCES identity.principals,
 filename text NOT NULL, media_type text NOT NULL, bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 8388608),
 sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'), backend text NOT NULL CHECK(backend IN ('local','s3')),
 bucket text NOT NULL, request_key uuid NOT NULL, state text NOT NULL DEFAULT 'uploading'
 CHECK(state IN ('uploading','stored','processing','indexed','failed','purged')), created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '30 minutes',
 UNIQUE(document_id,ordinal), UNIQUE(tenant_id,workspace_id,document_id,id), UNIQUE(tenant_id,workspace_id,id),
 UNIQUE(tenant_id,workspace_id,creator,request_key),
 FOREIGN KEY(tenant_id,workspace_id,document_id) REFERENCES knowledge.documents(tenant_id,workspace_id,id));
ALTER TABLE knowledge.documents ADD FOREIGN KEY(tenant_id,workspace_id,id,active_version)
 REFERENCES knowledge.versions(tenant_id,workspace_id,document_id,id);
CREATE TABLE knowledge.jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, version_id uuid NOT NULL,
 operation text NOT NULL CHECK(operation IN ('index','purge')), state text NOT NULL DEFAULT 'pending'
 CHECK(state IN ('pending','running','succeeded','failed','cancelled')), attempts integer NOT NULL DEFAULT 0,
 available_at timestamptz NOT NULL DEFAULT now(), lease uuid, lease_until timestamptz, error_code text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(version_id,operation), FOREIGN KEY(tenant_id,workspace_id,version_id) REFERENCES knowledge.versions(tenant_id,workspace_id,id));
CREATE INDEX jobs_poll ON knowledge.jobs(available_at,created_at) WHERE state IN ('pending','running');
CREATE TABLE knowledge.models(
 id text PRIMARY KEY, dimensions integer NOT NULL CHECK(dimensions=384), metric text NOT NULL CHECK(metric='cosine'),
 provider text NOT NULL, preprocessing text NOT NULL);
INSERT INTO knowledge.models VALUES('axios-hash-v1',384,'cosine','local','lowercase whitespace tokens, signed SHA-256 bins, L2 normalization');
CREATE TABLE knowledge.chunks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, version_id uuid NOT NULL,
 ordinal integer NOT NULL CHECK(ordinal>=0), page integer NOT NULL CHECK(page>0), start_offset integer NOT NULL CHECK(start_offset>=0),
 content text NOT NULL, section text NOT NULL, identifiers text[] NOT NULL, model_id text NOT NULL REFERENCES knowledge.models,
 embedding real[] NOT NULL CHECK(array_ndims(embedding)=1 AND cardinality(embedding)=384 AND array_position(embedding,NULL) IS NULL),
 search_vector tsvector GENERATED ALWAYS AS(to_tsvector('simple',content)) STORED,
 UNIQUE(version_id,ordinal), UNIQUE(tenant_id,workspace_id,id),
 FOREIGN KEY(tenant_id,workspace_id,version_id) REFERENCES knowledge.versions(tenant_id,workspace_id,id));
CREATE INDEX chunk_terms ON knowledge.chunks USING gin(search_vector);
CREATE INDEX chunk_tags ON knowledge.chunks USING gin(identifiers);
CREATE TABLE knowledge.conversations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,owner_id uuid NOT NULL REFERENCES identity.principals,
 title text NOT NULL, archived boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,workspace_id,id),FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id));
CREATE INDEX conversation_owner ON knowledge.conversations(tenant_id,workspace_id,owner_id,created_at DESC);
CREATE TABLE knowledge.messages(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,conversation_id uuid NOT NULL,
 ordinal integer NOT NULL CHECK(ordinal>0),request_key uuid NOT NULL,role text NOT NULL CHECK(role IN ('user','assistant')),
 content text NOT NULL,state text NOT NULL CHECK(state IN ('complete','pending','failed')),model text,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(conversation_id,ordinal),UNIQUE(conversation_id,request_key,role),
 UNIQUE(tenant_id,workspace_id,id),FOREIGN KEY(tenant_id,workspace_id,conversation_id) REFERENCES knowledge.conversations(tenant_id,workspace_id,id));
CREATE TABLE knowledge.citations(
 tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,message_id uuid NOT NULL,ordinal integer NOT NULL,chunk_id uuid NOT NULL,
 PRIMARY KEY(message_id,ordinal),FOREIGN KEY(tenant_id,workspace_id,message_id) REFERENCES knowledge.messages(tenant_id,workspace_id,id),
 FOREIGN KEY(tenant_id,workspace_id,chunk_id) REFERENCES knowledge.chunks(tenant_id,workspace_id,id));
CREATE TABLE knowledge.entities(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,workspace_id uuid NOT NULL, evidence uuid NOT NULL,
 kind text NOT NULL,name text NOT NULL,confirmed boolean NOT NULL DEFAULT false,UNIQUE(tenant_id,workspace_id,id),
 UNIQUE(evidence,kind,name),FOREIGN KEY(tenant_id,workspace_id,evidence) REFERENCES knowledge.chunks(tenant_id,workspace_id,id));
CREATE TABLE knowledge.edges(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,workspace_id uuid NOT NULL,evidence uuid NOT NULL,
 source_id uuid NOT NULL,target_id uuid NOT NULL,kind text NOT NULL,confirmed boolean NOT NULL DEFAULT false,
 UNIQUE(source_id,target_id,evidence,kind),
 FOREIGN KEY(tenant_id,workspace_id,evidence) REFERENCES knowledge.chunks(tenant_id,workspace_id,id),
 FOREIGN KEY(tenant_id,workspace_id,source_id) REFERENCES knowledge.entities(tenant_id,workspace_id,id),
 FOREIGN KEY(tenant_id,workspace_id,target_id) REFERENCES knowledge.entities(tenant_id,workspace_id,id));
CREATE FUNCTION knowledge.visible_version(v uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM knowledge.versions WHERE id=v AND state!='purged' AND knowledge.doc_access(document_id))
$$;
CREATE FUNCTION knowledge.visible_chunk(c uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM knowledge.chunks WHERE id=c AND knowledge.visible_version(version_id))
$$;
CREATE FUNCTION knowledge.own_chat(c uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM knowledge.conversations WHERE id=c AND owner_id=identity.actor() AND NOT archived AND knowledge.in_scope(tenant_id,workspace_id))
$$;
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='knowledge' LOOP
 EXECUTE format('ALTER TABLE knowledge.%I ENABLE ROW LEVEL SECURITY',r.tablename);
 END LOOP; END $$;
CREATE POLICY collection_read ON knowledge.collections FOR SELECT TO axios_runtime USING(knowledge.collection_access(id));
CREATE POLICY collection_create ON knowledge.collections FOR INSERT TO axios_runtime WITH CHECK(knowledge.in_scope(tenant_id,workspace_id)
 AND creator=identity.actor() AND access.allowed('documents.upload') AND (visibility='private' OR knowledge.can_publish(tenant_id)));
CREATE POLICY doc_read ON knowledge.documents FOR SELECT TO axios_runtime USING(knowledge.doc_access(id));
CREATE POLICY version_read ON knowledge.versions FOR SELECT TO axios_runtime USING(knowledge.visible_version(id));
CREATE POLICY job_read ON knowledge.jobs FOR SELECT TO axios_runtime USING(knowledge.visible_version(version_id));
CREATE POLICY grant_read ON knowledge.grants FOR SELECT TO axios_runtime USING(knowledge.doc_access(document_id,true) OR knowledge.collection_access(collection_id,true));
CREATE POLICY chunk_read ON knowledge.chunks FOR SELECT TO axios_runtime USING(knowledge.visible_version(version_id));
CREATE POLICY models_read ON knowledge.models FOR SELECT TO axios_runtime USING(true);
CREATE POLICY chat_read ON knowledge.conversations FOR SELECT TO axios_runtime USING(knowledge.own_chat(id));
CREATE POLICY chat_create ON knowledge.conversations FOR INSERT TO axios_runtime WITH CHECK(owner_id=identity.actor() AND knowledge.in_scope(tenant_id,workspace_id));
CREATE POLICY chat_update ON knowledge.conversations FOR UPDATE TO axios_runtime USING(knowledge.own_chat(id))
 WITH CHECK(owner_id=identity.actor() AND knowledge.in_scope(tenant_id,workspace_id));
CREATE POLICY message_read ON knowledge.messages FOR SELECT TO axios_runtime USING(knowledge.own_chat(conversation_id));
CREATE POLICY message_create ON knowledge.messages FOR INSERT TO axios_runtime WITH CHECK(knowledge.own_chat(conversation_id));
CREATE POLICY message_update ON knowledge.messages FOR UPDATE TO axios_runtime USING(knowledge.own_chat(conversation_id)) WITH CHECK(knowledge.own_chat(conversation_id));
CREATE POLICY cite_read ON knowledge.citations FOR SELECT TO axios_runtime USING(EXISTS(SELECT FROM knowledge.messages m WHERE m.id=message_id) AND knowledge.visible_chunk(chunk_id));
CREATE POLICY cite_create ON knowledge.citations FOR INSERT TO axios_runtime WITH CHECK(EXISTS(SELECT FROM knowledge.messages m WHERE m.id=message_id) AND knowledge.visible_chunk(chunk_id));
CREATE POLICY entity_read ON knowledge.entities FOR SELECT TO axios_runtime USING(knowledge.visible_chunk(evidence));
CREATE POLICY edge_read ON knowledge.edges FOR SELECT TO axios_runtime USING(knowledge.visible_chunk(evidence)
 AND EXISTS(SELECT FROM knowledge.entities WHERE id=source_id) AND EXISTS(SELECT FROM knowledge.entities WHERE id=target_id));
REVOKE ALL ON ALL TABLES IN SCHEMA knowledge FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA knowledge FROM PUBLIC;
GRANT USAGE ON SCHEMA knowledge TO axios_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA knowledge TO axios_runtime;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA knowledge TO axios_runtime;
GRANT INSERT(name,description,visibility,tenant_id,workspace_id,creator) ON knowledge.collections TO axios_runtime;
GRANT INSERT(tenant_id,workspace_id,owner_id,title), UPDATE(archived,title) ON knowledge.conversations TO axios_runtime;
GRANT INSERT(tenant_id,workspace_id,conversation_id,ordinal,request_key,role,content,state,model),UPDATE(content,state,model) ON knowledge.messages TO axios_runtime;
GRANT INSERT ON knowledge.citations TO axios_runtime;
COMMIT;
