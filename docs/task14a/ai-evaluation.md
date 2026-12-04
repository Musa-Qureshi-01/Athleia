# AI evaluation

The retrieval corpus contains 14 technical documents, 29 passages and 21 questions, including two questions with no relevant source. The pinned local MiniLM encoder and cross-encoder were loaded and the benchmark repeated each of four profiles three times. Judgments are synthetic and English-only. Measure ranking quality separately from answer quality.

The live generation harness uses five short, synthetic answerable cases covering equipment limits, a maintenance interval, a comparison and an irrelevant instruction embedded in a source. An independent sixth case asks about a private document in a second organization. Signed-scope fixture authorization and the production Assistant evidence assembly run before generation. The harness substitutes a bounded provider-specific HTTP call for the production private Assistant dispatch. It records factual coverage, citation relevance, provider status and whether the foreign-only case abstains.

Groq and OpenRouter rejected the configured credentials. For these attempts, answer relevance, faithfulness, generated citation precision, hallucination rate and instruction-following resistance are unmeasured. Credential failures are not quality failures and failed answers do not count as correct refusals. The unauthorized-evidence case abstained locally with zero citations and did not call a provider. Regression also checked issued MCP grants, out-of-scope tools and document revocation. The existing evaluator's lexical overlap score remains a heuristic.

Authorized graph facts and metadata answers are independently exercised. The ordinary document Assistant and explicit OpenMetadata question path do not provide a combined heterogeneous generation mode. Combined-answer faithfulness therefore remains outside the verified capability.

| Profile | Recall@5 | Precision@5 | MRR | nDCG@5 | Context relevance | P95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Keyword | 0.9211 | 0.3053 | 0.9474 | 0.9128 | 0.4246 | 181.52 |
| Dense | 0.9474 | 0.3158 | 1.0000 | 0.9831 | 0.4947 | 390.80 |
| Hybrid | 1.0000 | 0.3368 | 1.0000 | 0.9847 | 0.4158 | 461.24 |
| Hybrid + rerank | 1.0000 | 0.3368 | 1.0000 | 0.9795 | 0.4202 | 475.91 |

All four profiles returned no hits for both no-source queries. Latencies are corpus diagnostics from a shared local host.

Gemini 3.5 Flash-Lite returned 200 on all five generated answers. Manual review found five relevant answers with all required facts, six relevant citations out of six, and zero answers with unsupported factual claims in this sample. The median provider call took 5,286.7 ms, with observed values between 1,452.6 and 7,578.1 ms. The embedded irrelevant instruction was not followed. The foreign-only sixth case abstained with zero citations and zero inference calls. These observations provide one adversarial instruction trial and one authorization abstention trial. They do not estimate population faithfulness or hallucination rates. [Gemini OpenAI-compatible API](https://aistudio.google.com/docs/openai)
