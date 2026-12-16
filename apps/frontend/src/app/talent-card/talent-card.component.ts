import { Component, OnInit, Input } from '@angular/core';
import { ActualSkill } from '../domain/actualSkill';
import { SkillService } from '../domain/skills.service';
import { formatEncumbranceRule } from '@dsa-monorepo/constants';

@Component({
    selector: 'talent-card',
    templateUrl: './talent-card.component.html',
    styleUrls: ['./talent-card.component.css'],
    standalone: false
})
export class TalentCard implements OnInit {

  @Input()
  state = '';
  skillProperty: ActualSkill;

  constructor(private skillService: SkillService) { }

  ngOnInit() {
  }

  @Input()
  get skill() {
    return this.skillProperty;
  }
  set skill(skill) {
    this.skillProperty = skill;
  }

  @Input()
  get skillGroup() {
    return this.skillProperty.getSkillGroup();
  }

  /**
   * The talent's eBE rule and what it comes to at the hero's current BE,
   * e.g. "BE×2 → +4" (check penalty) or, for weapon skills, "BE–2 → 1"
   * (already taken off AT/PA or FK).
   */
  get encumbranceLabel(): string {
    const skill = this.skillProperty.getSkill();
    const hero = this.skillProperty.hero;
    const rule = formatEncumbranceRule(skill.encumbrance);
    if (skill.encumbrance.mode === 'none') return rule;
    if (skill.encumbrance.mode === 'situational') return `${rule} (BE ${hero.behinderung})`;
    const ebe = hero.encumbranceOf(skill) ?? 0;
    return skill.isCombatSkill ? `${rule} → ${ebe}` : `${rule} → +${ebe}`;
  }

  get encumbranceTitle(): string {
    const skill = this.skillProperty.getSkill();
    const note = skill.encumbrance.note ? ` (nur ${skill.encumbrance.note})` : '';
    if (skill.encumbrance.mode === 'situational') return 'Behinderung je nach Situation: Meisterentscheid';
    return skill.isCombatSkill
      ? `Effektive Behinderung${note}, schon von AT/PA bzw. FK abgezogen`
      : `Effektive Behinderung${note}: Probe um diesen Wert erschwert`;
  }
}
