import { BEHINDERUNG_MODIFIER_LIMIT, type EncumbranceMode, type EncumbranceRule } from '@dsa-monorepo/constants';

/** The columns of dsa_starter_skill that describe its eBE. */
export interface SkillEncumbranceColumns {
  be_mode: string;
  be_factor: number;
  be_offset: number;
  be_note: string | null;
}

const MODES: readonly EncumbranceMode[] = ['none', 'formula', 'situational'];

/** A talent's eBE rule. An unknown mode counts as 'situational': the master decides. */
export function skillEncumbranceRule(skill: SkillEncumbranceColumns): EncumbranceRule & { note: string | null } {
  const mode = (MODES as readonly string[]).includes(skill.be_mode)
    ? (skill.be_mode as EncumbranceMode)
    : 'situational';
  return { mode, factor: skill.be_factor, offset: skill.be_offset, note: skill.be_note };
}

/** Why a BE adjustment is refused, or null if it may be saved. */
export function findBehinderungModifierError(value: unknown): string | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return 'Die BE-Anpassung muss eine ganze Zahl sein.';
  }
  if (Math.abs(value) > BEHINDERUNG_MODIFIER_LIMIT) {
    return `Die BE-Anpassung muss zwischen -${BEHINDERUNG_MODIFIER_LIMIT} und ${BEHINDERUNG_MODIFIER_LIMIT} liegen.`;
  }
  return null;
}
