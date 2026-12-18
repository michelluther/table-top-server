/**
 * What the app calculates from a hero's Sonderfertigkeiten
 * (DSA 4.1 Basisregelwerk, Sonderfertigkeiten S. 99ff., Kampf S. 129ff.).
 *
 * - Rüstungsgewöhnung I: BE –1 while the chosen armour piece is worn.
 *   Rüstungsgewöhnung II: BE –1 with any armour, not on top of RG I.
 *   House reading: –1 on the armour BE as a whole, not per piece. It never
 *   lowers load, and the reduced BE also counts for INI and BE thresholds.
 * - Kampfreflexe: INI +4, only at BE ≤ 4.
 * - Waffenspezialisierung (one of the hero's weapons): AT +1 / PA +1 with it,
 *   with a ranged weapon FK +2.
 * - Waffenlose Kampftechnik (Hammerfaust / Unauer Schule): AT/PA +1 for
 *   Raufen or Ringen.
 * - Talentspezialisierung: effective TaW +2 in the special field.
 */

export const SPECIAL_ABILITY_EFFECTS = [
  'armor_familiarity_1',
  'armor_familiarity_2',
  'combat_reflexes',
  'weapon_specialization',
  'unarmed_technique',
  'talent_specialization',
] as const;
export type SpecialAbilityEffect = (typeof SPECIAL_ABILITY_EFFECTS)[number];

/** The parts of a hero's SF the effects depend on. */
export interface SpecialAbilityEffectSource {
  effect: SpecialAbilityEffect | null;
  /** RG I: the chosen armour piece. */
  armorId: number | null;
  /** Waffenspezialisierung: the chosen weapon. */
  weaponId: number | null;
  /** Talentspezialisierung: the talent. */
  skillId: number | null;
  /** Talentspezialisierung: the special field. */
  parameterText: string | null;
  /** Waffenlose Kampftechnik: Raufen or Ringen. */
  effectSkillId: number | null;
}

export const ARMOR_FAMILIARITY_REDUCTION = 1;
export const COMBAT_REFLEXES_INI_BONUS = 4;
/** Kampfreflexe only works up to this BE. */
export const COMBAT_REFLEXES_MAX_BE = 4;
export const WEAPON_SPECIALIZATION_MELEE_BONUS = 1;
export const WEAPON_SPECIALIZATION_RANGED_BONUS = 2;
export const UNARMED_TECHNIQUE_BONUS = 1;
export const TALENT_SPECIALIZATION_BONUS = 2;

/**
 * How much Rüstungsgewöhnung takes off the armour BE: 1 with RG II and any
 * armour worn, or with RG I while its armour piece is worn; else 0.
 */
export function armorFamiliarityReduction(
  abilities: SpecialAbilityEffectSource[],
  equippedArmorIds: number[],
): number {
  if (equippedArmorIds.length === 0) return 0;
  const applies = abilities.some(
    (sf) =>
      sf.effect === 'armor_familiarity_2' ||
      (sf.effect === 'armor_familiarity_1' && sf.armorId !== null && equippedArmorIds.includes(sf.armorId)),
  );
  return applies ? ARMOR_FAMILIARITY_REDUCTION : 0;
}

/** Armour BE after Rüstungsgewöhnung; never below 0. */
export function familiarArmorEncumbrance(armorBe: number, familiarity: number): number {
  return Math.max(0, armorBe - familiarity);
}

/** INI bonus from Kampfreflexe at this BE: +4 up to BE 4, else 0 (the SF rests). */
export function combatReflexesBonus(abilities: SpecialAbilityEffectSource[], be: number): number {
  if (!hasCombatReflexes(abilities)) return 0;
  return be <= COMBAT_REFLEXES_MAX_BE ? COMBAT_REFLEXES_INI_BONUS : 0;
}

export function hasCombatReflexes(abilities: SpecialAbilityEffectSource[]): boolean {
  return abilities.some((sf) => sf.effect === 'combat_reflexes');
}

/** Whether the hero is specialised in this weapon. */
export function isSpecializedIn(abilities: SpecialAbilityEffectSource[], weaponId: number | null): boolean {
  return (
    weaponId !== null && abilities.some((sf) => sf.effect === 'weapon_specialization' && sf.weaponId === weaponId)
  );
}

/** AT and PA bonus of a Waffenlose Kampftechnik for this talent (Raufen or Ringen). */
export function unarmedTechniqueBonus(abilities: SpecialAbilityEffectSource[], skillId: number): number {
  return abilities.some((sf) => sf.effect === 'unarmed_technique' && sf.effectSkillId === skillId)
    ? UNARMED_TECHNIQUE_BONUS
    : 0;
}

/** The special fields the hero has for this talent, e.g. ["Tauchen"]. */
export function talentSpecializations(abilities: SpecialAbilityEffectSource[], skillId: number): string[] {
  return abilities
    .filter((sf) => sf.effect === 'talent_specialization' && sf.skillId === skillId && sf.parameterText)
    .map((sf) => sf.parameterText as string);
}

/**
 * SFs whose whole effect is already in the calculated values (BE, INI, AT/PA,
 * FK, TaW), so the rules context need not name them. Hammerfaust and Unauer
 * Schule do more than AT/PA +1 (Finte, Wuchtschlag), so they stay named.
 */
export function isFullyCalculated(effect: SpecialAbilityEffect | null): boolean {
  return effect !== null && effect !== 'unarmed_technique';
}
