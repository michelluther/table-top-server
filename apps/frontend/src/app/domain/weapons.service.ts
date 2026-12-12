import { Injectable } from '@angular/core';

import { HttpClient } from '@angular/common/http';

import { Skill } from './skill';

import { HeroLifeService } from 'app/hero-controls/hero-life.service';

import { ChangeDetectorRef } from '@angular/core';
import { UrlService } from 'app/url.service';
import { Hero } from './hero';
import { Weapon } from './weapon';

@Injectable()
export class WeaponService {

  private weaponsUrl = `${UrlService.getBaseUrl()}/weapons/`;
  

  private weapons: Weapon[];
  private weaponsPromise: Promise<Weapon[]>;

  

  constructor(private http: HttpClient, private chRef: ChangeDetectorRef, private service:HeroLifeService) {
  }

  getWeapons(): Promise<Weapon[]> {
    if(this.weapons) {
      return new Promise(resolve => {
        resolve(this.weapons)
      })
    } else {
      if (!this.weaponsPromise) {
        this.weaponsPromise = this.http.get<any[]>(this.weaponsUrl)
          .toPromise()
          .then(response => {
            this.weapons = this.extractWeapons(response);
            return this.weapons
          })
      }
      return this.weaponsPromise;
    }
  }

  extractWeapons(body: any[], skills: Skill[] = null): Weapon[] {
    const weapons = [];
    
    body.forEach(weapon => {
      weapons.push(new Weapon(
        weapon['id'],
        weapon['name'],
        weapon['tp_dice'],
        weapon['tp_add_points'],
        weapon['extra_tp_from_kk']
        
        ));
    });
    return weapons;
  }

  addWeapon(weapon: Weapon, hero: Hero): Promise<Weapon> {
    return new Promise((resolve, reject) => {
      this.service.sendUpate({
          heroId: hero.id,
          type: 'addWeapon',
          skill: Number(weapon.skill.id),
          weaponName: weapon.name,
          damageDice: Number(weapon.damageDice),
          damageAddPoints: Number(weapon.damageAddPoints),
          extraPointsFromKk: Number(weapon.extraPointsFromKk),
          weight: Number(weapon.weight) || 0
      })
      resolve(weapon)
  })}

  deleteWeapon(weapon: Weapon, hero: Hero): void {
    new Promise((resolve, reject) => {
      this.service.sendUpate({
          type: 'deleteWeapon',
          heroId: hero.id,
          weaponId: weapon.id
      })
      resolve(weapon)
    })
  }

  setWeaponCarried(weapon: Weapon, hero: Hero, isCarried: boolean): Promise<Weapon> {
    return new Promise(resolve => {
      this.service.sendUpate({
          heroId: hero.id,
          type: 'updateWeaponCarried',
          weaponId: weapon.id,
          isCarried
      })
      resolve(weapon)
    })
  }

}
