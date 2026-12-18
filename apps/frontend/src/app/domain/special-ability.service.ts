import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type { SpecialAbilityDto } from '@dsa-monorepo/shared-types';
import type { SpecialAbilityParameter } from '@dsa-monorepo/constants';

import { HeroLifeService } from 'app/hero-controls/hero-life.service';
import { UrlService } from 'app/url.service';
import { Hero } from './hero';

/**
 * The SF catalog (loaded once) and the changes to a hero's SFs. Changes go
 * over the socket; the server's hero_update brings them to every client,
 * this one included.
 */
@Injectable()
export class SpecialAbilityService {
  private catalogUrl = `${UrlService.getBaseUrl()}/api/special-abilities`;
  private catalogPromise: Promise<SpecialAbilityDto[]> | null = null;

  constructor(private http: HttpClient, private heroLife: HeroLifeService) {}

  getCatalog(): Promise<SpecialAbilityDto[]> {
    if (!this.catalogPromise) {
      this.catalogPromise = this.http.get<SpecialAbilityDto[]>(this.catalogUrl).toPromise();
      this.catalogPromise.catch((error) => {
        console.error('[SpecialAbilityService] Error getting the SF catalog:', error);
        this.catalogPromise = null;
      });
    }
    return this.catalogPromise;
  }

  /** Record an SF the hero already has: no AP, no prerequisite check. */
  add(hero: Hero, abilityId: number, parameter: SpecialAbilityParameter): void {
    this.heroLife.sendUpate({ type: 'addSpecialAbility', heroId: hero.id, abilityId, parameter });
  }

  setParameter(hero: Hero, assignmentId: number, parameter: SpecialAbilityParameter): void {
    this.heroLife.sendUpate({ type: 'setSpecialAbilityParameter', heroId: hero.id, assignmentId, parameter });
  }

  remove(hero: Hero, assignmentId: number): void {
    this.heroLife.sendUpate({ type: 'removeSpecialAbility', heroId: hero.id, assignmentId });
  }
}
