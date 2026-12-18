/**
 * Fake LLM client for tests.
 *
 * Stands in for the Ollama adapter at the system boundary: records the
 * messages it was asked to answer and replays a scripted output as chunks,
 * in the shape the real adapter yields (see the Ollama client contract test).
 */

import type { ChatMessage, ChatOptions, LlmChunk, LlmClient } from '@/lib/rules/llm-client';

export interface FakeLlm extends LlmClient {
  /** Messages of every call, in call order. */
  calls: ChatMessage[][];
  /** Options of every call (e.g. the answer schema), in call order. */
  options: Array<ChatOptions | undefined>;
}

/**
 * Plain strings are answer chunks; pass `{ kind: 'reasoning', text }` to
 * script the model's thinking before the answer.
 */
export function createFakeLlm(chunks: Array<string | LlmChunk>): FakeLlm {
  const calls: ChatMessage[][] = [];
  const options: Array<ChatOptions | undefined> = [];
  return {
    calls,
    options,
    async *streamChat(messages, chatOptions) {
      calls.push(messages);
      options.push(chatOptions);
      for (const chunk of chunks) {
        yield typeof chunk === 'string' ? { kind: 'answer', text: chunk } : chunk;
      }
    },
  };
}
