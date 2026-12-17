import { ChangeDetectionStrategy, Component, Input, OnInit } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import type { HeroSpecialAbilityDto, SpecialAbilityDto } from '@dsa-monorepo/shared-types';
import {
  SPECIAL_ABILITY_GROUPS,
  SPECIAL_ABILITY_GROUP_NAMES,
  SPECIAL_ABILITY_TEXT_MAX_LENGTH,
  type SpecialAbilityGroup,
  type SpecialAbilityParameter,
  type SpecialAbilityParameterKind,
} from '@dsa-monorepo/constants';

import { ConfirmationData, ConfirmDeletionComponent } from 'app/confirm-deletion/confirm-deletion.component';
import { Hero } from 'app/domain/hero';
import { Skill } from 'app/domain/skill';
import { SkillService } from 'app/domain/skills.service';
import { SpecialAbilityService } from 'app/domain/special-ability.service';

/** The parameter being entered, in the add sheet or when re-pointing an SF. */
interface ParameterDraft {
  skillId: number | null;
  armorId: number | null;
  weaponId: number | null;
  text: string;
}

const EMPTY_DRAFT: ParameterDraft = { skillId: null, armorId: null, weaponId: null, text: '' };

const MISSING_PARAMETER: Partial<Record<SpecialAbilityParameterKind, string>> = {
  armor: 'kein Rüstungsstück gewählt',
  weapon: 'keine Waffe gewählt',
  talent: 'kein Talent gewählt',
  talent_text: 'kein Talent gewählt',
};

/**
 * The hero's Sonderfertigkeiten on the hero page: record one the hero already
 * has (no AP, no prerequisite check), point it at another armour piece,
 * weapon or talent, or remove it. Learning with AP comes with the Steigern screen.
 */
@Component({
  selector: 'special-abilities-display',
  templateUrl: './special-abilities-display.component.html',
  styleUrls: ['./special-abilities-display.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SpecialAbilitiesDisplayComponent implements OnInit {
  @Input()
  hero: Hero;

  readonly groups = SPECIAL_ABILITY_GROUPS;
  readonly groupNames = SPECIAL_ABILITY_GROUP_NAMES;
  readonly textMaxLength = SPECIAL_ABILITY_TEXT_MAX_LENGTH;

  catalog: SpecialAbilityDto[] = [];
  skills: Skill[] = [];

  showAddSheet = false;
  selectedAbilityId: number | null = null;
  draft: ParameterDraft = { ...EMPTY_DRAFT };

  /** The SF whose parameter is being changed, if any. */
  editingId: number | null = null;
  editDraft: ParameterDraft = { ...EMPTY_DRAFT };

  private toDelete: HeroSpecialAbilityDto | null = null;
  private deletionDialogRef: MatDialogRef<ConfirmDeletionComponent>;

  constructor(
    private specialAbilityService: SpecialAbilityService,
    private skillService: SkillService,
    private dialog: MatDialog,
  ) {}

  ngOnInit(): void {
    this.specialAbilityService.getCatalog().then((catalog) => (this.catalog = catalog));
    this.skillService
      .getSkills()
      .then((skills) => (this.skills = [...skills].sort((a, b) => a.name.localeCompare(b.name, 'de'))));
  }

  catalogOf(group: SpecialAbilityGroup): SpecialAbilityDto[] {
    return this.catalog.filter((sf) => sf.group === group);
  }

  heroAbilitiesOf(group: SpecialAbilityGroup): HeroSpecialAbilityDto[] {
    return this.hero.specialAbilities.filter((sf) => sf.group === group);
  }

  get selectedAbility(): SpecialAbilityDto | undefined {
    return this.catalog.find((sf) => sf.id === this.selectedAbilityId);
  }

  /** "200 AP", "150 AP, jedes weitere 100 AP", "20 × Aktivierungsfaktor". */
  costText(sf: SpecialAbilityDto): string {
    const parts: string[] = [];
    if (sf.apCost !== null) parts.push(`${sf.apCost} AP`);
    if (sf.apCostFurther !== null) parts.push(`jede weitere ${sf.apCostFurther} AP`);
    if (sf.apCostNote) parts.push(sf.apCostNote);
    return parts.join(', ');
  }

  missingText(sf: HeroSpecialAbilityDto): string {
    return MISSING_PARAMETER[sf.parameterKind] ?? '';
  }

  hasChangeableParameter(sf: HeroSpecialAbilityDto): boolean {
    return sf.parameterKind !== 'none';
  }

  needsTalent(kind: SpecialAbilityParameterKind | undefined): boolean {
    return kind === 'talent' || kind === 'talent_text';
  }

  needsText(kind: SpecialAbilityParameterKind | undefined): boolean {
    return kind === 'text' || kind === 'talent_text';
  }

  openAddSheet(): void {
    this.selectedAbilityId = null;
    this.draft = { ...EMPTY_DRAFT };
    this.showAddSheet = true;
  }

  cancelAdd(): void {
    this.showAddSheet = false;
  }

  confirmAdd(): void {
    const ability = this.selectedAbility;
    if (!ability) return;
    this.specialAbilityService.add(this.hero, ability.id, this.toParameter(ability.parameterKind, this.draft));
    this.showAddSheet = false;
  }

  startEdit(sf: HeroSpecialAbilityDto): void {
    this.editingId = sf.id;
    this.editDraft = {
      skillId: sf.skillId,
      armorId: sf.armorId,
      weaponId: sf.weaponId,
      text: sf.parameterText ?? '',
    };
  }

  cancelEdit(): void {
    this.editingId = null;
  }

  confirmEdit(sf: HeroSpecialAbilityDto): void {
    this.specialAbilityService.setParameter(this.hero, sf.id, this.toParameter(sf.parameterKind, this.editDraft));
    this.editingId = null;
  }

  askRemove(sf: HeroSpecialAbilityDto): void {
    this.toDelete = sf;
    const label = sf.parameterLabel ? `${sf.name} (${sf.parameterLabel})` : sf.name;
    this.deletionDialogRef = this.dialog.open(ConfirmDeletionComponent, {
      data: new ConfirmationData(
        'Möchtest Du die Sonderfertigkeit austragen?',
        `Es handelt sich dabei um <strong>"${label}"</strong>`,
      ),
    });
    this.deletionDialogRef.componentInstance.confirm.subscribe(() => this.remove());
    this.deletionDialogRef.componentInstance.cancel.subscribe(() => this.deletionDialogRef.close());
  }

  private remove(): void {
    if (this.toDelete) this.specialAbilityService.remove(this.hero, this.toDelete.id);
    this.toDelete = null;
    this.deletionDialogRef.close();
  }

  private toParameter(kind: SpecialAbilityParameterKind, draft: ParameterDraft): SpecialAbilityParameter {
    switch (kind) {
      case 'talent':
        return { skillId: draft.skillId };
      case 'talent_text':
        return { skillId: draft.skillId, text: draft.text };
      case 'text':
        return { text: draft.text };
      case 'armor':
        return { armorId: draft.armorId };
      case 'weapon':
        return { weaponId: draft.weaponId };
      default:
        return {};
    }
  }
}
