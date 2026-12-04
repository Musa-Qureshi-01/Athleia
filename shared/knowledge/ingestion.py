"""Supervise isolated parsers and normalize their output into citation-sized chunks."""

import asyncio
from contextlib import suppress
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
from uuid import uuid4

from .indexing import TAG

ENGINE = Path(__file__).with_name("parsers") / "engine.py"
PROFILE = "structured-lexical-256-v2"
IMAGE = "axios-parser:task05"
TOKEN = re.compile(
    r"[A-Za-z0-9]{1,16}(?:[-_/][A-Za-z0-9]{1,16}){1,8}|\d{1,16}\.\d{1,16}|\w{1,16}|[^\w\s]",
    re.UNICODE,
)
MAX_OUTPUT = 12 * 1024 * 1024
STAGES = {"validation", "parsing", "extraction", "normalization"}
ERRORS = {"invalid_document", "resource_limit", "parser_unavailable", "empty_document"}


class IngestionError(Exception):
    pass


class LeaseLost(Exception):
    pass


def profile():
    return (
        PROFILE
        + ":"
        + sha256(os.getenv("AXIOS_PARSER_IMAGE", IMAGE).encode()).hexdigest()[:16]
    )


async def parse(data, extension, stage):
    # Only the standard-library text decoder runs locally in development.
    container = (
        extension != "txt" or os.getenv("ENVIRONMENT", "").lower() == "production"
    )
    name = "axios-parse-" + uuid4().hex
    env = None
    if container:
        command = [
            "docker",
            "run",
            "--pull=never",
            "--rm",
            "-i",
            "--name",
            name,
            "--network=none",
            "--read-only",
            "--cap-drop=ALL",
            "--security-opt=no-new-privileges",
            "--pids-limit=96",
            "--memory=1536m",
            "--memory-swap=1536m",
            "--cpus=2",
            "--tmpfs",
            "/tmp:rw,nosuid,nodev,size=128m",
            "--user",
            "65532:65532",
            os.getenv("AXIOS_PARSER_IMAGE", IMAGE),
            extension,
        ]
    else:
        command = [sys.executable, "-I", str(ENGINE), extension]
        env = {
            k: v
            for k, v in os.environ.items()
            if k.upper() in {"SYSTEMROOT", "WINDIR", "TEMP", "TMP", "PATH"}
        }
    try:
        proc = await asyncio.create_subprocess_exec(
            *command,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            limit=MAX_OUTPUT + 1024,
            env=env,
        )
    except OSError as exc:
        raise IngestionError("parser_unavailable") from exc

    current_stage = "validation"

    async def exchange():
        nonlocal current_stage
        proc.stdin.write(data)
        await proc.stdin.drain()
        proc.stdin.close()
        payload = None
        total = 0
        while line := await proc.stdout.readline():
            total += len(line)
            if total > MAX_OUTPUT + 2048:
                raise IngestionError("resource_limit")
            item = json.loads(line)
            if item.get("stage") in STAGES:
                current_stage = item["stage"]
                stage(current_stage)
            elif item.get("error") in ERRORS:
                raise IngestionError(item["error"])
            elif "result" in item:
                payload = item["result"]
            else:
                raise IngestionError("invalid_document")
        status = await proc.wait()
        if status or payload is None:
            raise IngestionError(
                "parser_timeout"
                if status == 142
                else ("resource_limit" if status == 137 else "parser_unavailable")
            )
        return payload

    async def supervise():
        task = asyncio.create_task(exchange())
        try:
            while not task.done():
                done, _ = await asyncio.wait({task}, timeout=4)
                if not done:
                    stage(current_stage)
            return task.result()
        finally:
            if not task.done():
                task.cancel()
                with suppress(asyncio.CancelledError):
                    await task

    try:
        return await asyncio.wait_for(supervise(), timeout=160)
    except asyncio.TimeoutError as exc:
        raise IngestionError("parser_timeout") from exc
    except ValueError as exc:
        raise IngestionError(
            "resource_limit" if "limit" in str(exc).lower() else "invalid_document"
        ) from exc
    except (BrokenPipeError, ConnectionResetError) as exc:
        raise IngestionError("parser_unavailable") from exc
    finally:
        if proc.returncode is None:
            with suppress(ProcessLookupError):
                proc.kill()
            await proc.communicate()
            if container:
                cleanup = await asyncio.create_subprocess_exec(
                    "docker",
                    "rm",
                    "-f",
                    name,
                    stdout=asyncio.subprocess.DEVNULL,
                    stderr=asyncio.subprocess.DEVNULL,
                )
                await asyncio.wait_for(cleanup.wait(), timeout=15)


def chunk(structure):
    chunks = []
    offset = 0
    headings = {}
    sources = {}
    for ref, item in enumerate(structure["blocks"]):
        section = item["section"]
        heading = item["kind"] in {"section_header", "heading", "title"}
        parent = sources.get(item.get("parent_source"))
        if parent is None:
            path = (
                section.rsplit(" / ", 1)[0]
                if heading and " / " in section
                else ("" if heading else section)
            )
            parent = headings.get(path)
        first = len(chunks)
        text = item["text"]
        tokens = list(TOKEN.finditer(text))
        start = 0
        while start < len(tokens):
            end = min(start + 256, len(tokens))
            if end < len(tokens):
                # Keep paragraphs, sentences and table rows whole whenever they fit.
                for split in range(end - 1, start + 128, -1):
                    if (
                        "\n" in text[tokens[split - 1].end() : tokens[split].start()]
                        or tokens[split - 1].group() in ".!?"
                    ):
                        end = split
                        break
            lo = tokens[start].start()
            hi = tokens[end - 1].end()
            fragment = text[lo:hi]
            chunks.append(
                {
                    "ordinal": len(chunks),
                    "block": ref,
                    "page": item["page"],
                    "section": section,
                    "parent": first if start else parent,
                    "offset": offset + lo,
                    "text": fragment,
                    "tags": sorted(
                        {t.upper() for t in TAG.findall(fragment) if len(t) <= 128}
                    )[:128],
                }
            )
            if len(chunks) > 2048:
                raise IngestionError("resource_limit")
            start = end
        if first < len(chunks):
            if heading:
                headings[section] = first
            if item.get("source"):
                sources.setdefault(item["source"], first)
        offset += len(text) + 1
    if not chunks:
        raise IngestionError("empty_document")
    return chunks
