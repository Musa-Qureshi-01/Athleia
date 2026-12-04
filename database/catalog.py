"""Render the maintained data dictionary using read-only PostgreSQL catalogs."""

import os
import re
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parents[1]
DOMAINS = [
    "access",
    "assets",
    "compliance",
    "consumer",
    "governance",
    "graph",
    "identity",
    "intake",
    "integrations",
    "issues",
    "knowledge",
    "maintenance",
    "notify",
    "organizations",
    "tenancy",
    "telemetry",
    "voice",
]


def literal(value):
    return "`" + str(value).replace("|", "\\|").replace("\n", " ") + "`"


def render(db):
    # Include only known legacy application relations when installed alongside the authority.
    bootstrap = (ROOT / "supabase_schema.sql").read_text(encoding="utf8")
    legacy = re.findall(r"CREATE TABLE IF NOT EXISTS (\w+)", bootstrap, re.I)
    relations = db.execute(
        """
        select c.oid,n.nspname||'.'||c.relname as name,c.relkind,c.relrowsecurity,c.relacl::text
        from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where c.relkind in ('r','v') and (n.nspname=any(%s) or (n.nspname='public' and c.relname=any(%s)))
        order by n.nspname,c.relname""",
        (DOMAINS, legacy),
    ).fetchall()
    lines = [
        "# Database dictionary",
        "",
        "Generated from the PostgreSQL catalog on the migrated legacy installation. The public relations appear only when the legacy bootstrap was installed. The [ownership matrix](ownership.md) gives business meanings and writers. UUID columns named tenant_id and workspace_id identify the authorization scope. Dates with time zone represent instants. Source offsets count normalized characters. Storage sizes are bytes. Generated vector columns and search projections derive from source evidence. The [Neo4j property dictionary](../task08/README.md#graph-model) covers the separate graph projection.",
        "",
        "The ACL entries use PostgreSQL privilege notation. The owner has implicit privileges. An empty application ACL on a table grants no additional runtime privileges. Primary and unique constraints create backing indexes. Standalone indexes are listed separately. Views follow their underlying relations' policies when using security_invoker.",
        "",
    ]
    for oid, name, kind, rls, acl in relations:
        lines.extend(
            [
                "## " + name,
                "",
                ("View" if kind == "v" else "Base table")
                + " · RLS "
                + ("enabled" if rls else "off")
                + ".",
                "",
                "| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |",
                "| --- | --- | --- | --- | --- |",
            ]
        )
        for col, typ, required, generated, default, grants in db.execute(
            """
            select a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attgenerated,
                   pg_get_expr(d.adbin,d.adrelid),a.attacl::text from pg_attribute a
            left join pg_attrdef d on (d.adrelid,d.adnum)=(a.attrelid,a.attnum)
            where a.attrelid=%s and a.attnum>0 and not a.attisdropped order by a.attnum""",
            (oid,),
        ):
            expression = ("generated " if generated else "") + (default or "")
            lines.append(
                "| "
                + " | ".join(
                    [
                        literal(col),
                        literal(typ),
                        "no" if required else "yes",
                        literal(expression) if expression else "—",
                        literal(grants) if grants else "—",
                    ]
                )
                + " |"
            )
        details = db.execute(
            """
            select conname,pg_get_constraintdef(oid) from pg_constraint where conrelid=%s and contype<>'n'
            order by contype,conname""",
            (oid,),
        ).fetchall()
        indexes = db.execute(
            """select i.indexrelid::regclass::text,pg_get_indexdef(i.indexrelid) from pg_index i
            where i.indrelid=%s and not exists(select from pg_constraint k where k.conindid=i.indexrelid and k.conrelid=i.indrelid)
            order by 1""",
            (oid,),
        ).fetchall()
        lines.extend(["", "Table ACL " + literal(acl or "owner default") + ".", ""])
        for label, entries in (
            ("Constraints", details),
            ("Additional indexes", indexes),
        ):
            if entries:
                lines.extend([label, ""])
                lines.extend(
                    "- " + literal(key) + " — " + literal(val) for key, val in entries
                )
                lines.append("")
        policies = db.execute(
            """select policyname,cmd,roles,qual,with_check from pg_policies
             where schemaname||'.'||tablename=%s order by policyname""",
            (name,),
        ).fetchall()
        if policies:
            lines.extend(["Policies", ""])
            for key, cmd, roles, qual, check in policies:
                lines.append(
                    "- "
                    + literal(key)
                    + " "
                    + cmd
                    + " for "
                    + ", ".join(roles)
                    + (" using " + literal(qual) if qual else "")
                    + (" with check " + literal(check) if check else "")
                )
            lines.append("")
        if kind == "v":
            opts, definition = db.execute(
                "select reloptions,pg_get_viewdef(oid,true) from pg_class where oid=%s",
                (oid,),
            ).fetchone()
            lines.extend(
                [
                    "View options " + literal(", ".join(opts or [])) + ".",
                    "",
                    "```sql",
                    definition,
                    "```",
                    "",
                ]
            )
    return "\n".join(lines)


if __name__ == "__main__":
    with psycopg.connect(os.environ["AXIOS_CATALOG_DSN"]) as db:
        db.execute("set transaction read only")
        text = render(db)
    (ROOT / "docs/database/dictionary.md").write_text(text, encoding="utf8")
