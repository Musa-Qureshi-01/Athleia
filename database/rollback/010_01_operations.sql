BEGIN;
-- Archive the service domains with their records and policies for a later reviewed restore.
ALTER SCHEMA compliance RENAME TO compliance_task09_saved;
ALTER SCHEMA maintenance RENAME TO maintenance_task09_saved;
ALTER SCHEMA telemetry RENAME TO telemetry_task09_saved;
REVOKE USAGE ON SCHEMA compliance_task09_saved,maintenance_task09_saved,telemetry_task09_saved FROM axios_runtime;
DELETE FROM access.application_entitlements WHERE application IN ('telemetry','maintenance','compliance');
DELETE FROM access.applications WHERE slug IN ('telemetry','maintenance','compliance');
DELETE FROM access.role_permissions WHERE permission IN ('operations.read','operations.write','operations.review');
DELETE FROM access.permissions WHERE permission IN ('operations.read','operations.write','operations.review');
COMMIT;
