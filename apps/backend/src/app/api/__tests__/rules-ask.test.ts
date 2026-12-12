/**
 * Rules questions API tests (seam A: POST /api/rules/ask).
 *
 * The handler runs for real against a rules index built from a fixture
 * reference with made-up rules; only the LLM is replaced by a fake.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { RulesStreamEvent } from '@dsa-monorepo/shared-types';
import { buildRulesIndex, openRulesIndex } from '@/lib/rules/rules-index';
import { createRulesAskHandler } from '@/lib/rules/rules-ask-handler';
import { createFakeLlm } from '../../../../tests/helpers/fakeLlm';

const fixture = fs.readFileSync(
  path.join(__dirname, '../../../../tests/fixtures/rules-reference.md'),
  'utf8'
);

function ask(body: unknown): Request {
  return new Request('http://localhost/api/rules/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readEvents(response: Response): Promise<RulesStreamEvent[]> {
  const text = await response.text();
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line));
}

describe('POST /api/rules/ask', () => {
  let dir: string;
  let dbPath: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-ask-'));
    dbPath = path.join(dir, 'rules-index.sqlite3');
    buildRulesIndex(fixture, dbPath);
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('hands the sections the question is about to the model, and not unrelated ones', async () => {
    const llm = createFakeLlm(['Drei Kupferwürfel.']);
    const handler = createRulesAskHandler({ openIndex: () => openRulesIndex(dbPath), llm, topK: 2 });

    await readEvents(await handler(ask({ question: 'Wie funktioniert eine Kesselprobe?' })));

    const prompt = llm.calls[0].map((m) => m.content).join('\n');
    expect(prompt).toContain('Eine Kesselprobe wird mit drei Kupferwürfeln abgelegt.');
    expect(prompt).not.toContain('Luftschiff');
  });

  it('always hands the conventions and the cheat sheet to the model, whatever the question', async () => {
    const llm = createFakeLlm(['Zehn Schritt.']);
    const handler = createRulesAskHandler({ openIndex: () => openRulesIndex(dbPath), llm, topK: 1 });

    await readEvents(await handler(ask({ question: 'Was bewirkt ein Sandsack Ballast?' })));

    const prompt = llm.calls[0].map((m) => m.content).join('\n');
    expect(prompt).toContain('Ein Sandsack Ballast hebt das Luftschiff um zehn Schritt.');
    expect(prompt).toContain('| SW | Segelwert des Schiffs |');
    expect(prompt).toContain('Erst laden, dann zielen.');
  });

  it('hands only the table row a question names to the model, labelled with its table', async () => {
    const llm = createFakeLlm(['3W6+2.']);
    const handler = createRulesAskHandler({ openIndex: () => openRulesIndex(dbPath), llm, topK: 1 });

    const events = await readEvents(
      await handler(ask({ question: 'Wie viel Schaden macht die Kristallkanone?' }))
    );

    const prompt = llm.calls[0].map((m) => m.content).join('\n');
    expect(prompt).toContain('Bordwaffen');
    expect(prompt).toContain('Waffe: Kristallkanone · Schaden: 3W6+2 · Reichweite: 80 Schritt');
    expect(prompt).not.toContain('Harpunenschleuder');
    expect(events[0]).toEqual({
      type: 'sources',
      sources: [{ section: '2.4', heading: 'Luftwaffen', page: 'S. 46' }],
    });
  });

  it('streams the sources first, then the answer as tokens, then done', async () => {
    const llm = createFakeLlm(['Drei ', 'Kupferwürfel.']);
    const handler = createRulesAskHandler({ openIndex: () => openRulesIndex(dbPath), llm, topK: 1 });

    const events = await readEvents(await handler(ask({ question: 'Kesselprobe' })));

    expect(events).toEqual([
      { type: 'sources', sources: [{ section: '1.1', heading: 'Kesselprobe', page: 'S. 12' }] },
      { type: 'token', text: 'Drei ' },
      { type: 'token', text: 'Kupferwürfel.' },
      { type: 'done' },
    ]);
  });

  it.each([
    ['an empty question', { question: '' }],
    ['a question of only spaces', { question: '   ' }],
    ['a question over 500 characters', { question: 'x'.repeat(501) }],
    ['no question', {}],
  ])('rejects %s without asking the model', async (_case, body) => {
    const llm = createFakeLlm(['egal']);
    const handler = createRulesAskHandler({ openIndex: () => openRulesIndex(dbPath), llm, topK: 2 });

    const response = await handler(ask(body));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'invalid_input' });
    expect(llm.calls).toHaveLength(0);
  });
});
