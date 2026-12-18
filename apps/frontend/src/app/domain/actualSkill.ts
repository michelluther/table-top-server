import { Hero } from './hero';
import { Skill } from "./skill";
import { SkillGroup } from "./skillgroup";
import { TALENT_SPECIALIZATION_BONUS } from '@dsa-monorepo/constants';

export class ActualSkill {

  assignmentId: number;
  value: number;
  hero: Hero;
  isAssignedToHero: boolean;

  constructor(actualSkill: object, hero: Hero, private skill: Skill, private skillGroup: SkillGroup) {
    this.assignmentId = actualSkill ? actualSkill['assignmentId'] : null;
    this.value = actualSkill ? actualSkill['value'] : 0;
    this.isAssignedToHero = actualSkill ? true : false;
    this.hero = hero;
  }

  getSkill(): Skill {
    return this.skill;
  };

  getAttack(): number {
    return this.hero.getAttackOfWeaponSkill(this.skill);
  };

  getParade(): number {
    return this.hero.getParadeOfWeaponSkill(this.skill);
  };

  getSkillGroup(): SkillGroup {
    return this.skillGroup;
  }

  get dice1Value(): number {
    return this.hero.getAttribute(this.getSkill().dice1.id).value
  }
  
  get dice2Value(): number {
    return this.hero.getAttribute(this.getSkill().dice2.id).value
  }
  
  get dice3Value(): number {
    return this.hero.getAttribute(this.getSkill().dice3.id).value
    
  }

  /**
   * Penalty the current BE puts on a check of this talent (its eBE). 0 for
   * combat skills, whose eBE comes off AT/PA or FK instead, and for talents
   * where the master decides.
   */
  get checkPenalty(): number {
    if (this.skill.isCombatSkill || this.skill.encumbrance.note) return 0;
    return this.hero.encumbranceOf(this.skill) ?? 0;
  }

  /**
   * Penalty of a rule that only applies sometimes (e.g. Fesseln/Entfesseln:
   * only "beim Entfesseln"). Not taken off effectiveValue; shown beside it.
   */
  get conditionalPenalty(): number {
    if (this.skill.isCombatSkill || !this.skill.encumbrance.note) return 0;
    return this.hero.encumbranceOf(this.skill) ?? 0;
  }

  /** TaW to roll with: the penalty comes off the TaW before the roll. */
  get effectiveValue(): number {
    return this.value - this.checkPenalty;
  }

  /**
   * Below 0, the effective TaW is added to each of the three rolls: every
   * attribute counts that much lower and nothing is left to compensate.
   */
  get attributeShortfall(): number {
    return Math.min(0, this.effectiveValue);
  }

  get effectiveDice1Value(): number {
    return this.dice1Value + this.attributeShortfall;
  }

  get effectiveDice2Value(): number {
    return this.dice2Value + this.attributeShortfall;
  }

  get effectiveDice3Value(): number {
    return this.dice3Value + this.attributeShortfall;
  }

  /** AT/PA bonus of Hammerfaust or Unauer Schule (Raufen, Ringen); in getAttack/getParade. */
  get unarmedTechniqueBonus(): number {
    return this.hero.unarmedTechniqueBonusOf(this.skill);
  }

  get unarmedTechniqueName(): string | null {
    return this.hero.unarmedTechniqueNameOf(this.skill);
  }

  /**
   * The TaW to roll with in each special field of a Talentspezialisierung:
   * effective TaW +2. None for combat skills (they have Waffenspezialisierung).
   */
  get specializations(): { field: string; value: number }[] {
    if (this.skill.isCombatSkill) return [];
    return this.hero
      .talentSpecializationsOf(this.skill)
      .map(field => ({ field, value: this.effectiveValue + TALENT_SPECIALIZATION_BONUS }));
  }

  /** What the eBE takes off this melee skill's AT and PA. */
  get attackEncumbrance(): number {
    return this.hero.meleeEncumbranceOf(this.skill).attack;
  }

  get paradeEncumbrance(): number {
    return this.hero.meleeEncumbranceOf(this.skill).parade;
  }
}