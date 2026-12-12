import { Skill } from './skill';

import { ChangeDetectorRef } from '@angular/core';

export class SkillGroup {

  id: number;
  name: string;
  skills: Skill[];
  hasThreeDices: boolean;
  hasAttackParade: boolean;
  isLongRangeWeaponSkill: boolean;
  skillType: string;

  constructor(dataObject: object, private chRef: ChangeDetectorRef) {
    this.name = dataObject['name'];
    this.id = dataObject['id'];
    if (this.id == 1 || this.id == 8) {
      this.hasThreeDices = false;
    } else {
      this.hasThreeDices = true;
    }
    if (this.id == 1) {
      this.hasAttackParade = true;
    } else {
      this.hasAttackParade = false;
    }
    if (this.id == 8) {
      this.isLongRangeWeaponSkill = true;
    } else {
      this.isLongRangeWeaponSkill = false;
    }
    this.skillType = dataObject['skill_group'] ? dataObject['skill_group']['name'] : null
  }

  setSkills(skills: Skill[]) {
    this.skills = skills;
  }

  getSkills(): Skill[] {
    return this.skills;
  }

  getAscensionPricingTableColumn():string {
    return `price${this.skillType}`
  }

  getSkillsPromise(): Promise<object[]> {
    return new Promise((resolve, reject) => {
      setTimeout(() => resolve([{ value: 1 }, { value: 2 }]), 1000)
    });;
  }

}