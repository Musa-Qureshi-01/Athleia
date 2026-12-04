-- psql -v ON_ERROR_STOP=1 -v document_id=<reviewed UUID> -f database/reconcile_graph.sql
-- The migration owner can request replay after a derived-store restore or terminal failure.
BEGIN;
SELECT graph.enqueue(id) FROM knowledge.documents WHERE id=:'document_id'::uuid;
COMMIT;
