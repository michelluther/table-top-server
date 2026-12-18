/**
 * Rules questions API tests (seam A: POST /api/rules/ask).
 *
 * The handler runs for real against a rules index built from a fixture
 * reference with made-up rules; only the LLM is replaced by a fake.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { RulesStreamEvent } from '@dsa-monorepo/shared-types';
import { buildRulesIndex, embedRulesIndex, openRulesIndex } from '@/lib/rules/rules-index';
import { createFakeEmbedder } from '../../../../tests/helpers/fakeEmbedder';
import { createRulesAskHandler } from '@/lib/rules/rules-ask-handler';
import { createFakeLlm } from '../../../../tests/helpers/fakeLlm';
import { getTestPrisma, clearTestData, seedTestData } from '../../../../tests/helpers/testDb';
import { createHeroContextLoader } from '@/lib/rules/hero-context';
import { getRulesConfig } from '@/lib/rules/rules-config';

const fixture = fs.readFileSync(
  path.join(__dirname, '../../../../tests/fixtures/rules-reference.md'),
  'utf8'
);

function ask(body: unknown): Request {
  return new Request('http://localhost/api/rules/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readEvents(response: Response): Promise<RulesStreamEvent[]> {
  const text = await response.text();
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line));
}

describe('POST /api/rules/ask', () => {
  let dir: string;
  let dbPath: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-ask-'));
    dbPath = path.join(dir, 'rules-index.sqlite3');
    buildRulesIndex(fixture, dbPath);
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('hands the sections the question is about to the model, and not unrelated ones', async () => {
    const llm = createFakeLlm(['Drei Kupferwürfel.']);
    const handler = createRulesAskHandler({
      openIndex: () => openRulesIndex(dbPath),
      llm,
      topK: 2,
      loadHero: createHeroContextLoader(getTestPrisma()),
    });

    await readEvents(await handler(ask({ question: 'Wie funktioniert eine Kesselprobe?' })));

    const prompt = llm.calls[0].map((m) => m.content).join('\n');
    expect(prompt).toContain('Eine Kesselprobe wird mit drei Kupferwürfeln abgelegt.');
    expect(prompt).not.toContain('Luftschiff');
  });

  it('streams only the answer as tokens, and signals once that the model is thinking', async () => {
    const llm = createFakeLlm([
      { kind: 'reasoning', text: 'Erst prüfen, ' },
      { kind: 'reasoning', text: 'dann rechnen.' },
      'Drei ',
      'Kupferwürfel.',
    ]);
    const handler = createRulesAskHandler({
      openIndex: () => openRulesIndex(dbPath),
      llm,
      topK: 1,
      loadHero: createHeroContextLoader(getTestPrisma()),
    });

    const events = await readEvents(await handler(ask({ question: 'Kesselprobe' })));

    expect(events.map((e) => e.type)).toEqual(['sources', 'thinking', 'token', 'token', 'done']);
    expect(events.filter((e) => e.type === 'token')).toEqual([
      { type: 'token', text: 'Drei ' },
      { type: 'token', text: 'Kupferwürfel.' },
    ]);
    expect(JSON.stringify(events)).not.toContain('rechnen');
  });

  it('always hands the conventions and the cheat sheet to the model, whatever the question', async () => {
    const llm = createFakeLlm(['Zehn Schritt.']);
    const handler = createRulesAskHandler({
      openIndex: () => openRulesIndex(dbPath),
      llm,
      topK: 1,
      loadHero: createHeroContextLoader(getTestPrisma()),
    });

    await readEvents(await handler(ask({ question: 'Was bewirkt ein Sandsack Ballast?' })));

    const prompt = llm.calls[0].map((m) => m.content).join('\n');
    expect(prompt).toContain('Ein Sandsack Ballast hebt das Luftschiff um zehn Schritt.');
    expect(prompt).toContain('| SW | Segelwert des Schiffs |');
    expect(prompt).toContain('Erst laden, dann zielen.');
  });

  it('hands only the table row a question names to the model, labelled with its table', async () => {
    const llm = createFakeLlm(['3W6+2.']);
    const handler = createRulesAskHandler({
      openIndex: () => openRulesIndex(dbPath),
      llm,
      topK: 1,
      loadHero: createHeroContextLoader(getTestPrisma()),
    });

    const events = await readEvents(
      await handler(ask({ question: 'Wie viel Schaden macht die Kristallkanone?' }))
    );

    const prompt = llm.calls[0].map((m) => m.content).join('\n');
    expect(prompt).toContain('Bordwaffen');
    expect(prompt).toContain('Waffe: Kristallkanone · Schaden: 3W6+2 · Reichweite: 80 Schritt');
    expect(prompt).not.toContain('Harpunenschleuder');
    expect(events[0]).toEqual({
      type: 'sources',
      sources: [{ section: '2.4', heading: 'Luftwaffen', page: 'S. 46' }],
    });
  });

  it('streams the sources first, then the answer as tokens, then done', async () => {
    const llm = createFakeLlm(['Drei ', 'Kupferwürfel.']);
    const handler = createRulesAskHandler({
      openIndex: () => openRulesIndex(dbPath),
      llm,
      topK: 1,
      loadHero: createHeroContextLoader(getTestPrisma()),
    });

    const events = await readEvents(await handler(ask({ question: 'Kesselprobe' })));

    expect(events).toEqual([
      { type: 'sources', sources: [{ section: '1.1', heading: 'Kesselprobe', page: 'S. 12' }] },
      { type: 'token', text: 'Drei ' },
      { type: 'token', text: 'Kupferwürfel.' },
      { type: 'done' },
    ]);
  });

  it('marks an answer the model stopped at the length cap as cut off, after the answer so far', async () => {
    const llm = createFakeLlm(['Drei ', 'Kupfer', { kind: 'cut-off' }]);
    const handler = createRulesAskHandler({
      openIndex: () => openRulesIndex(dbPath),
      llm,
      topK: 1,
      loadHero: createHeroContextLoader(getTestPrisma()),
    });

    const events = await readEvents(await handler(ask({ question: 'Kesselprobe' })));

    expect(events.slice(1)).toEqual([
      { type: 'token', text: 'Drei ' },
      { type: 'token', text: 'Kupfer' },
      { type: 'cut-off' },
      { type: 'done' },
    ]);
  });

  it('caps the answer length at RULES_MAX_TOKENS, about 1,500 tokens unless set', () => {
    expect(getRulesConfig({}).maxTokens).toBe(1500);
    expect(getRulesConfig({ RULES_MAX_TOKENS: '900' }).maxTokens).toBe(900);
  });

  describe('answers in the JSON format (explanation, result, sources)', () => {
    function handlerFor(chunks: Parameters<typeof createFakeLlm>[0]) {
      const llm = createFakeLlm(chunks);
      const handler = createRulesAskHandler({
        openIndex: () => openRulesIndex(dbPath),
        llm,
        topK: 1,
        loadHero: createHeroContextLoader(getTestPrisma()),
      });
      return { llm, handler };
    }

    it('asks the model for an explanation, then the result, then the sources', async () => {
      const { llm, handler } = handlerFor(['{}']);

      await readEvents(await handler(ask({ question: 'Kesselprobe' })));

      const schema = llm.options[0]?.schema as { properties: Record<string, unknown>; required: string[] };
      expect(Object.keys(schema.properties)).toEqual(['erklaerung', 'ergebnis', 'quellen']);
      expect(schema.required).toEqual(['erklaerung', 'ergebnis', 'quellen']);
    });

    it('streams only the explanation as tokens, then the result, the cited sections and done', async () => {
      const { handler } = handlerFor([
        '{"erklaerung": "Drei ',
        'Kupferwürfel.", "ergebnis": "Drei Würfel.", "quellen": ["1.1"]}',
      ]);

      const events = await readEvents(await handler(ask({ question: 'Kesselprobe' })));

      expect(events.slice(1)).toEqual([
        { type: 'token', text: 'Drei ' },
        { type: 'token', text: 'Kupferwürfel.' },
        { type: 'result', text: 'Drei Würfel.' },
        { type: 'cited', sources: [{ section: '1.1', heading: 'Kesselprobe', page: 'S. 12' }], unknown: [] },
        { type: 'done' },
      ]);
    });

    it('reassembles the explanation and the result however the output is split, escapes included', async () => {
      const explanation = 'Erst würfeln,\n dann „zählen“: "drei" \\ fertig.';
      const output = JSON.stringify({ erklaerung: explanation, ergebnis: 'Drei Würfel.', quellen: ['1.1'] });
      const { handler } = handlerFor([...output]);

      const events = await readEvents(await handler(ask({ question: 'Kesselprobe' })));

      const tokens = events.filter((e) => e.type === 'token').map((e) => (e as { text: string }).text);
      expect(tokens.join('')).toBe(explanation);
      expect(events).toContainEqual({ type: 'result', text: 'Drei Würfel.' });
    });

    it('sends no result when the model gives none, and keeps the explanation', async () => {
      const { handler } = handlerFor(['{"erklaerung": "Drei Kupferwürfel.", "ergebnis": "", "quellen": ["1.1"]}']);

      const events = await readEvents(await handler(ask({ question: 'Kesselprobe' })));

      expect(events.map((e) => e.type)).toEqual(['sources', 'token', 'cited', 'done']);
      expect(events[1]).toEqual({ type: 'token', text: 'Drei Kupferwürfel.' });
    });

    it('keeps the explanation so far when the answer is cut off inside the JSON, without result or sources', async () => {
      const { handler } = handlerFor(['{"erklaerung": "Drei Kupfer', { kind: 'cut-off' }]);

      const events = await readEvents(await handler(ask({ question: 'Kesselprobe' })));

      expect(events.slice(1)).toEqual([
        { type: 'token', text: 'Drei Kupfer' },
        { type: 'cut-off' },
        { type: 'done' },
      ]);
    });

    it("reads Ollama's own JSON output (line breaks, indentation) as it was recorded", async () => {
      // The answer chunks of a recorded stream, so the fake output cannot drift from the real shape.
      const recorded = fs
        .readFileSync(path.join(__dirname, '../../../../tests/fixtures/ollama-json-stream.sse'), 'utf8')
        .split('\n')
        .filter((line) => line.startsWith('data: {'))
        .map((line) => JSON.parse(line.slice('data: '.length)).choices[0].delta.content as string)
        .filter(Boolean);
      const { handler } = handlerFor(recorded);

      const events = await readEvents(await handler(ask({ question: 'Kesselprobe' })));

      const explanation = events.filter((e) => e.type === 'token').map((e) => (e as { text: string }).text).join('');
      expect(explanation).toMatch(/^Um die Summe von 17 und 25 zu berechnen, .* das Endergebnis\.$/);
      expect(events).toContainEqual({ type: 'result', text: ',42' });
      expect(events).toContainEqual({ type: 'cited', sources: [], unknown: [] });
    });

    it('lists only cited sections the rules index knows, and reports the others as unknown', async () => {
      const { handler } = handlerFor([
        '{"erklaerung": "Drei Kupferwürfel.", "ergebnis": "Drei Würfel.", "quellen": ["Abschnitt 1.1", "9.9"]}',
      ]);

      const events = await readEvents(await handler(ask({ question: 'Kesselprobe' })));

      expect(events).toContainEqual({
        type: 'cited',
        sources: [{ section: '1.1', heading: 'Kesselprobe', page: 'S. 12' }],
        unknown: ['9.9'],
      });
    });
  });

  it.each([
    ['an empty question', { question: '' }],
    ['a question of only spaces', { question: '   ' }],
    ['a question over 500 characters', { question: 'x'.repeat(501) }],
    ['no question', {}],
  ])('rejects %s without asking the model', async (_case, body) => {
    const llm = createFakeLlm(['egal']);
    const handler = createRulesAskHandler({
      openIndex: () => openRulesIndex(dbPath),
      llm,
      topK: 2,
      loadHero: createHeroContextLoader(getTestPrisma()),
    });

    const response = await handler(ask(body));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'invalid_input' });
    expect(llm.calls).toHaveLength(0);
  });
});

describe('POST /api/rules/ask searched by meaning', () => {
  let dir: string;
  let dbPath: string;

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-ask-meaning-'));
    dbPath = path.join(dir, 'rules-index.sqlite3');
    buildRulesIndex(fixture, dbPath);
    await embedRulesIndex(dbPath, createFakeEmbedder());
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('embeds the question and hands the section it means to the model', async () => {
    const embedder = createFakeEmbedder();
    const llm = createFakeLlm(['Ballast abwerfen.']);
    const handler = createRulesAskHandler({
      openIndex: () => openRulesIndex(dbPath),
      llm,
      embedder,
      topK: 3,
      loadHero: createHeroContextLoader(getTestPrisma()),
    });

    const events = await readEvents(await handler(ask({ question: 'Wie gewinnt man an Höhe?' })));

    expect(embedder.queries).toEqual(['Wie gewinnt man an Höhe?']);
    const sources = events[0].type === 'sources' ? events[0].sources.map((s) => s.section) : [];
    expect(sources).toContain('2.2');
    expect(llm.calls[0].map((m) => m.content).join('\n')).toContain('Ein Sandsack Ballast hebt das Luftschiff');
  });

  it('answers from the keyword search when the embedding model is not reachable', async () => {
    const llm = createFakeLlm(['Drei Kupferwürfel.']);
    const handler = createRulesAskHandler({
      openIndex: () => openRulesIndex(dbPath),
      llm,
      embedder: createFakeEmbedder({ failing: true }),
      topK: 2,
      loadHero: createHeroContextLoader(getTestPrisma()),
    });

    const events = await readEvents(await handler(ask({ question: 'Wie funktioniert eine Kesselprobe?' })));

    expect(events[0]).toMatchObject({ type: 'sources', sources: [{ section: '1.1' }] });
    expect(events.at(-1)).toEqual({ type: 'done' });
    expect(llm.calls).toHaveLength(1);
  });
});

describe('POST /api/rules/ask with a hero', () => {
  let dir: string;
  let dbPath: string;
  let heroId: number;

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-ask-hero-'));
    dbPath = path.join(dir, 'rules-index.sqlite3');
    buildRulesIndex(fixture, dbPath);
    await clearTestData();
    // Test Hero: MU 12, KL 11, IN 13, CH 10, FF 14, GE 12, KO 13, KK 15, LE 30, warrior
    heroId = (await seedTestData()).testCharacter.id;
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function handlerWith(llm: ReturnType<typeof createFakeLlm>) {
    return createRulesAskHandler({
      openIndex: () => openRulesIndex(dbPath),
      llm,
      topK: 2,
      loadHero: createHeroContextLoader(getTestPrisma()),
    });
  }

  async function heroValuesFor(question: string) {
    const llm = createFakeLlm(['Ok.']);
    const events = await readEvents(await handlerWith(llm)(ask({ question, heroId })));
    const hero = events[0].type === 'sources' ? events[0].hero : undefined;
    return { values: hero?.values ?? [], prompt: llm.calls[0].map((m) => m.content).join('\n') };
  }

  it("hands the hero's values to the model and lists them with the sources", async () => {
    const llm = createFakeLlm(['Acht.']);

    const events = await readEvents(
      await handlerWith(llm)(ask({ question: 'Wie gut ist meine Attacke?', heroId }))
    );

    const prompt = llm.calls[0].map((m) => m.content).join('\n');
    expect(prompt).toContain('Test Hero');
    expect(prompt).toContain('MU 12, KL 11, IN 13, CH 10, FF 14, GE 12, KO 13, KK 15');
    expect(prompt).toContain('AT-Basis 8');

    const sources = events[0];
    expect(sources.type).toBe('sources');
    expect(sources.type === 'sources' && sources.hero).toEqual({
      id: heroId,
      name: 'Test Hero',
      values: [
        { label: 'Eigenschaften', value: 'MU 12, KL 11, IN 13, CH 10, FF 14, GE 12, KO 13, KK 15' },
        { label: 'Basiswerte', value: 'AT-Basis 8, PA-Basis 8, INI-Basis 10, FK-Basis 8, MR 7' },
        { label: 'Lebensenergie', value: '30 von 30' },
        { label: 'Rüstung', value: 'keine angelegt' },
        { label: 'Sonderfertigkeiten', value: 'keine erfasst' },
        { label: 'Nicht erfasst', value: 'Wunden' },
      ],
    });
  });

  it('says which hero values are not recorded, so the model asks instead of assuming them', async () => {
    const llm = createFakeLlm(['Hat dein Held Wunden?']);

    const events = await readEvents(
      await handlerWith(llm)(ask({ question: 'Wie hoch ist mein Ausweichen?', heroId }))
    );

    const hero = events[0].type === 'sources' ? events[0].hero : undefined;
    expect(hero?.values).toContainEqual({ label: 'Nicht erfasst', value: 'Wunden' });
    expect(llm.calls[0].map((m) => m.content).join('\n')).toContain('Nicht erfasst: Wunden');
  });

  it("lists the hero's Sonderfertigkeiten with what they apply to, whatever the question", async () => {
    const prisma = getTestPrisma();
    const finte = await prisma.dsa_starter_specialability.create({
      data: { name: 'Finte', base_name: 'Finte', group: 'kampf', ap_cost: 200 },
    });
    const gewoehnung = await prisma.dsa_starter_specialability.create({
      data: { name: 'Rüstungsgewöhnung I', base_name: 'Rüstungsgewöhnung', group: 'kampf', parameter_kind: 'armor' },
    });
    const gelaende = await prisma.dsa_starter_specialability.create({
      data: { name: 'Geländekunde', base_name: 'Geländekunde', group: 'allgemein', parameter_kind: 'text' },
    });
    const spezialisierung = await prisma.dsa_starter_specialability.create({
      data: { name: 'Waffenspezialisierung', base_name: 'Waffenspezialisierung', group: 'kampf', parameter_kind: 'weapon' },
    });
    const kettenhemd = await prisma.dsa_starter_armor.create({ data: { name: 'Kettenhemd', ruestungs_schutz: 4, behinderung: 3 } });
    await prisma.dsa_starter_characterhasspecialability.createMany({
      data: [
        { character_id: heroId, ability_id: finte.id },
        { character_id: heroId, ability_id: gewoehnung.id, armor_id: kettenhemd.id },
        { character_id: heroId, ability_id: gelaende.id, parameter_text: 'Wald' },
        // Its weapon was removed from the hero.
        { character_id: heroId, ability_id: spezialisierung.id },
      ],
    });

    const { values, prompt } = await heroValuesFor('Wie viele Würfel bei einer Kupferprobe?');

    const expected =
      'Geländekunde (Wald), Finte, Rüstungsgewöhnung I (Kettenhemd), Waffenspezialisierung (keine Waffe gewählt)';
    expect(values).toContainEqual({ label: 'Sonderfertigkeiten', value: expected });
    expect(prompt).toContain(`Sonderfertigkeiten: ${expected}`);
  });

  it('sends no hero values when the question comes without a hero', async () => {
    const llm = createFakeLlm(['Acht.']);

    const events = await readEvents(await handlerWith(llm)(ask({ question: 'Wie gut ist meine Attacke?' })));

    const prompt = llm.calls[0].map((m) => m.content).join('\n');
    expect(prompt).not.toContain('Test Hero');
    expect(events[0]).not.toHaveProperty('hero');
  });

  it('ends with unknown_hero, without asking the model, when the hero does not exist', async () => {
    const llm = createFakeLlm(['egal']);

    const events = await readEvents(
      await handlerWith(llm)(ask({ question: 'Wie gut ist meine Attacke?', heroId: heroId + 999 }))
    );

    expect(events).toEqual([
      {
        type: 'error',
        code: 'unknown_hero',
        message: 'Diesen Helden gibt es nicht (mehr). Bitte die Heldenseite neu laden.',
      },
    ]);
    expect(llm.calls).toHaveLength(0);
  });

  it('counts only the armour the hero wears', async () => {
    const prisma = getTestPrisma();
    const worn = await prisma.dsa_starter_armor.create({
      data: { name: 'Lederzeug', ruestungs_schutz: 3, behinderung: 2 },
    });
    const carried = await prisma.dsa_starter_armor.create({
      data: { name: 'Kettenhemd', ruestungs_schutz: 5, behinderung: 4 },
    });
    await prisma.dsa_starter_characterhasarmor.createMany({
      data: [
        { character_id: heroId, armor_id: worn.id, isEquipped: true, isCarried: true },
        { character_id: heroId, armor_id: carried.id, isEquipped: false, isCarried: true },
      ],
    });
    const llm = createFakeLlm(['BE 2.']);

    const events = await readEvents(
      await handlerWith(llm)(ask({ question: 'Wie stark behindert mich meine Rüstung?', heroId }))
    );

    const hero = events[0].type === 'sources' ? events[0].hero : undefined;
    expect(hero?.values).toContainEqual({ label: 'Rüstung', value: 'RS 3, BE 2 (Lederzeug)' });
    expect(llm.calls[0].map((m) => m.content).join('\n')).toContain('Rüstung: RS 3, BE 2 (Lederzeug)');
  });

  it("lists all the hero's talents with value and probe, whatever the question is about", async () => {
    const prisma = getTestPrisma();
    const group = await prisma.dsa_starter_skillgroup.create({
      data: { name: 'B', cost_per_increase: 2, title: 'Spalte B' },
    });
    const type = await prisma.dsa_starter_skilltype.create({
      data: { name: 'Wissen', skill_group_id: group.id },
    });
    const talent = (name: string) =>
      prisma.dsa_starter_skill.create({
        data: {
          name,
          type_id: type.id,
          dice1: 'KL',
          dice2: 'IN',
          dice3: 'FF',
          basis: false,
          weaponSkill: false,
        },
      });
    const laternen = await talent('Laternenkunde');
    const seil = await talent('Seilkunde');
    await prisma.dsa_starter_actualskill.createMany({
      data: [
        { character_id: heroId, skill_id: laternen.id, value: 5 },
        { character_id: heroId, skill_id: seil.id, value: 9 },
      ],
    });
    const llm = createFakeLlm(['Halb so weit.']);

    const events = await readEvents(
      await handlerWith(llm)(ask({ question: 'Wie weit leuchtet meine Sturmlaterne im Nebel?', heroId }))
    );

    const hero = events[0].type === 'sources' ? events[0].hero : undefined;
    const talents = { label: 'Talente', value: 'Laternenkunde 5 (KL/IN/FF), Seilkunde 9 (KL/IN/FF)' };
    expect(hero?.values).toContainEqual(talents);
    expect(llm.calls[0].map((m) => m.content).join('\n')).toContain(`Talente: ${talents.value}`);
  });

  it("adds a magic user's astral energy and all their spells", async () => {
    const prisma = getTestPrisma();
    const mageType = await prisma.dsa_starter_herotype.findFirstOrThrow({ where: { knowsMagic: true } });
    // AE basis (MU 12 + IN 13 + CH 10) / 2 = 17.5 -> 18, +12 modifier = 30; 5 spent
    await prisma.dsa_starter_character.update({
      where: { id: heroId },
      data: { type_id: mageType.id, magic_energy_modifier: 12, magic_energy_lost: 5 },
    });
    const complexity = await prisma.dsa_starter_skillgroup.create({
      data: { name: 'C', cost_per_increase: 3, title: 'Spalte C' },
    });
    const spellType = await prisma.dsa_starter_spelltype.create({ data: { name: 'Illusion' } });
    const spell = (name: string) =>
      prisma.dsa_starter_spell.create({
        data: {
          name,
          dice1: 'KL',
          dice2: 'IN',
          dice3: 'CH',
          basis: false,
          type_id: spellType.id,
          complexity_id: complexity.id,
        },
      });
    const glanz = await spell('Laternenglanz');
    const nebel = await spell('Nebelwand');
    await prisma.dsa_starter_actualspellskill.createMany({
      data: [
        { character_id: heroId, spell_id: glanz.id, value: 7 },
        { character_id: heroId, spell_id: nebel.id, value: 3 },
      ],
    });
    const llm = createFakeLlm(['Eine Stunde.']);

    const events = await readEvents(
      await handlerWith(llm)(ask({ question: 'Wie lange hält mein Laternenglanz?', heroId }))
    );

    const hero = events[0].type === 'sources' ? events[0].hero : undefined;
    expect(hero?.values).toContainEqual({ label: 'Astralenergie', value: '25 von 30' });
    expect(hero?.values).toContainEqual({ label: 'Zauber', value: 'Laternenglanz 7 (KL/IN/CH), Nebelwand 3 (KL/IN/CH)' });
  });
});
