import { ChangeDetectionStrategy, Component, Input, OnInit } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import type { HeroSpecialAbilityDto, SpecialAbilityDto } from '@dsa-monorepo/shared-types';
import {
  SPECIAL_ABILITY_GROUPS,
  SPECIAL_ABILITY_GROUP_NAMES,
  type SpecialAbilityGroup,
  type SpecialAbilityParameterKind,
} from '@dsa-monorepo/constants';

import { ConfirmationData, ConfirmDeletionComponent } from 'app/confirm-deletion/confirm-deletion.component';
import { Hero } from 'app/domain/hero';
import { Skill } from 'app/domain/skill';
import { SkillService } from 'app/domain/skills.service';
import { SpecialAbilityService } from 'app/domain/special-ability.service';
import {
  SpecialAbilityDialogComponent,
  SpecialAbilityDialogData,
  SpecialAbilityDialogResult,
} from 'app/special-ability-dialog/special-ability-dialog.component';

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
  catalog: SpecialAbilityDto[] = [];
  skills: Skill[] = [];

  private toDelete: HeroSpecialAbilityDto | null = null;
  private deletionDialogRef: MatDialogRef<ConfirmDeletionComponent>;
  private abilityDialogRef: MatDialogRef<SpecialAbilityDialogComponent>;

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

  heroAbilitiesOf(group: SpecialAbilityGroup): HeroSpecialAbilityDto[] {
    return this.hero.specialAbilities.filter((sf) => sf.group === group);
  }

  missingText(sf: HeroSpecialAbilityDto): string {
    return MISSING_PARAMETER[sf.parameterKind] ?? '';
  }

  hasChangeableParameter(sf: HeroSpecialAbilityDto): boolean {
    return sf.parameterKind !== 'none';
  }

  openAddDialog(): void {
    this.openDialog({ hero: this.hero, catalog: this.catalog, skills: this.skills }, (result) =>
      this.specialAbilityService.add(this.hero, result.abilityId, result.parameter),
    );
  }

  openEditDialog(sf: HeroSpecialAbilityDto): void {
    this.openDialog({ hero: this.hero, catalog: this.catalog, skills: this.skills, specialAbility: sf }, (result) =>
      this.specialAbilityService.setParameter(this.hero, sf.id, result.parameter),
    );
  }

  private openDialog(data: SpecialAbilityDialogData, onConfirm: (result: SpecialAbilityDialogResult) => void): void {
    this.abilityDialogRef = this.dialog.open(SpecialAbilityDialogComponent, {
      data,
      width: '36rem',
      maxWidth: '95vw',
      autoFocus: 'dialog',
    });
    const dialog = this.abilityDialogRef.componentInstance;
    dialog.confirm.subscribe((result: SpecialAbilityDialogResult) => {
      onConfirm(result);
      this.abilityDialogRef.close();
    });
    dialog.cancel.subscribe(() => this.abilityDialogRef.close());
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
}
