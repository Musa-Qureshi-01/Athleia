# GitHub and Google Drive

The native connectors import a single GitHub or Google Drive file into Document Intelligence. Synchronization is explicit. Connecting a folder or repository does not start a crawl.

## Configure OAuth

Both providers need a backend `AXIOS_CONNECT_ENCRYPTION_KEY` suitable for Fernet and a registered `AXIOS_CONNECT_REDIRECT_URI`. For local development the default callback is `http://localhost:3000/workspace/integrations/connect`. Use the exact callback registered with the provider.

- **GitHub** requires a GitHub App installed on the selected repository with read access to contents and expiring user tokens. Set `AXIOS_CONNECT_GITHUB_CLIENT_ID` and `AXIOS_CONNECT_GITHUB_CLIENT_SECRET`.
- **Google Drive** requires a web OAuth client, the Drive API and read-only Drive access. Set `AXIOS_CONNECT_GOOGLE_CLIENT_ID` and `AXIOS_CONNECT_GOOGLE_CLIENT_SECRET`.

## Connect and sync

As an organization administrator with document upload rights, open **Integrations → Connections**. Choose the provider under **Connect a source**. Enter a GitHub path in the form `owner/repository/path/file.md` or the Drive file ID. Complete provider authorization, return to the console and choose **Sync source**.

```flow
The gateway owns OAuth and imports. An unchanged provider revision does not create a new version.
module|Connector|Authorized file target
HTTPS · provider read
external|GitHub or Drive|Revision and file
HTTPS · changed content
module|Gateway|Validate and store private version
SQL · enqueue indexing
queue|PostgreSQL|Document job
async · claim
service|Knowledge worker|Publish searchable content
```

## Check a failed sync

The connector limit is 1 MiB. Google Docs export as text. Check [file formats](/docs/documents), download permission and provider consent. Retry if the Drive version changed during the read. Disconnect a source when access ends and check the reported revocation outcome. Replacing the encryption key without migrating stored credentials requires reconnecting.
