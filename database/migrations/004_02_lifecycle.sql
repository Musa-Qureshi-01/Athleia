BEGIN;
ALTER TABLE knowledge.versions ADD COLUMN registration jsonb;
CREATE FUNCTION knowledge.require_writer() RETURNS void LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
BEGIN
 IF NOT coalesce(knowledge.in_scope(tenancy.selected(),knowledge.space()) AND access.allowed('documents.upload'),false)
 THEN RAISE insufficient_privilege; END IF;
END $$;
CREATE FUNCTION knowledge.begin_upload(k uuid,d uuid,c uuid,label text,vis text,fn text,n integer,digest text,b text,bucket_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=tenancy.selected(); w uuid:=knowledge.space(); p uuid:=identity.actor(); v knowledge.versions; seq integer; requested_document uuid:=d;
BEGIN
 PERFORM knowledge.require_writer();
 PERFORM pg_advisory_xact_lock(hashtextextended(k::text,0));
 SELECT * INTO v FROM knowledge.versions WHERE (tenant_id,workspace_id,creator,request_key)=(t,w,p,k);
 IF FOUND THEN
  IF NOT knowledge.doc_access(v.document_id,true) OR v.sha256<>digest OR v.filename<>fn OR v.bytes<>n OR v.registration IS DISTINCT FROM jsonb_build_array(d,c,label,vis) OR (d IS NOT NULL AND v.document_id<>d)
  THEN RAISE EXCEPTION 'Conflicting upload' USING ERRCODE='AX409'; END IF;
  RETURN v.id;
 END IF;
 IF d IS NULL THEN
  IF c IS NOT NULL AND NOT knowledge.collection_access(c,true) THEN RAISE insufficient_privilege; END IF;
  IF vis<>'private' AND NOT knowledge.can_publish(t) THEN RAISE insufficient_privilege; END IF;
  INSERT INTO knowledge.documents(tenant_id,workspace_id,collection_id,creator,title,visibility) VALUES(t,w,c,p,label,vis) RETURNING id INTO d;
 ELSE
  PERFORM 1 FROM knowledge.documents WHERE id=d AND lifecycle='active' FOR UPDATE;
  IF NOT FOUND OR NOT knowledge.doc_access(d,true) THEN RAISE insufficient_privilege; END IF;
 END IF;
 SELECT coalesce(max(ordinal),0)+1 INTO seq FROM knowledge.versions WHERE document_id=d;
 INSERT INTO knowledge.versions(tenant_id,workspace_id,document_id,ordinal,creator,filename,media_type,bytes,sha256,backend,bucket,request_key,registration)
 VALUES(t,w,d,seq,p,fn,'text/plain',n,digest,b,bucket_name,k,jsonb_build_array(requested_document,c,label,vis)) RETURNING id INTO v.id;
 PERFORM governance.record('document.upload.requested',d::text);
 RETURN v.id;
END $$;
CREATE FUNCTION knowledge.lock_upload(v uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE rec knowledge.versions; parent uuid;
BEGIN
 PERFORM knowledge.require_writer();
 SELECT document_id INTO parent FROM knowledge.versions WHERE id=v;
 IF NOT knowledge.doc_access(parent,true) THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM knowledge.documents WHERE id=parent FOR UPDATE;
 SELECT * INTO rec FROM knowledge.versions WHERE id=v FOR UPDATE;
 IF NOT FOUND OR NOT knowledge.doc_access(rec.document_id,true) OR rec.creator<>identity.actor() THEN RAISE insufficient_privilege; END IF;
 IF rec.state='purged' OR (rec.state='uploading' AND rec.expires_at<=now()) THEN RAISE EXCEPTION 'Upload expired' USING ERRCODE='AX409'; END IF;
END $$;
CREATE FUNCTION knowledge.complete_upload(v uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM knowledge.lock_upload(v);
 UPDATE knowledge.versions SET state='stored' WHERE id=v AND state='uploading';
 IF FOUND THEN
 INSERT INTO knowledge.jobs(tenant_id,workspace_id,version_id,operation) SELECT tenant_id,workspace_id,id,'index' FROM knowledge.versions WHERE id=v;
 PERFORM governance.record('document.stored',v::text);
 END IF;
END $$;
CREATE FUNCTION knowledge.share_resource(d uuid,c uuid,p uuid,r text,enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=tenancy.selected(); w uuid:=knowledge.space();
BEGIN
 PERFORM knowledge.require_writer();
 IF num_nonnulls(d,c)<>1 OR num_nonnulls(p,r)<>1 OR NOT knowledge.can_publish(t) OR
 NOT (knowledge.doc_access(d,true) OR knowledge.collection_access(c,true)) THEN RAISE insufficient_privilege; END IF;
 IF p IS NOT NULL AND enabled AND NOT EXISTS(SELECT FROM tenancy.tenants x JOIN organizations.memberships m ON x.organization_id=m.organization_id
 WHERE x.id=t AND m.principal_id=p AND m.active) THEN RAISE insufficient_privilege; END IF;
 IF enabled THEN
 INSERT INTO knowledge.grants(tenant_id,workspace_id,document_id,collection_id,principal_id,org_role) VALUES(t,w,d,c,p,r) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM knowledge.grants WHERE tenant_id=t AND workspace_id=w AND document_id IS NOT DISTINCT FROM d AND collection_id IS NOT DISTINCT FROM c
 AND principal_id IS NOT DISTINCT FROM p AND org_role IS NOT DISTINCT FROM r; END IF;
 PERFORM governance.record('resource.sharing.changed',coalesce(d,c)::text);
END $$;
CREATE FUNCTION knowledge.change_document(d uuid,label text,vis text,life text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM knowledge.require_writer();
 PERFORM 1 FROM knowledge.documents WHERE id=d FOR UPDATE;
 IF NOT knowledge.doc_access(d,true) OR (vis<>'private' AND NOT knowledge.can_publish(tenancy.selected())) THEN RAISE insufficient_privilege; END IF;
 UPDATE knowledge.documents SET title=coalesce(label,title),visibility=coalesce(vis,visibility),lifecycle=coalesce(life,lifecycle),updated_at=now() WHERE id=d;
 IF life='deleted' THEN
 UPDATE knowledge.documents SET active_version=NULL WHERE id=d;
 UPDATE knowledge.jobs j SET state='cancelled',lease=NULL,updated_at=now() FROM knowledge.versions v
 WHERE j.version_id=v.id AND v.document_id=d AND operation='index' AND j.state IN ('running','pending');
 INSERT INTO knowledge.jobs(tenant_id,workspace_id,version_id,operation)
 SELECT tenant_id,workspace_id,id,'purge' FROM knowledge.versions WHERE document_id=d ON CONFLICT DO NOTHING;
 END IF;
 PERFORM governance.record('document.changed',d::text);
END $$;
CREATE FUNCTION knowledge.message_safe(m uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM knowledge.messages x WHERE x.id=m AND knowledge.own_chat(x.conversation_id))
 AND NOT EXISTS(SELECT FROM knowledge.citations c WHERE c.message_id=m AND NOT knowledge.visible_chunk(c.chunk_id))
$$;
DROP POLICY message_read ON knowledge.messages;
CREATE POLICY message_read ON knowledge.messages FOR SELECT TO axios_runtime USING(knowledge.message_safe(id));
CREATE FUNCTION knowledge.cosine(a real[],b real[]) RETURNS double precision LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
 SELECT coalesce(sum(x::float8*y)/nullif(sqrt(sum(x::float8*x)*sum(y::float8*y)),0),0) FROM unnest(a,b) e(x,y)
$$;
DO $$ DECLARE ext text; BEGIN
 SELECT n.nspname INTO ext FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='vector';
 IF ext IS NOT NULL THEN
 EXECUTE format('CREATE OR REPLACE FUNCTION knowledge.cosine(a real[], b real[]) RETURNS double precision LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS %L',
 format('SELECT coalesce(nullif(1-(a::%I.vector OPERATOR(%I.<=>) b::%I.vector),''NaN''::float8),0)',ext,ext,ext));
 END IF;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA knowledge FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA knowledge TO axios_runtime;
COMMIT;
