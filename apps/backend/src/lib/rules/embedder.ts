/**
 * Embedding model interface: turns texts into vectors, so the rules index can
 * also be searched by meaning. Implemented by the Ollama adapter; tests use a
 * fake.
 */

import type { RulesConfig } from './rules-config';
import { createOllamaEmbedder } from './ollama-embedder';

export interface Embedder {
  /** Vectors of index entries, in input order. */
  embedDocuments(texts: string[]): Promise<number[][]>;
  /** Vector of a question. */
  embedQuery(text: string): Promise<number[]>;
}

/**
 * The question's vector, or undefined without an embedder or when it fails:
 * the rules index is then searched by keywords only, so a question is still
 * answered while the embedding model is not reachable.
 */
export async function embedQuestion(embedder: Embedder | undefined, question: string): Promise<number[] | undefined> {
  if (!embedder) return undefined;
  try {
    return await embedder.embedQuery(question);
  } catch (error) {
    console.warn(`Rules search by keywords only, the embedding model failed: ${error instanceof Error ? error.message : error}`);
    return undefined;
  }
}

/** The configured embedder, or undefined when RULES_EMBEDDING_MODEL is empty. */
export function embedderFor(config: Pick<RulesConfig, 'ollamaBaseUrl' | 'embeddingModel'>): Embedder | undefined {
  return config.embeddingModel
    ? createOllamaEmbedder({ baseUrl: config.ollamaBaseUrl, model: config.embeddingModel })
    : undefined;
}
