export class Spell {

  id: number;
  name: string;
  spellGroupId: number;

  dice1: string;
  dice2: string;
  dice3: string;
  complexity: string
  
  constructor(dataObject: object) {

    this.spellGroupId = dataObject['type'];
    this.id = dataObject['id'];
    this.name = dataObject['name'];
    this.dice1 = dataObject['dice1'];
    this.dice2 = dataObject['dice2'];
    this.dice3 = dataObject['dice3'];
    this.complexity = dataObject['complexity'];
      
}
getAscensionPricingTableColumn():string {
  return `price${this.complexity}`
}

}