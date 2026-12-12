/**
 * Builds the rules index from the local rules reference.
 *
 * Usage: npm run rules:index   (in apps/backend)
 * Paths come from RULES_REFERENCE_PATH / RULES_INDEX_PATH, see rules-config.
 */

import fs from 'fs';
import { getRulesConfig } from '../src/lib/rules/rules-config';
import { buildRulesIndex } from '../src/lib/rules/rules-index';

const config = getRulesConfig();

if (!fs.existsSync(config.referencePath)) {
  console.error(`Rules reference not found: ${config.referencePath}`);
  console.error('Set RULES_REFERENCE_PATH to the reference Markdown file.');
  process.exit(1);
}

const markdown = fs.readFileSync(config.referencePath, 'utf8');
const { sectionCount, sectionsWithoutPage } = buildRulesIndex(markdown, config.indexPath);

console.log(`Rules index built: ${sectionCount} sections`);
console.log(`  from ${config.referencePath}`);
console.log(`  into ${config.indexPath}`);

if (sectionsWithoutPage.length > 0) {
  console.log(`\n${sectionsWithoutPage.length} sections without a page reference:`);
  for (const { section, heading } of sectionsWithoutPage) console.log(`  ${section} ${heading}`);
}
