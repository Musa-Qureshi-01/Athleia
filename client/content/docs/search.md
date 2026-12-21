# Enterprise Search

Enterprise Search finds document passages and console destinations. A destination opens an application. A passage shows evidence from a source.

## Find a source

Enter a distinctive phrase or equipment identifier, submit the search and select a passage. Compare the section, page and surrounding text in **Source preview**. Use the result type to separate documents from destinations. In a live workspace, narrow results by format or page when available.

> Search needs an indexed source in a live workspace. A file attached to the [Assistant preview](/docs/quickstart) does not become a searchable document.

## Choose a retrieval method

- **Hybrid** combines keyword and vector rankings and can include graph evidence.
- **Exact** is useful for a known identifier or document title.
- **Keyword** uses indexed terms. Try it when a model is unavailable.
- **Semantic** uses vectors from the configured encoder. Check [embedding settings](/docs/providers) before assuming a language model is installed.

## Check an empty result

Remove the page filter and search for a single term from the source. Confirm the revision is searchable and you still have access. Evaluation preview uses [local word matching](/docs/quickstart), so changing server models has no effect there.
