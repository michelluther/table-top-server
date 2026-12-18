/**
 * Runs the local evaluation set of rules questions.
 *
 * Usage (in apps/backend):
 *   npm run rules:eval              retrieval only: which expected sections were found, no model
 *   npm run rules:eval -- --full    ask the local model like the app, with answers and timings
 *
 * Reads <RULES_EVAL_DIR>/questions.json, an array of
 *   { "question": "...", "heroId": 1, "expectedSections": ["7.8"], "expectedResult": "..." }
 * and writes <RULES_EVAL_DIR>/results-<mode>-<timestamp>.json. RULES_EVAL_DIR defaults to
 * rules-eval/ in the repository root. Both files quote rules: the folder is gitignored and
 * must never be committed. Index, model, top-k and reasoning come from the rules config
 * (RULES_INDEX_PATH, RULES_MODEL, RULES_EMBEDDING_MODEL, RULES_TOP_K, RULES_REASONING).
 */

import fs from 'fs';
import path from 'path';
import { prisma } from '../src/lib/prisma';
import { createHeroContextLoader } from '../src/lib/rules/hero-context';
import { embedderFor } from '../src/lib/rules/embedder';
import { createOllamaClient } from '../src/lib/rules/ollama-client';
import { getRulesConfig } from '../src/lib/rules/rules-config';
import { runRulesEvaluation, type RulesEvaluationCase } from '../src/lib/rules/rules-evaluation';
import { openRulesIndex } from '../src/lib/rules/rules-index';

async function main() {
  const mode = process.argv.includes('--full') ? 'full' : 'retrieval';
  const config = getRulesConfig();
  const dir = process.env.RULES_EVAL_DIR ?? path.join(path.dirname(config.indexPath), 'rules-eval');
  const questionsPath = path.join(dir, 'questions.json');

  if (!fs.existsSync(questionsPath)) {
    console.error(`Evaluation set not found: ${questionsPath}`);
    console.error('Set RULES_EVAL_DIR to the folder with questions.json.');
    process.exit(1);
  }
  const cases = JSON.parse(fs.readFileSync(questionsPath, 'utf8')) as RulesEvaluationCase[];

  const report = await runRulesEvaluation({
    mode,
    cases,
    deps: {
      openIndex: () => openRulesIndex(config.indexPath),
      llm: createOllamaClient({
        baseUrl: config.ollamaBaseUrl,
        model: config.model,
        reasoningEffort: config.reasoningEffort,
        temperature: config.temperature,
        presencePenalty: config.presencePenalty,
        maxTokens: config.maxTokens,
      }),
      embedder: embedderFor(config),
      topK: config.topK,
      loadHero: createHeroContextLoader(prisma),
    },
  });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const resultsPath = path.join(dir, `results-${mode}-${stamp}.json`);
  const settings = { mode, model: config.model, embeddingModel: config.embeddingModel, reasoningEffort: config.reasoningEffort, topK: config.topK, temperature: config.temperature, presencePenalty: config.presencePenalty, maxTokens: config.maxTokens };
  fs.writeFileSync(resultsPath, JSON.stringify({ settings, ...report }, null, 2));

  // Console output: numbers and section numbers only.
  console.log(`${cases.length} questions, ${JSON.stringify(settings)}`);
  console.log(`Expected sections found: ${Math.round(report.hitRate * 100)} %`);
  report.results.forEach((r, i) => {
    if (!r.hit) console.log(`  #${i + 1} missing ${r.missingSections.join(', ')} (got ${r.retrievedSections.join(', ')})`);
  });
  if (mode === 'full') {
    const firsts = report.results.map((r) => r.msToFirstToken).filter((ms): ms is number => ms != null);
    const totals = report.results.map((r) => r.msTotal ?? 0);
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
    console.log(`First token: median ${(median(firsts) / 1000).toFixed(1)} s · Total: median ${(median(totals) / 1000).toFixed(1)} s`);
    const errors = report.results.filter((r) => r.error).length;
    if (errors) console.log(`${errors} questions ended with an error`);
    if (report.cutOffCount) console.log(`${report.cutOffCount} answers cut off at the length cap (${config.maxTokens} tokens)`);
  }
  console.log(`Results: ${resultsPath}`);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
