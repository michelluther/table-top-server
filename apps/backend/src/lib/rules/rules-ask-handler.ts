/**
 * Handler for POST /api/rules/ask.
 *
 * Retrieves the sections a question is about, asks the model with them and
 * streams the result as newline-delimited JSON events (see RulesStreamEvent).
 * Dependencies are passed in, so tests can run it with a fake LLM.
 */

import type { RulesStreamEvent } from '@dsa-monorepo/shared-types';
import { rulesQuestionSchema } from '@dsa-monorepo/validation';
import type { LlmClient } from './llm-client';
import type { RulesIndex } from './rules-index';
import { buildRulesPrompt } from './rules-prompt';

export interface RulesAskDependencies {
  openIndex: () => RulesIndex;
  llm: LlmClient;
  topK: number;
}

const encoder = new TextEncoder();

function encode(event: RulesStreamEvent): Uint8Array {
  return encoder.encode(`${JSON.stringify(event)}\n`);
}

export function createRulesAskHandler(deps: RulesAskDependencies) {
  return async function handleRulesAsk(request: Request): Promise<Response> {
    const parsed = rulesQuestionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return Response.json(
        { error: 'invalid_input', message: 'Bitte eine Frage mit 1 bis 500 Zeichen stellen.' },
        { status: 400 }
      );
    }
    const { question } = parsed.data;

    const index = deps.openIndex();
    let sections;
    let alwaysIncluded;
    try {
      alwaysIncluded = index.alwaysIncluded();
      sections = index.search(question, deps.topK);
    } finally {
      index.close();
    }

    const messages = buildRulesPrompt(question, [...alwaysIncluded, ...sections]);

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(
          encode({
            type: 'sources',
            sources: sections.map(({ section, heading, page }) => ({ section, heading, page })),
          })
        );
        for await (const text of deps.llm.streamChat(messages)) {
          controller.enqueue(encode({ type: 'token', text }));
        }
        controller.enqueue(encode({ type: 'done' }));
        controller.close();
      },
    });

    return new Response(stream, {
      headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' },
    });
  };
}
