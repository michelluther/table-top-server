/**
 * Handler for POST /api/rules/ask.
 *
 * Retrieves the sections a question is about (by keywords, and by meaning
 * when an embedder is given and reachable), asks the model with them and
 * streams the result as newline-delimited JSON events (see RulesStreamEvent).
 * The model answers in the JSON format of rules-answer: the explanation is
 * streamed as tokens, the result and the cited sections follow as events.
 * Dependencies are passed in, so tests can run it with a fake LLM.
 */

import type { RulesHeroDto, RulesSourceDto, RulesStreamEvent } from '@dsa-monorepo/shared-types';
import { rulesQuestionSchema } from '@dsa-monorepo/validation';
import { embedQuestion, type Embedder } from './embedder';
import type { LlmClient } from './llm-client';
import type { HeroContextLoader } from './hero-context';
import type { RulesIndex } from './rules-index';
import { ANSWER_SCHEMA, createAnswerReader } from './rules-answer';
import { buildRulesPrompt } from './rules-prompt';

export interface RulesAskDependencies {
  openIndex: () => RulesIndex;
  llm: LlmClient;
  /** Embeds the question, so the index is searched by meaning too; without it, by keywords only. */
  embedder?: Embedder;
  topK: number;
  loadHero: HeroContextLoader;
}

const encoder = new TextEncoder();

function line(event: RulesStreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}

function encode(event: RulesStreamEvent): Uint8Array {
  return encoder.encode(line(event));
}

function ndjson(body: ReadableStream<Uint8Array> | string): Response {
  return new Response(body, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' },
  });
}

export function createRulesAskHandler(deps: RulesAskDependencies) {
  /** Splits cited section numbers into sources the index knows and unknown numbers. */
  function citedSources(cited: string[]): { sources: RulesSourceDto[]; unknown: string[] } {
    const index = deps.openIndex();
    try {
      const sources = index.findSections(cited).map(({ section, heading, page }) => ({ section, heading, page }));
      const known = new Set(sources.map((s) => s.section));
      return { sources, unknown: cited.filter((s) => !known.has(s)) };
    } finally {
      index.close();
    }
  }

  return async function handleRulesAsk(request: Request): Promise<Response> {
    const parsed = rulesQuestionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return Response.json(
        { error: 'invalid_input', message: 'Bitte eine Frage mit 1 bis 500 Zeichen stellen.' },
        { status: 400 }
      );
    }
    const { question, heroId } = parsed.data;

    const questionVector = await embedQuestion(deps.embedder, question);
    const index = deps.openIndex();
    let sections;
    let alwaysIncluded;
    try {
      alwaysIncluded = index.alwaysIncluded();
      sections = index.search(question, deps.topK, questionVector);
    } finally {
      index.close();
    }

    let hero: RulesHeroDto | null = null;
    if (heroId !== undefined) {
      hero = await deps.loadHero(heroId);
      if (!hero) {
        return ndjson(
          line({
            type: 'error',
            code: 'unknown_hero',
            message: 'Diesen Helden gibt es nicht (mehr). Bitte die Heldenseite neu laden.',
          })
        );
      }
    }

    const messages = buildRulesPrompt(question, [...alwaysIncluded, ...sections], hero ?? undefined);

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(
          encode({
            type: 'sources',
            sources: sections.map(({ section, heading, page }) => ({ section, heading, page })),
            ...(hero ? { hero } : {}),
          })
        );
        let thinking = false;
        let cutOff = false;
        const reader = createAnswerReader();
        for await (const chunk of deps.llm.streamChat(messages, { schema: ANSWER_SCHEMA })) {
          if (chunk.kind === 'cut-off') {
            cutOff = true;
            controller.enqueue(encode({ type: 'cut-off' }));
            continue;
          }
          if (chunk.kind === 'reasoning') {
            // The model's deliberation is not shown; the panel only learns that it is thinking.
            if (!thinking) controller.enqueue(encode({ type: 'thinking' }));
            thinking = true;
            continue;
          }
          const text = reader.push(chunk.text);
          if (text) controller.enqueue(encode({ type: 'token', text }));
        }
        const answer = cutOff ? null : reader.finish();
        if (answer) {
          if (answer.result) controller.enqueue(encode({ type: 'result', text: answer.result }));
          controller.enqueue(encode({ type: 'cited', ...citedSources(answer.cited) }));
        }
        controller.enqueue(encode({ type: 'done' }));
        controller.close();
      },
    });

    return ndjson(stream);
  };
}
