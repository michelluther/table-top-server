/**
 * Behinderung (DSA 4.1, Basisregelwerk S. 114, S. 129ff.)
 *
 * Armour and load give a hero a BE value. Every talent states how much of it
 * hinders that talent, its effective BE (eBE), as a formula such as BE×2 or
 * BE–2. Only a result above 0 hinders:
 *
 *   eBE = max(0, factor × BE + offset)
 *
 * - Talent checks: eBE makes the check harder (Probe +eBE).
 * - Melee: eBE comes off AT and PA, half each; an odd point comes off the PA.
 * - Ranged: eBE comes off the FK in full.
 * - Initiative: the full BE (not eBE) comes off.
 *
 * Some talents (Sinnenschärfe, Wildnisleben) are hindered depending on the
 * situation. They carry no formula: the master decides, so no value is computed.
 */

export type EncumbranceMode = 'none' | 'formula' | 'situational';

export interface EncumbranceRule {
  mode: EncumbranceMode;
  /** Multiplier of the BE (BE×2 → 2). Only used in mode 'formula'. */
  factor: number;
  /** Added after multiplying (BE–2 → -2). Only used in mode 'formula'. */
  offset: number;
  /** When the rule applies, if only sometimes (e.g. "beim Entfesseln"). */
  note?: string | null;
}

export const NO_ENCUMBRANCE: EncumbranceRule = { mode: 'none', factor: 0, offset: 0, note: null };

/**
 * eBE of a talent at the given BE. 0 when the talent is never hindered;
 * null when it depends on the situation (the master decides).
 */
export function effectiveEncumbrance(rule: EncumbranceRule, be: number): number | null {
  if (rule.mode === 'none') return 0;
  if (rule.mode === 'situational') return null;
  return Math.max(0, rule.factor * be + rule.offset);
}

/** Split a melee eBE onto AT and PA; the larger half comes off the PA. */
export function splitMeleeEncumbrance(ebe: number): { attack: number; parade: number } {
  const attack = Math.floor(ebe / 2);
  return { attack, parade: ebe - attack };
}

/** Bound of the per-hero BE adjustment, either way. Far above any real load. */
export const BEHINDERUNG_MODIFIER_LIMIT = 20;

/**
 * A hero's BE: armour BE (after Rüstungsgewöhnung, see
 * familiarArmorEncumbrance) plus a signed manual adjustment for load and
 * anything else ("Last/Sonstiges"). Never below 0.
 */
export function heroEncumbrance(armorBe: number, adjustment: number): number {
  return Math.max(0, armorBe + adjustment);
}

/** The formula as printed in the rulebook, e.g. "BE×2", "BE–2", "BE", "–". */
export function formatEncumbranceRule(rule: EncumbranceRule): string {
  if (rule.mode === 'none') return '–';
  if (rule.mode === 'situational') return 'situativ';
  const base = rule.factor === 1 ? 'BE' : `BE×${rule.factor}`;
  if (rule.offset === 0) return base;
  return `${base}${rule.offset < 0 ? '–' : '+'}${Math.abs(rule.offset)}`;
}
