/**
 * Rules evaluation runner tests (seam C).
 *
 * Runs made-up questions against the fixture reference; the model is a fake.
 * The real evaluation set quotes rules and stays local, outside the repo.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildRulesIndex, embedRulesIndex, openRulesIndex } from '../rules-index';
import { createFakeEmbedder } from '../../../../tests/helpers/fakeEmbedder';
import { runRulesEvaluation } from '../rules-evaluation';
import { ANSWER_SCHEMA } from '../rules-answer';
import type { LlmClient } from '../llm-client';
import { createHeroContextLoader } from '../hero-context';
import { createFakeLlm } from '../../../../tests/helpers/fakeLlm';
import { getTestPrisma } from '../../../../tests/helpers/testDb';

const fixture = fs.readFileSync(
  path.join(__dirname, '../../../../tests/fixtures/rules-reference.md'),
  'utf8'
);

describe('Rules evaluation', () => {
  let dir: string;
  let dbPath: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-eval-'));
    dbPath = path.join(dir, 'rules-index.sqlite3');
    buildRulesIndex(fixture, dbPath);
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('in retrieval mode reports which expected sections were found, without asking the model', async () => {
    const llm = createFakeLlm(['egal']);

    const report = await runRulesEvaluation({
      mode: 'retrieval',
      cases: [
        { question: 'Wie funktioniert eine Kesselprobe?', expectedSections: ['1.1'] },
        { question: 'Wie weit trägt ein Rauchtopf?', expectedSections: ['2.4', '2.2'] },
      ],
      deps: {
        openIndex: () => openRulesIndex(dbPath),
        llm,
        topK: 2,
        loadHero: createHeroContextLoader(getTestPrisma()),
      },
    });

    expect(llm.calls).toHaveLength(0);
    expect(report.hitRate).toBe(0.5);
    expect(report.results.map((r) => ({ hit: r.hit, missing: r.missingSections }))).toEqual([
      { hit: true, missing: [] },
      { hit: false, missing: ['2.2'] },
    ]);
    expect(report.results[0].retrievedSections[0]).toBe('1.1');
  });

  it('in retrieval mode searches by meaning too when given an embedder, like the app', async () => {
    await embedRulesIndex(dbPath, createFakeEmbedder());

    const report = await runRulesEvaluation({
      mode: 'retrieval',
      cases: [{ question: 'Wie gewinnt man an Höhe?', expectedSections: ['2.2'] }],
      deps: {
        openIndex: () => openRulesIndex(dbPath),
        llm: createFakeLlm(['egal']),
        embedder: createFakeEmbedder(),
        topK: 3,
        loadHero: createHeroContextLoader(getTestPrisma()),
      },
    });

    expect(report.results[0]).toMatchObject({ hit: true, missingSections: [] });
  });

  it('in full mode asks the model like the app does and records the answer, thinking and timings', async () => {
    const llm = createFakeLlm([{ kind: 'reasoning', text: 'Drei Würfel …' }, 'Drei ', 'Kupferwürfel.']);

    const report = await runRulesEvaluation({
      mode: 'full',
      cases: [
        {
          question: 'Wie funktioniert eine Kesselprobe?',
          expectedSections: ['1.1'],
          expectedResult: 'drei Kupferwürfel',
        },
      ],
      deps: {
        openIndex: () => openRulesIndex(dbPath),
        llm,
        topK: 2,
        loadHero: createHeroContextLoader(getTestPrisma()),
      },
    });

    const [result] = report.results;
    expect(llm.calls).toHaveLength(1);
    expect(result).toMatchObject({
      hit: true,
      expectedResult: 'drei Kupferwürfel',
      answer: 'Drei Kupferwürfel.',
      thought: true,
      error: null,
    });
    expect(result.retrievedSections[0]).toBe('1.1');
    expect(result.msToFirstToken).toBeGreaterThanOrEqual(0);
    expect(result.msTotal).toBeGreaterThanOrEqual(result.msToFirstToken ?? 0);
  });

  it('in full mode records the prompt exactly as the model received it', async () => {
    const llm = createFakeLlm(['Drei Kupferwürfel.']);

    const report = await runRulesEvaluation({
      mode: 'full',
      cases: [{ question: 'Wie funktioniert eine Kesselprobe?', expectedSections: ['1.1'] }],
      deps: {
        openIndex: () => openRulesIndex(dbPath),
        llm,
        topK: 2,
        loadHero: createHeroContextLoader(getTestPrisma()),
      },
    });

    expect(report.results[0].prompt).toEqual(llm.calls[0]);
    expect(report.results[0].prompt?.at(-1)?.content).toContain('Wie funktioniert eine Kesselprobe?');
  });

  it('in full mode keeps the answer so far when the model stopped at the length cap, marks it cut off and counts it', async () => {
    // Cuts off only the answer to the question about airships.
    const llm: LlmClient = {
      async *streamChat(messages) {
        const question = messages[messages.length - 1].content;
        if (question.includes('Luftschiff')) {
          yield { kind: 'answer', text: 'Ein Luftschiff braucht ' };
          yield { kind: 'cut-off' };
        } else {
          yield { kind: 'answer', text: 'Drei Kupferwürfel.' };
        }
      },
    };

    const report = await runRulesEvaluation({
      mode: 'full',
      cases: [
        { question: 'Wie funktioniert eine Kesselprobe?', expectedSections: ['1.1'] },
        { question: 'Wie schnell ist ein Luftschiff?', expectedSections: [] },
      ],
      deps: {
        openIndex: () => openRulesIndex(dbPath),
        llm,
        topK: 2,
        loadHero: createHeroContextLoader(getTestPrisma()),
      },
    });

    expect(report.results.map(({ answer, cutOff }) => ({ answer, cutOff }))).toEqual([
      { answer: 'Drei Kupferwürfel.', cutOff: false },
      { answer: 'Ein Luftschiff braucht ', cutOff: true },
    ]);
    expect(report.cutOffCount).toBe(1);
  });

  it('in full mode records the result the answer gives on top, the sections it cites and the cited ones the index does not know', async () => {
    const llm = createFakeLlm([
      '{"erklaerung": "Drei Kupferwürfel.", "ergebnis": "Drei Würfel.", "quellen": ["1.1", "9.9"]}',
    ]);

    const report = await runRulesEvaluation({
      mode: 'full',
      cases: [{ question: 'Wie funktioniert eine Kesselprobe?', expectedSections: ['1.1'], expectedResult: 'drei Kupferwürfel' }],
      deps: {
        openIndex: () => openRulesIndex(dbPath),
        llm,
        topK: 2,
        loadHero: createHeroContextLoader(getTestPrisma()),
      },
    });

    expect(report.results[0]).toMatchObject({
      answer: 'Drei Kupferwürfel.',
      result: 'Drei Würfel.',
      citedSections: ['1.1'],
      unknownSections: ['9.9'],
    });
  });

  it('in full mode records no result for an answer that gives none', async () => {
    const llm = createFakeLlm(['Drei ', 'Kupferwürfel.']);

    const report = await runRulesEvaluation({
      mode: 'full',
      cases: [{ question: 'Wie funktioniert eine Kesselprobe?', expectedSections: ['1.1'] }],
      deps: {
        openIndex: () => openRulesIndex(dbPath),
        llm,
        topK: 2,
        loadHero: createHeroContextLoader(getTestPrisma()),
      },
    });

    expect(report.results[0]).toMatchObject({ answer: 'Drei Kupferwürfel.', result: null, citedSections: [], unknownSections: [] });
  });

  it('in full mode asks the model with the same answer schema as the app', async () => {
    const llm = createFakeLlm(['{"erklaerung": "Drei Kupferwürfel.", "ergebnis": "Drei Würfel.", "quellen": []}']);

    await runRulesEvaluation({
      mode: 'full',
      cases: [{ question: 'Wie funktioniert eine Kesselprobe?', expectedSections: ['1.1'] }],
      deps: {
        openIndex: () => openRulesIndex(dbPath),
        llm,
        topK: 2,
        loadHero: createHeroContextLoader(getTestPrisma()),
      },
    });

    expect(llm.options[0]?.schema).toEqual(ANSWER_SCHEMA);
  });
});

