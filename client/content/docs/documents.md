# Documents and sharing

Document Intelligence stores source files, shows the indexing status of each version and controls who can read them.

## Select a file

The live library accepts PDF, DOCX, PPTX, XLSX, CSV, TXT, Markdown (`.md`), HTML, PNG and JPEG (`.jpg` or `.jpeg`). The maximum is 8 MiB per file. Operators can set a lower limit. Text formats require UTF-8 and must be enabled in production. Renaming a file does not convert it.

> The local evaluation library can report **This evaluation has ended** when adding a file. Use [Attach a text excerpt](/docs/quickstart#add-a-source) in Assistant for a local example. Use a live workspace to test indexing.

## Organize and share

1. With upload permission, choose an existing collection or create a private collection. Select **Upload document**. New uploads default to private.
2. Inspect the file after upload. An organizational owner with upload rights can use **Document access** to choose private or explicitly shared, workspace members, or collection members.
3. For a specific reader, enter the member ID and choose **Grant read access**. Check the current grants before broadening visibility. Private visibility can still include explicit grants.

## Replace a version

Use **Upload new version** on the existing document to preserve its history. Compare the **Cited version** and **Searchable** labels when following an old link. Inspect the structure or download the version if the preview lacks detail.

## Recover a job

Owners can cancel pending or running work. For failed or cancelled jobs, correct the underlying problem and choose **Retry indexing**. Choose **Reprocess** after a successful job to rebuild its index. If processing stays pending, check the [index worker](/docs/ingestion).
