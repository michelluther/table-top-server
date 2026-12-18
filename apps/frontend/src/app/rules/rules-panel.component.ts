import { Component, OnDestroy, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import type { RulesHeroDto, RulesSourceDto } from '@dsa-monorepo/shared-types';
import { RulesService } from './rules.service';

interface AnswerSegment {
  text: string;
  bold: boolean;
}

/** Hero pages: /player/hero/4, /master/hero/4, /player/hero/4/editStuff. */
const HERO_PAGE = /\/hero\/(\d+)(?:[/?#]|$)/;

/**
 * Rules panel: a tray where a player asks a rules question and sees the
 * answer stream in, with its sources. Asked from a hero page, the answer uses
 * that hero's values, and the panel shows which values were used.
 */
@Component({
  selector: 'rules-panel',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './rules-panel.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./rules-panel.component.css'],
})
export class RulesPanelComponent implements OnDestroy {
  open = false;
  question = '';
  answer = '';
  sources: RulesSourceDto[] = [];
  hero: RulesHeroDto | null = null;
  error: string | null = null;
  busy = false;
  /** The model is reasoning before it answers; cleared by the first token. */
  thinking = false;
  /** The model stopped at the length cap: the answer shown is incomplete. */
  cutOff = false;
  /** The answer in a sentence, shown above the explanation; null until it arrives or if there is none. */
  result: string | null = null;
  /** The sources listed are the ones the answer cites, not all retrieved ones. */
  sourcesCited = false;

  private subscription: Subscription | null = null;

  constructor(
    private readonly rulesService: RulesService,
    private readonly router: Router,
  ) {}

  /** Id of the hero whose page is open, or null on other pages. */
  get heroId(): number | null {
    const match = this.router.url.match(HERO_PAGE);
    return match ? Number(match[1]) : null;
  }

  /** The answer split into plain and **bold** parts, rendered without innerHTML. */
  get answerSegments(): AnswerSegment[] {
    return this.answer
      .split(/(\*\*[^*]+\*\*)/)
      .filter((part) => part !== '')
      .map((part) =>
        part.startsWith('**') && part.endsWith('**') && part.length > 4
          ? { text: part.slice(2, -2), bold: true }
          : { text: part, bold: false },
      );
  }

  toggle(): void {
    this.open = !this.open;
  }

  ask(): void {
    const question = this.question.trim();
    if (!question || this.busy) return;

    this.subscription?.unsubscribe();
    this.answer = '';
    this.sources = [];
    this.hero = null;
    this.error = null;
    this.busy = true;
    this.thinking = false;
    this.cutOff = false;
    this.result = null;
    this.sourcesCited = false;

    this.subscription = this.rulesService
      .ask(question, this.heroId ?? undefined)
      .subscribe({
        next: (event) => {
          if (event.type === 'sources') {
            this.sources = event.sources;
            this.hero = event.hero ?? null;
          }
          if (event.type === 'thinking') this.thinking = true;
          if (event.type === 'token') {
            this.thinking = false;
            this.answer += event.text;
          }
          if (event.type === 'cut-off') this.cutOff = true;
          if (event.type === 'result') this.result = event.text;
          // An answer that cites nothing keeps the retrieved sections, so the player still sees where to look.
          if (event.type === 'cited' && event.sources.length) {
            this.sources = event.sources;
            this.sourcesCited = true;
          }
          if (event.type === 'error') {
            this.thinking = false;
            this.error = event.message;
          }
        },
        error: (error: Error) => {
          this.error = error.message || 'Die Regelfrage ist fehlgeschlagen.';
          this.busy = false;
          this.thinking = false;
        },
        complete: () => {
          this.busy = false;
          this.thinking = false;
        },
      });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }
}
