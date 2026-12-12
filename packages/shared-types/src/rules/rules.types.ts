/**
 * Rules questions: request payload and streamed response events
 * for POST /api/rules/ask.
 */

/** Question a player or the GM asks. */
export interface RulesQuestionDto {
  question: string;
  /** Hero whose values the answer should use. */
  heroId?: number;
}

/** A section of the rules reference the answer is based on. */
export interface RulesSourceDto {
  /** Section number in the rules reference, e.g. "7.8". */
  section: string;
  heading: string;
  /** Page reference in the rulebook, e.g. "S. 140f.", or null. */
  page: string | null;
}

/**
 * Events of the streamed response, sent as newline-delimited JSON
 * in the order: sources, token…, done.
 */
export type RulesStreamEvent =
  | { type: 'sources'; sources: RulesSourceDto[] }
  | { type: 'token'; text: string }
  | { type: 'done' };
