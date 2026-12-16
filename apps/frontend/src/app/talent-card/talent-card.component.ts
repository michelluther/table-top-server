import {
  Component,
  OnInit,
  Input,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ActualSkill } from '../domain/actualSkill';
import { SkillService } from '../domain/skills.service';
import { formatEncumbranceRule } from '@dsa-monorepo/constants';

@Component({
  selector: 'talent-card',
  templateUrl: './talent-card.component.html',
  styleUrls: ['./talent-card.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class TalentCard implements OnInit {
  @Input()
  state = '';
  skillProperty: ActualSkill;

  constructor(private skillService: SkillService) {}

  ngOnInit() {}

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
   * e.g. "BE×2 → 2". The TaW and AT/PA shown already include it.
   */
  get encumbranceLabel(): string {
    const skill = this.skillProperty.getSkill();
    const hero = this.skillProperty.hero;
    const rule = formatEncumbranceRule(skill.encumbrance);
    if (skill.encumbrance.mode === 'none') return rule;
    if (skill.encumbrance.mode === 'situational') return `${rule} (BE ${hero.behinderung})`;
    return `${rule} → ${hero.encumbranceOf(skill) ?? 0}`;
  }

  get valueTitle(): string {
    const penalty = this.skillProperty.checkPenalty;
    return penalty > 0
      ? `Effektiver TaW: ${this.skillProperty.value} abzüglich eBE ${penalty}`
      : 'TaW';
  }

  get encumbranceTitle(): string {
    const skill = this.skillProperty.getSkill();
    const note = skill.encumbrance.note ? ` (nur ${skill.encumbrance.note})` : '';
    if (skill.encumbrance.mode === 'situational') return 'Behinderung je nach Situation: Meisterentscheid';
    return skill.isCombatSkill
      ? `Behinderung${note}: eBE schon von AT/PA bzw. FK abgezogen`
      : `Behinderung${note}: eBE schon vom TaW abgezogen`;
  }
}
