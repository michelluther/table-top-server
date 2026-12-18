/**
 * Configuration of the rules assistant, from environment variables.
 *
 * - RULES_REFERENCE_PATH: rules reference (Markdown). Default: the local,
 *   gitignored dsa-regelfragen skill in the repository's .claude folder.
 * - RULES_INDEX_PATH: SQLite file of the rules index (gitignored, rebuildable).
 *   Default: rules-index.sqlite3 at the repository root.
 * - OLLAMA_BASE_URL: default http://127.0.0.1:11434
 * - RULES_MODEL: default qwen3.6:35b-a3b
 * - RULES_EMBEDDING_MODEL: local embedding model in Ollama for searching by
 *   meaning, default qwen3-embedding:0.6b; empty searches by keywords only
 * - RULES_TOP_K: number of retrieved sections, default 6
 * - RULES_TEMPERATURE: sampling temperature, default 0.2 (rules answers should
 *   not vary from one ask to the next)
 * - RULES_PRESENCE_PENALTY: default 0 (calculations repeat numbers on purpose)
 * - RULES_MAX_TOKENS: cap on the answer length, reasoning included, default
 *   1500 (a normal answer is about 300; a runaway one stops here, marked cut off)
 */

import fs from 'fs';
import path from 'path';
import type { ReasoningEffort } from './ollama-client';

/** The Nx workspace root: the nearest directory upwards that contains nx.json. */
function findRepoRoot(start: string): string {
  let dir = start;
  while (!fs.existsSync(path.join(dir, 'nx.json'))) {
    const parent = path.dirname(dir);
    if (parent === dir) return start;
    dir = parent;
  }
  return dir;
}

const REASONING_EFFORTS: ReasoningEffort[] = ['none', 'low', 'medium', 'high'];

export interface RulesConfig {
  referencePath: string;
  indexPath: string;
  ollamaBaseUrl: string;
  model: string;
  /** Embedding model for searching by meaning, or null for keywords only. */
  embeddingModel: string | null;
  /** How much the model may think before answering (RULES_REASONING). */
  reasoningEffort: ReasoningEffort;
  topK: number;
  temperature: number;
  presencePenalty: number;
  maxTokens: number;
}

export function getRulesConfig(env: NodeJS.ProcessEnv = process.env): RulesConfig {
  const root = findRepoRoot(process.cwd());
  return {
    referencePath:
      env.RULES_REFERENCE_PATH ??
      path.join(root, '.claude/skills/dsa-regelfragen/references/regelreferenz.md'),
    indexPath: env.RULES_INDEX_PATH ?? path.join(root, 'rules-index.sqlite3'),
    ollamaBaseUrl: env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434',
    model: env.RULES_MODEL ?? 'qwen3.6:35b-a3b',
    embeddingModel: (env.RULES_EMBEDDING_MODEL ?? 'qwen3-embedding:0.6b') || null,
    reasoningEffort: REASONING_EFFORTS.find((e) => e === env.RULES_REASONING) ?? 'none',
    topK: Number(env.RULES_TOP_K ?? 6),
    temperature: Number(env.RULES_TEMPERATURE ?? 0.2),
    presencePenalty: Number(env.RULES_PRESENCE_PENALTY ?? 0),
    maxTokens: Number(env.RULES_MAX_TOKENS ?? 1500),
  };
}
