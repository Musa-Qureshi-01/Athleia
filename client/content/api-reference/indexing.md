# Upload and indexing

A successful upload confirms storage. Search begins serving that version only after its index becomes active.

## Reserve and store

[Reserve an upload](/api-reference/reserve-upload) with a new `request_key`. Repeat the same registration to recover its version ID. Changing the digest, filename, byte count or registration under the same key can cause 409. Adding a version requires write access to the existing document. Publishing beyond private visibility and managing a collection require additional access.

[Upload content](/api-reference/upload-content) before the reservation expires. Send bytes without a multipart wrapper. The examples use the UTF-8 string `The Juniper log is in cabinet R17.` without a final newline.

Accepted filename extensions are pdf, docx, pptx, xlsx, csv, txt, md, html, png, jpg and jpeg. Matching an extension alone is insufficient. Content checks and deployment settings can still reject the file.

## Follow the job

```flow
The client polls the gateway. Worker completion does not push an event to the browser.
client|Desktop client|PUT reserved bytes over HTTPS
200 with document_id and version_id
service|Client reads document details|GET the document and locate versions[].job_id
async indexing runs independently of the client
queue|Index job|pending → running
GET job status over HTTPS
client|Client observes the outcome|succeeded, failed or cancelled
```

Use [Get a document](/api-reference/get-document) to locate the job for the returned version. Poll [Get job status](/api-reference/get-job) with increasing delays. A transient failure can return work to the queue. Stop on a terminal state. Check `active_version` before assuming a newly uploaded file is searchable.

## Recover from interruption

After reconnecting, read the existing job. An authorized writer can [retry a job](/api-reference/retry-job) after failure or cancellation, [cancel a job](/api-reference/cancel-job) while work is pending or running, or request [reprocessing](/api-reference/reprocess-version) for an eligible version. A conflicting transition can return 409. Read the current state before acting again.
