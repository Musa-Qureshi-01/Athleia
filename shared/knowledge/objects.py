"""Immutable private objects. The locator always comes from an authorized database row."""

from contextlib import closing
from functools import lru_cache
from hashlib import sha256
import os
from pathlib import Path
import tempfile
from uuid import UUID

from fastapi import HTTPException

MAX_BYTES = 8 * 1024 * 1024


def storage_config():
    backend = os.getenv("AXIOS_OBJECT_BACKEND", "local")
    bucket = os.getenv("AXIOS_OBJECT_BUCKET", "knowledge")
    if backend not in {"local", "s3"} or not bucket:
        raise HTTPException(503, "Private storage is unavailable")
    return backend, bucket


FORMATS = {
    "pdf",
    "docx",
    "pptx",
    "xlsx",
    "csv",
    "txt",
    "md",
    "html",
    "png",
    "jpg",
    "jpeg",
}


def validate_filename(name):
    if (
        not name
        or len(name) > 200
        or any(c in name for c in '/\\:"<>|?*')
        or any(ord(c) < 32 for c in name)
    ):
        raise HTTPException(422, "Invalid filename")
    if Path(name).suffix.lower()[1:] not in FORMATS:
        raise HTTPException(415, "Unsupported document format")


def validate_bytes(data, row):
    if len(data) != row["bytes"] or sha256(data).hexdigest() != row["sha256"]:
        raise HTTPException(422, "Content length or checksum mismatch")
    ext = Path(row["filename"]).suffix.lower()
    if ext in {".pdf", ".docx", ".pptx", ".xlsx", ".png", ".jpg", ".jpeg"}:
        signatures = {
            ".pdf": b"%PDF-",
            ".png": bytes.fromhex("89504E470D0A1A0A"),
            ".jpg": bytes.fromhex("FFD8FF"),
            ".jpeg": bytes.fromhex("FFD8FF"),
        }
        magic = signatures.get(ext, bytes.fromhex("504B0304"))
        if not data.startswith(magic):
            raise HTTPException(
                415, "File signature does not match the selected format"
            )
        return
    try:
        body = data.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(415, "Expected UTF-8 text") from None
    if not body.strip() or any(ord(c) < 32 and c not in "\n\t\r\f" for c in body):
        raise HTTPException(415, "Unsupported file contents")
    if (
        os.getenv("ENVIRONMENT", "").lower() == "production"
        and os.getenv("AXIOS_ENABLE_TEXT_UPLOADS") != "1"
    ):
        raise HTTPException(503, "Text ingestion has not been enabled")
    return body


def key(row):
    return (
        "/".join(
            str(UUID(str(row[k])))
            for k in ("tenant_id", "workspace_id", "document_id", "id")
        )
        + "/original"
    )


@lru_cache(maxsize=1)
def s3():
    import boto3
    from botocore.config import Config

    return boto3.client(
        "s3",
        config=Config(
            connect_timeout=3,
            read_timeout=12,
            retries={"max_attempts": 3, "mode": "standard"},
        ),
    )


def location(row):
    backend, bucket = storage_config()
    if (row["backend"], row["bucket"]) != (backend, bucket):
        raise HTTPException(503, "Object backend configuration mismatch")
    if backend == "s3":
        return key(row)
    root = os.getenv("AXIOS_PRIVATE_OBJECT_ROOT")
    if not root or not Path(root).is_absolute():
        raise HTTPException(503, "Configure an absolute private object root")
    return Path(root) / key(row)


def write(row, data):
    validate_bytes(data, row)
    dest = location(row)
    if row["backend"] == "s3":
        client = s3()
        from botocore.exceptions import ClientError

        try:
            client.put_object(
                Bucket=row["bucket"],
                Key=dest,
                Body=data,
                IfNoneMatch="*",
                ContentType="application/octet-stream",
            )
        except ClientError as e:
            if e.response["ResponseMetadata"]["HTTPStatusCode"] != 412:
                raise
            read(row)
        return
    dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        dir=dest.parent, prefix=".stage-", delete=False
    ) as f:
        stage = Path(f.name)
        try:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
            f.close()
            try:
                os.link(stage, dest)
                if os.name == "posix":
                    directory = os.open(dest.parent, os.O_RDONLY)
                    try:
                        os.fsync(directory)
                    finally:
                        os.close(directory)
            except FileExistsError:
                read(row)
        finally:
            stage.unlink(missing_ok=True)


def read(row):
    src = location(row)
    if row["backend"] == "s3":
        with closing(s3().get_object(Bucket=row["bucket"], Key=src)["Body"]) as stream:
            data = stream.read(row["bytes"] + 1)
    else:
        with src.open("rb") as stream:
            data = stream.read(row["bytes"] + 1)
    if len(data) != row["bytes"] or sha256(data).hexdigest() != row["sha256"]:
        raise OSError("Object integrity check failed")
    return data


def remove(row):
    src = location(row)
    if row["backend"] == "s3":
        s3().delete_object(Bucket=row["bucket"], Key=src)
    else:
        src.unlink(missing_ok=True)
        if src.parent.is_dir():
            for stage in src.parent.glob(".stage-*"):
                stage.unlink(missing_ok=True)


def check_storage():
    backend, bucket = storage_config()
    if backend == "s3":
        s3().head_bucket(Bucket=bucket)
        return
    root = Path(os.environ["AXIOS_PRIVATE_OBJECT_ROOT"])
    if not root.is_absolute():
        raise OSError("Absolute private directory required")
    with tempfile.TemporaryFile(dir=root) as probe:
        probe.write(b"probe")
        probe.flush()
