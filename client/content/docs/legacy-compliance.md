# Standalone compliance

The standalone Compliance service demonstrates document scans and findings. It is separate from the workspace review queue.

## Follow a scan

The service accepts a document identifier, attempts to read package content over HTTP and runs checks including metadata, approval, expiry and section rules. Agent nodes support semantic evaluation. The service repository tracks scans and findings.

## Identify simulated input

Configure the service database, knowledge service URL and provider through its own settings. Verify the fetched document independently. The reader can return simulated content when package lookup fails. A completed scan alone cannot establish that the intended document was inspected. Use [Safety and compliance](/docs/compliance) to record an actual workspace review.
