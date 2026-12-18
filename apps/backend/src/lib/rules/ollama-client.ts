/**
 * LLM client backed by a local Ollama, via its OpenAI-compatible chat endpoint.
 *
 * Streams the output as server-sent events ("data: {...}" lines, ending with
 * "data: [DONE]"). A reasoning model sends its thinking in `delta.reasoning`
 * and the answer in `delta.content`; both are yielded, marked by kind.
 * reasoning_effort "none" turns thinking off, so answers start right away.
 * A JSON schema in the options is sent as response_format, so Ollama only lets
 * the model produce output that follows it.
 * The answer length is capped by max_tokens; a stream that stops there carries
 * finish_reason "length" in its last chunk and ends with a cut-off chunk.
 * Sampling is always sent: the model's own defaults are tuned for chat
 * (high temperature, penalty on repeated tokens), which hurts calculations.
 */

import type { ChatMessage, ChatOptions, LlmChunk, LlmClient } from './llm-client';

export type ReasoningEffort = 'none' | 'low' | 'medium' | 'high';

export interface OllamaClientConfig {
  /** e.g. http://127.0.0.1:11434 */
  baseUrl: string;
  model: string;
  reasoningEffort: ReasoningEffort;
  temperature: number;
  presencePenalty: number;
  /** Most tokens the model may produce, reasoning included. */
  maxTokens: number;
}

export function createOllamaClient(config: OllamaClientConfig): LlmClient {
  return {
    async *streamChat(messages: ChatMessage[], options?: ChatOptions): AsyncIterable<LlmChunk> {
      const response = await fetch(`${config.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.model,
          messages,
          stream: true,
          reasoning_effort: config.reasoningEffort,
          temperature: config.temperature,
          presence_penalty: config.presencePenalty,
          max_tokens: config.maxTokens,
          ...(options?.schema
            ? { response_format: { type: 'json_schema', json_schema: { name: 'antwort', schema: options.schema } } }
            : {}),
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
          const choice = JSON.parse(data).choices?.[0] ?? {};
          const delta = choice.delta ?? {};
          if (delta.reasoning) yield { kind: 'reasoning', text: delta.reasoning as string };
          if (delta.content) yield { kind: 'answer', text: delta.content as string };
          if (choice.finish_reason === 'length') yield { kind: 'cut-off' };
        }
      }
    },
  };
}
