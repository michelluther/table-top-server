import { Inject, Injectable, InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import type { RulesQuestionDto, RulesStreamEvent } from '@dsa-monorepo/shared-types';
import { UrlService } from 'app/url.service';

/**
 * The fetch function used to reach the backend. HttpClient does not hand out
 * a response piece by piece, so the rules answer is read with fetch; tests
 * replace it with a fake.
 */
export const RULES_FETCH = new InjectionToken<typeof fetch>('RULES_FETCH', {
  providedIn: 'root',
  factory: () => fetch.bind(window),
});

/**
 * Asks POST /api/rules/ask and emits the streamed answer events
 * (sources, thinking, token…, cut-off, done).
 */
@Injectable({ providedIn: 'root' })
export class RulesService {
  private readonly askUrl = `${UrlService.getBaseUrl()}/api/rules/ask`;

  constructor(@Inject(RULES_FETCH) private readonly fetchFn: typeof fetch) {}

  ask(question: string, heroId?: number): Observable<RulesStreamEvent> {
    const payload: RulesQuestionDto = { question, heroId };
    return new Observable<RulesStreamEvent>((subscriber) => {
      this.fetchFn(this.askUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      })
        .then(async (response) => {
          if (!response.ok) {
            const body = await response.json().catch(() => null);
            throw new Error(body?.message ?? `Die Regelfrage ist fehlgeschlagen (HTTP ${response.status}).`);
          }
          await readNdjson(response, (event) => subscriber.next(event));
        })
        .then(() => subscriber.complete())
        .catch((error) => subscriber.error(error));
    });
  }
}

/** Reads a newline-delimited JSON body chunk by chunk and hands out each complete line. */
async function readNdjson(response: Response, emit: (event: RulesStreamEvent) => void): Promise<void> {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const emitLines = (lines: string[]) => {
    for (const line of lines) {
      if (line.trim() !== '') emit(JSON.parse(line));
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    emitLines(lines);
  }
  emitLines([buffer + decoder.decode()]);
}
