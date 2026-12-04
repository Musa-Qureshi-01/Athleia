BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE SCHEMA telemetry;
CREATE SCHEMA maintenance;
CREATE SCHEMA compliance;
REVOKE ALL ON SCHEMA telemetry, maintenance, compliance FROM PUBLIC;
GRANT USAGE ON SCHEMA telemetry, maintenance, compliance TO axios_runtime;

INSERT INTO access.applications VALUES ('telemetry'), ('maintenance'), ('compliance');
INSERT INTO access.permissions VALUES ('operations.read'), ('operations.write'), ('operations.review');
INSERT INTO access.role_permissions
SELECT role, permission FROM access.roles CROSS JOIN access.permissions
WHERE permission = 'operations.read'
   OR permission = 'operations.write' AND role IN ('owner','admin','member')
   OR permission = 'operations.review' AND role IN ('owner','admin');
INSERT INTO access.application_entitlements
SELECT tenant.id, app.slug FROM tenancy.tenants tenant CROSS JOIN access.applications app
WHERE tenant.organization_id IS NOT NULL AND app.slug IN ('telemetry','maintenance','compliance');

CREATE FUNCTION access.operations_scope(app text, tenant uuid, workspace uuid, permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT tenant=tenancy.selected() AND workspace=knowledge.space() AND access.allowed(permission)
   AND EXISTS(SELECT FROM access.application_entitlements e WHERE e.tenant_id=tenant AND e.application=app)
$$;
REVOKE ALL ON FUNCTION access.operations_scope(text,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION access.operations_scope(text,uuid,uuid,text) TO axios_runtime;

CREATE TABLE telemetry.channels (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, asset_id uuid NOT NULL,
 sensor_key text NOT NULL CHECK (char_length(sensor_key) BETWEEN 1 AND 100),
 unit text NOT NULL CHECK (char_length(unit) BETWEEN 1 AND 32),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (tenant_id,workspace_id,id), UNIQUE (asset_id,sensor_key),
 FOREIGN KEY (tenant_id,workspace_id,asset_id) REFERENCES assets.registry(tenant_id,workspace_id,id)
);
CREATE TABLE telemetry.observations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, channel_id uuid NOT NULL,
 source_event_key text NOT NULL CHECK (char_length(source_event_key) BETWEEN 1 AND 120),
 origin text NOT NULL CHECK (origin IN ('simulated','historical','live')),
 observed_at timestamptz NOT NULL, received_at timestamptz NOT NULL DEFAULT now(),
 value double precision NOT NULL CHECK (value > '-Infinity' AND value < 'Infinity'),
 UNIQUE (tenant_id,workspace_id,channel_id,id), UNIQUE (channel_id,source_event_key),
 FOREIGN KEY (tenant_id,workspace_id,channel_id) REFERENCES telemetry.channels(tenant_id,workspace_id,id)
);
CREATE INDEX observations_series ON telemetry.observations(channel_id,origin,observed_at DESC,id);

CREATE TABLE maintenance.events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, asset_id uuid NOT NULL,
 request_id uuid NOT NULL, occurred_at timestamptz NOT NULL,
 kind text NOT NULL CHECK(kind IN ('inspection','maintenance','failure')),
 note text NOT NULL CHECK(char_length(note) BETWEEN 1 AND 2400),
 chunk_id uuid, UNIQUE(tenant_id,workspace_id,request_id),
 FOREIGN KEY (tenant_id,workspace_id,asset_id) REFERENCES assets.registry(tenant_id,workspace_id,id),
 FOREIGN KEY (chunk_id) REFERENCES knowledge.chunks(id) ON DELETE CASCADE
);
CREATE INDEX maintenance_timeline ON maintenance.events(asset_id,occurred_at DESC,id);
CREATE INDEX maintenance_source ON maintenance.events(chunk_id);
CREATE TABLE maintenance.assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, channel_id uuid NOT NULL,
 request_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 model_version text NOT NULL, origin text NOT NULL CHECK(origin IN ('simulated','historical','live')),
 first_observation uuid NOT NULL, last_observation uuid NOT NULL,
 sample_count integer NOT NULL CHECK(sample_count BETWEEN 13 AND 121),
 assessment text NOT NULL CHECK(assessment IN ('anomaly','within_baseline','flat_baseline')),
 median double precision NOT NULL, mad double precision NOT NULL CHECK(mad>=0),
 score double precision CHECK(score IS NULL OR score BETWEEN 0 AND 1e12),
 change double precision NOT NULL,
 UNIQUE(tenant_id,workspace_id,request_id),
 FOREIGN KEY (tenant_id,workspace_id,channel_id,first_observation)
 REFERENCES telemetry.observations(tenant_id,workspace_id,channel_id,id),
 FOREIGN KEY (tenant_id,workspace_id,channel_id,last_observation)
 REFERENCES telemetry.observations(tenant_id,workspace_id,channel_id,id)
);
CREATE INDEX maintenance_assessments_channel ON maintenance.assessments(channel_id,created_at DESC,id);

CREATE TABLE compliance.requirement_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL,
 requirement_key text NOT NULL CHECK(char_length(requirement_key) BETWEEN 1 AND 100),
 revision text NOT NULL CHECK(char_length(revision) BETWEEN 1 AND 60),
 title text NOT NULL CHECK(char_length(title) BETWEEN 1 AND 160),
 checklist text NOT NULL CHECK(char_length(checklist) BETWEEN 1 AND 4000),
 kind text NOT NULL CHECK(kind IN ('regulatory','policy','procedure','control')),
 source_reference text NOT NULL CHECK(char_length(source_reference) BETWEEN 1 AND 300),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,workspace_id,id), UNIQUE(tenant_id,workspace_id,requirement_key,revision),
 FOREIGN KEY(tenant_id,workspace_id) REFERENCES tenancy.workspaces(tenant_id,id)
);
CREATE TABLE compliance.assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, requirement_id uuid NOT NULL,
 asset_id uuid, chunk_id uuid, request_id uuid NOT NULL,
 gap text NOT NULL CHECK(gap IN ('evidence_missing','evidence_submitted')),
 risk text NOT NULL CHECK(risk IN ('unclassified','low','medium','high')),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((chunk_id IS NULL)=(gap='evidence_missing')),
 UNIQUE(tenant_id,workspace_id,id), UNIQUE(tenant_id,workspace_id,request_id),
 FOREIGN KEY(tenant_id,workspace_id,requirement_id) REFERENCES compliance.requirement_versions(tenant_id,workspace_id,id),
 FOREIGN KEY(tenant_id,workspace_id,asset_id) REFERENCES assets.registry(tenant_id,workspace_id,id),
 FOREIGN KEY(chunk_id) REFERENCES knowledge.chunks(id) ON DELETE CASCADE
);
CREATE INDEX compliance_assessment_source ON compliance.assessments(chunk_id);
CREATE INDEX compliance_assessment_scope ON compliance.assessments(tenant_id,workspace_id,created_at DESC,id);
CREATE TABLE compliance.reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL, workspace_id uuid NOT NULL, assessment_id uuid NOT NULL,
 revision integer NOT NULL CHECK(revision > 0),
 requester uuid NOT NULL DEFAULT identity.actor() REFERENCES identity.principals(id),
 outcome text NOT NULL CHECK(outcome IN ('accepted','rejected','remediation_required','remediated')),
 note text NOT NULL CHECK(char_length(note) BETWEEN 1 AND 2000),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(assessment_id,revision),
 FOREIGN KEY(tenant_id,workspace_id,assessment_id) REFERENCES compliance.assessments(tenant_id,workspace_id,id) ON DELETE CASCADE
);

ALTER TABLE telemetry.channels ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_read ON telemetry.channels FOR SELECT TO axios_runtime
 USING (access.operations_scope('telemetry',tenant_id,workspace_id,'operations.read') AND EXISTS(SELECT FROM assets.registry a WHERE a.id=asset_id));
CREATE POLICY scoped_insert ON telemetry.channels FOR INSERT TO axios_runtime
 WITH CHECK (access.operations_scope('telemetry',tenant_id,workspace_id,'operations.write') AND EXISTS(SELECT FROM assets.registry a WHERE a.id=asset_id));
GRANT SELECT, INSERT ON telemetry.channels TO axios_runtime;

ALTER TABLE telemetry.observations ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_read ON telemetry.observations FOR SELECT TO axios_runtime
 USING (access.operations_scope('telemetry',tenant_id,workspace_id,'operations.read') AND EXISTS(SELECT FROM telemetry.channels c WHERE c.id=channel_id));
CREATE POLICY scoped_insert ON telemetry.observations FOR INSERT TO axios_runtime
 WITH CHECK (access.operations_scope('telemetry',tenant_id,workspace_id,'operations.write') AND EXISTS(SELECT FROM telemetry.channels c WHERE c.id=channel_id));
GRANT SELECT, INSERT ON telemetry.observations TO axios_runtime;

ALTER TABLE maintenance.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_read ON maintenance.events FOR SELECT TO axios_runtime
 USING (access.operations_scope('maintenance',tenant_id,workspace_id,'operations.read') AND EXISTS(SELECT FROM assets.registry a WHERE a.id=asset_id) AND (chunk_id IS NULL OR knowledge.live_chunk(chunk_id)));
CREATE POLICY scoped_insert ON maintenance.events FOR INSERT TO axios_runtime
 WITH CHECK (access.operations_scope('maintenance',tenant_id,workspace_id,'operations.write') AND EXISTS(SELECT FROM assets.registry a WHERE a.id=asset_id) AND (chunk_id IS NULL OR knowledge.live_chunk(chunk_id)));
GRANT SELECT, INSERT ON maintenance.events TO axios_runtime;

ALTER TABLE maintenance.assessments ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_read ON maintenance.assessments FOR SELECT TO axios_runtime
 USING (access.operations_scope('maintenance',tenant_id,workspace_id,'operations.read') AND EXISTS(SELECT FROM telemetry.channels c WHERE c.id=channel_id));
CREATE POLICY scoped_insert ON maintenance.assessments FOR INSERT TO axios_runtime
 WITH CHECK (access.operations_scope('maintenance',tenant_id,workspace_id,'operations.write') AND EXISTS(SELECT FROM telemetry.channels c WHERE c.id=channel_id));
GRANT SELECT, INSERT ON maintenance.assessments TO axios_runtime;

ALTER TABLE compliance.requirement_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_read ON compliance.requirement_versions FOR SELECT TO axios_runtime
 USING (access.operations_scope('compliance',tenant_id,workspace_id,'operations.read') AND true);
CREATE POLICY scoped_insert ON compliance.requirement_versions FOR INSERT TO axios_runtime
 WITH CHECK (access.operations_scope('compliance',tenant_id,workspace_id,'operations.review') AND true);
GRANT SELECT, INSERT ON compliance.requirement_versions TO axios_runtime;

ALTER TABLE compliance.assessments ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_read ON compliance.assessments FOR SELECT TO axios_runtime
 USING (access.operations_scope('compliance',tenant_id,workspace_id,'operations.read') AND EXISTS(SELECT FROM compliance.requirement_versions r WHERE r.id=requirement_id) AND (asset_id IS NULL OR EXISTS(SELECT FROM assets.registry a WHERE a.id=asset_id)) AND (chunk_id IS NULL OR knowledge.live_chunk(chunk_id)));
CREATE POLICY scoped_insert ON compliance.assessments FOR INSERT TO axios_runtime
 WITH CHECK (access.operations_scope('compliance',tenant_id,workspace_id,'operations.write') AND EXISTS(SELECT FROM compliance.requirement_versions r WHERE r.id=requirement_id) AND (asset_id IS NULL OR EXISTS(SELECT FROM assets.registry a WHERE a.id=asset_id)) AND (chunk_id IS NULL OR knowledge.live_chunk(chunk_id)));
GRANT SELECT, INSERT ON compliance.assessments TO axios_runtime;

ALTER TABLE compliance.reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_read ON compliance.reviews FOR SELECT TO axios_runtime
 USING (access.operations_scope('compliance',tenant_id,workspace_id,'operations.read') AND EXISTS(SELECT FROM compliance.assessments a WHERE a.id=assessment_id));
CREATE POLICY scoped_insert ON compliance.reviews FOR INSERT TO axios_runtime
 WITH CHECK (access.operations_scope('compliance',tenant_id,workspace_id,'operations.review') AND EXISTS(SELECT FROM compliance.assessments a WHERE a.id=assessment_id));
GRANT SELECT, INSERT ON compliance.reviews TO axios_runtime;
COMMIT;
