/**
 * Hero context for rules questions
 *
 * Reads a hero's current values from the character data and groups them as
 * labelled lines, so the model can compute with them and the panel can show
 * exactly which values were used.
 */

import type { HeroSpecialAbilityDto, RulesHeroDto } from '@dsa-monorepo/shared-types';
import type { PrismaClient } from '@/generated/prisma/client';
import { characterAstralEnergy, characterLife } from '@/lib/character-energies';
import {
  HERO_SPECIAL_ABILITY_INCLUDE,
  mapHeroSpecialAbilityToDto,
  sortHeroSpecialAbilities,
} from '@/lib/special-abilities';
import { skillEncumbranceRule, type SkillEncumbranceColumns } from '@/lib/skill-encumbrance';
import {
  TALENT_SPECIALIZATION_BONUS,
  WEAPON_SPECIALIZATION_MELEE_BONUS,
  WEAPON_SPECIALIZATION_RANGED_BONUS,
  armorFamiliarityReduction,
  combatReflexesBonus,
  effectiveEncumbrance,
  familiarArmorEncumbrance,
  hasCombatReflexes,
  heroEncumbrance,
  isFullyCalculated,
  splitMeleeEncumbrance,
  talentSpecializations,
  unarmedTechniqueBonus,
  type SpecialAbilityEffectSource,
} from '@dsa-monorepo/constants';

/**
 * Loads the hero's values, with all their talents, spells and Sonderfertigkeiten: the same values
 * whatever the question and the found sections, so answers don't depend on
 * which talent names happened to appear in the retrieved text.
 */
export type HeroContextLoader = (heroId: number) => Promise<RulesHeroDto | null>;

const round = (value: number) => Math.round(value);

/** Talent types whose eBE comes off AT/PA (melee) or FK (ranged) instead of the TaW, as in the frontend. */
const MELEE_TYPE = 1;
const RANGED_TYPE = 8;

/**
 * RS and BE of the worn armour. `armourBe` is after Rüstungsgewöhnung, which
 * is not named: like the frontend, the model gets the value to compute with.
 */
function formatArmour(
  pieces: { name: string; ruestungs_schutz: number }[],
  armourBe: number,
  adjustment: number,
  be: number
): string {
  const sign = adjustment > 0 ? '+' : '−';
  const adjusted = `Last/Sonstiges ${sign}${Math.abs(adjustment)}`;
  if (pieces.length === 0) return adjustment === 0 ? 'keine angelegt' : `keine angelegt; BE ${be} (${adjusted})`;
  const rs = pieces.reduce((sum, p) => sum + p.ruestungs_schutz, 0);
  const names = pieces.map((p) => p.name).join(', ');
  if (adjustment === 0) return `RS ${rs}, BE ${be} (${names})`;
  return `RS ${rs}, BE ${be} (${names}; Rüstung BE ${armourBe}, ${adjusted})`;
}

/**
 * What the hero's BE does to a talent, computed with the app's eBE rule
 * (#86), so the model gets the value to roll with instead of applying the BE
 * itself: empty when the talent is not hindered.
 */
function encumbranceNote(skill: SkillEncumbranceColumns & { type_id: number }, value: number, be: number): string {
  if (be === 0) return '';
  const rule = skillEncumbranceRule(skill);
  const ebe = effectiveEncumbrance(rule, be);
  if (ebe === null) return ' – eBE je nach Situation (Meisterentscheid)';
  if (ebe === 0) return '';
  if (rule.note) return ` – eBE ${ebe} nur ${rule.note}`;
  if (skill.type_id === MELEE_TYPE) {
    const { attack, parade } = splitMeleeEncumbrance(ebe);
    return ` – eBE ${ebe}, AT −${attack}, PA −${parade}`;
  }
  if (skill.type_id === RANGED_TYPE) return ` – eBE ${ebe}, FK −${ebe}`;
  const effective = value - ebe;
  if (effective >= 0) return ` – eBE ${ebe}, effektiver TaW ${effective}`;
  // Below 0 the shortfall comes off each attribute of the probe (as in the frontend).
  return ` – eBE ${ebe}, effektiver TaW −${-effective} (jede Eigenschaft der Probe zählt ${-effective} niedriger)`;
}

const MISSING_PARAMETER: Partial<Record<HeroSpecialAbilityDto['parameterKind'], string>> = {
  armor: 'kein Rüstungsstück gewählt',
  weapon: 'keine Waffe gewählt',
  talent: 'kein Talent gewählt',
  talent_text: 'kein Talent gewählt',
};

/** "Finte", "Rüstungsgewöhnung I (Kettenhemd)", "Waffenspezialisierung (keine Waffe gewählt)". */
function formatSpecialAbility(sf: HeroSpecialAbilityDto): string {
  if (sf.parameterMissing) return `${sf.name} (${MISSING_PARAMETER[sf.parameterKind]})`;
  return sf.parameterLabel ? `${sf.name} (${sf.parameterLabel})` : sf.name;
}

/** The TaW to roll with after the eBE, as in encumbranceNote; for a talent specialisation. */
function effectiveTalentValue(skill: SkillEncumbranceColumns & { type_id: number }, value: number, be: number): number {
  if (skill.type_id === MELEE_TYPE || skill.type_id === RANGED_TYPE) return value;
  const rule = skillEncumbranceRule(skill);
  if (rule.note) return value;
  return value - (effectiveEncumbrance(rule, be) ?? 0);
}

/** INI-Basis, and the value after BE and Kampfreflexe when either changes it. */
function formatInitiative(base: number, be: number, abilities: SpecialAbilityEffectSource[]): string {
  const bonus = combatReflexesBonus(abilities, be);
  const value = base - be + bonus;
  if (hasCombatReflexes(abilities) && bonus === 0) {
    return `INI-Basis ${base} (nach BE ${be}: ${value}; Kampfreflexe ruht bei BE über 4)`;
  }
  if (bonus > 0) {
    return be > 0
      ? `INI-Basis ${base} (nach BE ${be} und Kampfreflexe: ${value})`
      : `INI-Basis ${base} (mit Kampfreflexe: ${value})`;
  }
  return be > 0 ? `INI-Basis ${base} (nach BE ${be}: ${value})` : `INI-Basis ${base}`;
}

/** "(MU/GE/KK)", or nothing for a combat technique without probe attributes. */
function probe(dice: string[]): string {
  return dice.every((d) => d.trim() === '') ? '' : ` (${dice.join('/')})`;
}

export function createHeroContextLoader(prisma: PrismaClient): HeroContextLoader {
  return async (heroId) => {
    const hero = await prisma.dsa_starter_character.findUnique({
      where: { id: heroId },
      include: {
        dsa_starter_characterhasarmor: { where: { isEquipped: true }, include: { dsa_starter_armor: true } },
        dsa_starter_actualskill: { include: { dsa_starter_skill: true } },
        dsa_starter_actualspellskill: { include: { dsa_starter_spell: true } },
        dsa_starter_herotype: true,
        dsa_starter_characterhasspecialability: { include: HERO_SPECIAL_ABILITY_INCLUDE },
      },
    });
    if (!hero) return null;

    const { MU, KL, IN, CH, FF, GE, KO, KK } = hero;
    const life = characterLife(hero);
    const armour = hero.dsa_starter_characterhasarmor.map((a) => a.dsa_starter_armor);
    const sfRows = hero.dsa_starter_characterhasspecialability;
    const sfs = sfRows.map(mapHeroSpecialAbilityToDto);
    const familiarity = armorFamiliarityReduction(
      sfs,
      armour.map((a) => a.id)
    );
    const armourBe = familiarArmorEncumbrance(
      armour.reduce((sum, a) => sum + a.behinderung, 0),
      familiarity
    );
    const be = heroEncumbrance(armourBe, hero.behinderung_modifier);
    // What the SFs add to a talent: unarmed techniques, weapon and talent specialisations.
    const sfNotes = (skill: { id: number; type_id: number } & SkillEncumbranceColumns, value: number): string => {
      const notes: string[] = [];
      if (unarmedTechniqueBonus(sfs, skill.id) > 0) {
        const technique = sfRows.find(
          (row) => row.dsa_starter_specialability.effect === 'unarmed_technique' && row.dsa_starter_specialability.effect_skill_id === skill.id
        );
        notes.push(`AT/PA +1 (${technique?.dsa_starter_specialability.base_name})`);
      }
      for (const row of sfRows) {
        const weapon = row.dsa_starter_weapon;
        if (row.dsa_starter_specialability.effect !== 'weapon_specialization' || !weapon || weapon.skill_id !== skill.id) continue;
        notes.push(
          skill.type_id === RANGED_TYPE
            ? `mit ${weapon.name} FK +${WEAPON_SPECIALIZATION_RANGED_BONUS} (Waffenspezialisierung)`
            : `mit ${weapon.name} AT/PA +${WEAPON_SPECIALIZATION_MELEE_BONUS} (Waffenspezialisierung)`
        );
      }
      for (const field of talentSpecializations(sfs, skill.id)) {
        notes.push(`Spezialisierung ${field}: effektiver TaW ${effectiveTalentValue(skill, value, be) + TALENT_SPECIALIZATION_BONUS}`);
      }
      return notes.length > 0 ? ` – ${notes.join('; ')}` : '';
    };
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'de');
    const talents = hero.dsa_starter_actualskill
      .map(({ value, dsa_starter_skill: t }) => ({
        name: t.name,
        text: `${t.name} ${value}${probe([t.dice1, t.dice2, t.dice3])}${encumbranceNote(t, value, be)}${sfNotes(t, value)}`,
      }))
      .sort(byName)
      .map((t) => t.text);
    const knowsMagic = hero.dsa_starter_herotype.knowsMagic;
    const astral = characterAstralEnergy(hero, knowsMagic);
    const spells = hero.dsa_starter_actualspellskill
      .map(({ value, dsa_starter_spell: s }) => ({ name: s.name, text: `${s.name} ${value} (${s.dice1}/${s.dice2}/${s.dice3})` }))
      .sort(byName)
      .map((s) => s.text);
    // "Finte, Hammerfaust ..."; an SF whose armour piece or weapon is gone says so.
    // SFs whose whole effect is already in BE, INI or the talents are left out.
    const specialAbilities = sortHeroSpecialAbilities(sfs)
      .filter((sf) => sf.parameterMissing || !isFullyCalculated(sf.effect))
      .map(formatSpecialAbility);

    return {
      id: hero.id,
      name: hero.name,
      values: [
        {
          label: 'Eigenschaften',
          value: `MU ${MU}, KL ${KL}, IN ${IN}, CH ${CH}, FF ${FF}, GE ${GE}, KO ${KO}, KK ${KK}`,
        },
        {
          label: 'Basiswerte',
          value: [
            `AT-Basis ${round((MU + GE + KK) / 5)}`,
            `PA-Basis ${round((IN + GE + KK) / 5)}`,
            formatInitiative(round((MU + MU + IN + GE) / 5), be, sfs),
            `FK-Basis ${round((IN + FF + KK) / 5)}`,
            `MR ${round((MU + KL + KO) / 5)}`,
          ].join(', '),
        },
        { label: 'Lebensenergie', value: `${life.max - hero.life_lost} von ${life.max}` },
        ...(knowsMagic
          ? [{ label: 'Astralenergie', value: `${astral.max - hero.magic_energy_lost} von ${astral.max}` }]
          : []),
        { label: 'Rüstung', value: formatArmour(armour, armourBe, hero.behinderung_modifier, be) },
        ...(talents.length > 0 ? [{ label: 'Talente', value: talents.join(', ') }] : []),
        ...(spells.length > 0 ? [{ label: 'Zauber', value: spells.join(', ') }] : []),
        // "keine erfasst" when the hero has none, so the model does not assume any;
        // left out when all of them are already in the values.
        ...(sfs.length === 0
          ? [{ label: 'Sonderfertigkeiten', value: 'keine erfasst' }]
          : specialAbilities.length > 0
            ? [{ label: 'Sonderfertigkeiten', value: specialAbilities.join(', ') }]
            : []),
        // Not stored in the character data yet (#59); said explicitly so the model asks instead of assuming.
        { label: 'Nicht erfasst', value: 'Wunden' },
      ],
    };
  };
}
