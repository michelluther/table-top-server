import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { Hero } from 'app/domain/hero';
import { HeroLifeService } from 'app/hero-controls/hero-life.service';
import { EnergyBreakdown, EnergyKind } from '@dsa-monorepo/constants';

/**
 * Buys one LE or AE point with AP (Zukauf). The server prices the point and
 * enforces the cap; the hero is updated from the server's broadcast.
 */
@Component({
  selector: 'buy-energy',
  templateUrl: './buy-energy.component.html',
  styleUrls: ['./buy-energy.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class BuyEnergyComponent {
  @Input() hero: Hero;
  @Input() energy: EnergyKind;
  /** AP for the next point, or undefined while the SKT is loading */
  @Input() cost: number | undefined;

  state: '' | 'toBeConfirmed' = '';

  constructor(private service: HeroLifeService) {}

  get name(): string {
    return this.energy === 'life' ? 'Lebensenergie' : 'Astralenergie';
  }

  get capName(): string {
    return this.energy === 'life' ? 'KO/2' : 'CH';
  }

  get breakdown(): EnergyBreakdown {
    return this.energy === 'life'
      ? this.hero.lifeBreakdown
      : this.hero.magicEnergyBreakdown;
  }

  get atCap(): boolean {
    return this.breakdown.bought >= this.breakdown.boughtMax;
  }

  get affordable(): boolean {
    return this.cost !== undefined && this.hero.availablePoints >= this.cost;
  }

  get canBuy(): boolean {
    return !this.atCap && this.affordable;
  }

  requestPurchase(): void {
    if (this.canBuy) {
      this.state = 'toBeConfirmed';
    }
  }

  cancelPurchase(): void {
    this.state = '';
  }

  confirmPurchase(): void {
    this.service.sendUpate({
      heroId: this.hero.id,
      type: 'buyEnergy',
      energy: this.energy,
    });
    this.state = '';
  }
}
