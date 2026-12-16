/**
 * Serves the review page for grading rules answers.
 *
 * Usage (in apps/backend):
 *   npm run rules:review      then open http://127.0.0.1:4310
 *
 * Shows every `rules:eval --full` result file in RULES_EVAL_DIR (default
 * rules-eval/ in the repository root) side by side and saves the grades to
 * grades.json in the same folder. If agent-grades.json exists there (grades a
 * grading agent suggested, by result file and question index), each answer
 * shows the suggestion and its reason. Listens on 127.0.0.1 only: results and
 * grades quote the rulebook and must not leave this machine.
 */

import fs from 'fs';
import http from 'http';
import path from 'path';
import { getRulesConfig } from '../src/lib/rules/rules-config';
import type { RulesEvaluationResult } from '../src/lib/rules/rules-evaluation';
import {
  renderReviewPage,
  summarizeGrades,
  type RulesGrades,
  type RulesReviewRunData,
  type RulesSuggestions,
} from '../src/lib/rules/rules-review';

const PORT = Number(process.env.RULES_REVIEW_PORT ?? 4310);
const config = getRulesConfig();
const dir = process.env.RULES_EVAL_DIR ?? path.join(path.dirname(config.indexPath), 'rules-eval');
const gradesPath = path.join(dir, 'grades.json');
const suggestionsPath = path.join(dir, 'agent-grades.json');

interface ResultFile {
  settings: { model: string; reasoningEffort: string; topK: number | string; temperature?: number };
  results: RulesEvaluationResult[];
}

function loadRuns(): RulesReviewRunData[] {
  return fs
    .readdirSync(dir)
    .filter((name) => /^results-full-.*\.json$/.test(name))
    .sort()
    .map((id) => {
      const { settings, results } = JSON.parse(fs.readFileSync(path.join(dir, id), 'utf8')) as ResultFile;
      // results-full-2026-12-12T13-59-12-779Z.json -> 2026-12-12 13:59 UTC
      const [date, time] = id.slice('results-full-'.length).split('T');
      const when = `${date} ${time.slice(0, 5).replace('-', ':')} UTC`;
      const sampling = settings.temperature == null ? '' : ` · Temperatur ${settings.temperature}`;
      return {
        id,
        label: `${settings.model} · Nachdenken ${settings.reasoningEffort} · top-k ${settings.topK}${sampling} · ${when}`,
        questionCount: results.length,
        results,
      };
    });
}

function loadGrades(): RulesGrades {
  return fs.existsSync(gradesPath) ? (JSON.parse(fs.readFileSync(gradesPath, 'utf8')) as RulesGrades) : {};
}

function loadSuggestions(): RulesSuggestions {
  return fs.existsSync(suggestionsPath)
    ? (JSON.parse(fs.readFileSync(suggestionsPath, 'utf8')) as RulesSuggestions)
    : {};
}

function printSummary(runs: RulesReviewRunData[], grades: RulesGrades) {
  for (const s of summarizeGrades(runs, grades)) {
    console.log(`  ${s.label}: ${s.correct} richtig, ${s.partial} teilweise, ${s.wrong} falsch, ${s.ungraded} offen`);
  }
}

if (!fs.existsSync(dir)) {
  console.error(`Evaluation folder not found: ${dir} (set RULES_EVAL_DIR)`);
  process.exit(1);
}
if (loadRuns().length === 0) {
  console.error(`No results-full-*.json in ${dir}: run "npm run rules:eval -- --full" first.`);
  process.exit(1);
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    const page = renderReviewPage(loadRuns(), loadGrades(), loadSuggestions());
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(page);
    return;
  }

  if (req.method === 'POST' && req.url === '/grades') {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
      if (body.length > 2_000_000) req.destroy();
    });
    req.on('end', () => {
      try {
        const grades = JSON.parse(body) as RulesGrades;
        fs.writeFileSync(gradesPath, JSON.stringify(grades, null, 2));
        res.writeHead(204).end();
        console.log(`Saved ${gradesPath}`);
        printSummary(loadRuns(), grades);
      } catch {
        res.writeHead(400).end();
      }
    });
    return;
  }

  res.writeHead(404).end();
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Review page: http://127.0.0.1:${PORT}  (Ctrl+C to stop)`);
  console.log(`Grades are saved to ${gradesPath}`);
  printSummary(loadRuns(), loadGrades());
});
