# Assistant conversations

Axios Assistant keeps a conversation and returns source citations with workspace answers. Start with a focused question whose answer you can check.

## Ask with context

1. Verify the passage in [Enterprise Search](/docs/search). Open **Axios Assistant** and start a conversation.
2. Enter the document title, equipment tag or exact term in the question. **Context and model** lets you inspect available options. Keep automatic selection unless your deployment exposes a model.
3. Send the question and open a citation. Compare the excerpt and source version with the claim. A citation identifies evidence considered for the turn. It cannot verify every sentence.

Use **Attach a text excerpt** for a short TXT, Markdown or CSV file up to 12,000 bytes. The live composer prepends the attachment to the question. The combined limit is 12,000 characters. An attachment supplies context and does not restrict retrieval to that file.

![Context expanded below the question, showing the file picker for a text excerpt](/docs-images/context.png "In the evaluation preview, expand Context and use the file picker below the source selector.")

## Follow up or start over

Reopen a conversation from history to ask a follow-up. Recent completed messages with accessible evidence can influence the answer. Start a new conversation when changing equipment or testing a replacement document.

If the answer reports insufficient evidence, check the document version and permissions. If the model is unavailable, use [search](/docs/search) to read the source directly. The [evaluation preview](/docs/quickstart) returns matching passages only.
