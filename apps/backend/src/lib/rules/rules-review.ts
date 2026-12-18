/**
 * Rules review: the GM grades the answers of evaluation runs side by side.
 *
 * Builds a self-contained page from the local result files (`rules:eval --full`)
 * and tallies the grades per run. Results and grades quote the rulebook, so the
 * page is only ever served locally (see scripts/rules-review.ts), never published.
 */

import type { RulesEvaluationResult } from './rules-evaluation';

export type RulesGrade = 'correct' | 'partial' | 'wrong';

export interface RulesGradeEntry {
  grade: RulesGrade | null;
  comment: string;
}

/** Grades by run id (result file name), then by question index. */
export type RulesGrades = Record<string, Record<number, RulesGradeEntry>>;

export interface RulesReviewRun {
  /** Result file name, e.g. results-full-2026-12-12T13-59-12-779Z.json */
  id: string;
  /** Short description of the settings, e.g. "qwen3.6 · reasoning none · top-k 6". */
  label: string;
  questionCount: number;
}

export interface RulesReviewRunData extends RulesReviewRun {
  results: RulesEvaluationResult[];
}

/** A grading agent's suggestion for one answer, shown to the GM next to the grade buttons. */
export interface RulesSuggestion {
  grade: RulesGrade;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

/** Suggestions by run id (result file name), then by question index. */
export type RulesSuggestions = Record<string, Record<number, RulesSuggestion>>;

export interface RulesAgreementSummary {
  id: string;
  /** Answers both the GM and the agent graded. */
  compared: number;
  /** Of those, the answers where both gave the same grade. */
  agreed: number;
}

export interface RulesGradeSummary {
  id: string;
  label: string;
  correct: number;
  partial: number;
  wrong: number;
  ungraded: number;
}

export function summarizeGrades(runs: RulesReviewRun[], grades: RulesGrades): RulesGradeSummary[] {
  return runs.map(({ id, label, questionCount }) => {
    const counts = { correct: 0, partial: 0, wrong: 0 };
    for (let i = 0; i < questionCount; i++) {
      const grade = grades[id]?.[i]?.grade;
      if (grade) counts[grade]++;
    }
    const graded = counts.correct + counts.partial + counts.wrong;
    return { id, label, ...counts, ungraded: questionCount - graded };
  });
}

export function summarizeAgreement(
  runs: RulesReviewRun[],
  grades: RulesGrades,
  suggestions: RulesSuggestions
): RulesAgreementSummary[] {
  return runs.map(({ id, questionCount }) => {
    let compared = 0;
    let agreed = 0;
    for (let i = 0; i < questionCount; i++) {
      const own = grades[id]?.[i]?.grade;
      const suggested = suggestions[id]?.[i]?.grade;
      if (!own || !suggested) continue;
      compared++;
      if (own === suggested) agreed++;
    }
    return { id, compared, agreed };
  });
}

/** JSON that is safe inside a <script> element. */
function scriptJson(value: unknown): string {
  // Escaping < keeps </script> and <!-- inside answers from ending the element.
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/**
 * The review page. All content is rendered in the browser with textContent,
 * so answers and questions are never interpreted as HTML.
 */
export function renderReviewPage(
  runs: RulesReviewRunData[],
  grades: RulesGrades,
  suggestions: RulesSuggestions = {}
): string {
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Regelfragen bewerten</title>
<style>
  :root { color-scheme: light dark; --bg: #fffaf0; --fg: #2b1d10; --muted: #6b5a44; --line: #d9c9a8; --card: #fff;
    --ok: #2e7d32; --part: #b26a00; --bad: #b3261e; --accent: #5b3a1e; }
  @media (prefers-color-scheme: dark) { :root { --bg: #1d1a16; --fg: #eee6da; --muted: #b3a690; --line: #4a4036; --card: #26221d;
    --ok: #81c784; --part: #ffb74d; --bad: #ef9a9a; --accent: #d7b48a; } }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.45 system-ui, sans-serif; background: var(--bg); color: var(--fg); }
  header { position: sticky; top: 0; z-index: 2; background: var(--bg); border-bottom: 1px solid var(--line); padding: .5rem 1.25rem; }
  header > details > summary { display: flex; align-items: baseline; gap: .75rem; cursor: pointer; list-style: none; }
  header > details > summary::-webkit-details-marker { display: none; }
  header > details > summary::before { content: '▸'; color: var(--muted); }
  header > details[open] > summary::before { content: '▾'; }
  h1 { font-size: 1.05rem; margin: 0; }
  .short { color: var(--muted); font-size: .85rem; font-variant-numeric: tabular-nums; }
  .summary { display: grid; gap: .2rem; font-size: .85rem; margin: .5rem 0 .25rem; max-height: 40vh; overflow: auto; }
  .summary b { font-variant-numeric: tabular-nums; }
  .status { color: var(--muted); font-size: .85rem; margin-left: auto; }
  main { padding: 1rem 1.25rem 4rem; max-width: 110rem; margin: 0 auto; }
  .question { background: var(--card); border: 1px solid var(--line); border-radius: .5rem; margin-bottom: 1.25rem; }
  .question > .head { padding: .75rem 1rem; border-bottom: 1px solid var(--line); }
  .question h2 { font-size: 1rem; margin: 0 0 .35rem; }
  .meta { color: var(--muted); font-size: .85rem; display: grid; gap: .15rem; }
  .meta b { color: var(--fg); font-weight: 600; }
  .runs { display: grid; grid-template-columns: repeat(auto-fit, minmax(22rem, 1fr)); }
  .run { padding: .75rem 1rem; border-left: 1px solid var(--line); display: flex; flex-direction: column; gap: .5rem; min-width: 0; }
  .run:first-child { border-left: none; }
  .run h3 { font-size: .85rem; margin: 0; color: var(--accent); }
  .facts { font-size: .8rem; color: var(--muted); }
  .missing { color: var(--bad); font-weight: 600; }
  .answer { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 28rem; overflow: auto; padding: .5rem; border: 1px solid var(--line); border-radius: .35rem; }
  .error { color: var(--bad); }
  .cut-off { color: var(--bad); font-weight: 600; font-size: .85rem; }
  .result { border: 1px solid var(--line); border-radius: .35rem; padding: .4rem .6rem; display: grid; gap: .2rem; }
  .result .label { color: var(--muted); font-size: .8rem; }
  .result.missing { color: var(--muted); font-style: italic; }
  .cited { font-size: .82rem; color: var(--muted); }
  .cited .unknown { color: var(--bad); }
  .grade { display: flex; gap: .35rem; flex-wrap: wrap; }
  .grade button { font: inherit; font-size: .85rem; padding: .25rem .7rem; border-radius: 1rem; border: 1px solid var(--line); background: transparent; color: var(--fg); cursor: pointer; }
  .grade button[aria-pressed="true"][data-grade="correct"] { background: var(--ok); border-color: var(--ok); color: var(--bg); }
  .grade button[aria-pressed="true"][data-grade="partial"] { background: var(--part); border-color: var(--part); color: var(--bg); }
  .grade button[aria-pressed="true"][data-grade="wrong"] { background: var(--bad); border-color: var(--bad); color: var(--bg); }
  details.prompt { font-size: .8rem; }
  details.prompt summary { cursor: pointer; color: var(--muted); }
  details.prompt .message { margin-top: .5rem; }
  details.prompt .role { font-weight: 600; color: var(--accent); }
  details.prompt pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 28rem; overflow: auto; margin: .25rem 0 0; padding: .5rem; border: 1px solid var(--line); border-radius: .35rem; font: .8rem/1.4 ui-monospace, monospace; }
  .suggestion { font-size: .82rem; border-left: 3px solid var(--line); padding: .25rem .5rem; display: grid; gap: .25rem; }
  .suggestion[data-grade="correct"] { border-color: var(--ok); }
  .suggestion[data-grade="partial"] { border-color: var(--part); }
  .suggestion[data-grade="wrong"] { border-color: var(--bad); }
  .suggestion .head { display: flex; gap: .5rem; align-items: baseline; flex-wrap: wrap; }
  .suggestion .who { color: var(--muted); }
  .suggestion .differs { color: var(--bad); font-weight: 600; }
  .suggestion button { font: inherit; font-size: .8rem; padding: .1rem .5rem; border-radius: 1rem; border: 1px solid var(--line); background: transparent; color: var(--fg); cursor: pointer; }
  textarea { width: 100%; font: inherit; font-size: .85rem; padding: .35rem; border: 1px solid var(--line); border-radius: .35rem; background: transparent; color: var(--fg); resize: vertical; }
</style>
</head>
<body>
<header>
  <details id="summary-box">
    <summary><h1>Regelfragen bewerten</h1><span class="short" id="summary-short"></span><span class="status" id="status"></span></summary>
    <div class="summary" id="summary"></div>
  </details>
</header>
<main id="questions"></main>
<script type="application/json" id="data">${scriptJson({ runs, grades, suggestions })}</script>
<script>
(() => {
  const { runs, grades, suggestions } = JSON.parse(document.getElementById('data').textContent);
  const CONFIDENCE = { high: 'sicher', medium: 'ziemlich sicher', low: 'unsicher' };
  const LABELS = { correct: 'richtig', partial: 'teilweise', wrong: 'falsch' };
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    Object.assign(node, props);
    for (const child of children) if (child != null) node.append(child);
    return node;
  };
  const entry = (runId, i) => ((grades[runId] ??= {})[i] ??= { grade: null, comment: '' });
  const seconds = (ms) => (ms == null ? '–' : (ms / 1000).toFixed(1) + ' s');

  const status = document.getElementById('status');
  // Collapsed by default; the page remembers whether the GM opened it.
  const summaryBox = document.getElementById('summary-box');
  summaryBox.open = localStorage.getItem('rules-review-summary-open') === 'true';
  summaryBox.addEventListener('toggle', () => localStorage.setItem('rules-review-summary-open', String(summaryBox.open)));

  function renderSummary() {
    const box = document.getElementById('summary');
    box.replaceChildren();
    let openTotal = 0;
    for (const run of runs) {
      const counts = { correct: 0, partial: 0, wrong: 0 };
      for (let i = 0; i < run.questionCount; i++) {
        const g = grades[run.id]?.[i]?.grade;
        if (g) counts[g]++;
      }
      const open = run.questionCount - counts.correct - counts.partial - counts.wrong;
      openTotal += open;
      let compared = 0, agreed = 0;
      for (let i = 0; i < run.questionCount; i++) {
        const own = grades[run.id]?.[i]?.grade, suggested = suggestions[run.id]?.[i]?.grade;
        if (own && suggested) { compared++; if (own === suggested) agreed++; }
      }
      box.append(el('span', {}, run.label + ': ',
        el('b', { textContent: counts.correct }), ' richtig · ',
        el('b', { textContent: counts.partial }), ' teilweise · ',
        el('b', { textContent: counts.wrong }), ' falsch · ',
        el('b', { textContent: open }), ' offen',
        compared ? ' · Agent gleich bei ' : null,
        compared ? el('b', { textContent: agreed + ' von ' + compared }) : null));
    }
    document.getElementById('summary-short').textContent =
      runs.length + ' Läufe · ' + (openTotal ? openTotal + ' Antworten offen' : 'alles bewertet');
  }

  let saveTimer;
  function save() {
    clearTimeout(saveTimer);
    status.textContent = 'speichert…';
    saveTimer = setTimeout(async () => {
      try {
        const res = await fetch('/grades', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(grades) });
        status.textContent = res.ok ? 'gespeichert' : 'Speichern fehlgeschlagen (HTTP ' + res.status + ')';
      } catch {
        status.textContent = 'Speichern fehlgeschlagen – läuft der Server noch?';
      }
    }, 400);
  }

  const container = document.getElementById('questions');
  const first = runs[0]?.results ?? [];
  first.forEach((q, i) => {
    const meta = el('div', { className: 'meta' },
      el('div', {}, el('b', { textContent: 'Erwartete Abschnitte: ' }), q.expectedSections.length ? q.expectedSections.join(', ') : 'keine (nicht abgedeckt)'),
      q.expectedResult ? el('div', {}, el('b', { textContent: 'Erwartetes Ergebnis: ' }), q.expectedResult) : null,
      q.heroId ? el('div', {}, el('b', { textContent: 'Held: ' }), '#' + q.heroId) : null,
      q.note ? el('div', {}, el('b', { textContent: 'Notiz: ' }), q.note) : null);
    const runsBox = el('div', { className: 'runs' });
    for (const run of runs) {
      const r = run.results[i];
      if (!r) continue;
      const e = entry(run.id, i);
      const facts = el('div', { className: 'facts' },
        'Gefunden: ' + (r.retrievedSections.join(', ') || '–'),
        r.missingSections.length ? el('span', { className: 'missing', textContent: ' · fehlt: ' + r.missingSections.join(', ') }) : null,
        ' · erstes Wort ' + seconds(r.msToFirstToken) + ' · gesamt ' + seconds(r.msTotal) + (r.thought ? ' · mit Nachdenken' : ''));
      const answer = r.error ? el('div', { className: 'answer error', textContent: r.error }) : el('div', { className: 'answer', textContent: r.answer || '(keine Antwort)' });
      const buttons = Object.entries(LABELS).map(([grade, label]) => {
        const b = el('button', { type: 'button', textContent: label });
        b.dataset.grade = grade;
        b.setAttribute('aria-pressed', String(e.grade === grade));
        b.addEventListener('click', () => {
          e.grade = e.grade === grade ? null : grade;
          for (const other of buttons) other.setAttribute('aria-pressed', String(e.grade === other.dataset.grade));
          renderSummary();
          save();
        });
        return b;
      });
      const s = suggestions[run.id]?.[i];
      let suggestion = null;
      const markDiffers = () => {
        if (!suggestion) return;
        const differs = suggestion.querySelector('.differs');
        differs.textContent = e.grade && e.grade !== s.grade ? 'weicht von deiner Bewertung ab' : '';
      };
      if (s) {
        const adopt = el('button', { type: 'button', textContent: 'übernehmen' });
        adopt.addEventListener('click', () => {
          e.grade = s.grade;
          for (const other of buttons) other.setAttribute('aria-pressed', String(e.grade === other.dataset.grade));
          markDiffers();
          renderSummary();
          save();
        });
        suggestion = el('div', { className: 'suggestion' },
          el('div', { className: 'head' },
            el('span', { className: 'who', textContent: 'Vorschlag des Agenten:' }),
            el('b', { textContent: LABELS[s.grade] }),
            el('span', { className: 'who', textContent: '(' + (CONFIDENCE[s.confidence] ?? s.confidence) + ')' }),
            adopt,
            el('span', { className: 'differs' })),
          el('div', { textContent: s.reason }));
        suggestion.dataset.grade = s.grade;
        for (const b of buttons) b.addEventListener('click', markDiffers);
        markDiffers();
      }
      const ROLES = { system: 'System', user: 'Frage', assistant: 'Modell' };
      const prompt = el('details', { className: 'prompt' },
        el('summary', { textContent: r.prompt
          ? 'Prompt (' + r.prompt.reduce((n, m) => n + m.content.length, 0).toLocaleString('de-DE') + ' Zeichen)'
          : 'Prompt nicht aufgezeichnet (Lauf vor dieser Funktion)' }));
      if (r.prompt) {
        // Rendered on first open: a prompt with the whole reference is large.
        prompt.addEventListener('toggle', () => {
          if (!prompt.open || prompt.dataset.rendered) return;
          prompt.dataset.rendered = 'true';
          for (const m of r.prompt) {
            prompt.append(el('div', { className: 'message' },
              el('div', { className: 'role', textContent: ROLES[m.role] ?? m.role }),
              el('pre', { textContent: m.content })));
          }
        });
      }
      const comment = el('textarea', { rows: 2, placeholder: 'Kommentar (was fehlt, was ist falsch?)', value: e.comment });
      comment.addEventListener('input', () => { e.comment = comment.value; save(); });
      runsBox.append(el('section', { className: 'run' },
        el('h3', { textContent: run.label }), facts,
        r.result === undefined
          ? null
          : r.result
            ? el('div', { className: 'result' }, el('span', { className: 'label', textContent: 'Ergebnis (oben in der App)' }), el('b', { textContent: r.result }))
            : el('div', { className: 'result missing', textContent: 'Kein Ergebnis oben – die App zeigt nur die Erklärung.' }),
        answer,
        r.cutOff ? el('div', { className: 'cut-off', textContent: '✂ Abgeschnitten: Das Modell hat an der Längengrenze aufgehört, die Antwort ist unvollständig.' }) : null,
        r.citedSections === undefined
          ? null
          : el('div', { className: 'cited' }, 'Zitiert: ' + (r.citedSections.join(', ') || '–'),
              r.unknownSections?.length ? el('span', { className: 'unknown', textContent: ' · unbekannt, nicht angezeigt: ' + r.unknownSections.join(', ') }) : null),
        prompt,
        suggestion, el('div', { className: 'grade', role: 'group', ariaLabel: 'Bewertung' }, ...buttons), comment));
    }
    container.append(el('article', { className: 'question' },
      el('div', { className: 'head' }, el('h2', { textContent: (i + 1) + '. ' + q.question }), meta), runsBox));
  });
  renderSummary();
})();
</script>
</body>
</html>
`;
}
