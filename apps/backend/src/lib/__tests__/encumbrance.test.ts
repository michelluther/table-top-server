import { describe, it, expect } from 'vitest';
import {
  effectiveEncumbrance,
  formatEncumbranceRule,
  heroEncumbrance,
  splitMeleeEncumbrance,
  type EncumbranceRule,
} from '@dsa-monorepo/constants';
import { findBehinderungModifierError, skillEncumbranceRule } from '../skill-encumbrance';
import { mapCharacterToDetailDto } from '../mappers/character.mapper';
import { createMockCharacter } from '../../../tests/helpers/mockData';

const formula = (factor: number, offset: number): EncumbranceRule => ({ mode: 'formula', factor, offset });

describe('effectiveEncumbrance (DSA 4.1 eBE)', () => {
  it('doubles the BE for BE×2 (Krötenhaut BE 2, Schwimmen → +4)', () => {
    expect(effectiveEncumbrance(formula(2, 0), 2)).toBe(4);
  });

  it('subtracts the offset for BE–n', () => {
    expect(effectiveEncumbrance(formula(1, -2), 5)).toBe(3);
  });

  it('never goes below 0', () => {
    expect(effectiveEncumbrance(formula(1, -4), 2)).toBe(0);
  });

  it('is 0 for talents that are not hindered', () => {
    expect(effectiveEncumbrance({ mode: 'none', factor: 0, offset: 0 }, 6)).toBe(0);
  });

  it('is null when the master decides', () => {
    expect(effectiveEncumbrance({ mode: 'situational', factor: 0, offset: 0 }, 6)).toBeNull();
  });
});

describe('splitMeleeEncumbrance', () => {
  it('splits an even eBE equally', () => {
    expect(splitMeleeEncumbrance(4)).toEqual({ attack: 2, parade: 2 });
  });

  it('takes the larger half of an odd eBE from the PA', () => {
    expect(splitMeleeEncumbrance(3)).toEqual({ attack: 1, parade: 2 });
    expect(splitMeleeEncumbrance(1)).toEqual({ attack: 0, parade: 1 });
  });
});

describe('heroEncumbrance', () => {
  it('adds the adjustment to the armour BE', () => {
    expect(heroEncumbrance(3, 2)).toBe(5);
    expect(heroEncumbrance(3, -1)).toBe(2);
  });

  it('never goes below 0', () => {
    expect(heroEncumbrance(0, -1)).toBe(0);
  });
});

describe('formatEncumbranceRule', () => {
  it('prints the rule as in the rulebook', () => {
    expect(formatEncumbranceRule(formula(2, 0))).toBe('BE×2');
    expect(formatEncumbranceRule(formula(1, -3))).toBe('BE–3');
    expect(formatEncumbranceRule(formula(1, 0))).toBe('BE');
    expect(formatEncumbranceRule({ mode: 'none', factor: 0, offset: 0 })).toBe('–');
    expect(formatEncumbranceRule({ mode: 'situational', factor: 0, offset: 0 })).toBe('situativ');
  });
});

describe('skillEncumbranceRule', () => {
  it('maps the skill columns to a rule', () => {
    expect(skillEncumbranceRule({ be_mode: 'formula', be_factor: 1, be_offset: -2, be_note: null })).toEqual({
      mode: 'formula',
      factor: 1,
      offset: -2,
      note: null,
    });
  });

  it('leaves an unknown mode to the master instead of computing a value', () => {
    expect(skillEncumbranceRule({ be_mode: 'BEx2', be_factor: 0, be_offset: 0, be_note: null }).mode).toBe(
      'situational'
    );
  });
});

describe('findBehinderungModifierError', () => {
  it('accepts signed integers within the limit', () => {
    expect(findBehinderungModifierError(-1)).toBeNull();
    expect(findBehinderungModifierError(0)).toBeNull();
    expect(findBehinderungModifierError(20)).toBeNull();
  });

  it('refuses fractions, non-numbers and values beyond the limit', () => {
    expect(findBehinderungModifierError(1.5)).toMatch(/ganze Zahl/);
    expect(findBehinderungModifierError('2')).toMatch(/ganze Zahl/);
    expect(findBehinderungModifierError(21)).toMatch(/zwischen/);
  });
});

describe('mapCharacterToDetailDto', () => {
  it('passes the BE adjustment through', () => {
    const character = {
      ...createMockCharacter(1, 1, { behinderung_modifier: -1 }),
      id: 1,
      avatar: null,
      avatar_small: null,
      dsa_starter_herotype: { id: 1, name: 'Krieger', knowsMagic: false },
      dsa_starter_race: { id: 1, name: 'Mensch' },
    };
    expect(mapCharacterToDetailDto(character as never).behinderungModifier).toBe(-1);
  });
});
