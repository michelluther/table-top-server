import { describe, it, expect } from 'vitest';
import {
  armorFamiliarityReduction,
  combatReflexesBonus,
  familiarArmorEncumbrance,
  hasCombatReflexes,
  heroEncumbrance,
  isFullyCalculated,
  isSpecializedIn,
  talentSpecializations,
  unarmedTechniqueBonus,
  type SpecialAbilityEffect,
  type SpecialAbilityEffectSource,
} from '@dsa-monorepo/constants';

const sf = (effect: SpecialAbilityEffect | null, parameter: Partial<SpecialAbilityEffectSource> = {}): SpecialAbilityEffectSource => ({
  effect,
  armorId: null,
  weaponId: null,
  skillId: null,
  parameterText: null,
  effectSkillId: null,
  ...parameter,
});

const KETTENHEMD = 11;
const HELM = 12;

describe('Rüstungsgewöhnung', () => {
  it('RG I takes 1 off while its armour piece is worn', () => {
    const abilities = [sf('armor_familiarity_1', { armorId: KETTENHEMD })];
    expect(armorFamiliarityReduction(abilities, [KETTENHEMD, HELM])).toBe(1);
  });

  it('RG I does nothing while only other armour is worn', () => {
    const abilities = [sf('armor_familiarity_1', { armorId: KETTENHEMD })];
    expect(armorFamiliarityReduction(abilities, [HELM])).toBe(0);
  });

  it('RG I without a chosen armour piece does nothing', () => {
    expect(armorFamiliarityReduction([sf('armor_familiarity_1')], [HELM])).toBe(0);
  });

  it('RG II takes 1 off with any armour, and not again on top of RG I', () => {
    const abilities = [sf('armor_familiarity_1', { armorId: KETTENHEMD }), sf('armor_familiarity_2')];
    expect(armorFamiliarityReduction(abilities, [HELM])).toBe(1);
    expect(armorFamiliarityReduction(abilities, [KETTENHEMD, HELM])).toBe(1);
  });

  it('does nothing without armour', () => {
    expect(armorFamiliarityReduction([sf('armor_familiarity_2')], [])).toBe(0);
  });

  it('comes off the armour BE as a whole and never lowers load', () => {
    // Krötenhaut 2 + Thorwalerhelm 1, RG → 2; with load +2 → 4
    expect(heroEncumbrance(familiarArmorEncumbrance(3, 1), 2)).toBe(4);
    // armour with BE 0: nothing to reduce, the load stays
    expect(heroEncumbrance(familiarArmorEncumbrance(0, 1), 2)).toBe(2);
  });
});

describe('Kampfreflexe', () => {
  it('adds 4 to the INI up to BE 4', () => {
    expect(combatReflexesBonus([sf('combat_reflexes')], 0)).toBe(4);
    expect(combatReflexesBonus([sf('combat_reflexes')], 4)).toBe(4);
  });

  it('rests above BE 4', () => {
    expect(combatReflexesBonus([sf('combat_reflexes')], 5)).toBe(0);
    expect(hasCombatReflexes([sf('combat_reflexes')])).toBe(true);
  });

  it('adds nothing without the SF', () => {
    expect(combatReflexesBonus([sf('weapon_specialization')], 0)).toBe(0);
  });
});

describe('Waffenspezialisierung, Waffenlose Kampftechnik, Talentspezialisierung', () => {
  const RAUFEN = 31;
  const RINGEN = 32;
  const SCHWIMMEN = 40;
  const LANGSCHWERT = 7;

  it('applies a weapon specialisation only to its weapon', () => {
    const abilities = [sf('weapon_specialization', { weaponId: LANGSCHWERT })];
    expect(isSpecializedIn(abilities, LANGSCHWERT)).toBe(true);
    expect(isSpecializedIn(abilities, 8)).toBe(false);
    expect(isSpecializedIn([sf('weapon_specialization')], null)).toBe(false);
  });

  it('gives Hammerfaust +1 on Raufen only', () => {
    const abilities = [sf('unarmed_technique', { effectSkillId: RAUFEN })];
    expect(unarmedTechniqueBonus(abilities, RAUFEN)).toBe(1);
    expect(unarmedTechniqueBonus(abilities, RINGEN)).toBe(0);
  });

  it('lists the special fields of a talent', () => {
    const abilities = [
      sf('talent_specialization', { skillId: SCHWIMMEN, parameterText: 'Tauchen' }),
      sf('talent_specialization', { skillId: SCHWIMMEN, parameterText: 'Strömung' }),
      sf('talent_specialization', { skillId: 41, parameterText: 'Bäume' }),
    ];
    expect(talentSpecializations(abilities, SCHWIMMEN)).toEqual(['Tauchen', 'Strömung']);
  });

  it('leaves Hammerfaust and Unauer Schule named in the rules context: they do more than AT/PA +1', () => {
    expect(isFullyCalculated('armor_familiarity_1')).toBe(true);
    expect(isFullyCalculated('combat_reflexes')).toBe(true);
    expect(isFullyCalculated('unarmed_technique')).toBe(false);
    expect(isFullyCalculated(null)).toBe(false);
  });
});
