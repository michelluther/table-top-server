/**
 * Fake embedder for tests.
 *
 * Stands in for the Ollama embedding model at the system boundary. Meaning is
 * faked with a few concepts: a text's vector counts its words that belong to
 * each concept (by word stem), plus one dimension every text shares, so texts
 * about the same concept are close even when they share no word. The concepts
 * fit the made-up fixture reference. Vectors are not normalized, like the
 * real model's are not guaranteed to be.
 */

import type { Embedder } from '@/lib/rules/embedder';

const CONCEPTS: string[][] = [
  // going up
  ['hebt', 'gewinn', 'steig', 'aufwärts'],
  // distance
  ['schritt', 'weit'],
  // weapons
  ['waffe', 'kanone', 'schleuder', 'schieß'],
];

function vectorOf(text: string): number[] {
  const words = text.toLocaleLowerCase('de').match(/\p{L}+/gu) ?? [];
  const counts = CONCEPTS.map((stems) => words.filter((w) => stems.some((s) => w.includes(s))).length);
  return [...counts, 1];
}

export interface FakeEmbedder extends Embedder {
  /** Every query text, in call order. */
  queries: string[];
}

/** Pass `failing: true` for an embedding model that is not reachable. */
export function createFakeEmbedder(options: { failing?: boolean } = {}): FakeEmbedder {
  const queries: string[] = [];
  const unreachable = () => Promise.reject(new TypeError('fetch failed'));
  return {
    queries,
    async embedDocuments(texts) {
      if (options.failing) return unreachable();
      return texts.map(vectorOf);
    },
    async embedQuery(text) {
      queries.push(text);
      if (options.failing) return unreachable();
      return vectorOf(text);
    },
  };
}
