/**
 * The answer format: the model answers as JSON with the explanation first,
 * then the result, then the sections it used. It writes front to back, so the
 * result comes after the reasoning that leads to it; the app shows it on top.
 *
 * The reader takes the model's output as it streams in and hands out the
 * explanation text as soon as it arrives, without the JSON around it. When the
 * output is complete it yields the result and the cited sections. Output that
 * is not JSON is passed through as it is, so nothing is lost.
 */

/** JSON schema the model's output must follow, fields in this order. */
export const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    erklaerung: { type: 'string' },
    ergebnis: { type: 'string' },
    quellen: { type: 'array', items: { type: 'string' } },
  },
  required: ['erklaerung', 'ergebnis', 'quellen'],
} as const;

export interface AnswerReader {
  /** Takes the next piece of output; returns the explanation text it adds (possibly ''). */
  push(text: string): string;
  /** The result and the cited section numbers, once the output is complete and readable; else null. */
  finish(): { result: string | null; cited: string[] } | null;
}

const ESCAPES: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
const EXPLANATION_START = /^\s*\{\s*"erklaerung"\s*:\s*"/;

/** "Abschnitt 7.8 (S. 140)" → "7.8". */
function sectionNumber(cited: unknown): string | null {
  return String(cited).match(/\d+(?:\.\d+)*/)?.[0] ?? null;
}

export function createAnswerReader(): AnswerReader {
  let raw = '';
  let mode: 'undecided' | 'json' | 'text' = 'undecided';
  /** Position in raw where the explanation string's content starts, and how far it has been decoded. */
  let pos = -1;
  let explanationDone = false;

  /** Decodes the explanation string from pos on, up to its end or the last complete character. */
  function decodeExplanation(): string {
    let out = '';
    while (pos < raw.length) {
      const c = raw[pos];
      if (c === '"') {
        explanationDone = true;
        pos++;
        break;
      }
      if (c !== '\\') {
        out += c;
        pos++;
        continue;
      }
      const next = raw[pos + 1];
      if (next === undefined) break;
      if (next === 'u') {
        const hex = raw.slice(pos + 2, pos + 6);
        if (hex.length < 4) break;
        out += String.fromCharCode(parseInt(hex, 16));
        pos += 6;
        continue;
      }
      out += ESCAPES[next] ?? next;
      pos += 2;
    }
    return out;
  }

  return {
    push(text) {
      raw += text;
      if (mode === 'undecided') {
        const start = raw.match(EXPLANATION_START);
        if (start) {
          mode = 'json';
          pos = start[0].length;
        } else if (raw.trim() !== '' && !'{"erklaerung":'.startsWith(raw.replace(/\s/g, '').slice(0, 14))) {
          mode = 'text';
          return raw;
        } else {
          return '';
        }
      }
      if (mode === 'text') return text;
      return explanationDone ? '' : decodeExplanation();
    },
    finish() {
      if (mode !== 'json') return null;
      try {
        const answer = JSON.parse(raw) as { ergebnis?: unknown; quellen?: unknown };
        const result = typeof answer.ergebnis === 'string' && answer.ergebnis.trim() ? answer.ergebnis.trim() : null;
        const cited = Array.isArray(answer.quellen) ? answer.quellen.map(sectionNumber).filter((s): s is string => s !== null) : [];
        return { result, cited: [...new Set(cited)] };
      } catch {
        return null;
      }
    },
  };
}
