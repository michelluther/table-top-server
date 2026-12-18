/**
 * LLM client: the boundary to the local model.
 *
 * The rules assistant only needs one operation: send chat messages and
 * receive the output as a stream of chunks, reasoning and answer apart.
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * A piece of the model's output: its reasoning before the answer, or the answer itself.
 * A stream the model stopped at the length cap (or the context limit) ends with a
 * `cut-off` chunk, so the answer so far is known to be incomplete.
 */
export type LlmChunk = { kind: 'reasoning' | 'answer'; text: string } | { kind: 'cut-off' };

export interface ChatOptions {
  /** JSON schema the output must follow. */
  schema?: Record<string, unknown>;
}

export interface LlmClient {
  streamChat(messages: ChatMessage[], options?: ChatOptions): AsyncIterable<LlmChunk>;
}
