/**
 * Embedder backed by a local Ollama, via its native embeddings endpoint.
 *
 * The native endpoint is used because it takes the context size: the model's
 * default (32k tokens) needs so much memory that Ollama unloads the chat model
 * to make room, and every question then waits for the chat model to load
 * again. Index entries are at most about 600 tokens.
 *
 * Index entries are sent as they are, in batches; a question gets the
 * retrieval instruction that Qwen3 embedding models expect in front of a query
 * (entries need none).
 */

import type { Embedder } from './embedder';

export interface OllamaEmbedderConfig {
  /** e.g. http://127.0.0.1:11434 */
  baseUrl: string;
  model: string;
}

/** Entries per request: keeps each request small while the index is embedded. */
const BATCH_SIZE = 32;

const CONTEXT_TOKENS = 2048;

const QUERY_INSTRUCTION =
  'Instruct: Given a question about the rules of a tabletop role-playing game, retrieve the rules sections that answer it\nQuery: ';

export function createOllamaEmbedder(config: OllamaEmbedderConfig): Embedder {
  async function embed(input: string[]): Promise<number[][]> {
    const response = await fetch(`${config.baseUrl}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: config.model, input, options: { num_ctx: CONTEXT_TOKENS } }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Ollama embeddings (${config.model}) answered with HTTP ${response.status}: ${detail}`);
    }
    const { embeddings } = (await response.json()) as { embeddings: number[][] };
    return embeddings;
  }

  return {
    async embedDocuments(texts) {
      const vectors: number[][] = [];
      for (let i = 0; i < texts.length; i += BATCH_SIZE) {
        vectors.push(...(await embed(texts.slice(i, i + BATCH_SIZE))));
      }
      return vectors;
    },
    async embedQuery(text) {
      const [vector] = await embed([QUERY_INSTRUCTION + text]);
      return vector;
    },
  };
}
