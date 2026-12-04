-- Run first as migration inspector, then connect as the intended runtime login.
SELECT current_database(), current_user, rolsuper, rolbypassrls, rolcreaterole
FROM pg_roles WHERE rolname=current_user;
SELECT n.nspname,c.relname,c.relrowsecurity,pg_get_userbyid(c.relowner) AS owner
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('identity','organizations','consumer','access','tenancy','governance') AND c.relkind='r'
ORDER BY 1,2;
SELECT schemaname,tablename,policyname,cmd,roles,qual,with_check FROM pg_policies
WHERE schemaname IN ('identity','organizations','consumer','access','tenancy','governance') ORDER BY 1,2;
SELECT grantee,table_schema,table_name,privilege_type FROM information_schema.table_privileges
WHERE grantee IN ('anon','authenticated','PUBLIC','axios_runtime') ORDER BY 2,3,1;
-- All three queries must return zero rows under the migration inspector.
SELECT id FROM tenancy.tenants WHERE num_nonnulls(organization_id,account_id)<>1;
SELECT t.id FROM tenancy.tenants t LEFT JOIN tenancy.workspaces w ON w.tenant_id=t.id WHERE w.id IS NULL;
SELECT o.id FROM organizations.organizations o LEFT JOIN organizations.memberships m
 ON m.organization_id=o.id AND m.role='owner' AND m.active GROUP BY o.id HAVING count(m.principal_id)<>1;
-- Confirm the catalog contains the real composite FKs, including the event/workspace pair.
SELECT conrelid::regclass AS relation,conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint
WHERE connamespace IN ('identity'::regnamespace,'tenancy'::regnamespace,'governance'::regnamespace,
 'organizations'::regnamespace,'consumer'::regnamespace,'access'::regnamespace) ORDER BY 1,2;
-- With the runtime login and no established transaction context, expect zero.
SELECT count(*) AS visible_workspaces FROM tenancy.workspaces;

