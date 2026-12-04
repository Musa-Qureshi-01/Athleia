"""Attach reviewed legacy rows to principals following their first verified WorkOS sign-in."""
import argparse
import csv
import os

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

SOURCES = {
    "organizational_users": ("organizational", "user_id"),
    "evolution_accounts": ("evaluation", "session_id"),
}


def apply(db, rows):
    for row in rows:
        source = row["source_table"]
        realm, column = SOURCES[source]
        prior = db.execute(
            sql.SQL("select full_name from public.{} where {}=%s").format(
                sql.Identifier(source), sql.Identifier(column)
            ),
            (row["source_id"],),
        ).fetchone()
        principal = db.execute(
            "select principal_id from identity.external_identities where realm=%s and issuer=%s and subject=%s",
            (realm, row["issuer"], row["subject"]),
        ).fetchone()
        if prior is None or principal is None or not row["evidence_ref"].strip():
            raise ValueError(
                "Reviewed source row, verified subject and evidence reference required"
            )
        linked = db.execute(
            """
            insert into identity.legacy_links(source_table,source_id,realm,principal_id,evidence_ref) values(%s,%s,%s,%s,%s)
            on conflict(source_table,source_id) do update set evidence_ref=identity.legacy_links.evidence_ref
            where identity.legacy_links.principal_id=excluded.principal_id returning principal_id
        """,
            (
                source,
                row["source_id"],
                realm,
                principal["principal_id"],
                row["evidence_ref"],
            ),
        ).fetchone()
        if not linked:
            raise ValueError("Legacy record already mapped to another principal")
        if realm == "evaluation" and prior["full_name"]:
            db.execute(
                """update consumer.account_preferences p set preferences=jsonb_build_object('display_name',%s::text)||p.preferences
                from consumer.accounts a where a.id=p.account_id and a.principal_id=%s""",
                (prior["full_name"], principal["principal_id"]),
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Commit the reviewed mappings. Default is a rolled-back rehearsal.",
    )
    args = parser.parse_args()
    with open(
        args.manifest, encoding="utf-8-sig", newline=""
    ) as manifest, psycopg.connect(
        os.environ["AXIOS_MIGRATION_DSN"], row_factory=dict_row
    ) as db:
        apply(db, csv.DictReader(manifest))
        if not args.apply:
            db.rollback()
