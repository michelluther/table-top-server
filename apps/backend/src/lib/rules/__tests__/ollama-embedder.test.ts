/**
 * Ollama embedder contract tests.
 *
 * Replays a recorded response of Ollama's OpenAI-compatible embeddings endpoint
 * (qwen3-embedding:0.6b, two made-up sentences, vectors trimmed to four
 * dimensions), so the fake embedder used elsewhere can't drift from the real
 * response shape.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { createOllamaEmbedder } from '../ollama-embedder';

const recorded = fs.readFileSync(
  path.join(__dirname, '../../../../tests/fixtures/ollama-embeddings.json'),
  'utf8'
);

const config = { baseUrl: 'http://ollama', model: 'qwen3-embedding:0.6b' };

function stubFetch(respond: (body: { model: string; input: string[] }) => Response) {
  const requests: Array<{ url: string; body: { model: string; input: string[] } }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      requests.push({ url, body });
      return respond(body);
    })
  );
  return requests;
}

describe('Ollama embedder', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the entries to the embeddings endpoint and returns their vectors in input order', async () => {
    const requests = stubFetch(() => new Response(recorded, { headers: { 'Content-Type': 'application/json' } }));

    const vectors = await createOllamaEmbedder(config).embedDocuments([
      'Kesselprobe mit drei Kupferwürfeln',
      'Ein Sandsack Ballast hebt das Luftschiff',
    ]);

    expect(requests).toEqual([
      {
        url: 'http://ollama/v1/embeddings',
        body: {
          model: 'qwen3-embedding:0.6b',
          input: ['Kesselprobe mit drei Kupferwürfeln', 'Ein Sandsack Ballast hebt das Luftschiff'],
        },
      },
    ]);
    expect(vectors).toEqual([
      [0.025778016, -0.018538047, -0.014850337, 0.029607553],
      [0.0028894076, -0.035346005, -0.011168222, -0.0065094675],
    ]);
  });

  it('embeds many entries in several requests, keeping their order', async () => {
    // Answers like the recording, one vector per input, so the order is visible.
    const requests = stubFetch(({ input }) =>
      Response.json({
        object: 'list',
        data: input.map((text, index) => ({ object: 'embedding', embedding: [Number(text)], index })),
        model: 'qwen3-embedding:0.6b',
      })
    );
    const texts = Array.from({ length: 70 }, (_, i) => String(i));

    const vectors = await createOllamaEmbedder(config).embedDocuments(texts);

    expect(requests.length).toBeGreaterThan(1);
    expect(vectors).toEqual(texts.map((t) => [Number(t)]));
  });

  it('asks for a question with the retrieval instruction the model was trained with', async () => {
    const requests = stubFetch(() => new Response(recorded, { headers: { 'Content-Type': 'application/json' } }));

    const vector = await createOllamaEmbedder(config).embedQuery('Wie funktioniert eine Kesselprobe?');

    const [input] = requests[0].body.input;
    expect(input).toMatch(/^Instruct: .+\nQuery: Wie funktioniert eine Kesselprobe\?$/);
    expect(vector).toEqual([0.025778016, -0.018538047, -0.014850337, 0.029607553]);
  });

  it('fails when Ollama answers with an error, naming the model', async () => {
    // As Ollama answers for a model that was not pulled.
    stubFetch(() =>
      Response.json(
        {
          error: {
            message: 'model "qwen3-embedding:0.6b" not found, try pulling it first',
            type: 'not_found_error',
            param: null,
            code: null,
          },
        },
        { status: 404 }
      )
    );

    await expect(createOllamaEmbedder(config).embedQuery('Kesselprobe')).rejects.toThrow(
      /HTTP 404.*qwen3-embedding:0\.6b/
    );
  });
});
