import { describe, it, expect, beforeEach } from 'vitest';
import { getTestPrisma, clearTestData, seedTestData } from '../../../tests/helpers/testDb';
import { createMockCharacter } from '../../../tests/helpers/mockData';
import { buyEnergy } from '../buy-energy';

// SKT rows 0-3 (Basisregelwerk S. 198); only columns G (AE) and H (LE) matter here.
const SKT = [
  { level: 0, cost_g: 50, cost_h: 100 },
  { level: 1, cost_g: 8, cost_h: 16 },
  { level: 2, cost_g: 18, cost_h: 35 },
  { level: 3, cost_g: 30, cost_h: 60 },
];

describe('buyEnergy', () => {
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeEach(async () => {
    const prisma = getTestPrisma();
    await clearTestData();
    testData = await seedTestData();
    await prisma.dsa_starter_ascensions.deleteMany();
    for (const row of SKT) {
      await prisma.dsa_starter_ascensions.create({
        data: { ...row, cost_a: 0, cost_b: 0, cost_c: 0, cost_d: 0, cost_e: 0, cost_f: 0 },
      });
    }
  });

  async function hero(overrides: object = {}, typeId = testData.warriorType.id) {
    return getTestPrisma().dsa_starter_character.create({
      data: createMockCharacter(testData.humanRace.id, typeId, {
        experience: 1000,
        experience_used: 0,
        ...overrides,
      }),
    });
  }

  it('buys the first LE point for SKT column H, row 1', async () => {
    const character = await hero();

    const result = await buyEnergy(getTestPrisma(), character.id, 'life');

    expect(result).toEqual({ heroId: character.id, energy: 'life', bought: 1, price: 16, experienceUsed: 16 });
    const stored = await getTestPrisma().dsa_starter_character.findUniqueOrThrow({ where: { id: character.id } });
    expect(stored.life_bought).toBe(1);
    expect(stored.experience_used).toBe(16);
  });

  it('charges the row of the point being bought', async () => {
    const character = await hero({ life_bought: 2, experience_used: 100 });

    const result = await buyEnergy(getTestPrisma(), character.id, 'life');

    expect(result.bought).toBe(3);
    expect(result.price).toBe(60);
    expect(result.experienceUsed).toBe(160);
  });

  it('refuses LE beyond KO / 2', async () => {
    // KO 13 -> cap 7
    const character = await hero({ life_bought: 7 });

    await expect(buyEnergy(getTestPrisma(), character.id, 'life')).rejects.toThrow(/KO/);
  });

  it('refuses when the hero has too few AP left', async () => {
    const character = await hero({ experience: 100, experience_used: 90 });

    await expect(buyEnergy(getTestPrisma(), character.id, 'life')).rejects.toThrow(/AP/);
    const stored = await getTestPrisma().dsa_starter_character.findUniqueOrThrow({ where: { id: character.id } });
    expect(stored.life_bought).toBe(0);
    expect(stored.experience_used).toBe(90);
  });

  it('buys AE for casters with SKT column G', async () => {
    const character = await hero({ magic_energy_bought: 1 }, testData.mageType.id);

    const result = await buyEnergy(getTestPrisma(), character.id, 'astral');

    expect(result).toEqual({ heroId: character.id, energy: 'astral', bought: 2, price: 18, experienceUsed: 18 });
  });

  it('refuses AE beyond CH', async () => {
    // CH 10 -> cap 10
    const character = await hero({ magic_energy_bought: 10 }, testData.mageType.id);

    await expect(buyEnergy(getTestPrisma(), character.id, 'astral')).rejects.toThrow(/CH/);
  });

  it('refuses AE for characters that do not know magic', async () => {
    const character = await hero();

    await expect(buyEnergy(getTestPrisma(), character.id, 'astral')).rejects.toThrow(/magic/);
  });

  it('refuses an unknown energy', async () => {
    const character = await hero();

    await expect(buyEnergy(getTestPrisma(), character.id, 'stamina' as never)).rejects.toThrow();
  });
});
