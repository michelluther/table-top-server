/**
 * Builds the rules index from the local rules reference.
 *
 * Usage: npm run rules:index   (in apps/backend)
 * Paths come from RULES_REFERENCE_PATH / RULES_INDEX_PATH, see rules-config.
 * Every entry is embedded with RULES_EMBEDDING_MODEL (Ollama must be running);
 * if that fails, the index is built for keyword search only and says so.
 */

import fs from 'fs';
import { getRulesConfig } from '../src/lib/rules/rules-config';
import { embedderFor } from '../src/lib/rules/embedder';
import { buildRulesIndex, embedRulesIndex } from '../src/lib/rules/rules-index';

async function main() {
  const config = getRulesConfig();

  if (!fs.existsSync(config.referencePath)) {
    console.error(`Rules reference not found: ${config.referencePath}`);
    console.error('Set RULES_REFERENCE_PATH to the reference Markdown file.');
    process.exit(1);
  }

  const markdown = fs.readFileSync(config.referencePath, 'utf8');
  const { sectionCount, sectionsWithoutPage } = buildRulesIndex(
    markdown,
    config.indexPath,
  );

  console.log(`Rules index built: ${sectionCount} sections`);
  console.log(`  from ${config.referencePath}`);
  console.log(`  into ${config.indexPath}`);

  if (sectionsWithoutPage.length > 0) {
    console.log(
      `\n${sectionsWithoutPage.length} sections without a page reference:`,
    );
    for (const { section, heading } of sectionsWithoutPage)
      console.log(`  ${section} ${heading}`);
  }

  const embedder = embedderFor(config);
  if (!embedder) {
    console.log(
      '\nNo embeddings: RULES_EMBEDDING_MODEL is empty, the index is searched by keywords only.',
    );
    return;
  }
  const started = performance.now();
  const embeddings = await embedRulesIndex(config.indexPath, embedder);
  if ('error' in embeddings) {
    console.log(
      `\nNo embeddings, the index is searched by keywords only: ${config.embeddingModel} failed (${embeddings.error}).`,
    );
    console.log(
      `Start Ollama and pull the model (ollama pull ${config.embeddingModel}), then build again.`,
    );
  } else {
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    console.log(
      `\nEmbedded ${embeddings.embedded} entries with ${config.embeddingModel} in ${seconds} s`,
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
