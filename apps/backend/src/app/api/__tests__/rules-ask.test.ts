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
import { buildRulesIndex, openRulesIndex } from '@/lib/rules/rules-index';
import { createRulesAskHandler } from '@/lib/rules/rules-ask-handler';
import { createFakeLlm } from '../../../../tests/helpers/fakeLlm';
import { getTestPrisma, clearTestData, seedTestData } from '../../../../tests/helpers/testDb';
import { createHeroContextLoader } from '@/lib/rules/hero-context';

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

  async function wearArmour(behinderung: number) {
    const prisma = getTestPrisma();
    const armour = await prisma.dsa_starter_armor.create({
      data: { name: 'Lederzeug', ruestungs_schutz: 3, behinderung },
    });
    await prisma.dsa_starter_characterhasarmor.create({
      data: { character_id: heroId, armor_id: armour.id, isEquipped: true, isCarried: true },
    });
    return armour;
  }

  async function giveSkill(
    typeId: number,
    name: string,
    value: number,
    encumbrance: { be_mode: string; be_factor?: number; be_offset?: number; be_note?: string | null }
  ) {
    const prisma = getTestPrisma();
    const group = await prisma.dsa_starter_skillgroup.upsert({
      where: { id: 900 },
      update: {},
      create: { id: 900, name: 'D', cost_per_increase: 4, title: 'Spalte D' },
    });
    await prisma.dsa_starter_skilltype.upsert({
      where: { id: typeId },
      update: {},
      create: { id: typeId, name: `Typ ${typeId}`, skill_group_id: group.id },
    });
    const combat = typeId === 1 || typeId === 8;
    const skill = await prisma.dsa_starter_skill.create({
      data: {
        name,
        type_id: typeId,
        // Combat techniques have no probe attributes in the character data.
        dice1: combat ? '' : 'MU',
        dice2: combat ? '' : 'GE',
        dice3: combat ? '' : 'KK',
        basis: false,
        weaponSkill: combat,
        ...encumbrance,
      },
    });
    await prisma.dsa_starter_actualskill.create({ data: { character_id: heroId, skill_id: skill.id, value } });
    return skill;
  }

  /** Gives the hero a catalog SF with an effect the app calculates. */
  async function giveSf(
    name: string,
    effect: string | null,
    parameter: { armor_id?: number; weapon_id?: number; skill_id?: number; parameter_text?: string } = {},
    effectSkillId: number | null = null
  ) {
    const prisma = getTestPrisma();
    const ability = await prisma.dsa_starter_specialability.create({
      data: { name, base_name: name.replace(/^Waffenlose Kampftechnik: /, '').replace(/ I+$/, ''), group: 'kampf', effect, effect_skill_id: effectSkillId },
    });
    await prisma.dsa_starter_characterhasspecialability.create({
      data: { character_id: heroId, ability_id: ability.id, ...parameter },
    });
  }

  it('takes Rüstungsgewöhnung off the BE and adds Kampfreflexe to the INI, without naming them', async () => {
    const armour = await wearArmour(3);
    await giveSf('Rüstungsgewöhnung I', 'armor_familiarity_1', { armor_id: armour.id });
    await giveSf('Kampfreflexe', 'combat_reflexes');
    await giveSf('Finte', null);

    const { values, prompt } = await heroValuesFor('Wie hoch ist meine Initiative?');

    expect(values).toContainEqual({ label: 'Rüstung', value: 'RS 3, BE 2 (Lederzeug)' });
    expect(values).toContainEqual({
      label: 'Basiswerte',
      value: 'AT-Basis 8, PA-Basis 8, INI-Basis 10 (nach BE 2 und Kampfreflexe: 12), FK-Basis 8, MR 7',
    });
    expect(values).toContainEqual({ label: 'Sonderfertigkeiten', value: 'Finte' });
    expect(prompt).not.toContain('Rüstungsgewöhnung');
  });

  it('says when Kampfreflexe rests above BE 4, and leaves out the SF line when all SFs are in the values', async () => {
    await wearArmour(5);
    await giveSf('Kampfreflexe', 'combat_reflexes');

    const { values } = await heroValuesFor('Wie hoch ist meine Initiative?');

    expect(values).toContainEqual({
      label: 'Basiswerte',
      value: 'AT-Basis 8, PA-Basis 8, INI-Basis 10 (nach BE 5: 5; Kampfreflexe ruht bei BE über 4), FK-Basis 8, MR 7',
    });
    expect(values.map((v) => v.label)).not.toContain('Sonderfertigkeiten');
  });

  it('adds weapon and talent specialisations and unarmed techniques to the talents', async () => {
    const prisma = getTestPrisma();
    const schwerter = await giveSkill(1, 'Schwerter', 10, { be_mode: 'none' });
    const raufen = await giveSkill(1, 'Raufen', 7, { be_mode: 'none' });
    const schwimmen = await giveSkill(2, 'Schwimmen', 6, { be_mode: 'none' });
    const langschwert = await prisma.dsa_starter_weapon.create({
      data: { name: 'Langschwert', skill_id: schwerter.id, hit_dices: 1, hit_add_points: 4, hit_extra_from_kk: 14 },
    });
    await prisma.dsa_starter_characterhasweapon.create({ data: { character_id: heroId, weapon_id: langschwert.id } });
    await giveSf('Waffenspezialisierung', 'weapon_specialization', { weapon_id: langschwert.id });
    await giveSf('Waffenlose Kampftechnik: Hammerfaust', 'unarmed_technique', {}, raufen.id);
    await giveSf('Talentspezialisierung', 'talent_specialization', { skill_id: schwimmen.id, parameter_text: 'Tauchen' });

    const { values } = await heroValuesFor('Wie gut kämpfe ich?');

    expect(values).toContainEqual({
      label: 'Talente',
      value:
        'Raufen 7 – AT/PA +1 (Hammerfaust), ' +
        'Schwerter 10 – mit Langschwert AT/PA +1 (Waffenspezialisierung), ' +
        'Schwimmen 6 (MU/GE/KK) – Spezialisierung Tauchen: effektiver TaW 8',
    });
    // Hammerfaust does more than AT/PA +1, so it stays named.
    expect(values).toContainEqual({ label: 'Sonderfertigkeiten', value: 'Waffenlose Kampftechnik: Hammerfaust' });
  });

  async function heroValuesFor(question: string) {
    const llm = createFakeLlm(['Ok.']);
    const events = await readEvents(await handlerWith(llm)(ask({ question, heroId })));
    const hero = events[0].type === 'sources' ? events[0].hero : undefined;
    return { values: hero?.values ?? [], prompt: llm.calls[0].map((m) => m.content).join('\n') };
  }

  it("counts the hero's BE adjustment into the BE, next to the armour's", async () => {
    await wearArmour(2);
    await getTestPrisma().dsa_starter_character.update({ where: { id: heroId }, data: { behinderung_modifier: 1 } });

    const { values } = await heroValuesFor('Wie stark behindert mich meine Rüstung?');

    expect(values).toContainEqual({ label: 'Rüstung', value: 'RS 3, BE 3 (Lederzeug; Rüstung BE 2, Last/Sonstiges +1)' });
  });

  it("gives a talent's effective value after its eBE, so the model need not apply the BE itself", async () => {
    await wearArmour(2);
    // eBE = BE × 2 = 4
    await giveSkill(2, 'Klettern', 7, { be_mode: 'formula', be_factor: 2, be_offset: 0 });
    // eBE = max(0, BE − 3) = 0: no note
    await giveSkill(2, 'Reiten', 5, { be_mode: 'formula', be_factor: 1, be_offset: -3 });

    const { values, prompt } = await heroValuesFor('Wie gut klettere ich?');

    const talents = 'Klettern 7 (MU/GE/KK) – eBE 4, effektiver TaW 3, Reiten 5 (MU/GE/KK)';
    expect(values).toContainEqual({ label: 'Talente', value: talents });
    expect(prompt).toContain(`Talente: ${talents}`);
  });

  it('says how a negative effective TaW lowers each attribute of the probe', async () => {
    await wearArmour(3);
    // eBE = BE × 2 = 6, TaW 2 → effective −4
    await giveSkill(2, 'Gaukeleien', 2, { be_mode: 'formula', be_factor: 2, be_offset: 0 });

    const { values } = await heroValuesFor('Kann ich jonglieren?');

    expect(values).toContainEqual({
      label: 'Talente',
      value: 'Gaukeleien 2 (MU/GE/KK) – eBE 6, effektiver TaW −4 (jede Eigenschaft der Probe zählt 4 niedriger)',
    });
  });

  it("takes a combat technique's eBE off AT and PA (melee) or FK (ranged) instead of the TaW", async () => {
    await wearArmour(5);
    // eBE = BE − 2 = 3 → AT −1, PA −2 (the odd point comes off the PA)
    await giveSkill(1, 'Schwerter', 10, { be_mode: 'formula', be_factor: 1, be_offset: -2 });
    // eBE = BE − 3 = 2, all off the FK
    await giveSkill(8, 'Bogen', 8, { be_mode: 'formula', be_factor: 1, be_offset: -3 });

    const { values } = await heroValuesFor('Wie gut kämpfe ich in Rüstung?');

    expect(values).toContainEqual({
      label: 'Talente',
      value: 'Bogen 8 – eBE 2, FK −2, Schwerter 10 – eBE 3, AT −1, PA −2',
    });
  });

  it('says the master decides for talents hindered by situation, and when a formula only sometimes applies', async () => {
    await wearArmour(2);
    await giveSkill(2, 'Sinnenschärfe', 6, { be_mode: 'situational' });
    await giveSkill(2, 'Fesseln/Entfesseln', 4, {
      be_mode: 'formula',
      be_factor: 1,
      be_offset: 0,
      be_note: 'beim Entfesseln',
    });

    const { values } = await heroValuesFor('Was behindert mich?');

    expect(values).toContainEqual({
      label: 'Talente',
      value:
        'Fesseln/Entfesseln 4 (MU/GE/KK) – eBE 2 nur beim Entfesseln, Sinnenschärfe 6 (MU/GE/KK) – eBE je nach Situation (Meisterentscheid)',
    });
  });

  it('gives the initiative base after the BE when the hero is hindered', async () => {
    await wearArmour(2);

    const { values } = await heroValuesFor('Wie hoch ist meine Initiative?');

    expect(values).toContainEqual({
      label: 'Basiswerte',
      value: 'AT-Basis 8, PA-Basis 8, INI-Basis 10 (nach BE 2: 8), FK-Basis 8, MR 7',
    });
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
