import {
  Component,
  Input,
  OnInit,
  ChangeDetectionStrategy,
} from '@angular/core';

import { MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, Params } from '@angular/router';
import { switchMap } from 'rxjs/operators';
import { ActualAttribute } from 'app/domain/actualAttribute';
import { ActualSkill } from 'app/domain/actualSkill';
import { AscensionPricing } from 'app/domain/ascensionPricing';
import { EnhancementPricingService } from 'app/domain/enhancement-pricing.service';
import { Hero } from 'app/domain/hero';
import { EditAttributeComponent } from 'app/edit-attribute/edit-attribute.component';
import { HeroService } from '../domain/hero.service';
import { ActualSpell } from 'app/domain/actualSpell';
import {
  ENERGY_PURCHASE_COLUMN,
  EnergyKind,
  nextEnergyPurchaseRow,
} from '@dsa-monorepo/constants';

@Component({
  selector: 'edit-dialog',
  providers: [
    EditAttributeComponent,
    // MatDialogRef
  ],
  templateUrl: './edit-dialog.component.html',
  styleUrls: ['./edit-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class EditDialogComponent implements OnInit {
  private pricingTable: Array<AscensionPricing>;
  private enhancementPricingService: EnhancementPricingService;
  private state: string;
  private _hero: Hero;
  talentSearchTerm = '';
  spellSearchTerm = '';

  constructor(
    private heroService: HeroService,
    private route: ActivatedRoute,
    enhancementPricingService: EnhancementPricingService,
    public dialogRef: MatDialogRef<EditAttributeComponent>,
  ) {
    this.enhancementPricingService = enhancementPricingService;
    this.enhancementPricingService.getAscensionPricing().then((pricing) => {
      this.pricingTable = pricing;
    });
    this.state = 'initial';
  }

  ngOnInit(): void {
    this.route.params
      .pipe(
        switchMap((params: Params) => this.heroService.getHero(+params['id'])),
      )
      .subscribe((hero) => {
        this._hero = hero;
      });
  }

  public setState(state): void {
    this.state = state;
  }

  public getState(): string {
    return 'initial';
  }

  get hero(): Hero {
    return this._hero;
  }

  @Input()
  set hero(hero) {
    this._hero = hero;
  }

  public getCostOfAttributeAscension(attribute: ActualAttribute): number {
    const price = this.pricingTable.find((ascensionPricing) => {
      return ascensionPricing.levelFrom === attribute.value;
    }).priceH;

    return price;
  }

  public getCostOfSkillAscension(skill: ActualSkill): number {
    let rowValue = skill.value;
    if (rowValue === -7) rowValue = 0;
    const price = this.pricingTable.find((ascensionPricing) => {
      return ascensionPricing.levelFrom === rowValue;
    })[skill.getSkillGroup().getAscensionPricingTableColumn()];

    return price;
  }

  /** AP for the next bought LE/AE point: SKT row = new bought count (Basisregelwerk S. 198). */
  public getCostOfEnergyPurchase(energy: EnergyKind): number | undefined {
    if (!this.pricingTable) return undefined;
    const breakdown =
      energy === 'life'
        ? this._hero.lifeBreakdown
        : this._hero.magicEnergyBreakdown;
    const row = this.pricingTable.find((ascensionPricing) => {
      return (
        ascensionPricing.levelFrom === nextEnergyPurchaseRow(breakdown.bought)
      );
    });
    return row?.['price' + ENERGY_PURCHASE_COLUMN[energy]];
  }

  public getCostOfSpellAscension(spell: ActualSpell): number {
    let rowValue = spell.value;
    if (rowValue === -7) rowValue = 0;
    const price = this.pricingTable.find((ascensionPricing) => {
      return ascensionPricing.levelFrom === rowValue;
    })[spell.getSpell().getAscensionPricingTableColumn()];

    return price;
  }
}
