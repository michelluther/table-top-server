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

/** One group of hero values the answer was computed with, e.g. "Basiswerte". */
export interface RulesHeroValueDto {
  label: string;
  value: string;
}

/** The hero values handed to the model, shown so the player can spot outdated ones. */
export interface RulesHeroDto {
  id: number;
  name: string;
  values: RulesHeroValueDto[];
}

/** Why a question could not be answered. */
export type RulesErrorCode = 'unknown_hero';

/**
 * Events of the streamed response, sent as newline-delimited JSON
 * in the order: sources, thinking (once, if the model reasons first),
 * token…, cut-off (only if the model stopped at the length cap, so the
 * answer is incomplete), done. A question that cannot be answered ends with a single
 * error event instead.
 */
export type RulesStreamEvent =
  | { type: 'sources'; sources: RulesSourceDto[]; hero?: RulesHeroDto }
  | { type: 'thinking' }
  | { type: 'token'; text: string }
  | { type: 'cut-off' }
  | { type: 'done' }
  | { type: 'error'; code: RulesErrorCode; message: string };
