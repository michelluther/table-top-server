import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import type { RulesSourceDto } from '@dsa-monorepo/shared-types';
import { RulesService } from './rules.service';

interface AnswerSegment {
  text: string;
  bold: boolean;
}

/**
 * Rules panel: a button that opens a small panel where a player asks a
 * rules question and sees the answer stream in, with its sources.
 */
@Component({
  selector: 'rules-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './rules-panel.component.html',
  styleUrls: ['./rules-panel.component.css'],
})
export class RulesPanelComponent implements OnDestroy {
  open = false;
  question = '';
  answer = '';
  sources: RulesSourceDto[] = [];
  error: string | null = null;
  busy = false;

  private subscription: Subscription | null = null;

  constructor(private readonly rulesService: RulesService) {}

  /** The answer split into plain and **bold** parts, rendered without innerHTML. */
  get answerSegments(): AnswerSegment[] {
    return this.answer
      .split(/(\*\*[^*]+\*\*)/)
      .filter((part) => part !== '')
      .map((part) =>
        part.startsWith('**') && part.endsWith('**') && part.length > 4
          ? { text: part.slice(2, -2), bold: true }
          : { text: part, bold: false }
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
    this.error = null;
    this.busy = true;

    this.subscription = this.rulesService.ask(question).subscribe({
      next: (event) => {
        if (event.type === 'sources') this.sources = event.sources;
        if (event.type === 'token') this.answer += event.text;
      },
      error: (error: Error) => {
        this.error = error.message || 'Die Regelfrage ist fehlgeschlagen.';
        this.busy = false;
      },
      complete: () => {
        this.busy = false;
      },
    });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }
}
