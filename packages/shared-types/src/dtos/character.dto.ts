/**
 * Character DTOs (Data Transfer Objects)
 * These define the API contracts between frontend and backend
 */

/**
 * Hero Type DTO - nested in character responses
 */
export interface HeroTypeDto {
  id: number;
  name: string;
  knowsMagic: boolean;
}

/**
 * Race DTO - nested in character responses
 */
export interface RaceDto {
  id: number;
  name: string;
}

/**
 * Character List Item DTO - used in list views
 * Minimal data for displaying a list of characters
 */
export interface CharacterListDto {
  id: number;
  name: string;
  isHero: boolean;
  heroTypeName: string;
  raceName: string;
  life: number;
  lifeLost: number;
  avatarSmall?: string | null;
}

/**
 * Max LE/AE split into its parts: max = basis + modifier + bought.
 * The basis is derived from the current attributes.
 */
export interface EnergyBreakdownDto {
  basis: number;
  /** Race/culture/profession bonuses and advantages/disadvantages (signed) */
  modifier: number;
  /** Points bought with AP (Zukauf) */
  bought: number;
  /** Cap for bought points: KO/2 for LE, CH for AE */
  boughtMax: number;
  max: number;
}

/**
 * Character Detail DTO - complete character data
 * Used for displaying and editing a single character
 */
export interface CharacterDetailDto {
  id: number;
  name: string;
  isHero: boolean;
  createdDate: string; // ISO 8601 date string

  // Stats
  experience: number;
  experienceUsed: number;
  /** Max LE: lifeBreakdown.max */
  life: number;
  lifeLost: number;
  lifeBreakdown: EnergyBreakdownDto;
  /** Max AE: magicEnergyBreakdown.max (0 for characters that do not know magic) */
  magicEnergy: number;
  magicEnergyLost: number;
  magicEnergyBreakdown: EnergyBreakdownDto;
  /** Signed adjustment to the armour BE (load +, Rüstungsgewöhnung –). */
  behinderungModifier: number;
  /** The hero's Sonderfertigkeiten. */
  specialAbilities: HeroSpecialAbilityDto[];

  // Attributes (DSA stats)
  MU: number; // Mut (Courage)
  KL: number; // Klugheit (Intelligence)
  IN: number; // Intuition
  CH: number; // Charisma
  FF: number; // Fingerfertigkeit (Dexterity)
  GE: number; // Gewandtheit (Agility)
  KO: number; // Konstitution (Constitution)
  KK: number; // Körperkraft (Strength)

  // Computed combat stats (from Django serializer)
  magieresistenz: number; // (KO + MU + KL) / 5
  attackBasis: number; // round((MU + GE + KK) / 5)
  paradeBasis: number; // round((IN + GE + KK) / 5)
  iniBasis: number; // round((MU + MU + IN + GE) / 5)
  fernkampfBasis: number; // round((IN + FF + KK) / 5)

  // Appearance
  gender: string;
  size: number;
  weight: number;
  hairColor: string;
  eyeColor: string;
  avatar?: string | null;
  avatarSmall?: string | null;

  // Relations
  heroType: HeroTypeDto;
  race: RaceDto;

  // Money
  moneyDukaten: number;
  moneyHeller: number;
  moneyKreuzer: number;
  moneySilbertaler: number;

  culture: string;
  socialRank: number;

  // Character abilities (from Django serializer)
  weaponSkillDistributions: WeaponSkillDistributionDto[];
  weapons: WeaponDto[];
  armor: ArmorDto[];  // Note: this is the armor array, not the armor value
  inventoryItems: InventoryItemDto[];
}

/**
 * Actual Skill DTO - character's skill values
 */
export interface ActualSkillDto {
  id: number;
  skillId: number;
  skillName: string;
  value: number;
  basis: boolean;
  weaponSkill: boolean;
}

/**
 * Actual Spell DTO - character's spell values
 */
export interface ActualSpellDto {
  id: number;
  spellId: number;
  spellName: string;
  value: number;
  basis: boolean;
}

/**
 * Weapon Skill Distribution DTO - weapon-specific skill values
 * Matches Django's WeaponSkillDistributionSerializer format
 */
export interface WeaponSkillDistributionDto {
  skill: number;  // Skill ID (matches Django's PrimaryKeyRelatedField)
  attack: number;
  parade: number;
}

/**
 * Armor DTO - character's armor items
 */
export interface ArmorDto {
  id: number;
  name: string;
  ruestungsSchutz: number;  // Armor protection value (rs)
  behinderung: number;       // Encumbrance
  weight: number;
}

/**
 * Weapon DTO - character's weapons
 */
export interface WeaponDto {
  id: number;
  name: string;
  tpDice: number;            // hit_dices
  tpAddPoints: number;       // hit_add_points
  extraTpFromKk: number;     // hit_extra_from_kk
  skill: number;             // skill_id
  weight: number;
}

/**
 * Inventory Item DTO - character's inventory
 */
export interface InventoryItemDto {
  id: number;
  name: string;
  amount: number;
  unit: string;
  weight: number;
  isCarried: boolean;
}

/**
 * Character with Abilities DTO - character with all gameplay data
 * Used in gameplay screens (master view, fight system, etc.)
 * Note: weaponSkillDistributions and inventoryItems are inherited from CharacterDetailDto
 */
export interface CharacterWithAbilitiesDto extends CharacterDetailDto {
  skills: ActualSkillDto[];
  spells: ActualSpellDto[];
}

/**
 * Character Stats Update DTO - for partial updates
 */
export interface CharacterStatsUpdateDto {
  /** Signed LE modifier (race/culture/profession, advantages/disadvantages); max LE is derived */
  lifeModifier?: number;
  /** LE bought with AP, at most KO/2 */
  lifeBought?: number;
  lifeLost?: number;
  /** Signed AE modifier (e.g. Vollzauberer +12); max AE is derived */
  magicEnergyModifier?: number;
  /** AE bought with AP, at most CH */
  magicEnergyBought?: number;
  behinderungModifier?: number;
  magicEnergyLost?: number;
  experience?: number;
  experienceUsed?: number;
}

/**
 * Create Character DTO - for creating new characters
 */
export interface CreateCharacterDto {
  name: string;
  typeId: number;
  raceId: number;
  isHero: boolean;

  // Optional initial values
  experience?: number;
  /** Signed LE modifier (race/culture/profession, advantages/disadvantages); max LE is derived */
  lifeModifier?: number;
  /** LE bought with AP, at most KO/2 */
  lifeBought?: number;
  /** Signed AE modifier (e.g. Vollzauberer +12); max AE is derived */
  magicEnergyModifier?: number;
  /** AE bought with AP, at most CH */
  magicEnergyBought?: number;
  behinderungModifier?: number;
  culture?: string;
  gender?: string;
  size?: number;
  socialRank?: number;

  // Attributes
  MU?: number;
  KL?: number;
  IN?: number;
  CH?: number;
  FF?: number;
  GE?: number;
  KO?: number;
  KK?: number;
}

/**
 * Update Character DTO - for updating characters
 */
export interface UpdateCharacterDto {
  name?: string;
  typeId?: number;
  raceId?: number;

  // Stats
  experience?: number;
  experienceUsed?: number;
  /** Signed LE modifier (race/culture/profession, advantages/disadvantages); max LE is derived */
  lifeModifier?: number;
  /** LE bought with AP, at most KO/2 */
  lifeBought?: number;
  lifeLost?: number;
  /** Signed AE modifier (e.g. Vollzauberer +12); max AE is derived */
  magicEnergyModifier?: number;
  /** AE bought with AP, at most CH */
  magicEnergyBought?: number;
  behinderungModifier?: number;
  magicEnergyLost?: number;

  // Attributes
  MU?: number;
  KL?: number;
  IN?: number;
  CH?: number;
  FF?: number;
  GE?: number;
  KO?: number;
  KK?: number;

  // Appearance
  gender?: string;
  size?: number;
  weight?: number;
  hairColor?: string;
  eyeColor?: string;
  avatar?: string | null;

  // Money
  moneyDukaten?: number;
  moneyHeller?: number;
  moneyKreuzer?: number;
  moneySilbertaler?: number;

  culture?: string;
  socialRank?: number;
}

/**
 * How BE hinders a talent: eBE = max(0, factor × BE + offset) in mode
 * 'formula'; never in 'none'; the master decides in 'situational'.
 * Same shape as EncumbranceRule in @dsa-monorepo/constants.
 */
export interface EncumbranceRuleDto {
  mode: 'none' | 'formula' | 'situational';
  factor: number;
  offset: number;
  note: string | null;
}

/** Calculated SF effects; see special-ability-effects in @dsa-monorepo/constants. */
export type SpecialAbilityEffectDto =
  | 'armor_familiarity_1'
  | 'armor_familiarity_2'
  | 'combat_reflexes'
  | 'weapon_specialization'
  | 'unarmed_technique'
  | 'talent_specialization'
  | 'dodge_1'
  | 'dodge_2'
  | 'dodge_3';

/** A checkable prerequisite of a Sonderfertigkeit. */
export interface SpecialAbilityRequirementDto {
  kind: 'attribute' | 'basis' | 'talent' | 'parameter_talent' | 'ability';
  /** Attribute (MU..KK) or basis value (AT, PA, INI, FK). */
  key: string | null;
  skillId: number | null;
  requiredAbilityId: number | null;
  minValue: number | null;
}

/** A catalog entry of a Sonderfertigkeit (GET /api/special-abilities). */
export interface SpecialAbilityDto {
  id: number;
  name: string;
  baseName: string;
  group: 'allgemein' | 'kampf' | 'magie';
  apCost: number | null;
  apCostFurther: number | null;
  apCostNote: string | null;
  parameterKind: 'none' | 'talent' | 'armor' | 'weapon' | 'text' | 'talent_text';
  parameterHint: string | null;
  replacesId: number | null;
  prerequisiteNote: string | null;
  /** What the app calculates from it; null for SFs it only records. */
  effect: SpecialAbilityEffectDto | null;
  /** The talent an 'unarmed_technique' improves (Raufen, Ringen). */
  effectSkillId: number | null;
  requirements: SpecialAbilityRequirementDto[];
}

/** One of a hero's Sonderfertigkeiten, with its parameter. */
export interface HeroSpecialAbilityDto {
  /** Id of the hero's assignment, used to change or remove it. */
  id: number;
  abilityId: number;
  name: string;
  group: 'allgemein' | 'kampf' | 'magie';
  parameterKind: 'none' | 'talent' | 'armor' | 'weapon' | 'text' | 'talent_text';
  /** What the app calculates from it; null for SFs it only records. */
  effect: SpecialAbilityEffectDto | null;
  /** The talent an 'unarmed_technique' improves (Raufen, Ringen). */
  effectSkillId: number | null;
  skillId: number | null;
  armorId: number | null;
  weaponId: number | null;
  parameterText: string | null;
  /** The parameter as shown, e.g. "Kettenhemd" or "Schwimmen: Tauchen"; null without parameter. */
  parameterLabel: string | null;
  /** True when the SF needs an armour piece, weapon or talent and none is set (e.g. it was deleted). */
  parameterMissing: boolean;
}
