import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import type { RulesStreamEvent } from '@dsa-monorepo/shared-types';
import { RulesPanelComponent } from './rules-panel.component';
import { RulesService } from './rules.service';

/**
 * Rules panel tests: what the tray shows for a streamed answer.
 * The service is replaced by one that replays scripted events (its own
 * tests cover reading the stream).
 */
describe('RulesPanelComponent', () => {
  function render(events: RulesStreamEvent[]): HTMLElement {
    TestBed.configureTestingModule({
      imports: [RulesPanelComponent],
      providers: [
        { provide: RulesService, useValue: { ask: () => of(...events) } },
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
});
