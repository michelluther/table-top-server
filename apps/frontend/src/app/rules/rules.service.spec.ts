import { TestBed } from '@angular/core/testing';
import { lastValueFrom, toArray } from 'rxjs';
import type { RulesStreamEvent } from '@dsa-monorepo/shared-types';
import { RULES_FETCH, RulesService } from './rules.service';

/**
 * A response like POST /api/rules/ask sends it: newline-delimited JSON,
 * delivered in the given chunks.
 */
function ndjsonResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
      controller.close();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' } });
}

const sources: RulesStreamEvent = {
  type: 'sources',
  sources: [{ section: '1.1', heading: 'Kesselprobe', page: 'S. 12' }],
};

function line(event: RulesStreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}

describe('RulesService', () => {
  function serviceAnswering(chunks: string[]): RulesService {
    TestBed.configureTestingModule({
      providers: [{ provide: RULES_FETCH, useValue: () => Promise.resolve(ndjsonResponse(chunks)) }],
    });
    return TestBed.inject(RulesService);
  }

  it('emits the streamed events in order and completes', async () => {
    const service = serviceAnswering([
      line(sources),
      line({ type: 'token', text: 'Drei ' }),
      line({ type: 'token', text: 'Kupferwürfel.' }),
      line({ type: 'done' }),
    ]);

    const events = await lastValueFrom(service.ask('Wie funktioniert eine Kesselprobe?').pipe(toArray()));

    expect(events).toEqual([
      sources,
      { type: 'token', text: 'Drei ' },
      { type: 'token', text: 'Kupferwürfel.' },
      { type: 'done' },
    ]);
  });

  it('emits each event as soon as it arrives, while the answer is still streaming', async () => {
    const encoder = new TextEncoder();
    let controller: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) });
    TestBed.configureTestingModule({
      providers: [{ provide: RULES_FETCH, useValue: () => Promise.resolve(new Response(body)) }],
    });
    const service = TestBed.inject(RulesService);

    const firstEvent = new Promise<RulesStreamEvent>((resolve) => {
      service.ask('Kesselprobe').subscribe((event) => resolve(event));
    });
    controller.enqueue(encoder.encode(line(sources)));

    expect(await firstEvent).toEqual(sources);
    controller.close();
  });

  it('reassembles events split across chunks, even inside an umlaut', async () => {
    const bytes = new TextEncoder().encode(
      line(sources) + line({ type: 'token', text: 'Kupferwürfel.' }) + line({ type: 'done' })
    );
    const umlaut = bytes.indexOf(0xc3); // first byte of the two-byte "ü"
    const cuts = [5, umlaut + 1, bytes.length - 3];
    const chunks = [0, ...cuts].map((start, i) => bytes.slice(start, [...cuts, bytes.length][i]));
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(chunk));
        controller.close();
      },
    });
    TestBed.configureTestingModule({
      providers: [{ provide: RULES_FETCH, useValue: () => Promise.resolve(new Response(body)) }],
    });

    const events = await lastValueFrom(TestBed.inject(RulesService).ask('Kesselprobe').pipe(toArray()));

    expect(events).toEqual([sources, { type: 'token', text: 'Kupferwürfel.' }, { type: 'done' }]);
  });

  it('posts the question as JSON to the rules endpoint of the backend, with credentials', async () => {
    const calls: [string, RequestInit][] = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RULES_FETCH,
          useValue: (url: string, init: RequestInit) => {
            calls.push([url, init]);
            return Promise.resolve(ndjsonResponse([line({ type: 'done' })]));
          },
        },
      ],
    });

    await lastValueFrom(TestBed.inject(RulesService).ask('Kesselprobe').pipe(toArray()));

    const [url, init] = calls[0];
    expect(url).toBe('http://localhost:3000/api/rules/ask');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(JSON.parse(init.body as string)).toEqual({ question: 'Kesselprobe' });
  });

  it('sends the hero id along when asked from a hero page', async () => {
    const bodies: unknown[] = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RULES_FETCH,
          useValue: (_url: string, init: RequestInit) => {
            bodies.push(JSON.parse(init.body as string));
            return Promise.resolve(ndjsonResponse([line({ type: 'done' })]));
          },
        },
      ],
    });

    await lastValueFrom(TestBed.inject(RulesService).ask('Wie gut ist meine Attacke?', 4).pipe(toArray()));

    expect(bodies).toEqual([{ question: 'Wie gut ist meine Attacke?', heroId: 4 }]);
  });

  it('fails with the backend message when the question is rejected', async () => {
    const rejection = Response.json(
      { error: 'invalid_input', message: 'Bitte eine Frage mit 1 bis 500 Zeichen stellen.' },
      { status: 400 }
    );
    TestBed.configureTestingModule({
      providers: [{ provide: RULES_FETCH, useValue: () => Promise.resolve(rejection) }],
    });

    const result = lastValueFrom(TestBed.inject(RulesService).ask('').pipe(toArray()));

    await expectAsync(result).toBeRejectedWithError('Bitte eine Frage mit 1 bis 500 Zeichen stellen.');
  });
});
