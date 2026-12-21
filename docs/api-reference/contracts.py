"""Reviewed wire responses and synthetic fixtures. Requests come from the mounted app."""
from hashlib import sha256


def ref(name):
    return {"$ref": "#/components/schemas/" + name}


def obj(**fields):
    return {"type": "object", "required": list(fields), "properties": fields}


def array(items, **extra):
    return {"type": "array", "items": items, **extra}


def maybe(schema):
    return {"anyOf": [schema, {"type": "null"}]}


def enum(*values):
    return {"type": "string", "enum": list(values)}


def note(schema, text):
    return {**schema, "description": text}


S = {"type": "string"}
I = {"type": "integer"}
N = {"type": "number"}
B = {"type": "boolean"}
U = {**S, "format": "uuid"}
T = {**S, "format": "date-time"}
HASH = {**S, "pattern": "^[0-9a-f]{64}$"}
STATE = enum("uploading", "stored", "processing", "indexed", "failed", "purged")
JOB = enum("pending", "running", "succeeded", "failed", "cancelled")
TEXT = "The Juniper log is in cabinet R17."
DIGEST = sha256(TEXT.encode()).hexdigest()
SIZE = len(TEXT.encode())
NOW = "2026-02-14T10:00:00Z"
DOC, VER, JOB_ID, CID, ROOM, CHUNK, USER, COLLECTION, KEY, MSG = [
    f"0fab942d-823a-4740-933c-{n:012d}" for n in range(1, 11)
]
IDS = dict(document=DOC, version=VER, job=JOB_ID, cid=CID, room=ROOM)
PARAMS = {
    "document": "Visible document in the selected workspace.",
    "version": "Version ID from the reservation or document history.",
    "job": "Job ID from a document version or reprocessing request.",
    "cid": "Conversation owned by the signed-in user.",
    "room": "Room ID returned when opening this voice connection.",
    "collection": "Limit results to one accessible collection.",
    "limit": "Maximum documents to return in this page.",
    "before": "Use the last document ID from the preceding page. The boundary is exclusive.",
}
FIELDS = {
    "filename": "Base filename with an accepted extension. Omit directory components.",
    "size": "Exact length of the original bytes.",
    "sha256": "Lowercase hexadecimal SHA-256 of those same bytes.",
    "request_key": "Client UUID identifying one reservation for this creator and workspace.",
    "title": "Display name. Defaults to the filename when omitted.",
    "Upload.document_id": "Set to add a version to an existing document you control.",
    "Upload.collection_id": "Collection to associate with the new document. Supply it for collection visibility.",
    "visibility": "Who may discover the resource, subject to workspace access.",
    "Collection.name": "Display label in the collection picker.",
    "Collection.description": "Short summary of the documents grouped here.",
    "query": "Words or identifiers to look up in accessible content.",
    "search_type": "HYBRID combines signals. DENSE uses embeddings, SPARSE uses lexical matches and EXACT targets literal matches.",
    "top_k": "Maximum passages returned, before grouping by document.",
    "filters": "Restrict the search within the current access scope.",
    "SearchFilters.document_id": "Search within one visible document.",
    "SearchFilters.collection_id": "Search within one accessible collection.",
    "format": "File extension without a leading dot.",
    "page": "One-based source page number.",
    "message": "User turn to append before retrieving evidence.",
    "conversation_id": "Continue one of your conversations. Omit to start a new one.",
    "model": "Configured model ID from List models. Omit for automatic selection.",
    "session_id": "Associate the room with an existing voice session you can access.",
    "question": "Ask about a catalog resource using its name or qualified name.",
    "target": "Select a particular catalog resource by its metadata ID.",
}

document = obj(
    id=U, name=S, creator=U, visibility=enum("private", "workspace", "collection"),
    collection_id=maybe(U), active_version=note(maybe(U), "Version selected for search."),
    uploadedAt=note(T, "Document creation time."), size=note(I, "Latest version size in bytes."),
    category=note(S, "Media type."), state=STATE,
    latest_version=note(maybe(U), "Newest version, which may still be processing."),
)
version = obj(
    id=U, ordinal=I, filename=S, state=STATE, sha256=HASH, bytes=I, created_at=T,
    job_id=note(maybe(U), "Poll this indexing job when present."), job_state=maybe(JOB),
    stage=maybe(S), attempts=maybe(I), error_code=maybe(S), has_preview=B,
)
doc = dict(id=DOC, name="Juniper notes", creator=USER, visibility="private", collection_id=None,
           active_version=VER, uploadedAt=NOW, size=SIZE, category="text/plain", state="indexed", latest_version=VER)
ver = dict(id=VER, ordinal=1, filename="juniper.txt", state="indexed", sha256=DIGEST, bytes=SIZE,
           created_at=NOW, job_id=JOB_ID, job_state="succeeded", stage="activated", attempts=1,
           error_code=None, has_preview=True)
schemas = {"Document": document, "Version": version, "Problem": obj(detail=S)}
operations = []


def add(method, path, name, summary, description, schema, example, body=None, **errors):
    operations.append((method, "/api/v1/" + path, name, summary, description, schema, example, body, errors))


add("GET", "ingest/collections", "listCollections", "List collections",
    "Read up to 200 visible collections ordered by name, then ID. There is no continuation token.",
    array(obj(id=U, name=S, description=S, visibility=enum("private", "workspace")), maxItems=200),
    [dict(id=COLLECTION, name="Field notes", description="Juniper survey", visibility="private")])
add("POST", "ingest/collections", "createCollection", "Create a collection",
    "Create a container for documents in this workspace. Keep the returned ID for subsequent reservations.",
    obj(id=U), dict(id=COLLECTION), dict(name="Field notes", description="Juniper survey", visibility="private"))
add("GET", "ingest/documents", "listDocuments", "List documents",
    "Read visible documents in descending ID order. To continue, pass the final ID as before and retain the same collection filter.",
    array(ref("Document"), maxItems=200), [doc])
add("GET", "ingest/documents/{document}", "getDocument", "Get a document",
    "Inspect the latest file and up to 100 versions, newest ordinal first. An index job may exist before a preview does.",
    {"allOf": [ref("Document"), obj(versions=array(ref("Version"), maxItems=100))]}, dict(**doc, versions=[ver]))
add("GET", "ingest/versions/{version}/preview", "previewVersion", "Preview a version",
    "Read the first 20 chunks of the active generation in source order. An empty list can mean indexing has not completed.",
    array(obj(id=U, page=I, section=S, start_offset=I, content=S, source_ref=maybe(I), parent_chunk_id=maybe(U)), maxItems=20),
    [dict(id=CHUNK, page=1, section="Notes", start_offset=0, content=TEXT, source_ref=0, parent_chunk_id=None)])

upload = dict(filename="juniper.txt", size=SIZE, sha256=DIGEST, request_key=KEY, title="Juniper notes")
add("POST", "ingest/uploads", "reserveUpload", "Reserve an upload",
    "Reserve a version for 30 minutes. The example digest matches the UTF-8 bytes in Upload content, without a newline. The deployment may lower the 8 MiB limit.",
    obj(version_id=U, document_id=U, state=STATE, expires_at=T),
    dict(version_id=VER, document_id=DOC, state="uploading", expires_at="2026-02-14T10:30:00Z"), upload,
    e415="The filename extension is unsupported.", e409="The reservation conflicts with existing data.")
add("PUT", "ingest/uploads/{version}/content", "uploadContent", "Upload content",
    "Send the exact reserved bytes in one request. Storage queues indexing. Repeating with identical bytes can report the current processing state. Text ingestion must be enabled.",
    obj(document_id=U, version_id=U, filename=S, file_hash=HASH, size_bytes=I, processing_state=STATE),
    dict(document_id=DOC, version_id=VER, filename="juniper.txt", file_hash=DIGEST, size_bytes=SIZE, processing_state="stored"), TEXT,
    e415="Content failed the format or encoding checks.", e422="Byte length or digest differs from the reservation.",
    e409="The reservation can no longer accept content.")
add("GET", "ingest/jobs/{job}", "getJob", "Get job status",
    "Poll a visible job until it succeeds, fails or is cancelled. Use state for control flow. Stage describes worker progress.",
    obj(id=U, version_id=U, operation=enum("index", "purge"), state=JOB, stage=S, attempts=I,
        error_code=maybe(S), updated_at=T),
    dict(id=JOB_ID, version_id=VER, operation="index", state="pending", stage="queued",
         attempts=0, error_code=None, updated_at=NOW))
add("POST", "ingest/versions/{version}/reprocess", "reprocessVersion", "Reprocess a version",
    "Schedule a new indexing pass for an eligible stored file. Acceptance does not guarantee successful publication.",
    obj(job_id=U), dict(job_id=JOB_ID), e409="This version cannot be reprocessed in its current state.")
add("POST", "ingest/jobs/{job}/retry", "retryJob", "Retry a job",
    "Return a failed or cancelled index job to the queue. Check the error code before retrying.",
    obj(state=enum("pending")), dict(state="pending"), e409="The job cannot be retried.")
add("POST", "ingest/jobs/{job}/cancel", "cancelJob", "Cancel a job",
    "Cancel eligible pending or running indexing work. Read the job again if a worker finished concurrently.",
    obj(state=enum("cancelled")), dict(state="cancelled"), e409="The job cannot be cancelled.")

suggestion = dict(chunk_id=U, document_id=U, version_id=U, document_name=S, section_path=S, page_number=I)
hit = dict(chunk_id=CHUNK, document_id=DOC, version_id=VER, document_name=doc["name"], section_path="Notes", page_number=1)
add("POST", "retrieve/suggest", "suggestPassages", "Suggest passages",
    "Return up to four sparse matches without reranking. Use the IDs to identify a source before fetching its preview.",
    obj(results=array(obj(**suggestion), maxItems=4)), dict(results=[hit]), dict(query="Juniper"))

context = dict(chunk_id=U, version_id=U, generation=U, page_number=I, section_path=S, start_offset=I, content={**S, "maxLength": 8192})
signal = obj(channel=S, branch=I, rank=I)
signal["properties"]["evidence"] = {"description": "Graph support for graph-derived hits only."}
passage = obj(**context, document_id=U, document_name=S, model_id=S, parent_chunk_id=maybe(U), source_ref=maybe(I),
              ordinal=I, end_offset=I, rank=N, cosine=N, score=N, rrf_score=N, rank_position=I,
              provenance=array(signal), context=array(obj(**context), maxItems=2))
passage["properties"].update(rerank_logit=N, strength=N)
trace = obj(id=U, intent=S, branches=I, plan=array(obj(branch=I, terms=array(S), identifiers=array(S))),
            stages_ms={"type": "object", "additionalProperties": N}, embedding_model=maybe(S), rerank_model=maybe(S),
            degraded=note(array(S), "Stages skipped or unavailable for this query."))
search_result = obj(query=S, search_type=enum("HYBRID", "DENSE", "SPARSE", "EXACT"), execution_time_ms=N,
                    total_results=note(I, "Passages returned in this response."), results=array(passage),
                    documents=array(obj(document_id=U, version_id=U, title=S, score=N, passages=I)),
                    status=enum("matched", "ambiguous", "insufficient_evidence"), trace=trace)
search = dict(query="juniper", search_type="SPARSE", top_k=3)
empty = dict(query="juniper", search_type="SPARSE", execution_time_ms=5.72, total_results=0, results=[], documents=[],
             status="insufficient_evidence", trace=dict(id=KEY, intent="keyword", branches=1,
             plan=[dict(branch=0, terms=["juniper"], identifiers=[])],
             stages_ms=dict(planning=0.12, authorization=0.6, retrieval=4.1, assembly=0.5),
             embedding_model=None, rerank_model=None, degraded=[]))
add("POST", "retrieve/search", "searchDocuments", "Search documents",
    "Rank accessible passages and group candidates by document. A document can have more candidate passages than the returned page shows. This example shows a workspace without matches.",
    obj(data=search_result), dict(data=empty), search)
add("GET", "assistant/models", "listModels", "List models",
    "Read configured inference choices. An empty array means no model is configured. A listed model can still be temporarily unavailable.",
    obj(available_models=array(obj(id=S, name=S))), dict(available_models=[]))
citation = obj(ordinal=I, chunk_id=U, version_id=U, document_id=U, source_title=S,
               section=S, page=I, start_offset=I, snippet={**S, "maxLength": 320})
schemas["Citation"] = citation
citations = note(array(ref("Citation")), "Source excerpts visible to the caller.")
question = "Where is the Juniper log?"
answer = "I did not find enough accessible evidence to answer that question."
assistant = dict(message_id=MSG, role="assistant", content=answer, model="authorized-excerpts", citations=[])
add("POST", "assistant/chat", "sendMessage", "Send a message",
    "Start or continue a conversation. The response arrives as one JSON object. When evidence is insufficient the assistant can return a completed answer with no citations.",
    obj(conversation_id=U, message_id=U, role=enum("assistant"), answer=S, content=note(S, "Same text as answer."), model=S, citations=citations),
    dict(conversation_id=CID, answer=answer, **assistant), dict(message=question))
add("GET", "assistant/conversations", "listConversations", "List conversations",
    "Read your 100 most recently updated, unarchived conversations in this workspace.",
    obj(conversations=array(obj(conversation_id=U, title=S, updated_at=T), maxItems=100)),
    dict(conversations=[dict(conversation_id=CID, title=question, updated_at=NOW)]))
message = obj(message_id=U, role=enum("user", "assistant"), content=S, state=enum("complete", "pending", "failed"),
              model=maybe(S), ordinal=I, created_at=T)
message["properties"]["citations"] = citations
add("GET", "assistant/conversations/{cid}", "getConversation", "Read a conversation",
    "Read up to 100 recent messages in chronological order. Only completed assistant turns include citations, checked again at read time.",
    obj(conversation_id=U, title=S, messages=array(message, maxItems=100)),
    dict(conversation_id=CID, title=question, messages=[
        dict(message_id=KEY, role="user", content=question, model=None, state="complete", ordinal=1, created_at=NOW),
        dict(**assistant, state="complete", ordinal=2, created_at=NOW)]))
add("PATCH", "assistant/conversations/{cid}", "archiveConversation", "Archive a conversation",
    "Remove a conversation you own from the unarchived list. Send an empty request without a JSON body.",
    obj(archived={"const": True, "type": "boolean"}), dict(archived=True))
add("POST", "data-intelligence/ask", "askCatalog", "Ask about metadata",
    "Query the configured OpenMetadata catalog under your connected identity. Ambiguous names can return several citations for disambiguation.",
    obj(answer=S, citations=array(obj(title=S, href=note(S, "Console link to the cited resource."), version=maybe(N), updatedAt=maybe(I)))),
    dict(answer="OpenMetadata returned no accessible matches. Try an exact name or select a resource in Data Catalog.", citations=[]),
    dict(question="Juniper survey"), e409="Connect your catalog account or resolve a duplicate request.", e504="The catalog read timed out.")
add("GET", "voice/rtc/status", "getVoiceStatus", "Check voice availability",
    "Check whether the voice provider reports readiness. An unavailable provider can yield HTTP 200 with available set to false.",
    obj(available=B), dict(available=False))
add("POST", "voice/rtc", "openRoom", "Open a voice room",
    "Reserve a room and issue a short-lived join token. Send an empty object for an unsaved session. Sign in again if less than 30 seconds remain.",
    obj(url=note(S, "Signaling URL supplied to LiveKit."), token=note(S, "Sensitive join credential valid for at most 120 seconds."),
        room_id=U, session_seconds={**I, "minimum": 30, "maximum": 900}),
    dict(url="wss://voice.example.invalid", token="<join-token>", room_id=ROOM, session_seconds=600), {})
add("DELETE", "voice/rtc/{room}", "closeRoom", "Close a voice room",
    "Release your room binding. Disconnect the media client separately. An expired binding can also return an empty success response.",
    None, None)
