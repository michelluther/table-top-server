/**
 * Max LE and AE of a character row, derived from its current attributes.
 *
 * The database stores only the modifier and the bought points; the basis is
 * computed from the attributes on every read (see @dsa-monorepo/constants).
 */

import { lifeEnergy, astralEnergy, type EnergyBreakdown } from '@dsa-monorepo/constants';

export type LifeInputs = {
  KO: number;
  KK: number;
  life_modifier: number;
  life_bought: number;
};

export type AstralInputs = {
  MU: number;
  IN: number;
  CH: number;
  magic_energy_modifier: number;
  magic_energy_bought: number;
};

/** Prisma `select` for the columns `characterLife` needs. */
export const LIFE_INPUTS_SELECT = {
  KO: true,
  KK: true,
  life_modifier: true,
  life_bought: true,
} as const;

/**
 * Prisma `select` for the columns `characterAstralEnergy` needs. Also select
 * `dsa_starter_herotype.knowsMagic`: non-casters have no AE.
 */
export const ASTRAL_INPUTS_SELECT = {
  MU: true,
  IN: true,
  CH: true,
  magic_energy_modifier: true,
  magic_energy_bought: true,
} as const;

export function characterLife(character: LifeInputs): EnergyBreakdown {
  return lifeEnergy({
    KO: character.KO,
    KK: character.KK,
    modifier: character.life_modifier,
    bought: character.life_bought,
  });
}

export function characterAstralEnergy(
  character: AstralInputs,
  knowsMagic: boolean
): EnergyBreakdown {
  return astralEnergy({
    MU: character.MU,
    IN: character.IN,
    CH: character.CH,
    modifier: character.magic_energy_modifier,
    bought: character.magic_energy_bought,
    knowsMagic,
  });
}

/**
 * Checks that bought LE/AE stay within 0..cap once `update` is applied to
 * `existing`. Returns an error message, or null if the update is valid.
 */
export function findEnergyUpdateError(
  existing: LifeInputs & AstralInputs,
  update: Partial<Record<keyof (LifeInputs & AstralInputs), unknown>>
): string | null {
  const merged = { ...existing, ...update } as LifeInputs & AstralInputs;

  const life = characterLife(merged);
  if (!Number.isInteger(merged.life_bought) || merged.life_bought < 0) {
    return 'life_bought must be a non-negative integer';
  }
  if (life.bought > life.boughtMax) {
    return `life_bought ${life.bought} exceeds the cap of KO/2 = ${life.boughtMax}`;
  }

  const astral = characterAstralEnergy(merged, true);
  if (!Number.isInteger(merged.magic_energy_bought) || merged.magic_energy_bought < 0) {
    return 'magic_energy_bought must be a non-negative integer';
  }
  if (astral.bought > astral.boughtMax) {
    return `magic_energy_bought ${astral.bought} exceeds the cap of CH = ${astral.boughtMax}`;
  }

  if (!Number.isInteger(merged.life_modifier) || !Number.isInteger(merged.magic_energy_modifier)) {
    return 'life_modifier and magic_energy_modifier must be integers';
  }

  return null;
}

/** Adds the derived max LE as `life` to a raw character row. */
export function withLifeTotal<T extends LifeInputs>(character: T): T & { life: number } {
  return { ...character, life: characterLife(character).max };
}

/** Adds the derived max LE and AE as `life` and `magic_energy` to a raw character row. */
export function withEnergyTotals<
  T extends LifeInputs & AstralInputs & { dsa_starter_herotype: { knowsMagic: boolean } },
>(character: T): T & { life: number; magic_energy: number } {
  return {
    ...character,
    life: characterLife(character).max,
    magic_energy: characterAstralEnergy(character, character.dsa_starter_herotype.knowsMagic).max,
  };
}

/** Adds the derived max LE to the `dsa_starter_character` of a fight participation or adventure row. */
export function withCharacterLifeTotal<T extends { dsa_starter_character: LifeInputs | null }>(
  row: T
) {
  return {
    ...row,
    dsa_starter_character: row.dsa_starter_character && withLifeTotal(row.dsa_starter_character),
  };
}
