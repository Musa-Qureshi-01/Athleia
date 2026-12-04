BEGIN;
ALTER SCHEMA telemetry_task09_saved RENAME TO telemetry;
ALTER SCHEMA maintenance_task09_saved RENAME TO maintenance;
ALTER SCHEMA compliance_task09_saved RENAME TO compliance;
GRANT USAGE ON SCHEMA telemetry,maintenance,compliance TO axios_runtime;
INSERT INTO access.applications VALUES ('telemetry'), ('maintenance'), ('compliance');
INSERT INTO access.permissions VALUES ('operations.read'), ('operations.write'), ('operations.review');
INSERT INTO access.role_permissions
SELECT role,permission FROM access.roles CROSS JOIN access.permissions
WHERE permission = 'operations.read'
   OR permission = 'operations.write' AND role IN ('owner','admin','member')
   OR permission = 'operations.review' AND role IN ('owner','admin');
INSERT INTO access.application_entitlements
SELECT t.id,a.slug FROM tenancy.tenants t CROSS JOIN access.applications a
WHERE t.organization_id IS NOT NULL AND a.slug IN ('telemetry','maintenance','compliance');
COMMIT;
