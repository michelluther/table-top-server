/**
 * Rules evaluation runner
 *
 * Runs a set of rules questions against the rules index, and optionally the
 * model, and reports per question whether the sections it needs were found.
 * In retrieval mode the model is not asked, so variants of the search can be
 * compared in seconds. The evaluation set itself quotes rules and stays local.
 */

import type { RulesStreamEvent } from '@dsa-monorepo/shared-types';
import { embedQuestion } from './embedder';
import type { ChatMessage, LlmClient } from './llm-client';
import { createRulesAskHandler, type RulesAskDependencies } from './rules-ask-handler';

export interface RulesEvaluationCase {
  question: string;
  heroId?: number;
  /** Section numbers the answer needs, e.g. ["7.8"]. */
  expectedSections: string[];
  /** The correct result, for the GM to compare the answer with. */
  expectedResult?: string;
}

export interface RulesEvaluationResult extends RulesEvaluationCase {
  /** Sections handed to the model besides the always-included ones, best first, each once. */
  retrievedSections: string[];
  /** Expected sections that were neither retrieved nor always included. */
  missingSections: string[];
  hit: boolean;
  /** Full mode only: the streamed explanation, without the model's reasoning. */
  answer?: string;
  /** Full mode only: the result the app shows on top, or null if the answer gave none or could not be read. */
  result?: string | null;
  /** Full mode only: cited sections the rules index knows. */
  citedSections?: string[];
  /** Full mode only: cited section numbers the rules index does not know. */
  unknownSections?: string[];
  /** Full mode only: whether the model stopped at the length cap; the answer is then the part so far. */
  cutOff?: boolean;
  /** Full mode only: whether the model reasoned before answering. */
  thought?: boolean;
  /** Full mode only: the error event's message, if the question ended with one. */
  error?: string | null;
  msToFirstToken?: number | null;
  msTotal?: number;
  /** Full mode only: the messages the model received (system prompt with sections and hero values, question). */
  prompt?: ChatMessage[];
}

export interface RulesEvaluationReport {
  /** Share of questions whose expected sections were all found. */
  hitRate: number;
  /** Full mode: answers the model stopped at the length cap. */
  cutOffCount: number;
  results: RulesEvaluationResult[];
}

export interface RulesEvaluationOptions {
  /** retrieval: search only, no model. full: ask the model through the rules handler, like the app. */
  mode: 'retrieval' | 'full';
  cases: RulesEvaluationCase[];
  deps: RulesAskDependencies;
}

function judge(c: RulesEvaluationCase, retrieved: string[], always: Set<string>) {
  const retrievedSections = [...new Set(retrieved)];
  const found = new Set([...retrievedSections, ...always]);
  const missingSections = c.expectedSections.filter((s) => !found.has(s));
  return { ...c, retrievedSections, missingSections, hit: missingSections.length === 0 };
}

/** Asks one question through the rules handler and reads its event stream as it arrives. */
async function askLikeTheApp(
  handler: (request: Request) => Promise<Response>,
  c: RulesEvaluationCase
) {
  const start = performance.now();
  const response = await handler(
    new Request('http://localhost/api/rules/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: c.question, heroId: c.heroId }),
    })
  );

  let sections: string[] = [];
  let answer = '';
  let thought = false;
  let cutOff = false;
  let result: string | null = null;
  let citedSections: string[] = [];
  let unknownSections: string[] = [];
  let error: string | null = response.ok ? null : `HTTP ${response.status}`;
  let msToFirstToken: number | null = null;
  const onEvent = (event: RulesStreamEvent) => {
    if (event.type === 'sources') sections = event.sources.map((s) => s.section);
    if (event.type === 'thinking') thought = true;
    if (event.type === 'cut-off') cutOff = true;
    if (event.type === 'result') result = event.text;
    if (event.type === 'cited') {
      citedSections = event.sources.map((s) => s.section);
      unknownSections = event.unknown;
    }
    if (event.type === 'error') error = event.message;
    if (event.type === 'token') {
      msToFirstToken ??= performance.now() - start;
      answer += event.text;
    }
  };

  if (response.ok && response.body) {
    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) if (line.trim()) onEvent(JSON.parse(line));
    }
    if (buffer.trim()) onEvent(JSON.parse(buffer));
  }

  return { sections, answer, result, citedSections, unknownSections, cutOff, thought, error, msToFirstToken, msTotal: performance.now() - start };
}

export async function runRulesEvaluation(options: RulesEvaluationOptions): Promise<RulesEvaluationReport> {
  const { cases, deps } = options;
  const questionVectors =
    options.mode === 'retrieval' ? await Promise.all(cases.map((c) => embedQuestion(deps.embedder, c.question))) : [];
  const index = deps.openIndex();
  let always: Set<string>;
  let results: RulesEvaluationResult[] = [];
  try {
    always = new Set(index.alwaysIncluded().map((s) => s.section));
    if (options.mode === 'retrieval') {
      results = cases.map((c, i) =>
        judge(c, index.search(c.question, deps.topK, questionVectors[i]).map((s) => s.section), always)
      );
    }
  } finally {
    index.close();
  }

  if (options.mode === 'full') {
    // Notes what the model receives, so the GM can check the prompt next to the answer.
    let prompt: ChatMessage[] | undefined;
    const llm: LlmClient = {
      streamChat(messages, options) {
        prompt = messages;
        return deps.llm.streamChat(messages, options);
      },
    };
    const handler = createRulesAskHandler({ ...deps, llm });
    for (const c of cases) {
      prompt = undefined;
      const { sections, ...answered } = await askLikeTheApp(handler, c);
      results.push({ ...judge(c, sections, always), ...answered, ...(prompt ? { prompt } : {}) });
    }
  }

  const hits = results.filter((r) => r.hit).length;
  return {
    hitRate: results.length === 0 ? 0 : hits / results.length,
    cutOffCount: results.filter((r) => r.cutOff).length,
    results,
  };
}
