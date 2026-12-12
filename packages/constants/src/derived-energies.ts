/**
 * Derived energies (DSA 4.1, Basisregelwerk S. 50f. and S. 198ff.)
 *
 * Max LE and AE are never stored as totals. They are always computed from the
 * current attributes, so raising an attribute moves the basis automatically:
 *
 *   max = basis (from attributes) + modifier + bought
 *
 * - modifier: race/culture/profession bonuses and advantages/disadvantages
 *   (e.g. Thorwaler +11 LE, Vollzauberer +12 AE, Hohe/Niedrige Lebenskraft).
 *   May be negative.
 * - bought:   points bought with AP (Zukauf). Capped at KO/2 for LE and CH for AE.
 */

export interface EnergyBreakdown {
  basis: number;
  modifier: number;
  bought: number;
  /** Most points that may be bought with the current attributes. */
  boughtMax: number;
  max: number;
}

/** DSA rounds half values up (echt runden). Values here are never negative. */
const roundHalfUp = (value: number): number => Math.round(value);

export function lifeEnergy(input: {
  KO: number;
  KK: number;
  modifier: number;
  bought: number;
}): EnergyBreakdown {
  const basis = roundHalfUp((input.KO + input.KO + input.KK) / 2);
  return {
    basis,
    modifier: input.modifier,
    bought: input.bought,
    boughtMax: roundHalfUp(input.KO / 2),
    max: basis + input.modifier + input.bought,
  };
}

export function astralEnergy(input: {
  MU: number;
  IN: number;
  CH: number;
  modifier: number;
  bought: number;
  knowsMagic: boolean;
}): EnergyBreakdown {
  if (!input.knowsMagic) {
    return { basis: 0, modifier: 0, bought: 0, boughtMax: 0, max: 0 };
  }
  const basis = roundHalfUp((input.MU + input.IN + input.CH) / 2);
  return {
    basis,
    modifier: input.modifier,
    bought: input.bought,
    boughtMax: input.CH,
    max: basis + input.modifier + input.bought,
  };
}

export type EnergyKind = 'life' | 'astral';

/** SKT column for buying LE (H) and AE (G), Basisregelwerk S. 198ff. */
export const ENERGY_PURCHASE_COLUMN: Record<EnergyKind, 'G' | 'H'> = {
  life: 'H',
  astral: 'G',
};

/**
 * SKT row that prices the next bought point: the row is the new value, so the
 * n-th bought point costs row n (1st LE = 16 AP, 2nd = 35, ...).
 */
export function nextEnergyPurchaseRow(bought: number): number {
  return bought + 1;
}
