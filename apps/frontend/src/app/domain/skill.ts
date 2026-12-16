import { AttributeService } from "./attribute.service";
import { Attribute } from "./attribute";
import { EncumbranceRule, NO_ENCUMBRANCE } from '@dsa-monorepo/constants';

export class Skill {

  id: number;
  name: string;
  isWeaponSkill: boolean;
  skillGroupId: number;
  /** How BE hinders this talent (eBE). */
  encumbrance: EncumbranceRule;

  dice1: Attribute;
  dice2: Attribute;
  dice3: Attribute;
  /** Melee (type 1) and ranged (type 8) skills: their eBE comes off AT/PA or FK. */
  get isCombatSkill(): boolean {
    return this.skillGroupId === 1 || this.skillGroupId === 8;
  }

  constructor(dataObject: object, private attributeService: AttributeService) {

    this.skillGroupId = dataObject['type'];
    this.id = dataObject['id'];
    this.name = dataObject['name'];
    this.encumbrance = dataObject['encumbrance'] ?? NO_ENCUMBRANCE;
    this.isWeaponSkill = dataObject['isWeaponSkill']
    const diceKey = (raw: unknown): string | undefined =>
      typeof raw === 'string' ? raw : (raw as { id?: string } | null | undefined)?.id;

    if (dataObject['dice1']) {
      this.dice1 = this.attributeService.attributes.get(diceKey(dataObject['dice1']));
      this.dice2 = this.attributeService.attributes.get(diceKey(dataObject['dice2']));
      this.dice3 = this.attributeService.attributes.get(diceKey(dataObject['dice3']));
    }

  }
}