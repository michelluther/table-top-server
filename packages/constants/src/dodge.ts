/**
 * Ausweichen (DSA 4.1 Basisregelwerk, Abwehr S. 141f.)
 *
 * Ausweichen is a check on the PA-Basis, made harder by:
 *   +2 (Gezieltes Ausweichen: +4), +BE, +2 per extra opponent,
 * and easier by:
 *   SF Ausweichen I / II / III: –3 / –6 / –9,
 *   Akrobatik TaW 12 / 15 / 18 …: –1 / –2 / –3 …
 * Surrounded (4 or more opponents), the hero cannot dodge.
 * Gezieltes Ausweichen needs Ausweichen I.
 *
 * The group plays without Distanzklassen, so the base +2 / +4 applies.
 * Not modelled: the advantage Flink (–1).
 *
 * The values below are what the hero rolls against with one opponent: the
 * PA-Basis with all modifiers applied (a harder check is a lower value).
 */

import type { SpecialAbilityEffectSource } from './special-ability-effects';

export const DODGE_BASE_PENALTY = 2;
export const TARGETED_DODGE_BASE_PENALTY = 4;
/** Each opponent beyond the first. */
export const DODGE_EXTRA_OPPONENT_PENALTY = 2;
/** From this many opponents on, the hero is surrounded and cannot dodge. */
export const DODGE_SURROUNDED_OPPONENTS = 4;

const DODGE_LEVEL_BONUS: Record<string, number> = { dodge_1: 3, dodge_2: 6, dodge_3: 9 };

/** Bonus of the hero's highest Ausweichen SF: 3, 6, 9, or 0 without one. */
export function dodgeLevelBonus(abilities: SpecialAbilityEffectSource[]): number {
  return Math.max(0, ...abilities.map((sf) => (sf.effect ? (DODGE_LEVEL_BONUS[sf.effect] ?? 0) : 0)));
}

/** Akrobatik bonus: 1 at TaW 12, one more per 3 points (15 → 2, 18 → 3 …). */
export function acrobaticsDodgeBonus(acrobaticsValue: number): number {
  return acrobaticsValue >= 12 ? Math.floor((acrobaticsValue - 9) / 3) : 0;
}

export interface DodgeValues {
  /** Value to roll against for Ausweichen, with one opponent. */
  dodge: number;
  /** Value for Gezieltes Ausweichen, or null without Ausweichen I. */
  targetedDodge: number | null;
  levelBonus: number;
  acrobaticsBonus: number;
}

export function dodgeValues(input: {
  paradeBasis: number;
  be: number;
  abilities: SpecialAbilityEffectSource[];
  /** The hero's Akrobatik TaW; 0 without the talent. */
  acrobaticsValue: number;
}): DodgeValues {
  const levelBonus = dodgeLevelBonus(input.abilities);
  const acrobaticsBonus = acrobaticsDodgeBonus(input.acrobaticsValue);
  const value = (penalty: number) => input.paradeBasis - penalty - input.be + levelBonus + acrobaticsBonus;
  return {
    dodge: value(DODGE_BASE_PENALTY),
    targetedDodge: levelBonus > 0 ? value(TARGETED_DODGE_BASE_PENALTY) : null,
    levelBonus,
    acrobaticsBonus,
  };
}
