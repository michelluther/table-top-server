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

/** A piece of the model's output: its reasoning before the answer, or the answer itself. */
export interface LlmChunk {
  kind: 'reasoning' | 'answer';
  text: string;
}

export interface LlmClient {
  streamChat(messages: ChatMessage[]): AsyncIterable<LlmChunk>;
}
