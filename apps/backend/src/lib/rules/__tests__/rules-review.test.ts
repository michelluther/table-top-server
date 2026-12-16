/**
 * Rules review tests: tallying the GM's grades per evaluation run.
 */

import { describe, it, expect } from 'vitest';
import { summarizeGrades } from '../rules-review';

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
});
