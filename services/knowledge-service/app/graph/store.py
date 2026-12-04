"""An idempotent Neo4j projection. Display metadata always belongs to an evidence-bearing assertion."""

import os
from functools import lru_cache
from neo4j import GraphDatabase, Query

WINDOW_QUERY = """
MATCH (f:GraphFact) WHERE f.scope=$scope AND f.chunk IN $chunks
AND ($focus IS NULL OR f.id=$focus) AND all(c IN f.proof WHERE c IN $chunks)
MATCH (f)-[:SUBJECT]->(:GraphEntity),(f)-[:OBJECT]->(:GraphEntity)
RETURN f ORDER BY f.chunk,f.id LIMIT 1501
"""

# Review already has the fact identifier. Keep the unique-key lookup in its
# own bounded plan so the planner cannot start from the full evidence window.
FOCUSED_QUERY = """
CALL { MATCH (f:GraphFact {key:$key}) RETURN f LIMIT 1 }
WITH f WHERE f.scope=$scope AND f.id=$focus AND f.chunk IN $chunks
AND all(c IN f.proof WHERE c IN $chunks)
AND EXISTS { MATCH (f)-[:SUBJECT]->(:GraphEntity) }
AND EXISTS { MATCH (f)-[:OBJECT]->(:GraphEntity) }
RETURN f
"""


@lru_cache(maxsize=1)
def driver():
    return GraphDatabase.driver(
        os.environ["AXIOS_NEO4J_URI"],
        auth=(
            os.getenv("AXIOS_NEO4J_USER", "neo4j"),
            os.environ["AXIOS_NEO4J_PASSWORD"],
        ),
        max_connection_pool_size=12,
        connection_timeout=3,
        connection_acquisition_timeout=4,
        max_transaction_retry_time=3,
    )


def initialize():
    with driver().session(database="neo4j") as session:
        for label in ("GraphDocument", "GraphEntity", "GraphFact"):
            session.run(
                f"CREATE CONSTRAINT axios_{label} IF NOT EXISTS FOR (n:{label}) REQUIRE n.key IS UNIQUE"
            ).consume()
        session.run(
            "CREATE INDEX axios_graph_evidence IF NOT EXISTS FOR (f:GraphFact) ON (f.scope,f.chunk)"
        ).consume()


def write(snapshot, facts):
    scope = snapshot["tenant"] + "/" + snapshot["workspace"]
    doc = scope + "/" + snapshot["document"]

    def replace(tx):
        row = tx.run(
            """MERGE (d:GraphDocument {key:$doc}) SET d.lock=coalesce(d.lock,0)+1
                    WITH d WHERE coalesce(d.revision,0)<$revision SET d.revision=$revision RETURN d.key""",
            doc=doc,
            revision=snapshot["revision"],
        ).single()
        if not row:
            return
        # Remove only this document's old assertions, then retire its orphan endpoints.
        tx.run(
            """MATCH (:GraphDocument {key:$doc})-[:OWNS]->(f:GraphFact)
                OPTIONAL MATCH (f)-[]->(n:GraphEntity) WITH collect(DISTINCT f) AS fs,collect(DISTINCT n) AS ns
                FOREACH (f IN fs | DETACH DELETE f)
                WITH ns UNWIND ns AS n WITH n WHERE NOT (n)--() DELETE n""",
            doc=doc,
        ).consume()
        for pos in range(0, len(facts), 256):
            tx.run(
                """MATCH (d:GraphDocument {key:$doc}) UNWIND $facts AS item
                MERGE (f:GraphFact {key:$scope+'/'+item.id}) SET f+=item,f.scope=$scope
                MERGE (d)-[:OWNS]->(f)
                MERGE (a:GraphEntity {key:$scope+'/'+item.a}) MERGE (b:GraphEntity {key:$scope+'/'+item.b})
                MERGE (f)-[:SUBJECT]->(a) MERGE (f)-[:OBJECT]->(b)""",
                doc=doc,
                scope=scope,
                facts=facts[pos : pos + 256],
            ).consume()

    with driver().session(database="neo4j") as session:
        session.execute_write(replace)


def read(scope, chunks, focus_fact=None):
    params = {"scope": scope, "chunks": chunks, "focus": focus_fact}
    query = WINDOW_QUERY
    if focus_fact is not None:
        params["key"] = f"{scope}/{focus_fact}"
        query = FOCUSED_QUERY
    with driver().session(database="neo4j") as session:
        return [dict(row["f"]) for row in session.run(Query(query, timeout=3), **params)]
