/**
 * Rules review tests: tallying the GM's grades per evaluation run.
 */

import { describe, it, expect } from 'vitest';
import { summarizeAgreement, summarizeGrades } from '../rules-review';

describe('Rules review', () => {
  it('counts the grades of each run and the questions still to grade', () => {
    const runs = [
      { id: 'results-full-a.json', label: 'none', questionCount: 4 },
      { id: 'results-full-b.json', label: 'low', questionCount: 4 },
    ];
    const grades = {
      'results-full-a.json': {
        0: { grade: 'correct' as const, comment: '' },
        1: { grade: 'wrong' as const, comment: 'erfindet eine SF' },
        3: { grade: 'partial' as const, comment: '' },
      },
      'results-full-b.json': {
        2: { grade: 'correct' as const, comment: '' },
      },
    };

    expect(summarizeGrades(runs, grades)).toEqual([
      { id: 'results-full-a.json', label: 'none', correct: 1, partial: 1, wrong: 1, ungraded: 1 },
      { id: 'results-full-b.json', label: 'low', correct: 1, partial: 0, wrong: 0, ungraded: 3 },
    ]);
  });

  it("counts how often the agent's suggestion matches the GM's grade, only where both graded", () => {
    const runs = [{ id: 'results-full-a.json', label: 'none', questionCount: 4 }];
    const grades = {
      'results-full-a.json': {
        0: { grade: 'correct' as const, comment: '' },
        1: { grade: 'wrong' as const, comment: '' },
        2: { grade: 'partial' as const, comment: '' },
      },
    };
    const suggestions = {
      'results-full-a.json': {
        0: { grade: 'correct' as const, confidence: 'high' as const, reason: 'stimmt' },
        1: { grade: 'partial' as const, confidence: 'medium' as const, reason: 'Vorzeichen' },
        3: { grade: 'wrong' as const, confidence: 'low' as const, reason: 'abgeschnitten' },
      },
    };

    expect(summarizeAgreement(runs, grades, suggestions)).toEqual([
      { id: 'results-full-a.json', compared: 2, agreed: 1 },
    ]);
  });
});
