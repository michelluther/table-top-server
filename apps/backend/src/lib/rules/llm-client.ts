/**
 * LLM client: the boundary to the local model.
 *
 * The rules assistant only needs one operation: send chat messages and
 * receive the answer as a stream of text chunks.
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmClient {
  streamChat(messages: ChatMessage[]): AsyncIterable<string>;
}
