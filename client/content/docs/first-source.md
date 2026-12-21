# First source and answer

In a live workspace, publish a document and check a generated answer against its indexed version.

## Check prerequisites

You need Document Intelligence, Enterprise Search and Axios Assistant, upload and query permissions, and an installation with a running index worker and [inference provider](/docs/providers). Use a non-sensitive test file.

## Publish the file

1. Save the [Juniper example](/docs/quickstart#add-a-source) as UTF-8 text. If text uploads are disabled, export the same sentences as a searchable PDF.
2. Open **Document Intelligence → Upload document** and choose the file.
3. Select the document and inspect **Version history**. Wait for **Searchable** next to the new version. A stored file can still be waiting for a worker.

## Verify the answer

Search for `Juniper` in **Enterprise Search**. Check the file and passage before sending a question. In a new **Axios Assistant** conversation, ask **Which cabinet holds the Juniper inspection log?**

Open the supporting source and compare the answer with `R17`. Wording varies by model. If search finds the text but chat is unavailable, check [inference configuration](/docs/generation). If search finds nothing, [inspect the job](/docs/documents).
