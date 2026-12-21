# Knowledge Explorer

Knowledge Explorer lets you trace a relationship back to the document that supports it. It requires access to documents and a configured graph projection.

## Inspect a relationship

1. Choose a document in **Knowledge Explorer**. Start with all relationships and a shallow traversal depth.
2. Select an entity to focus the graph. Use **Explore connections** to follow adjacent entities, then narrow the relationship filter.
3. Select a relationship and check the quote, page and revision in the source inspector. Choose **Open source version** to inspect the underlying document.

## Interpret missing links

The graph limits the size of each view. Refocus on a node or choose **Show document graph** to reset it. A new document can appear in search before graph synchronization finishes. Check [projection health](/docs/knowledge) if indexed documents consistently lack relationships.

Evaluation package examples illustrate the interface. Package lifecycle actions depend on a separate service and should not be used to confirm that a workspace graph is current.
