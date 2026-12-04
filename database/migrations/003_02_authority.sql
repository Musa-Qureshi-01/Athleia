BEGIN;
CREATE FUNCTION identity.actor() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('axios.principal',true),'')::uuid
$$;
CREATE FUNCTION tenancy.selected() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('axios.tenant',true),'')::uuid
$$;
CREATE FUNCTION governance.record(op text, target_key text, result text DEFAULT 'allowed') RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 INSERT INTO governance.audit_events(actor,realm,tenant_id,operation,target,outcome,request_id)
 SELECT id,realm,tenancy.selected(),op,target_key,result,current_setting('axios.request')::uuid
 FROM identity.principals WHERE id=identity.actor()
$$;
CREATE FUNCTION tenancy.provision(org uuid, acct uuid, label text) RETURNS uuid
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE t uuid;
BEGIN
 INSERT INTO tenancy.tenants(organization_id,account_id) VALUES(org,acct) RETURNING id INTO t;
 INSERT INTO tenancy.workspaces(tenant_id,name) VALUES(t,label);
 INSERT INTO access.application_entitlements SELECT t,slug FROM access.applications;
 INSERT INTO governance.usage_policies VALUES(t,CASE WHEN acct IS NULL THEN 10000 ELSE 50 END,28800);
 RETURN t;
END $$;

CREATE FUNCTION identity.bind_session(r text, iss text, sub text, verified_email text, s text, expiry timestamptz) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p uuid; a uuid; t uuid;
BEGIN
 IF expiry <= now() OR length(sub)=0 OR length(iss)=0 OR length(s)=0 OR length(verified_email)=0 THEN RAISE EXCEPTION 'Invalid session' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(r,iss,sub)::text,0));
 SELECT principal_id INTO p FROM identity.external_identities WHERE (realm,issuer,subject)=(r,iss,sub);
 IF p IS NULL THEN
  INSERT INTO identity.principals(realm,email) VALUES(r,verified_email) RETURNING id INTO p;
  INSERT INTO identity.external_identities VALUES(r,iss,sub,p);
  IF r='evaluation' THEN
   INSERT INTO consumer.accounts(principal_id) VALUES(p) RETURNING id INTO a;
   INSERT INTO consumer.account_preferences(account_id) VALUES(a);
   t:=tenancy.provision(NULL,a,'Personal workspace');
  END IF;
 ELSE
  UPDATE identity.principals SET email=verified_email WHERE id=p AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inactive principal' USING ERRCODE='42501'; END IF;
 END IF;
 INSERT INTO identity.sessions(realm,sid,principal_id,expires_at) VALUES(r,s,p,expiry)
 ON CONFLICT(realm,sid) DO UPDATE SET expires_at=excluded.expires_at WHERE identity.sessions.principal_id=p AND NOT identity.sessions.revoked;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive session' USING ERRCODE='42501'; END IF;
 PERFORM set_config('axios.principal',p::text,true);
 SELECT id INTO t FROM tenancy.tenants WHERE account_id=(SELECT id FROM consumer.accounts WHERE principal_id=p);
 PERFORM set_config('axios.tenant',coalesce(t::text,''),true);
 PERFORM governance.record('session.verified',p::text);
 RETURN p;
END $$;
CREATE FUNCTION identity.session_actor(r text, iss text, sub text, s text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.id FROM identity.external_identities e JOIN identity.principals p ON p.id=e.principal_id
 JOIN identity.sessions x ON (x.realm,x.principal_id)=(e.realm,p.id)
 WHERE (e.realm,e.issuer,e.subject)=(r,iss,sub) AND x.sid=s AND NOT x.revoked AND p.active AND x.expires_at>now()
$$;
CREATE FUNCTION tenancy.available() RETURNS TABLE(tenant_id uuid, organization_id uuid, account_id uuid, role text, policy_version bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT t.id,o.id,NULL::uuid,m.role,o.policy_version FROM organizations.memberships m
 JOIN organizations.organizations o ON o.id=m.organization_id JOIN tenancy.tenants t ON t.organization_id=o.id
 WHERE m.principal_id=identity.actor() AND m.active AND o.active
 UNION ALL SELECT t.id,NULL,a.id,NULL,1 FROM consumer.accounts a JOIN tenancy.tenants t ON t.account_id=a.id
 WHERE a.principal_id=identity.actor() AND a.status='active'
$$;
CREATE FUNCTION access.allowed(op text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM tenancy.available() a WHERE a.tenant_id=tenancy.selected() AND
 ((a.account_id IS NOT NULL AND op IN ('workspace.read','query.run','documents.upload','account.manage')) OR
 EXISTS(SELECT FROM access.role_permissions rp WHERE rp.role=a.role AND rp.permission=op)))
$$;
CREATE FUNCTION organizations.provision(label text,k uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE org uuid; t uuid;
BEGIN
 IF NOT EXISTS(SELECT FROM identity.principals WHERE id=identity.actor() AND realm='organizational' AND active) THEN RAISE insufficient_privilege; END IF;
 INSERT INTO organizations.organizations(name,created_by,provisioning_key) VALUES(label,identity.actor(),k)
 ON CONFLICT(created_by,provisioning_key) DO NOTHING RETURNING id INTO org;
 IF org IS NULL THEN
  SELECT a.tenant_id INTO t FROM tenancy.available() a JOIN organizations.organizations o ON o.id=a.organization_id
  WHERE o.created_by=identity.actor() AND o.provisioning_key=k AND o.name=label;
  IF t IS NULL THEN RAISE EXCEPTION 'Provisioning conflict' USING ERRCODE='AX409'; END IF;
  RETURN t;
 END IF;
 INSERT INTO organizations.memberships(organization_id,principal_id,role) VALUES(org,identity.actor(),'owner');
 INSERT INTO organizations.organization_settings(organization_id) VALUES(org);
 t:=tenancy.provision(org,NULL,label);
 PERFORM set_config('axios.tenant',t::text,true);
 PERFORM governance.record('organization.created',org::text);
 RETURN t;
END $$;
CREATE FUNCTION organizations.manage_org(op text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE org uuid;
BEGIN
 SELECT organization_id INTO org FROM tenancy.available() WHERE tenant_id=tenancy.selected();
 IF org IS NULL THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM organizations.organizations WHERE id=org FOR UPDATE;
 IF NOT access.allowed(op) THEN RAISE insufficient_privilege; END IF;
 RETURN org;
END $$;
CREATE FUNCTION organizations.change_member(target_id uuid, new_role text, enabled boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE org uuid:=organizations.manage_org('members.manage'); actor_role text; old_role text;
BEGIN
 SELECT role INTO actor_role FROM tenancy.available() WHERE tenant_id=tenancy.selected();
 SELECT role INTO old_role FROM organizations.memberships WHERE organization_id=org AND principal_id=target_id;
 IF old_role IS NULL OR old_role='owner' OR new_role='owner' OR target_id=identity.actor()
 OR (actor_role<>'owner' AND ('admin' IN (new_role,old_role))) THEN RAISE insufficient_privilege; END IF;
 UPDATE organizations.memberships SET role=new_role, active=enabled WHERE organization_id=org AND principal_id=target_id;
 UPDATE organizations.organizations SET policy_version=policy_version+1 WHERE id=org;
 PERFORM governance.record('membership.changed',target_id::text);
END $$;
CREATE FUNCTION organizations.invite(addr text, assigned text, digest text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE org uuid:=organizations.manage_org('members.manage'); invitation uuid;
BEGIN
 IF assigned='owner' OR (assigned='admin' AND NOT EXISTS(SELECT FROM tenancy.available() WHERE tenant_id=tenancy.selected() AND role='owner')) THEN RAISE insufficient_privilege; END IF;
 INSERT INTO organizations.invitations(organization_id,email,role,token_hash,expires_at)
 VALUES(org,lower(addr),assigned,digest,now()+interval '7 days') RETURNING id INTO invitation;
 PERFORM governance.record('invitation.created',invitation::text);
 RETURN invitation;
END $$;
CREATE FUNCTION organizations.accept_invitation(digest text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE i organizations.invitations; t uuid;
BEGIN
 SELECT inv.* INTO i FROM organizations.invitations inv JOIN identity.principals p ON lower(p.email)=inv.email
 WHERE inv.token_hash=digest AND inv.accepted_at IS NULL AND inv.expires_at>now() AND p.id=identity.actor() AND p.realm='organizational' AND p.active FOR UPDATE OF inv;
 IF i.id IS NULL THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM organizations.organizations WHERE id=i.organization_id AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 INSERT INTO organizations.memberships(organization_id,principal_id,role) VALUES(i.organization_id,identity.actor(),i.role);
 UPDATE organizations.invitations SET accepted_at=now() WHERE id=i.id;
 UPDATE organizations.organizations SET policy_version=policy_version+1 WHERE id=i.organization_id;
 SELECT id INTO t FROM tenancy.tenants WHERE organization_id=i.organization_id;
 PERFORM set_config('axios.tenant',t::text,true);
 PERFORM governance.record('invitation.accepted',i.id::text);
 RETURN t;
END $$;
CREATE FUNCTION governance.window_start(t uuid) RETURNS timestamptz LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT date_bin(make_interval(secs=>p.window_seconds),now(),x.created_at)
 FROM governance.usage_policies p JOIN tenancy.tenants x ON x.id=p.tenant_id WHERE p.tenant_id=t
$$;
CREATE FUNCTION governance.reserve(w uuid,k uuid,op text,body_hash text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=tenancy.selected(); start_at timestamptz; allowed_count integer; previous governance.usage_events;
BEGIN
 IF NOT access.allowed('query.run') OR NOT EXISTS(SELECT FROM access.application_entitlements WHERE tenant_id=t AND application=CASE WHEN op='/api/v1/assistant/chat' THEN 'assistant' ELSE 'search' END)
 OR NOT EXISTS(SELECT FROM tenancy.workspaces WHERE tenant_id=t AND id=w) THEN RAISE insufficient_privilege; END IF;
 SELECT query_limit INTO STRICT allowed_count FROM governance.usage_policies WHERE tenant_id=t FOR UPDATE;
 SELECT * INTO previous FROM governance.usage_events WHERE tenant_id=t AND request_key=k;
 IF FOUND THEN
  IF (previous.workspace_id,previous.operation,previous.fingerprint) IS DISTINCT FROM (w,op,body_hash) THEN RAISE EXCEPTION 'Idempotency conflict' USING ERRCODE='AX409'; END IF;
  RETURN false;
 END IF;
 start_at:=governance.window_start(t);
 INSERT INTO governance.usage_counters VALUES(t,start_at,0) ON CONFLICT DO NOTHING;
 UPDATE governance.usage_counters SET used=used+1 WHERE tenant_id=t AND window_start=start_at AND used<allowed_count;
 IF NOT FOUND THEN RAISE EXCEPTION 'Query allowance exhausted' USING ERRCODE='AX429'; END IF;
 INSERT INTO governance.usage_events(tenant_id,workspace_id,request_key,operation,fingerprint,window_start) VALUES(t,w,k,op,body_hash,start_at);
 RETURN true;
END $$;
COMMIT;

