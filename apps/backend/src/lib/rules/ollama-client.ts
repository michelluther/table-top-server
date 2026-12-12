/**
 * LLM client backed by a local Ollama, via its OpenAI-compatible chat endpoint.
 *
 * Streams the answer as server-sent events ("data: {...}" lines, ending with
 * "data: [DONE]") and yields the text of each delta. Thinking is turned off
 * with reasoning_effort "none" so answers start right away.
 */

import type { ChatMessage, LlmClient } from './llm-client';

export interface OllamaClientConfig {
  /** e.g. http://127.0.0.1:11434 */
  baseUrl: string;
  model: string;
}

export function createOllamaClient(config: OllamaClientConfig): LlmClient {
  return {
    async *streamChat(messages: ChatMessage[]) {
      const response = await fetch(`${config.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.model,
          messages,
          stream: true,
          reasoning_effort: 'none',
        }),
      });
      if (!response.ok || !response.body) {
        throw new Error(`Ollama answered with HTTP ${response.status}`);
      }

      const decoder = new TextDecoder();
      let buffer = '';
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice('data: '.length).trim();
          if (data === '[DONE]') return;
          const text = JSON.parse(data).choices?.[0]?.delta?.content;
          if (text) yield text as string;
        }
      }
    },
  };
}
