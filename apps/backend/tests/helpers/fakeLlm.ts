/**
 * Fake LLM client for tests.
 *
 * Stands in for the Ollama adapter at the system boundary: records the
 * messages it was asked to answer and replays a scripted answer as chunks,
 * like the real adapter streams text chunks.
 */

import type { ChatMessage, LlmClient } from '@/lib/rules/llm-client';

export interface FakeLlm extends LlmClient {
  /** Messages of every call, in call order. */
  calls: ChatMessage[][];
}

export function createFakeLlm(answerChunks: string[]): FakeLlm {
  const calls: ChatMessage[][] = [];
  return {
    calls,
    async *streamChat(messages) {
      calls.push(messages);
      for (const chunk of answerChunks) yield chunk;
    },
  };
}
