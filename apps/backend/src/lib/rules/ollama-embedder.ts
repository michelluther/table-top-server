/**
 * Embedder backed by a local Ollama, via its OpenAI-compatible embeddings endpoint.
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

const QUERY_INSTRUCTION =
  'Instruct: Given a question about the rules of a tabletop role-playing game, retrieve the rules sections that answer it\nQuery: ';

export function createOllamaEmbedder(config: OllamaEmbedderConfig): Embedder {
  async function embed(input: string[]): Promise<number[][]> {
    const response = await fetch(`${config.baseUrl}/v1/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: config.model, input }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Ollama embeddings (${config.model}) answered with HTTP ${response.status}: ${detail}`);
    }
    const { data } = (await response.json()) as { data: Array<{ embedding: number[]; index: number }> };
    return [...data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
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
