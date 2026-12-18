/**
 * Sonderfertigkeiten (DSA 4.1, Basisregelwerk S. 99–105, 142f.)
 *
 * Catalog entries come from the database; these are the shared vocabularies.
 */

export const SPECIAL_ABILITY_GROUPS = ['allgemein', 'kampf', 'magie'] as const;
export type SpecialAbilityGroup = (typeof SPECIAL_ABILITY_GROUPS)[number];

export const SPECIAL_ABILITY_GROUP_NAMES: Record<SpecialAbilityGroup, string> = {
  allgemein: 'Allgemeine Sonderfertigkeiten',
  kampf: 'Kampfsonderfertigkeiten',
  magie: 'Magische Sonderfertigkeiten',
};

/**
 * What an SF applies to:
 * - none:        nothing (Finte, Kampfreflexe ...)
 * - talent:      a talent (Scharfschütze, Schnellladen)
 * - armor:       one of the hero's armour pieces (Rüstungsgewöhnung I)
 * - weapon:      one of the hero's weapons (Waffenspezialisierung)
 * - text:        free text (Geländekunde: "Wald", Akklimatisierung: "Hitze")
 * - talent_text: a talent and free text (Talentspezialisierung: Schwimmen, "Tauchen")
 */
export const SPECIAL_ABILITY_PARAMETER_KINDS = ['none', 'talent', 'armor', 'weapon', 'text', 'talent_text'] as const;
export type SpecialAbilityParameterKind = (typeof SPECIAL_ABILITY_PARAMETER_KINDS)[number];

/** Longest free-text parameter accepted. */
export const SPECIAL_ABILITY_TEXT_MAX_LENGTH = 60;

/** The parameter of one of a hero's SFs, as stored. */
export interface SpecialAbilityParameter {
  skillId?: number | null;
  armorId?: number | null;
  weaponId?: number | null;
  text?: string | null;
}
