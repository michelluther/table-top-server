import { Spell } from './spell';

import { ChangeDetectorRef } from '@angular/core';

export class SpellGroup {

  id: number;
  name: string;
  spells: Spell[];
  spellType: string;

  constructor(dataObject: object, private chRef: ChangeDetectorRef) {
    this.name = dataObject['name'];
    this.id = dataObject['id'];
  }

  setSpells(skills: Spell[]) {
    this.spells = skills;
  }

  getSpells(): Spell[] {
    return this.spells;
  }

  getAscensionPricingTableColumn():string {
    return `price${this.spellType}`
  }

  getSpellsPromise(): Promise<object[]> {
    return new Promise((resolve, reject) => {
      setTimeout(() => resolve([{ value: 1 }, { value: 2 }]), 1000)
    });;
  }

}