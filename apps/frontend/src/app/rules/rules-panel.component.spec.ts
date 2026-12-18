import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import type { RulesStreamEvent } from '@dsa-monorepo/shared-types';
import { RulesPanelComponent } from './rules-panel.component';
import { RulesService } from './rules.service';

/**
 * Rules panel tests: what the tray shows for a streamed answer.
 * The service is replaced by one that replays scripted events (its own
 * tests cover reading the stream).
 */
describe('RulesPanelComponent', () => {
  /** Renders the panel after asking; the answer stream stays open unless `complete`. */
  function render(events: RulesStreamEvent[], complete = true): HTMLElement {
    const answer = new Observable<RulesStreamEvent>((subscriber) => {
      for (const event of events) subscriber.next(event);
      if (complete) subscriber.complete();
    });
    TestBed.configureTestingModule({
      imports: [RulesPanelComponent],
      providers: [
        { provide: RulesService, useValue: { ask: () => answer } },
        { provide: Router, useValue: { url: '/' } },
      ],
    });
    const fixture = TestBed.createComponent(RulesPanelComponent);
    fixture.detectChanges();
    fixture.componentInstance.question = 'Kesselprobe';
    fixture.componentInstance.ask();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const sources: RulesStreamEvent = { type: 'sources', sources: [{ section: '1.1', heading: 'Kesselprobe', page: 'S. 12' }] };

  it('shows the answer so far with a notice when the answer was cut off', () => {
    const page = render([sources, { type: 'token', text: 'Drei Kupfer' }, { type: 'cut-off' }, { type: 'done' }]);

    expect(page.querySelector('.rules-answer')?.textContent).toContain('Drei Kupfer');
    const notice = page.querySelector('.rules-cut-off')?.textContent ?? '';
    expect(notice).toContain('abgeschnitten');
    expect(notice).toContain('engere Frage');
  });

  it('shows no notice when the answer ended normally', () => {
    const page = render([sources, { type: 'token', text: 'Drei Kupferwürfel.' }, { type: 'done' }]);

    expect(page.querySelector('.rules-answer')?.textContent).toContain('Drei Kupferwürfel.');
    expect(page.querySelector('.rules-cut-off')).toBeNull();
  });

  /** Classes of the panel's parts after the form, in page order. */
  function partsInOrder(page: HTMLElement): string[] {
    return [...page.querySelectorAll('.rules-result, .rules-result-pending, .rules-answer, .rules-sources')].map((e) => e.className);
  }

  it('keeps a place for the result above the explanation while the explanation streams', () => {
    const page = render([sources, { type: 'token', text: 'Erst würfeln, ' }], false);

    expect(partsInOrder(page)).toEqual(['rules-result-pending', 'rules-answer', 'rules-sources']);
  });

  it('shows the result above the explanation once it arrives', () => {
    const page = render([
      sources,
      { type: 'token', text: 'Erst würfeln, dann zählen.' },
      { type: 'result', text: 'Drei Kupferwürfel.' },
      { type: 'done' },
    ]);

    expect(partsInOrder(page)).toEqual(['rules-result', 'rules-answer', 'rules-sources']);
    expect(page.querySelector('.rules-result')?.textContent).toContain('Drei Kupferwürfel.');
  });

  it('shows no result box when the answer ends without a result', () => {
    const page = render([sources, { type: 'token', text: 'Drei Kupferwürfel.' }, { type: 'done' }]);

    expect(partsInOrder(page)).toEqual(['rules-answer', 'rules-sources']);
  });

  it('lists the sections the answer cites instead of all retrieved ones', () => {
    const page = render([
      { type: 'sources', sources: [
        { section: '1.1', heading: 'Kesselprobe', page: 'S. 12' },
        { section: '2.4', heading: 'Luftwaffen', page: 'S. 46' },
      ] },
      { type: 'token', text: 'Drei Kupferwürfel.' },
      { type: 'result', text: 'Drei Würfel.' },
      { type: 'cited', sources: [{ section: '2.4', heading: 'Luftwaffen', page: 'S. 46' }], unknown: ['9.9'] },
      { type: 'done' },
    ]);

    const listed = [...page.querySelectorAll('.rules-sources li .section')].map((e) => e.textContent?.trim());
    expect(listed).toEqual(['2.4']);
    expect(page.querySelector('.rules-sources h3')?.textContent).toContain('Zitierte Abschnitte');
  });
});

