import { describe, it, expect } from 'vitest';
import {
  acrobaticsDodgeBonus,
  dodgeLevelBonus,
  dodgeValues,
  type SpecialAbilityEffect,
  type SpecialAbilityEffectSource,
} from '@dsa-monorepo/constants';

const sf = (effect: SpecialAbilityEffect): SpecialAbilityEffectSource => ({
  effect,
  armorId: null,
  weaponId: null,
  skillId: null,
  parameterText: null,
  effectSkillId: null,
});

describe('Ausweichen (without Distanzklassen)', () => {
  it('is PA-Basis –2 – BE without SF; no Gezieltes Ausweichen without Ausweichen I', () => {
    // Torgal: PA-Basis 9, BE 3
    expect(dodgeValues({ paradeBasis: 9, be: 3, abilities: [], acrobaticsValue: 7 })).toEqual({
      dodge: 4,
      targetedDodge: null,
      levelBonus: 0,
      acrobaticsBonus: 0,
    });
  });

  it("matches the rules skill's example: PA-Basis 9, BE 3, Ausweichen I, two orcs → gezielt ≤ 3", () => {
    const values = dodgeValues({ paradeBasis: 9, be: 3, abilities: [sf('dodge_1')], acrobaticsValue: 0 });
    // one opponent: 9 – 4 – 3 + 3 = 5; the second orc makes it 2 harder
    expect(values.targetedDodge).toBe(5);
    expect((values.targetedDodge ?? 0) - 2).toBe(3);
    expect(values.dodge).toBe(7);
  });

  it('counts only the highest Ausweichen level', () => {
    expect(dodgeLevelBonus([sf('dodge_1'), sf('dodge_2')])).toBe(6);
    expect(dodgeLevelBonus([sf('dodge_1'), sf('dodge_2'), sf('dodge_3')])).toBe(9);
    expect(dodgeLevelBonus([sf('combat_reflexes')])).toBe(0);
  });

  it('gives 1 per 3 points of Akrobatik from TaW 12 on', () => {
    expect([11, 12, 14, 15, 18, 21].map(acrobaticsDodgeBonus)).toEqual([0, 1, 1, 2, 3, 4]);
  });

  it('adds Akrobatik and the SF together', () => {
    const values = dodgeValues({ paradeBasis: 8, be: 0, abilities: [sf('dodge_2')], acrobaticsValue: 15 });
    expect(values).toEqual({ dodge: 8 - 2 + 6 + 2, targetedDodge: 8 - 4 + 6 + 2, levelBonus: 6, acrobaticsBonus: 2 });
  });
});
