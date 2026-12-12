import { describe, it, expect } from 'vitest';
import { findEnergyUpdateError } from '../character-energies';
import { mapCharacterToDetailDto } from '../mappers/character.mapper';
import { createMockCharacter } from '../../../tests/helpers/mockData';

const thore = {
  KO: 15,
  KK: 15,
  MU: 15,
  IN: 14,
  CH: 13,
  life_modifier: 10,
  life_bought: 5,
  magic_energy_modifier: 0,
  magic_energy_bought: 0,
};

describe('findEnergyUpdateError', () => {
  it('accepts bought points up to the cap', () => {
    expect(findEnergyUpdateError(thore, { life_bought: 8 })).toBeNull();
  });

  it('rejects LE bought beyond KO / 2', () => {
    expect(findEnergyUpdateError(thore, { life_bought: 9 })).toMatch(/KO/);
  });

  it('checks the cap against the KO after the update', () => {
    expect(findEnergyUpdateError(thore, { KO: 17, life_bought: 9 })).toBeNull();
  });

  it('rejects a KO decrease that would leave too many bought LE', () => {
    expect(findEnergyUpdateError({ ...thore, life_bought: 8 }, { KO: 13 })).toMatch(/KO/);
  });

  it('rejects AE bought beyond CH', () => {
    expect(findEnergyUpdateError(thore, { magic_energy_bought: 14 })).toMatch(/CH/);
  });

  it('rejects negative bought points', () => {
    expect(findEnergyUpdateError(thore, { life_bought: -1 })).not.toBeNull();
  });

  it('ignores updates that do not touch energies', () => {
    expect(findEnergyUpdateError(thore, { MU: 16 })).toBeNull();
  });
});

describe('mapCharacterToDetailDto energies', () => {
  const character = (overrides: object, knowsMagic: boolean) => ({
    ...createMockCharacter(1, 1, overrides),
    id: 1,
    avatar: null,
    avatar_small: null,
    dsa_starter_herotype: { id: 1, name: 'Zauberer', knowsMagic },
    dsa_starter_race: { id: 1, name: 'Mensch' },
  });

  it('exposes max LE and its breakdown, derived from current KO and KK', () => {
    const dto = mapCharacterToDetailDto(
      character({ KO: 14, KK: 10, life_modifier: 10, life_bought: 3 }, false) as never
    );
    expect(dto.life).toBe(32);
    expect(dto.lifeBreakdown).toEqual({ basis: 19, modifier: 10, bought: 3, boughtMax: 7, max: 32 });
  });

  it('exposes max AE and its breakdown for casters', () => {
    const dto = mapCharacterToDetailDto(
      character(
        { MU: 15, IN: 15, CH: 15, magic_energy_modifier: 12, magic_energy_bought: 10 },
        true
      ) as never
    );
    expect(dto.magicEnergy).toBe(45);
    expect(dto.magicEnergyBreakdown).toEqual({ basis: 23, modifier: 12, bought: 10, boughtMax: 15, max: 45 });
  });
});
