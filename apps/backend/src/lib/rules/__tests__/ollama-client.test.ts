/**
 * Ollama client contract tests (seam D).
 *
 * Replays a recorded stream from Ollama's OpenAI-compatible endpoint (a
 * reasoning model answering an arithmetic question, trimmed to a few deltas),
 * so the fake LLM used elsewhere can't drift from the real stream shape.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { createOllamaClient } from '../ollama-client';

const recorded = fs.readFileSync(
  path.join(__dirname, '../../../../tests/fixtures/ollama-reasoning-stream.sse'),
  'utf8'
);

function sseResponse(text: string, chunkSize: number): Response {
  const bytes = new TextEncoder().encode(text);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += chunkSize) controller.enqueue(bytes.slice(i, i + chunkSize));
      controller.close();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
}

const recordedLength = fs.readFileSync(
  path.join(__dirname, '../../../../tests/fixtures/ollama-length-stream.sse'),
  'utf8'
);

const recordedJson = fs.readFileSync(
  path.join(__dirname, '../../../../tests/fixtures/ollama-json-stream.sse'),
  'utf8'
);

const config = {
  baseUrl: 'http://ollama',
  model: 'qwen',
  reasoningEffort: 'low' as const,
  temperature: 1,
  presencePenalty: 1.5,
  maxTokens: 1500,
};

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const items: T[] = [];
  for await (const item of iterable) items.push(item);
  return items;
}

describe('Ollama client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('yields the reasoning and the answer as separate kinds of chunks, in stream order', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sseResponse(recorded, 97)));
    const client = createOllamaClient(config);

    const chunks = await collect(client.streamChat([{ role: 'user', content: 'Was ist 17+25?' }]));

    expect(chunks).toEqual([
      { kind: 'reasoning', text: 'Here' },
      { kind: 'reasoning', text: "'s" },
      { kind: 'reasoning', text: ' a' },
      { kind: 'answer', text: '4' },
      { kind: 'answer', text: '2' },
    ]);
  });

  it('asks the model with the configured reasoning effort', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => sseResponse('data: [DONE]\n\n', 64));
    vi.stubGlobal('fetch', fetchMock);
    const client = createOllamaClient(config);

    await collect(client.streamChat([{ role: 'user', content: 'Frage' }]));

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://ollama/v1/chat/completions');
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: 'qwen',
      stream: true,
      reasoning_effort: 'low',
      messages: [{ role: 'user', content: 'Frage' }],
    });
  });

  it('asks the model with the configured sampling instead of the model defaults', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => sseResponse('data: [DONE]\n\n', 64));
    vi.stubGlobal('fetch', fetchMock);
    const client = createOllamaClient({
      ...config,
      temperature: 0.2,
      presencePenalty: 0,
    });

    await collect(client.streamChat([{ role: 'user', content: 'Frage' }]));

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body as string)).toMatchObject({ temperature: 0.2, presence_penalty: 0 });
  });

  it('ends a stream the model stopped at the length cap with a cut-off chunk after the answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sseResponse(recordedLength, 61)));
    const client = createOllamaClient(config);

    const chunks = await collect(client.streamChat([{ role: 'user', content: 'Zähl bis 50.' }]));

    expect(chunks).toEqual([
      { kind: 'answer', text: '1' },
      { kind: 'answer', text: '\n2' },
      { kind: 'answer', text: '\n3' },
      { kind: 'answer', text: '\n4' },
      { kind: 'cut-off' },
    ]);
  });

  it('sends no cut-off chunk when the model ends the answer itself', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sseResponse(recorded, 97)));
    const client = createOllamaClient(config);

    const chunks = await collect(client.streamChat([{ role: 'user', content: 'Was ist 17+25?' }]));

    expect(chunks.some((c) => c.kind === 'cut-off')).toBe(false);
  });

  it('asks the model to stop at the configured answer length', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => sseResponse('data: [DONE]\n\n', 64));
    vi.stubGlobal('fetch', fetchMock);
    const client = createOllamaClient({ ...config, maxTokens: 900 });

    await collect(client.streamChat([{ role: 'user', content: 'Frage' }]));

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body as string)).toMatchObject({ max_tokens: 900 });
  });

  it('asks for output that follows the given JSON schema, and only when one is given', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => sseResponse('data: [DONE]\n\n', 64));
    vi.stubGlobal('fetch', fetchMock);
    const client = createOllamaClient(config);
    const schema = { type: 'object', properties: { ergebnis: { type: 'string' } }, required: ['ergebnis'] };

    await collect(client.streamChat([{ role: 'user', content: 'Frage' }], { schema }));
    await collect(client.streamChat([{ role: 'user', content: 'Frage' }]));

    const [withSchema, without] = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body as string));
    expect(withSchema.response_format).toEqual({ type: 'json_schema', json_schema: { name: 'antwort', schema } });
    expect(without).not.toHaveProperty('response_format');
  });

  it('streams output that follows the schema as answer chunks that join to the JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sseResponse(recordedJson, 53)));
    const client = createOllamaClient(config);

    const chunks = await collect(client.streamChat([{ role: 'user', content: 'Wie viel ist 17+25?' }], { schema: {} }));

    const output = chunks.map((c) => (c.kind === 'answer' ? c.text : '')).join('');
    expect(Object.keys(JSON.parse(output))).toEqual(['erklaerung', 'ergebnis', 'quellen']);
  });
});

