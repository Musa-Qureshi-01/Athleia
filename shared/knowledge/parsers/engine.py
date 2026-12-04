"""Credential-free parser executable. Input is an original on stdin, output is bounded JSON lines."""

from contextlib import closing
import time
import base64
import csv
import io
import json
import os
import re
import sys
import unicodedata
import warnings
import zipfile
from functools import lru_cache
from pathlib import PurePosixPath

LIMIT = 8 * 1024 * 1024
MAX_OUTPUT = 12 * 1024 * 1024
MAX_PAGES = 160


class LimitError(ValueError):
    pass


def event(**value):
    encoded = json.dumps(
        value, ensure_ascii=True, allow_nan=False, separators=(",", ":")
    )
    if len(encoded) > MAX_OUTPUT:
        raise LimitError()
    sys.stdout.buffer.write(encoded.encode("ascii") + b"\n")
    sys.stdout.buffer.flush()


def check_office(data, extension):
    from defusedxml import ElementTree

    main = {
        "docx": "word/document.xml",
        "pptx": "ppt/presentation.xml",
        "xlsx": "xl/workbook.xml",
    }[extension]
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        if len(entries) > 2048 or sum(e.file_size for e in entries) > 64 * 1024 * 1024:
            raise LimitError()
        names = set()
        sheets = []
        targets = {}
        merges = {}
        for entry in entries:
            name = entry.filename
            lower = name.lower()
            if (
                name in names
                or "\\" in name
                or PurePosixPath(name).is_absolute()
                or ".." in PurePosixPath(name).parts
            ):
                raise ValueError()
            names.add(name)
            if entry.flag_bits & 1 or any(
                s in lower for s in ("vbaproject", "/embeddings/", "/activex/")
            ):
                raise ValueError()
            if entry.file_size > 16 * 1024 * 1024 or entry.file_size > max(
                1024 * 1024, entry.compress_size * 200
            ):
                raise LimitError()
            if lower.endswith((".xml", ".rels")):
                root = ElementTree.fromstring(archive.read(name), forbid_dtd=True)
                if lower.endswith(".rels") and any(
                    r.get("TargetMode") == "External"
                    and not r.get("Type", "").endswith("/hyperlink")
                    for r in root
                ):
                    raise ValueError()
                if lower == "xl/workbook.xml":
                    sheets = [
                        (
                            item.attrib["name"],
                            next(
                                value
                                for key, value in item.attrib.items()
                                if key.endswith("}id")
                            ),
                        )
                        for item in root.findall(".//{*}sheet")
                    ]
                    if len(sheets) > MAX_PAGES:
                        raise LimitError()
                if lower == "xl/_rels/workbook.xml.rels":
                    targets = {
                        r.get("Id"): (
                            r.get("Target", "").lstrip("/")
                            if r.get("Target", "").startswith("/")
                            else "xl/" + r.get("Target", "")
                        )
                        for r in root
                    }
                if extension == "xlsx" and lower.startswith("xl/worksheets/"):
                    # Bound sparse declared coordinates before a spreadsheet backend can expand them.
                    merges[name] = [
                        cell.attrib["ref"] for cell in root.findall(".//{*}mergeCell")
                    ]
                    if len(merges[name]) > 10000:
                        raise LimitError()
                    for cell in root.iter():
                        if cell.tag.rsplit("}", 1)[-1] in (
                            "dimension",
                            "c",
                            "mergeCell",
                        ):
                            ref = cell.get("ref", cell.get("r", ""))
                            for col, row in re.findall(r"([A-Z]+)(\d+)", ref):
                                if (
                                    int(row) > 20000
                                    or len(col) > 2
                                    or (len(col) == 2 and col > "IV")
                                ):
                                    raise LimitError()
        if main not in names or "[Content_Types].xml" not in names:
            raise ValueError()

        return [
            {"name": label, "merged_ranges": merges.get(targets.get(ref), [])}
            for label, ref in sheets
        ]


def block(kind, text, page=1, section="", **metadata):
    return {
        "kind": kind,
        "text": str(text),
        "page": page,
        "section": section,
        **metadata,
    }


def thumbnail(image):
    image = image.convert("RGB")
    image.thumbnail((1000, 1000))
    target = io.BytesIO()
    image.save(target, format="PNG", optimize=False)
    if target.tell() > 512 * 1024:
        target = io.BytesIO()
        image.save(target, format="JPEG", quality=72)
        mime = "image/jpeg"
    else:
        mime = "image/png"
    return {
        "mime": mime,
        "data": base64.b64encode(target.getvalue()).decode("ascii"),
        "width": image.width,
        "height": image.height,
    }


@lru_cache(maxsize=1)
def ocr_engine():
    from rapidocr_onnxruntime import RapidOCR

    return RapidOCR(intra_op_num_threads=1, inter_op_num_threads=1)


def image_blocks(image, page, section):
    import numpy as np

    if image.width * image.height > 20000000:
        raise LimitError()
    image = image.convert("RGB")
    image.thumbnail((2000, 2000))
    words, _ = ocr_engine()(np.ascontiguousarray(np.asarray(image)[:, :, ::-1]))
    result = []
    for polygon, text, confidence in words or []:
        result.append(
            block(
                "ocr",
                text,
                page,
                section,
                confidence=round(float(confidence), 4),
                polygon=[
                    [round(x / image.width, 5), round(y / image.height, 5)]
                    for x, y in polygon
                ],
            )
        )
    result.append(block("figure", "", page, section, image=thumbnail(image)))
    return result


def pdf_blocks(data, progress):
    import pdfplumber
    import pypdfium2 as pdfium

    result = []
    hierarchy = ""
    with pdfplumber.open(io.BytesIO(data)) as pdf, closing(
        pdfium.PdfDocument(data)
    ) as renderer:
        if len(pdf.pages) > MAX_PAGES:
            raise LimitError()
        progress("extraction")
        for number, page in enumerate(pdf.pages, 1):
            if len(page.chars) > 100000 or page.width * page.height <= 0:
                raise LimitError()
            tables = page.find_tables()
            entries = []
            for table in tables:
                grid = table.extract()
                entries.append(
                    (
                        table.bbox[1],
                        table.bbox[0],
                        block(
                            "table",
                            "\n".join(" | ".join(v or "" for v in row) for row in grid),
                            number,
                            grid=grid,
                            bbox=list(table.bbox),
                        ),
                    )
                )
            lines = page.extract_text_lines(return_chars=True)
            for line in lines:
                x = (line["x0"] + line["x1"]) / 2
                y = (line["top"] + line["bottom"]) / 2
                if any(
                    x0 <= x <= x1 and y0 <= y <= y1
                    for x0, y0, x1, y1 in (t.bbox for t in tables)
                ):
                    continue
                chars = line.pop("chars", [])
                heading = bool(
                    chars
                    and max(c["size"] for c in chars) >= 15
                    and len(line["text"]) < 180
                )
                entries.append(
                    (
                        line["top"],
                        line["x0"],
                        block(
                            "heading" if heading else "text",
                            line["text"],
                            number,
                            bbox=[line["x0"], line["top"], line["x1"], line["bottom"]],
                        ),
                    )
                )
            for _, __, item in sorted(entries, key=lambda e: e[:2]):
                if item["kind"] == "heading":
                    hierarchy = item["text"]
                item["section"] = hierarchy or f"Page {number}"
                result.append(item)
            # Render scanned pages and mixed/vector drawings. Geometry and OCR are observations.
            shapes = len(page.lines) + len(page.curves) + len(page.rects)
            if not lines or page.images or shapes >= 3:
                scale = min(2.25, 2000 / max(page.width, page.height))
                with closing(renderer[number - 1]) as source:
                    bitmap = source.render(scale=scale)
                    try:
                        image = bitmap.to_pil().copy()
                    finally:
                        bitmap.close()
                if not lines or page.images:
                    visual = image_blocks(image, number, hierarchy or f"Page {number}")
                    native = {line["text"].casefold() for line in lines}
                    result.extend(
                        v
                        for v in visual
                        if not v["text"] or v["text"].casefold() not in native
                    )
                else:
                    result.append(
                        block("figure", "", number, hierarchy, image=thumbnail(image))
                    )
                from itertools import chain, islice

                result[-1]["geometry"] = [
                    {
                        "kind": path["object_type"],
                        "bbox": [float(path[k]) for k in ("x0", "top", "x1", "bottom")],
                        "points": [
                            [float(x), float(y)] for x, y in path.get("pts", [])[:128]
                        ],
                    }
                    for path in islice(chain(page.lines, page.curves, page.rects), 2048)
                ]
                result[-1]["vector_paths"] = shapes
                result[-1]["page_size_points"] = [float(page.width), float(page.height)]
            page.close()
    return result


def office_blocks(data, ext, progress):
    from docling_core.types.io import DocumentStream
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.backend_options import (
        HTMLBackendOptions,
        MarkdownBackendOptions,
    )
    from docling.document_converter import (
        DocumentConverter,
        HTMLFormatOption,
        MarkdownFormatOption,
    )

    fmt = {
        "docx": InputFormat.DOCX,
        "pptx": InputFormat.PPTX,
        "xlsx": InputFormat.XLSX,
        "html": InputFormat.HTML,
        "md": InputFormat.MD,
    }[ext]
    options = {
        InputFormat.HTML: HTMLFormatOption(
            backend_options=HTMLBackendOptions(
                fetch_images=False, enable_local_fetch=False, enable_remote_fetch=False
            )
        ),
        InputFormat.MD: MarkdownFormatOption(
            backend_options=MarkdownBackendOptions(
                fetch_images=False, enable_local_fetch=False, enable_remote_fetch=False
            )
        ),
    }
    converter = DocumentConverter(allowed_formats=[fmt], format_options=options)
    doc = converter.convert(
        DocumentStream(name="source." + ext, stream=io.BytesIO(data)),
        max_num_pages=MAX_PAGES,
        max_file_size=LIMIT,
    ).document
    result = []
    headings = {}
    progress("extraction")
    for item, depth in doc.iterate_items():
        kind = item.label.value
        source = item.self_ref
        meta = {
            "source": source,
            "parent_source": item.parent.cref if item.parent else None,
            "depth": depth,
        }
        text = getattr(item, "text", "")
        if kind in ("title", "section_header"):
            level = getattr(item, "level", None) or depth
            headings = {k: v for k, v in headings.items() if k < level}
            headings[level] = text
        if kind == "table":
            grid = item.data.grid
            if sum(len(r) for r in grid) > 100000:
                raise LimitError()
            rows = [[c.text for c in row] for row in grid]
            text = "\n".join(" | ".join(row) for row in rows)
            meta["grid"] = rows
            meta["spans"] = [
                [c.start_row_offset_idx, c.start_col_offset_idx, c.row_span, c.col_span]
                for c in item.data.table_cells
                if c.row_span > 1 or c.col_span > 1
            ]
        prov = item.prov[0] if item.prov else None
        page = prov.page_no if prov else 1
        meta["page_kind"] = {"xlsx": "sheet", "pptx": "slide"}.get(
            ext, "physical" if prov else "logical"
        )
        if prov:
            box = prov.bbox
            meta.update(
                bbox=[box.l, box.t, box.r, box.b], origin=box.coord_origin.value
            )
        section = " / ".join(headings.values()) or {
            "pptx": f"Slide {page}",
            "xlsx": f"Sheet {page}",
        }.get(ext, "Document")
        if kind == "picture":
            ref = getattr(item, "image", None)
            image = ref.pil_image if ref is not None else None
            if image:
                result.extend({**meta, **b} for b in image_blocks(image, page, section))
            else:
                result.append(
                    block("figure", item.caption_text(doc), page, section, **meta)
                )
        elif text.strip():
            result.append(block(kind, text, page, section, **meta))
    return result


def parse(data, ext, progress=lambda s: None):
    if not data or len(data) > LIMIT:
        raise LimitError()
    progress("validation")
    sheets = check_office(data, ext) if ext in ("docx", "pptx", "xlsx") else []
    progress("parsing")
    if ext in ("md", "html", "docx", "pptx", "xlsx"):
        parser = "docling"
        blocks = office_blocks(data, ext, progress)
        seen = set()
        for item in blocks:
            page = item["page"]
            if 1 <= page <= len(sheets):
                sheet = sheets[page - 1]
                item["sheet"] = sheet["name"]
                if item["section"] == f"Sheet {page}":
                    item["section"] = sheet["name"]
                if page not in seen:
                    item["merged_ranges"] = sheet["merged_ranges"]
                    seen.add(page)
    elif ext == "pdf":
        parser = "pdfplumber-pdfium"
        blocks = pdf_blocks(data, progress)
    elif ext in ("jpg", "jpeg", "png"):
        from PIL import Image

        with Image.open(io.BytesIO(data)) as image:
            progress("extraction")
            blocks = image_blocks(image, 1, "Image")
        parser = "rapidocr-ppocr"
    elif ext == "csv":
        progress("extraction")
        csv.field_size_limit(256 * 1024)
        rows = list(
            csv.reader(io.StringIO(data.decode("utf-8-sig"), newline=""), strict=True)
        )
        if len(rows) > 20000 or sum(len(r) for r in rows) > 100000:
            raise LimitError()
        blocks = [
            block(
                "table",
                "\n".join(" | ".join(row) for row in rows),
                grid=rows,
                section="Table",
            )
        ]
        parser = "csv"
    elif ext == "txt":
        progress("extraction")
        blocks = [
            block("text", para, n, f"Page {n}")
            for n, page in enumerate(data.decode("utf-8-sig").split("\f"), 1)
            for para in re.split(r"\r?\n\s*\r?\n", page)
            if para.strip()
        ]
        parser = "utf8"
    else:
        raise ValueError()
    if len(blocks) > 10000 or sum(len(b["text"]) for b in blocks) > 2000000:
        raise LimitError()
    progress("normalization")
    for item in blocks:
        item["text"] = unicodedata.normalize(
            "NFC", item["text"].replace("\r\n", "\n")
        ).strip()
    if not any(b["text"] for b in blocks):
        if not any(b.get("image") for b in blocks):
            raise EOFError()
        # Still preserve a source image with an explicitly labelled figure anchor.
        for item in blocks:
            if item.get("image"):
                item["text"] = "Figure on page " + str(item["page"])
    result = {"parser": parser, "blocks": blocks, "format": ext}
    if sheets:
        result["sheets"] = sheets
    return result


if __name__ == "__main__":
    try:
        if os.name == "posix":
            import resource, signal

            resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
            resource.setrlimit(
                resource.RLIMIT_FSIZE, (64 * 1024 * 1024, 64 * 1024 * 1024)
            )
            signal.alarm(150)
        if sys.argv[1] != "txt":
            from PIL.Image import DecompressionBombWarning

            warnings.filterwarnings("error", category=DecompressionBombWarning)
        start = time.monotonic()
        result = parse(
            sys.stdin.buffer.read(LIMIT + 1), sys.argv[1], lambda s: event(stage=s)
        )
        result["elapsed_s"] = round(time.monotonic() - start, 4)
        if os.name == "posix":
            usage = resource.getrusage(resource.RUSAGE_SELF)
            result["peak_rss_kib"] = usage.ru_maxrss
            result["cpu_s"] = round(usage.ru_utime + usage.ru_stime, 4)
        event(result=result)
    except (LimitError, MemoryError):
        event(error="resource_limit")
    except EOFError:
        event(error="empty_document")
    except (ImportError, ModuleNotFoundError):
        event(error="parser_unavailable")
    except Exception:
        event(error="invalid_document")
