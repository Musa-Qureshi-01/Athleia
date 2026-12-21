# Standalone ingestion

The standalone Ingestion service validates and normalizes a multipart upload inside its own application. It is a separate processing path from the console library.

## Follow a standalone upload

In `services/Ingestion-service`, the upload handler checks file size, type and duplicate digest. It saves the raw file, classifies it and awaits the pipeline router before writing its document record. The router has text, OCR and engineering pipelines. The application exposes status and normalized content.

## Test in isolation

Supply the service's `DATABASE_URL`, writable raw storage, its service key and the dependencies in its requirements file. Use a disposable database and test fixtures. A duplicate can return a conflict. An accepted response here cannot demonstrate that the [workspace index worker](/docs/ingestion) published any passages.
