import { ChangeDetectionStrategy, Component, EventEmitter, Inject, Output } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import type { HeroSpecialAbilityDto, SpecialAbilityDto } from '@dsa-monorepo/shared-types';
import {
  SPECIAL_ABILITY_GROUPS,
  SPECIAL_ABILITY_GROUP_NAMES,
  SPECIAL_ABILITY_TEXT_MAX_LENGTH,
  type SpecialAbilityGroup,
  type SpecialAbilityParameter,
  type SpecialAbilityParameterKind,
} from '@dsa-monorepo/constants';

import { Hero } from 'app/domain/hero';
import { Skill } from 'app/domain/skill';

/**
 * Enter one of the hero's Sonderfertigkeiten (pick from the catalog, then
 * what it applies to), or change what an entered one applies to.
 */
export interface SpecialAbilityDialogData {
  hero: Hero;
  catalog: SpecialAbilityDto[];
  skills: Skill[];
  /** Given when changing an entered SF; absent when entering a new one. */
  specialAbility?: HeroSpecialAbilityDto;
}

export interface SpecialAbilityDialogResult {
  abilityId: number;
  parameter: SpecialAbilityParameter;
}

@Component({
  selector: 'special-ability-dialog',
  templateUrl: './special-ability-dialog.component.html',
  styleUrls: ['./special-ability-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SpecialAbilityDialogComponent {
  @Output()
  confirm = new EventEmitter<SpecialAbilityDialogResult>();
  @Output()
  cancel = new EventEmitter();

  readonly groups = SPECIAL_ABILITY_GROUPS;
  readonly groupNames = SPECIAL_ABILITY_GROUP_NAMES;
  readonly textMaxLength = SPECIAL_ABILITY_TEXT_MAX_LENGTH;

  readonly hero: Hero;
  readonly editing: HeroSpecialAbilityDto | undefined;

  searchTerm = '';
  selected: SpecialAbilityDto | undefined;

  skillId: number | null = null;
  armorId: number | null = null;
  weaponId: number | null = null;
  text = '';

  constructor(@Inject(MAT_DIALOG_DATA) public data: SpecialAbilityDialogData) {
    this.hero = data.hero;
    this.editing = data.specialAbility;
    if (this.editing) {
      this.selected = data.catalog.find((sf) => sf.id === this.editing.abilityId);
      this.skillId = this.editing.skillId;
      this.armorId = this.editing.armorId;
      this.weaponId = this.editing.weaponId;
      this.text = this.editing.parameterText ?? '';
    }
  }

  get title(): string {
    return this.editing ? `${this.editing.name} bezieht sich auf …` : 'Sonderfertigkeit eintragen';
  }

  get kind(): SpecialAbilityParameterKind {
    return this.selected?.parameterKind ?? 'none';
  }

  get needsTalent(): boolean {
    return this.kind === 'talent' || this.kind === 'talent_text';
  }

  get needsText(): boolean {
    return this.kind === 'text' || this.kind === 'talent_text';
  }

  /** Catalog entries of a group that match the search term. */
  matching(group: SpecialAbilityGroup): SpecialAbilityDto[] {
    const term = this.searchTerm.trim().toLocaleLowerCase('de');
    return this.data.catalog.filter(
      (sf) => sf.group === group && (term === '' || sf.name.toLocaleLowerCase('de').includes(term)),
    );
  }

  get nothingMatches(): boolean {
    return this.groups.every((group) => this.matching(group).length === 0);
  }

  /** An SF without parameter can be had once; those with a parameter once per parameter. */
  alreadyHas(sf: SpecialAbilityDto): boolean {
    return sf.parameterKind === 'none' && this.hero.specialAbilities.some((own) => own.abilityId === sf.id);
  }

  select(sf: SpecialAbilityDto): void {
    if (this.alreadyHas(sf)) return;
    this.selected = sf;
    this.skillId = null;
    this.armorId = this.hero.armor.length === 1 ? Number(this.hero.armor[0].id) : null;
    this.weaponId = this.hero.weapons.length === 1 ? Number(this.hero.weapons[0].id) : null;
    this.text = '';
  }

  backToCatalog(): void {
    this.selected = undefined;
  }

  /** "200 AP", "150 AP, jede weitere 100 AP", "20 × Aktivierungsfaktor". */
  costText(sf: SpecialAbilityDto): string {
    const parts: string[] = [];
    if (sf.apCost !== null) parts.push(`${sf.apCost} AP`);
    if (sf.apCostFurther !== null) parts.push(`jede weitere ${sf.apCostFurther} AP`);
    if (sf.apCostNote) parts.push(sf.apCostNote);
    return parts.join(', ');
  }

  /** The hero lacks the armour piece or weapon this SF needs. */
  get missingItem(): string | null {
    if (this.kind === 'armor' && this.hero.armor.length === 0) return 'Der Held hat keine Rüstung. Erst im Inventar eintragen.';
    if (this.kind === 'weapon' && this.hero.weapons.length === 0) return 'Der Held hat keine Waffe. Erst im Inventar eintragen.';
    return null;
  }

  get canConfirm(): boolean {
    if (!this.selected || this.missingItem) return false;
    if (this.needsTalent && this.skillId === null) return false;
    if (this.needsText && this.text.trim() === '') return false;
    if (this.kind === 'armor' && this.armorId === null) return false;
    if (this.kind === 'weapon' && this.weaponId === null) return false;
    return true;
  }

  raiseAccept(): void {
    if (!this.canConfirm || !this.selected) return;
    this.confirm.emit({ abilityId: this.selected.id, parameter: this.parameter() });
  }

  raiseCancel(): void {
    this.cancel.emit();
  }

  private parameter(): SpecialAbilityParameter {
    switch (this.kind) {
      case 'talent':
        return { skillId: this.skillId };
      case 'talent_text':
        return { skillId: this.skillId, text: this.text };
      case 'text':
        return { text: this.text };
      case 'armor':
        return { armorId: this.armorId };
      case 'weapon':
        return { weaponId: this.weaponId };
      default:
        return {};
    }
  }
}
