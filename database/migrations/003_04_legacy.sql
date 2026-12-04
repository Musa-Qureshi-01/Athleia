BEGIN;
-- Recording a reviewed legacy link never issues a session or grants a membership.
CREATE TABLE identity.legacy_links (
 source_table text NOT NULL CHECK(source_table IN ('organizational_users','evolution_accounts')),
 source_id text NOT NULL, realm text NOT NULL, principal_id uuid NOT NULL,
 evidence_ref text NOT NULL CHECK(length(evidence_ref)>0), linked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(source_table,source_id), FOREIGN KEY(principal_id,realm) REFERENCES identity.principals(id,realm),
 CHECK((source_table='organizational_users')=(realm='organizational'))
);
ALTER TABLE identity.legacy_links ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE tab text; grantee text; ns text; col text;
BEGIN
 FOREACH grantee IN ARRAY ARRAY['PUBLIC','anon','authenticated'] LOOP
  IF grantee <> 'PUBLIC' AND NOT EXISTS(SELECT FROM pg_roles WHERE rolname=grantee) THEN CONTINUE; END IF;
  FOREACH ns IN ARRAY ARRAY['identity','organizations','consumer','access','tenancy','governance'] LOOP
   EXECUTE format('REVOKE ALL ON SCHEMA %I FROM %s',ns,grantee);
   EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %s',ns,grantee);
   EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA %I FROM %s',ns,grantee);
  END LOOP;
  FOREACH tab IN ARRAY ARRAY['organizational_users','evolution_accounts','verification_otps','demo_requests','career_applications','contact_inquiries',
   'documents','document_versions','processing_jobs','retrieval_vector_index','retrieval_bm25_index','retrieval_search_audit','reasoning_session','reasoning_trace',
   'knowledge_packages','knowledge_documents','knowledge_relationships','knowledge_audit_logs','compliance_scans','compliance_findings','equipment_health',
   'maintenance_findings','maintenance_telemetry','conversations','messages','message_tool_calls','message_citations','message_feedback','user_preferences','notifications'] LOOP
   IF to_regclass(format('public.%I',tab)) IS NOT NULL THEN
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %s',tab,grantee);
    FOR col IN SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=tab LOOP
     EXECUTE format('REVOKE ALL (%I) ON TABLE public.%I FROM %s',col,tab,grantee);
    END LOOP;
   END IF;
  END LOOP;
 END LOOP;
END $$;
COMMIT;

