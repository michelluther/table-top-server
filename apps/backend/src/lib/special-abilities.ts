/**
 * Sonderfertigkeiten (special abilities) of heroes.
 *
 * Recording an SF (erfassen) adds one the hero already has: no AP and no
 * prerequisite check. What is checked is that the parameter fits the SF and
 * belongs to the hero, and that the hero does not have the same SF twice.
 */

import type { Prisma, PrismaClient } from '@/generated/prisma';
import type {
  HeroSpecialAbilityDto,
  SpecialAbilityDto,
  SpecialAbilityEffectDto,
  SpecialAbilityRequirementDto,
} from '@dsa-monorepo/shared-types';
import {
  SPECIAL_ABILITY_TEXT_MAX_LENGTH,
  type SpecialAbilityParameter,
  type SpecialAbilityParameterKind,
} from '@dsa-monorepo/constants';

/** A refused change, with a message meant for the player. */
export class SpecialAbilityError extends Error {}

export const HERO_SPECIAL_ABILITY_INCLUDE = {
  dsa_starter_specialability: true,
  dsa_starter_skill: true,
  dsa_starter_armor: true,
  dsa_starter_weapon: true,
} satisfies Prisma.dsa_starter_characterhasspecialabilityInclude;

export type HeroSpecialAbilityRow = Prisma.dsa_starter_characterhasspecialabilityGetPayload<{
  include: typeof HERO_SPECIAL_ABILITY_INCLUDE;
}>;

type CatalogRow = Prisma.dsa_starter_specialabilityGetPayload<{ include: { requirements: true } }>;

export function mapSpecialAbilityToDto(row: CatalogRow): SpecialAbilityDto {
  return {
    id: row.id,
    name: row.name,
    baseName: row.base_name,
    group: row.group as SpecialAbilityDto['group'],
    apCost: row.ap_cost,
    apCostFurther: row.ap_cost_further,
    apCostNote: row.ap_cost_note,
    parameterKind: row.parameter_kind as SpecialAbilityParameterKind,
    parameterHint: row.parameter_hint,
    replacesId: row.replaces_id,
    prerequisiteNote: row.prerequisite_note,
    effect: row.effect as SpecialAbilityEffectDto | null,
    effectSkillId: row.effect_skill_id,
    requirements: row.requirements.map(
      (r): SpecialAbilityRequirementDto => ({
        kind: r.kind as SpecialAbilityRequirementDto['kind'],
        key: r.key,
        skillId: r.skill_id,
        requiredAbilityId: r.required_ability_id,
        minValue: r.min_value,
      })
    ),
  };
}

function parameterLabel(row: HeroSpecialAbilityRow, kind: SpecialAbilityParameterKind): string | null {
  switch (kind) {
    case 'talent':
      return row.dsa_starter_skill?.name ?? null;
    case 'armor':
      return row.dsa_starter_armor?.name ?? null;
    case 'weapon':
      return row.dsa_starter_weapon?.name ?? null;
    case 'text':
      return row.parameter_text;
    case 'talent_text':
      return [row.dsa_starter_skill?.name, row.parameter_text].filter(Boolean).join(': ') || null;
    default:
      return null;
  }
}

function isParameterMissing(row: HeroSpecialAbilityRow, kind: SpecialAbilityParameterKind): boolean {
  switch (kind) {
    case 'talent':
    case 'talent_text':
      return row.skill_id === null;
    case 'armor':
      return row.armor_id === null;
    case 'weapon':
      return row.weapon_id === null;
    default:
      return false;
  }
}

export function mapHeroSpecialAbilityToDto(row: HeroSpecialAbilityRow): HeroSpecialAbilityDto {
  const ability = row.dsa_starter_specialability;
  const kind = ability.parameter_kind as SpecialAbilityParameterKind;
  return {
    id: row.id,
    abilityId: ability.id,
    name: ability.name,
    group: ability.group as HeroSpecialAbilityDto['group'],
    parameterKind: kind,
    effect: ability.effect as SpecialAbilityEffectDto | null,
    effectSkillId: ability.effect_skill_id,
    skillId: row.skill_id,
    armorId: row.armor_id,
    weaponId: row.weapon_id,
    parameterText: row.parameter_text,
    parameterLabel: parameterLabel(row, kind),
    parameterMissing: isParameterMissing(row, kind),
  };
}

/** Sort for display: by group, then name, then parameter. */
export function sortHeroSpecialAbilities(list: HeroSpecialAbilityDto[]): HeroSpecialAbilityDto[] {
  const groupOrder = { allgemein: 0, kampf: 1, magie: 2 };
  return [...list].sort(
    (a, b) =>
      groupOrder[a.group] - groupOrder[b.group] ||
      a.name.localeCompare(b.name, 'de') ||
      (a.parameterLabel ?? '').localeCompare(b.parameterLabel ?? '', 'de')
  );
}

/** The stored columns for a parameter, after checking it fits the SF and the hero. */
type ParameterColumns = {
  skill_id: number | null;
  armor_id: number | null;
  weapon_id: number | null;
  parameter_text: string | null;
};

/** The id if it is a whole number, else null (the client may send anything). */
function asId(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

async function resolveParameter(
  prisma: PrismaClient,
  heroId: number,
  ability: { name: string; parameter_kind: string; parameter_hint: string | null },
  parameter: SpecialAbilityParameter
): Promise<ParameterColumns> {
  const kind = ability.parameter_kind as SpecialAbilityParameterKind;
  const columns: ParameterColumns = { skill_id: null, armor_id: null, weapon_id: null, parameter_text: null };
  const hint = ability.parameter_hint ?? 'Angabe';

  if (kind === 'talent' || kind === 'talent_text') {
    const skillId = asId(parameter.skillId);
    if (skillId === null) throw new SpecialAbilityError(`${ability.name}: Bitte ein Talent wählen.`);
    const skill = await prisma.dsa_starter_skill.findUnique({ where: { id: skillId } });
    if (!skill) throw new SpecialAbilityError(`${ability.name}: Dieses Talent gibt es nicht.`);
    columns.skill_id = skill.id;
  }
  if (kind === 'text' || kind === 'talent_text') {
    const text = (parameter.text ?? '').trim();
    if (text === '') throw new SpecialAbilityError(`${ability.name}: Bitte ${hint} angeben.`);
    if (text.length > SPECIAL_ABILITY_TEXT_MAX_LENGTH) {
      throw new SpecialAbilityError(
        `${ability.name}: ${hint} darf höchstens ${SPECIAL_ABILITY_TEXT_MAX_LENGTH} Zeichen lang sein.`
      );
    }
    columns.parameter_text = text;
  }
  if (kind === 'armor') {
    const armorId = asId(parameter.armorId);
    const carried =
      armorId === null
        ? null
        : await prisma.dsa_starter_characterhasarmor.findFirst({ where: { character_id: heroId, armor_id: armorId } });
    if (!carried) throw new SpecialAbilityError(`${ability.name}: Bitte ein Rüstungsstück des Helden wählen.`);
    columns.armor_id = carried.armor_id;
  }
  if (kind === 'weapon') {
    const weaponId = asId(parameter.weaponId);
    const carried =
      weaponId === null
        ? null
        : await prisma.dsa_starter_characterhasweapon.findFirst({ where: { character_id: heroId, weapon_id: weaponId } });
    if (!carried) throw new SpecialAbilityError(`${ability.name}: Bitte eine Waffe des Helden wählen.`);
    columns.weapon_id = carried.weapon_id;
  }
  return columns;
}

async function assertNotDuplicate(
  prisma: PrismaClient,
  heroId: number,
  ability: { id: number; name: string },
  columns: ParameterColumns,
  exceptAssignmentId?: number
) {
  const duplicate = await prisma.dsa_starter_characterhasspecialability.findFirst({
    where: {
      character_id: heroId,
      ability_id: ability.id,
      ...columns,
      ...(exceptAssignmentId !== undefined ? { NOT: { id: exceptAssignmentId } } : {}),
    },
  });
  if (duplicate) throw new SpecialAbilityError(`Der Held hat ${ability.name} bereits.`);
}

async function loadAssignment(prisma: PrismaClient, heroId: number, assignmentId: number) {
  const id = asId(assignmentId);
  const assignment =
    id === null || asId(heroId) === null
      ? null
      : await prisma.dsa_starter_characterhasspecialability.findFirst({
          where: { id, character_id: heroId },
          include: { dsa_starter_specialability: true },
        });
  if (!assignment) throw new SpecialAbilityError('Diese Sonderfertigkeit hat der Held nicht.');
  return assignment;
}

/** Record an SF the hero already has (no AP, no prerequisite check). */
export async function addSpecialAbility(
  prisma: PrismaClient,
  heroId: number,
  abilityId: number,
  parameter: SpecialAbilityParameter = {}
): Promise<HeroSpecialAbilityDto> {
  const hero =
    asId(heroId) === null
      ? null
      : await prisma.dsa_starter_character.findUnique({ where: { id: heroId }, select: { id: true } });
  if (!hero) throw new SpecialAbilityError('Diesen Helden gibt es nicht.');
  const id = asId(abilityId);
  const ability = id === null ? null : await prisma.dsa_starter_specialability.findUnique({ where: { id } });
  if (!ability) throw new SpecialAbilityError('Diese Sonderfertigkeit gibt es nicht.');

  const columns = await resolveParameter(prisma, heroId, ability, parameter);
  await assertNotDuplicate(prisma, heroId, ability, columns);

  const row = await prisma.dsa_starter_characterhasspecialability.create({
    data: { character_id: heroId, ability_id: ability.id, ...columns },
    include: HERO_SPECIAL_ABILITY_INCLUDE,
  });
  return mapHeroSpecialAbilityToDto(row);
}

/** Point an SF at another parameter, e.g. a new armour piece after the old one was lost. */
export async function setSpecialAbilityParameter(
  prisma: PrismaClient,
  heroId: number,
  assignmentId: number,
  parameter: SpecialAbilityParameter
): Promise<HeroSpecialAbilityDto> {
  const assignment = await loadAssignment(prisma, heroId, assignmentId);
  const ability = assignment.dsa_starter_specialability;
  const columns = await resolveParameter(prisma, heroId, ability, parameter);
  await assertNotDuplicate(prisma, heroId, ability, columns, assignment.id);

  const row = await prisma.dsa_starter_characterhasspecialability.update({
    where: { id: assignment.id },
    data: columns,
    include: HERO_SPECIAL_ABILITY_INCLUDE,
  });
  return mapHeroSpecialAbilityToDto(row);
}

export async function removeSpecialAbility(prisma: PrismaClient, heroId: number, assignmentId: number): Promise<void> {
  const assignment = await loadAssignment(prisma, heroId, assignmentId);
  await prisma.dsa_starter_characterhasspecialability.delete({ where: { id: assignment.id } });
}

/**
 * The hero no longer has this armour piece or weapon: SFs that point at it keep
 * existing, without a reference, until another one is chosen.
 */
export async function clearSpecialAbilityReferences(
  prisma: PrismaClient,
  heroId: number,
  removed: { armorId?: number; weaponId?: number }
): Promise<number> {
  let cleared = 0;
  if (removed.armorId !== undefined) {
    cleared += (
      await prisma.dsa_starter_characterhasspecialability.updateMany({
        where: { character_id: heroId, armor_id: removed.armorId },
        data: { armor_id: null },
      })
    ).count;
  }
  if (removed.weaponId !== undefined) {
    cleared += (
      await prisma.dsa_starter_characterhasspecialability.updateMany({
        where: { character_id: heroId, weapon_id: removed.weaponId },
        data: { weapon_id: null },
      })
    ).count;
  }
  return cleared;
}
