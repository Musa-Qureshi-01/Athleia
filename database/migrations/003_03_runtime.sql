BEGIN;
CREATE FUNCTION organizations.configure(label text, settings jsonb, enabled boolean, budget integer, search_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE org uuid:=organizations.manage_org('organization.manage'); t uuid:=tenancy.selected();
BEGIN
 IF NOT enabled AND NOT EXISTS(SELECT FROM tenancy.available() WHERE tenant_id=t AND role='owner') THEN RAISE insufficient_privilege; END IF;
 UPDATE organizations.organizations SET name=label,active=enabled,policy_version=policy_version+1 WHERE id=org;
 UPDATE tenancy.workspaces SET name=label WHERE tenant_id=t;
 UPDATE organizations.organization_settings SET preferences=settings WHERE organization_id=org;
 UPDATE governance.usage_policies SET query_limit=budget WHERE tenant_id=t;
 IF search_enabled THEN INSERT INTO access.application_entitlements VALUES(t,'search') ON CONFLICT DO NOTHING;
 ELSE DELETE FROM access.application_entitlements WHERE tenant_id=t AND application='search'; END IF;
 PERFORM governance.record('organization.configured',org::text);
END $$;
CREATE FUNCTION organizations.configuration() RETURNS TABLE(name text, preferences jsonb, active boolean, query_limit integer, search_enabled boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT o.name,s.preferences,o.active,p.query_limit,EXISTS(SELECT FROM access.application_entitlements e WHERE e.tenant_id=t.id AND e.application='search')
 FROM tenancy.tenants t JOIN organizations.organizations o ON o.id=t.organization_id
 JOIN organizations.organization_settings s ON s.organization_id=o.id JOIN governance.usage_policies p ON p.tenant_id=t.id
 WHERE t.id=tenancy.selected() AND access.allowed('organization.manage')
$$;
CREATE FUNCTION identity.logout(s text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE identity.sessions SET revoked=true WHERE principal_id=identity.actor() AND sid=s;
 PERFORM governance.record('session.revoked',identity.actor()::text);
END $$;
CREATE FUNCTION governance.remaining() RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT greatest(0,p.query_limit-coalesce(c.used,0)) FROM governance.usage_policies p
 LEFT JOIN governance.usage_counters c ON c.tenant_id=p.tenant_id AND c.window_start=governance.window_start(p.tenant_id)
 WHERE p.tenant_id=tenancy.selected() AND access.allowed('workspace.read')
$$;
DO $$
DECLARE ns text; tbl record;
BEGIN
 FOREACH ns IN ARRAY ARRAY['identity','organizations','consumer','access','tenancy','governance'] LOOP
  EXECUTE format('REVOKE ALL ON SCHEMA %I FROM PUBLIC',ns);
  EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA %I FROM PUBLIC',ns);
  EXECUTE format('GRANT USAGE ON SCHEMA %I TO axios_runtime',ns);
  FOR tbl IN SELECT tablename FROM pg_tables WHERE schemaname=ns LOOP
   EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY',ns,tbl.tablename);
  END LOOP;
 END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION identity.actor(),tenancy.selected(),tenancy.available(),access.allowed(text),
 identity.bind_session(text,text,text,text,text,timestamptz),identity.session_actor(text,text,text,text),identity.logout(text),
 organizations.provision(text,uuid),organizations.invite(text,text,text),organizations.accept_invitation(text),
 organizations.configuration(),organizations.change_member(uuid,text,boolean),organizations.configure(text,jsonb,boolean,integer,boolean),
 governance.reserve(uuid,uuid,text,text),governance.remaining(),governance.record(text,text,text) TO axios_runtime;
GRANT SELECT ON identity.principals,tenancy.workspaces,organizations.memberships,organizations.organization_settings,
 access.application_entitlements,access.role_permissions,governance.rate_limit_policies,governance.audit_events,
 consumer.account_preferences TO axios_runtime;
GRANT UPDATE(preferences) ON consumer.account_preferences TO axios_runtime;
CREATE POLICY own_identity ON identity.principals FOR SELECT TO axios_runtime USING(id=identity.actor());
CREATE POLICY workspace_scope ON tenancy.workspaces FOR SELECT TO axios_runtime USING(tenant_id=tenancy.selected() AND access.allowed('workspace.read'));
CREATE POLICY catalog_scope ON access.application_entitlements FOR SELECT TO axios_runtime USING(tenant_id=tenancy.selected() AND access.allowed('workspace.read'));
CREATE POLICY role_catalog ON access.role_permissions FOR SELECT TO axios_runtime USING(true);
CREATE POLICY rate_configuration ON governance.rate_limit_policies FOR SELECT TO axios_runtime USING(true);
CREATE POLICY member_directory ON organizations.memberships FOR SELECT TO axios_runtime USING(access.allowed('members.read') AND organization_id IN
 (SELECT a.organization_id FROM tenancy.available() a WHERE a.tenant_id=tenancy.selected()));
CREATE POLICY org_settings ON organizations.organization_settings FOR SELECT TO axios_runtime USING(access.allowed('organization.manage') AND organization_id IN
 (SELECT a.organization_id FROM tenancy.available() a WHERE a.tenant_id=tenancy.selected()));
CREATE POLICY audit_scope ON governance.audit_events FOR SELECT TO axios_runtime USING(tenant_id=tenancy.selected() AND access.allowed('audit.read'));
CREATE POLICY own_preferences ON consumer.account_preferences TO axios_runtime USING(account_id IN
 (SELECT a.account_id FROM tenancy.available() a WHERE a.tenant_id=tenancy.selected()))
 WITH CHECK(account_id IN (SELECT a.account_id FROM tenancy.available() a WHERE a.tenant_id=tenancy.selected()));
COMMIT;

