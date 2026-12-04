import {
  executeSearch,
  type RetrievalResultItem,
  type SearchRequestPayload,
} from "./api";
export { consoleRequest, message, gatewayNotice } from "./api";
import { type ConsoleIdentity } from "./console-registry";
import { getCorpusDocuments, type CorpusDocument } from "./corpus-store";

const ignoredWords = new Set([
  "the",
  "and",
  "for",
  "from",
  "this",
  "with",
  "what",
  "where",
  "which",
  "about",
  "does",
  "how",
  "are",
  "can",
  "you",
  "tell",
]);

export function previewPassages(query: string, documents: CorpusDocument[]) {
  const words = [
    ...new Set(
      query.toLowerCase().match(/[\p{L}\p{N}]+(?:[-./][\p{L}\p{N}]+)*/gu),
    ),
  ].filter((word) => word.length > 1 && !ignoredWords.has(word));
  return documents
    .flatMap((doc) =>
      doc.chunks.map((chunk) => {
        const source = (
          doc.name +
          " " +
          chunk.section +
          " " +
          chunk.text
        ).toLowerCase();
        const matches = words.filter((word) => source.includes(word)).length;
        return {
          chunk_id: chunk.id,
          document_name: doc.name,
          section_path: chunk.section,
          page_number: chunk.page,
          content: chunk.text,
          score: matches / Math.max(words.length, 1),
        };
      }),
    )
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
}

export function previewEvidence(query: string, documents: CorpusDocument[]) {
  return previewPassages(query, documents)
    .slice(0, 3)
    .map((result) => ({
      source_title: result.document_name,
      page: result.page_number,
      snippet: result.content,
    }));
}

export async function passages(
  identity: ConsoleIdentity,
  query: string,
  signal: AbortSignal,
  type: SearchRequestPayload["search_type"] = "HYBRID",
): Promise<RetrievalResultItem[]> {
  if (identity.local) {
    return previewPassages(query, getCorpusDocuments(identity));
  }
  return (await executeSearch({ query, search_type: type, top_k: 20 }, signal))
    .results;
}
