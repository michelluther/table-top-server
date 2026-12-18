/**
 * Rules Questions API Route
 *
 * POST /api/rules/ask - Answers a rules question from the rules index with the
 * local model, streamed as newline-delimited JSON events (RulesStreamEvent).
 *
 * Access: same as the other player-facing routes (withAuth).
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { prisma } from '@/lib/prisma';
import { createHeroContextLoader } from '@/lib/rules/hero-context';
import { embedderFor } from '@/lib/rules/embedder';
import { createOllamaClient } from '@/lib/rules/ollama-client';
import { getRulesConfig } from '@/lib/rules/rules-config';
import { openRulesIndex } from '@/lib/rules/rules-index';
import { createRulesAskHandler } from '@/lib/rules/rules-ask-handler';

const config = getRulesConfig();

const handleRulesAsk = createRulesAskHandler({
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
});

export const POST = withAuth(async (request: NextRequest) => {
  const response = await handleRulesAsk(request);
  return new NextResponse(response.body, { status: response.status, headers: response.headers });
});
