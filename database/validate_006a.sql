-- Read-only preflight against an installed Task 05 authority. Each result must be zero.
BEGIN TRANSACTION READ ONLY;
SELECT count(*) AS mismatched_artifact_anchors
FROM knowledge.artifacts a
WHERE a.generation IS NOT NULL AND a.chunk_id IS NOT NULL AND NOT EXISTS (
 SELECT FROM knowledge.chunks c WHERE (c.version_id,c.generation,c.id)=(a.version_id,a.generation,a.chunk_id));
SELECT count(*) AS incomplete_structure_anchors FROM knowledge.artifacts
WHERE structure IS NOT NULL AND (generation IS NULL OR chunk_id IS NULL);
SELECT count(*) AS invalid_lease_rows FROM knowledge.jobs WHERE attempts<0
 OR (state='running' AND (lease IS NULL OR lease_until IS NULL)) OR (state<>'running' AND lease IS NOT NULL);
COMMIT;
