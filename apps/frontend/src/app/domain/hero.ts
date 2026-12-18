import { find, filter } from 'lodash';
import { ActualAttribute } from "./actualAttribute";
import { ActualSkill } from "./actualSkill";
import { ActualSkillGroup } from "./actualSkillGroup";
import { ActualSpell } from "./actualSpell";
import { ActualSpellGroup } from "./actualSpellGroup";
import { Armor } from './armor';
import { AttributeService } from './attribute.service';
import { Combatant } from './fight';
import { HeroType } from "./heroType";
import { InventoryItem } from "./inventoryItem";
import { MoneyInventory } from './moneyInventory';
import { Skill } from "./skill";
import { SkillService } from "./skills.service";
import { SpellService } from "./spells.service";
import { Weapon } from './weapon';
import { WeaponSkillDistribution } from "./weaponSkillDistribution";
import { CharacterDetailDto, HeroSpecialAbilityDto } from '@dsa-monorepo/shared-types';
import {
  lifeEnergy, astralEnergy, EnergyBreakdown,
  effectiveEncumbrance, heroEncumbrance, splitMeleeEncumbrance,
  armorFamiliarityReduction, familiarArmorEncumbrance, combatReflexesBonus, hasCombatReflexes,
  isSpecializedIn, unarmedTechniqueBonus, talentSpecializations,
  WEAPON_SPECIALIZATION_MELEE_BONUS, WEAPON_SPECIALIZATION_RANGED_BONUS,
  dodgeValues, DodgeValues,
} from '@dsa-monorepo/constants';

export class Hero implements Combatant {

  id: number;
  isGood: boolean;
  selectedForFight: boolean;

  name: string;
  race: object;
  size: number;
  gender: string;

  culture: string;

  avatar_small: string;

  experience: number;

  money: MoneyInventory;

  MU: number;
  CH: number;
  FF: number;
  GE: number;
  IN: number;
  KK: number;
  KO: number;

  // Max LE/AE are derived from the current attributes (see lifeBreakdown /
  // magicEnergyBreakdown); only the modifier and the bought points are data.
  lifeModifier: number;
  lifeBought: number;
  life_lost: number;

  magicEnergyModifier: number;
  magicEnergyBought: number;
  magicEnergy_lost: number;

  experience_used: number;
  hero_type: HeroType;
  _initiative: number;
  _currentInitiative: number;
  KL: number;
  magieresistenz: number;
  social_rank: number;

  abenteuer_punkte: number;

  knowsMagic: boolean;

  attack_basis: number;
  parade_basis: number;
  fernkampf_basis: number;

  /** Signed adjustment to the BE for load and anything else ("Last/Sonstiges"). */
  behinderungModifier = 0;

  /** Sonderfertigkeiten, sorted by group and name. */
  specialAbilities: HeroSpecialAbilityDto[] = [];

  level: number;


  attributes: Array<ActualAttribute>;

  skills: Array<ActualSkill>;
  skillGroups: ActualSkillGroup[];

  spells: Array<ActualSpell>;
  spellGroups: ActualSpellGroup[];

  weapons: Array<Weapon>
  _currentWeapon: Weapon | null

  armor: Array<Armor>
  inventory: Array<InventoryItem>
  hairColor: string
  eyeColor: string
  weight: number

  weaponSkillDistributions: Array<WeaponSkillDistribution>

  constructor(private skillService: SkillService, private spellService: SpellService, private attributeService: AttributeService) {
    this.skillService = skillService;
    this.weapons = []
  }
  isHero = true;
  nextUp: boolean;
  get damage(): string {
    throw new Error('Method not implemented.');
  }
  
  get initiative(): number {
    return this._initiative;
  }

  set initiative(initiative: number) {
    this._initiative = initiative
  }

  get currentInitiative():number {
    return this._currentInitiative
  }

  set currentInitiative(initiative:number) {
    this._currentInitiative = initiative
  }

  // TODO: Refactor to use proper CharacterWithAbilitiesDto type from @dsa-monorepo/shared-types
  // Currently using Record<string, any> because the method accesses fields that may come in both
  // snake_case (legacy) and camelCase (new DTOs) formats
  setData(dataObject: CharacterDetailDto): Promise<Hero> {

    // Use camelCase from DTOs, fallback to snake_case for backward compatibility
    this.attack_basis = dataObject['attackBasis'] ?? dataObject['attack_basis'];
    this.parade_basis = dataObject['paradeBasis'] ?? dataObject['parade_basis'];
    this.fernkampf_basis = dataObject['fernkampfBasis'] ?? dataObject['fernkampf_basis']

    this.life_lost = dataObject['lifeLost'] ?? dataObject['life_lost'];
    this.avatar_small = dataObject['avatarSmall'] ?? dataObject['avatar_small'];

    this.culture = dataObject['culture'];
    this.experience = dataObject['experience'];

    this.level = Math.floor(Math.sqrt(this.experience / 50 + 0.25) + 0.5)

    this.experience_used = dataObject['experienceUsed'] ?? dataObject['experience_used'];
    this.gender = dataObject['gender'];
    this.hero_type = dataObject['heroType'] ?? dataObject['hero_type'];
    this.id = dataObject['id'];
    this._initiative = dataObject['iniBasis'] ?? dataObject['ini_basis'];
    this.knowsMagic = dataObject['heroType']?.knowsMagic ?? dataObject['knows_magic'];

    this.money = new MoneyInventory(
      dataObject['moneyDukaten'] ?? dataObject['money_dukaten'],
      dataObject['moneySilbertaler'] ?? dataObject['money_silbertaler'],
      dataObject['moneyKreuzer'] ?? dataObject['money_kreuzer'],
      dataObject['moneyHeller'] ?? dataObject['money_heller']
    )
    this.hairColor = dataObject['hairColor'] ?? dataObject['hair_color']
    this.eyeColor = dataObject['eyeColor'] ?? dataObject['eye_color']
    this.weight = dataObject['weight']

    this.attributes = [
      new ActualAttribute(dataObject['MU'], this.attributeService.attributes.get('MU')),
      new ActualAttribute(dataObject['KL'], this.attributeService.attributes.get('KL')),
      new ActualAttribute(dataObject['IN'], this.attributeService.attributes.get('IN')),
      new ActualAttribute(dataObject['CH'], this.attributeService.attributes.get('CH')),
      new ActualAttribute(dataObject['FF'], this.attributeService.attributes.get('FF')),
      new ActualAttribute(dataObject['GE'], this.attributeService.attributes.get('GE')),
      new ActualAttribute(dataObject['KO'], this.attributeService.attributes.get('KO')),
      new ActualAttribute(dataObject['KK'], this.attributeService.attributes.get('KK'))
    ];


    // Set individual attribute properties
    this.MU = dataObject['MU'];
    this.KL = dataObject['KL'];
    this.IN = dataObject['IN'];
    this.CH = dataObject['CH'];
    this.FF = dataObject['FF'];
    this.GE = dataObject['GE'];
    this.KO = dataObject['KO'];
    this.KK = dataObject['KK'];

    this.lifeModifier = dataObject.lifeBreakdown?.modifier ?? 0;
    this.lifeBought = dataObject.lifeBreakdown?.bought ?? 0;
    this.magicEnergyModifier = dataObject.magicEnergyBreakdown?.modifier ?? 0;
    this.magicEnergyBought = dataObject.magicEnergyBreakdown?.bought ?? 0;
    this.behinderungModifier = dataObject.behinderungModifier ?? 0;
    this.specialAbilities = sortSpecialAbilities(dataObject.specialAbilities ?? []);
    this.magicEnergy_lost = dataObject['magicEnergyLost'] ?? dataObject['magic_energy_lost'];
    this.magieresistenz = dataObject['magieresistenz'];
    this.name = dataObject['name'];
    this.race = dataObject['race'];
    this.size = dataObject['size'];
    this.social_rank = dataObject['socialRank'] ?? dataObject['social_rank']

    this.weapons = []
    this.armor = []
    
    this.weaponSkillDistributions = dataObject['weaponSkillDistributions'].map(weaponSkillDistribution => {
      return new WeaponSkillDistribution(weaponSkillDistribution.skill, weaponSkillDistribution.attack, weaponSkillDistribution.parade)
    })

    this.inventory = dataObject['inventoryItems'].map(inventoryItem => {
      return new InventoryItem(inventoryItem.id, inventoryItem.name, inventoryItem.amount, inventoryItem.weight, inventoryItem['isCarried'] ?? true)
    });
    
    // Wait for async initialization to complete before returning
    return this.structureSkills(dataObject['skills'], dataObject['weaponSkillDistributions'], dataObject['weapons'], dataObject['armor'])
      .then(() => {
        if (this.knowsMagic) {
          this.structureSpells(dataObject['spells']);
        }
        return this;
      });
  }

  structureSkills(actualSkillsOfHero: Array<object>, weaponSkillDistributions: Array<object>, weapons: Array<object>, armor: Array<object>): Promise<void> {

    return Promise.all([
      this.skillService.getSkillGroups(),
      this.skillService.getSkills()
    ]).then(skillGroupsAndSkills => {
      this.skillGroups = new Array<ActualSkillGroup>();
      const skillGroups = skillGroupsAndSkills[0];
      const allSkills = skillGroupsAndSkills[1];
      this.skills = [];

      allSkills.forEach(skill => {
        const actualSkill = find(actualSkillsOfHero, actualSkillData => { return skill.id === actualSkillData['id'] }) // can be undefined, the hero does not have the skill
        const skillSkillGroup = find(skillGroups, skillGroup => { return skill.skillGroupId == skillGroup.id });
        this.skills.push(new ActualSkill(actualSkill, this, skill, skillSkillGroup));
      })

      this.skills.sort((skillA, skillB) => {
        if (skillA.getSkill().name < skillB.getSkill().name) { return -1; }
        if (skillA.getSkill().name > skillB.getSkill().name) { return 1; }
        return 0;
      })

      skillGroups.forEach(skillGroup => {
        const skills = filter(this.skills, actualSkill => {
          return actualSkill.getSkill().skillGroupId == skillGroup.id
        });
        this.skillGroups.push(new ActualSkillGroup(skillGroup, skills));
      })

      // Track which weapon was equipped server-side so we can restore the
      // selection after rebuilding the local Weapon array.
      let equippedWeaponIndex = -1;
      weapons.forEach((weapon, index) => {
        this.addWeapon(new Weapon(
          weapon['id'],
          weapon['name'],
          weapon['tpDice'] ?? weapon['tp_dice'],
          weapon['tpAddPoints'] ?? weapon['tp_add_points'],
          weapon['extraTpFromKk'] ?? weapon['extra_tp_from_kk'],
          find(allSkills, skill => {
            return skill.id === weapon['skill']
          }),
          this.getAttribute('KK').value,
          weapon['weight'] ?? 0,
          weapon['isCarried'] ?? true
        ))
        if (weapon['isEquipped'] === true && equippedWeaponIndex === -1) {
          equippedWeaponIndex = index;
        }
      })
      if (this.weapons.length > 0){
        this.currentWeapon = this.weapons[equippedWeaponIndex >= 0 ? equippedWeaponIndex : 0]
      } else {
        this.currentWeapon = null
      }
      armor.forEach(armor => {
        this.addArmor(new Armor(
          armor['id'],
          armor['name'],
          armor['ruestungsSchutz'] ?? armor['rs'],
          armor['behinderung'] ?? armor['be'],
          armor['isEquipped'] === true,
          armor['weight'] ?? 0,
          armor['isCarried'] ?? true)
        )
      })
    });

  }

  addArmor(armor: Armor): void {
    this.armor.push(armor)
  }

  deleteArmorById(armorId: string): void {
    const armorIndex = this.armor.findIndex(armorItem => {
      return armorItem.id === armorId;
    })
    this.armor.splice(armorIndex, 1)
    // As on the server: SFs on this armour piece stay, without it.
    this.specialAbilities = this.specialAbilities.map(sf =>
      sf.armorId !== null && sf.armorId == Number(armorId)
        ? { ...sf, armorId: null, parameterLabel: null, parameterMissing: true }
        : sf)
  }

  getArmorById(armorId: string): Armor {
    return this.armor.find(armorItem => {
      return armorItem.id === armorId;
    })
  }

  get armorValue(): number {
    return this.armor.reduce((previousArmorValue, armorEntry) => {
      if (armorEntry.isEquipped)
        return previousArmorValue + armorEntry.rs
      else return previousArmorValue
    }, 0)
  }

  /** BE of the equipped armour alone, before Rüstungsgewöhnung. */
  get armorBehinderung(): number {
    return this.armor.reduce((previousBehinderungValue, armorEntry) => {
      if (armorEntry.isEquipped)
        return previousBehinderungValue + armorEntry.behinderung
      else return previousBehinderungValue
    }, 0)
  }

  /** What Rüstungsgewöhnung takes off the armour BE right now: 1 or 0. */
  get armorFamiliarity(): number {
    const equipped = this.armor.filter(armor => armor.isEquipped).map(armor => Number(armor.id))
    return armorFamiliarityReduction(this.specialAbilities, equipped)
  }

  /** The hero's BE: equipped armour less Rüstungsgewöhnung, plus Last/Sonstiges; never below 0. */
  get behinderung(): number {
    return heroEncumbrance(
      familiarArmorEncumbrance(this.armorBehinderung, this.armorFamiliarity),
      this.behinderungModifier,
    )
  }

  /**
   * How much the current BE hinders a talent (its eBE): a check penalty, or
   * for weapon skills a deduction from AT/PA or FK. Null when it depends on
   * the situation, so the master decides.
   */
  encumbranceOf(skill: Skill): number | null {
    return effectiveEncumbrance(skill.encumbrance, this.behinderung)
  }

  /** eBE of a weapon skill; situational counts as none. */
  private weaponEncumbrance(skill: Skill): number {
    return this.encumbranceOf(skill) ?? 0
  }

  /** What the eBE of a melee skill takes off its AT and its PA. */
  meleeEncumbranceOf(skill: Skill): { attack: number; parade: number } {
    return splitMeleeEncumbrance(this.weaponEncumbrance(skill))
  }

  /** BE deductions already contained in currentAttack/currentParade/currentLongRangeValue. */
  get currentAttackEncumbrance(): number {
    return this.currentWeaponSkillIsMelee() ? this.meleeEncumbranceOf(this._currentWeapon.skill).attack : 0
  }

  get currentParadeEncumbrance(): number {
    return this.currentWeaponSkillIsMelee() ? this.meleeEncumbranceOf(this._currentWeapon.skill).parade : 0
  }

  get currentLongRangeEncumbrance(): number {
    return this.currentWeaponSkillIsLongRange() ? this.weaponEncumbrance(this._currentWeapon.skill) : 0
  }

  /** +4 from Kampfreflexe at the current BE; 0 without the SF or above BE 4. */
  get combatReflexesBonus(): number {
    return combatReflexesBonus(this.specialAbilities, this.behinderung)
  }

  /** The hero has Kampfreflexe, but it rests at the current BE (above 4). */
  get combatReflexesResting(): boolean {
    return hasCombatReflexes(this.specialAbilities) && this.combatReflexesBonus === 0
  }

  /** INI basis less the full BE (not eBE), plus Kampfreflexe, as rolled at the start of a fight. */
  get combatInitiativeBasis(): number {
    return this.initiative - this.behinderung + this.combatReflexesBonus
  }

  /**
   * Ausweichen and Gezieltes Ausweichen with one opponent: PA-Basis –2 (–4)
   * – BE + Ausweichen I/II/III + Akrobatik. Computed on read, so it follows
   * armour, load, SFs and the Akrobatik TaW.
   */
  get dodge(): DodgeValues {
    const acrobatics = this.skills?.find(skill => skill.getSkill().name === 'Akrobatik')
    return dodgeValues({
      paradeBasis: this.parade_basis,
      be: this.behinderung,
      abilities: this.specialAbilities,
      acrobaticsValue: acrobatics?.value ?? 0,
    })
  }

  /** How the Ausweichen value comes about, for a tooltip. */
  get dodgeExplanation(): string {
    const { levelBonus, acrobaticsBonus } = this.dodge
    const parts = [`PA-Basis ${this.parade_basis}`, '−2 (gezielt −4)', `− BE ${this.behinderung}`]
    if (levelBonus > 0) parts.push(`+${levelBonus} SF Ausweichen`)
    if (acrobaticsBonus > 0) parts.push(`+${acrobaticsBonus} Akrobatik`)
    return `${parts.join(' ')}. Je weiterer Gegner −2, ab 4 Gegnern (umstellt) kein Ausweichen.`
  }

  /** AT/PA bonus of Hammerfaust or Unauer Schule for this talent (Raufen, Ringen). */
  unarmedTechniqueBonusOf(skill: Skill): number {
    return unarmedTechniqueBonus(this.specialAbilities, skill.id)
  }

  /** "Hammerfaust" or "Unauer Schule" if one improves this talent, else null. */
  unarmedTechniqueNameOf(skill: Skill): string | null {
    const technique = this.specialAbilities.find(sf => sf.effect === 'unarmed_technique' && sf.effectSkillId === skill.id)
    return technique ? technique.name.replace(/^Waffenlose Kampftechnik:\s*/, '') : null
  }

  /**
   * What the SFs add to the current weapon's AT and PA (or FK), as shown
   * beside the values, e.g. "+1 Waffenspez." or "+1 Hammerfaust"; empty without.
   */
  get currentWeaponSfNote(): string {
    if (!this._currentWeapon?.skill) return ''
    const notes: string[] = []
    const specialization = this.currentWeaponSpecializationBonus
    if (specialization > 0) notes.push(`+${specialization} Waffenspez.`)
    const technique = this.unarmedTechniqueNameOf(this._currentWeapon.skill)
    if (technique && this.currentWeaponSkillIsMelee()) notes.push(`+${this.unarmedTechniqueBonusOf(this._currentWeapon.skill)} ${technique}`)
    return notes.join(', ')
  }

  /** The hero's special fields for a talent, e.g. ["Tauchen"]. */
  talentSpecializationsOf(skill: Skill): string[] {
    return talentSpecializations(this.specialAbilities, skill.id)
  }

  /** AT/PA (melee) or FK (ranged) bonus of a Waffenspezialisierung in the current weapon. */
  get currentWeaponSpecializationBonus(): number {
    if (!this._currentWeapon || !isSpecializedIn(this.specialAbilities, Number(this._currentWeapon.id))) return 0
    if (this.currentWeaponSkillIsLongRange()) return WEAPON_SPECIALIZATION_RANGED_BONUS
    return this.currentWeaponSkillIsMelee() ? WEAPON_SPECIALIZATION_MELEE_BONUS : 0
  }

  // Derived (not persisted): total weight the hero is carrying across weapons,
  // armor, and miscellaneous inventory. Inventory items have a per-unit weight,
  // so multiply by their amount.
  get totalInventoryWeight(): number {
    const weaponWeight = (this.weapons ?? []).reduce((sum, w) => sum + (Number(w.weight) || 0), 0);
    const armorWeight = (this.armor ?? []).reduce((sum, a) => sum + (Number(a.weight) || 0), 0);
    const itemWeight = (this.inventory ?? []).reduce(
      (sum, item) => sum + (Number(item.weight) || 0) * (Number(item.amount) || 0),
      0
    );
    return weaponWeight + armorWeight + itemWeight;
  }

  // Derived (not persisted): like totalInventoryWeight, but weapons, armor,
  // and inventory items marked as stashed (isCarried === false) are excluded -
  // only weight the hero actually has on them.
  get carriedWeight(): number {
    const weaponWeight = (this.weapons ?? []).reduce(
      (sum, w) => sum + (w.isCarried ? Number(w.weight) || 0 : 0),
      0
    );
    const armorWeight = (this.armor ?? []).reduce(
      (sum, a) => sum + (a.isCarried ? Number(a.weight) || 0 : 0),
      0
    );
    const itemWeight = (this.inventory ?? []).reduce(
      (sum, item) => sum + (item.isCarried ? (Number(item.weight) || 0) * (Number(item.amount) || 0) : 0),
      0
    );
    return weaponWeight + armorWeight + itemWeight;
  }

  // Item weights are stored in Unzen (1 Stein = 40 Unzen).
  get carriedWeightInStein(): number {
    return Hero.unzenToStein(this.carriedWeight);
  }

  get totalInventoryWeightInStein(): number {
    return Hero.unzenToStein(this.totalInventoryWeight);
  }

  private static unzenToStein(unzen: number): number {
    return Math.round((unzen / 40) * 100) / 100;
  }

  // House rule: a hero can carry up to KK Stein.
  get tragkraft(): number {
    return this.getAttribute('KK')?.value ?? 0;
  }

  get isOverloaded(): boolean {
    return this.carriedWeightInStein > this.tragkraft;
  }

  equipArmorById(armorId: string, isEquipped: boolean): void {
    this.getArmorById(armorId).isEquipped = isEquipped
  }

  updateArmorCarriedById(armorId: string, isCarried: boolean): void {
    this.getArmorById(armorId).isCarried = isCarried
  }

  getWeaponById(weaponId: string): Weapon {
    return this.weapons.find(weapon => {
      return weapon.id === weaponId;
    })
  }

  updateWeaponCarriedById(weaponId: string, isCarried: boolean): void {
    this.getWeaponById(weaponId).isCarried = isCarried
  }

  addWeapon(weapon: Weapon): void {
    this.weapons.push(weapon)
  }

  deleteWeaponById(weaponId: string): void {
    const weaponIndex = this.weapons.findIndex(weapon => {
      return weapon.id === weaponId;
    })
    this.weapons.splice(weaponIndex, 1)
    // As on the server: SFs on this weapon stay, without it.
    this.specialAbilities = this.specialAbilities.map(sf =>
      sf.weaponId !== null && sf.weaponId == Number(weaponId)
        ? { ...sf, weaponId: null, parameterLabel: null, parameterMissing: true }
        : sf)
  }

  /** Adds or replaces (same assignment id) one of the hero's SFs. */
  putSpecialAbility(specialAbility: HeroSpecialAbilityDto): void {
    this.specialAbilities = sortSpecialAbilities([
      ...this.specialAbilities.filter(sf => sf.id !== specialAbility.id),
      specialAbility,
    ])
  }

  removeSpecialAbilityById(assignmentId: number): void {
    this.specialAbilities = this.specialAbilities.filter(sf => sf.id !== assignmentId)
  }

  addInventoryItem(inventoryItem: InventoryItem): void {
    this.inventory.push(inventoryItem)
  }

  getInventoryItemById(inventoryItemId: number): InventoryItem {
    const inventoryIndex = this.inventory.findIndex(InventoryItem => {
      return InventoryItem.id === inventoryItemId;
    })
    return this.inventory[inventoryIndex];
  }

  deleteInventoryItemById(inventoryItemId: number): void {
    const inventoryIndex = this.inventory.findIndex(InventoryItem => {
      return InventoryItem.id === inventoryItemId;
    })
    this.inventory.splice(inventoryIndex, 1)
  }

  updateInventoryItemAmount(inventoryItemId: number, amount) {
    this.getInventoryItemById(inventoryItemId).amount = amount
  }

  updateInventoryItemCarried(inventoryItemId: number, isCarried: boolean) {
    this.getInventoryItemById(inventoryItemId).isCarried = isCarried
  }

  structureSpells(actualSpellsOfHero: Array<object>): void {
    const spellsPromise = Promise.all([
      this.spellService.getSpells(),
      this.spellService.getSpellGroups()
    ]).then(spellsAndSpellGroups => {

      this.spellGroups = new Array<ActualSpellGroup>();
      this.spells = new Array<ActualSpell>();

      const allSpells = spellsAndSpellGroups[0]
      const spellGroups = spellsAndSpellGroups[1]



      spellGroups.forEach(spellGroup => {
        this.spellGroups.push(new ActualSpellGroup(spellGroup, []));
      })

      allSpells.sort((spellA, spellB) => {
        if (spellA.name < spellB.name) { return -1; }
        if (spellA.name > spellB.name) { return 1; }
        return 0;
      })

      allSpells.forEach(spell => {
        const actualSpellDataObject = actualSpellsOfHero.find(actualSpellData => {
          return spell.id === actualSpellData['id']
        })
        const spellGroupOfSpell = this.spellGroups.find(spellGroup => {
          return spellGroup.getSpellGroup().id === spell.spellGroupId
        })
        const actualSpell = new ActualSpell(actualSpellDataObject, this, spell, spellGroupOfSpell.getSpellGroup())
        this.spells.push(actualSpell)
        spellGroupOfSpell.getSpells().push(actualSpell)
      });



    })
  }

  _getDistributionOfSkill(weaponSkill: Skill) {
    return this.weaponSkillDistributions.find(distribution => {
      return distribution.skillId == weaponSkill.id
    })
  }

  getAttribute(id: string) {
    return this.attributes.find(attribute => attribute.attribute.id === id)
  }

  get currentWeapon() {
    return this._currentWeapon
  }

  set currentWeapon(weapon: Weapon | null) {
    this._currentWeapon = weapon
    if (weapon && !weapon.skill) {
      console.warn('Weapon has no skill, so it has no AT/PA/FK. Weapon:', weapon);
    }
  }

  // AT, PA and FK of the current weapon are computed on every read, so they
  // follow changes to the armour, the BE adjustment and the skill values.
  // Includes a Waffenspezialisierung in the current weapon.
  get currentAttack(): number | undefined {
    if (!this.currentWeaponSkillIsMelee()) return undefined
    return this.getAttackOfWeaponSkill(this._currentWeapon.skill) + this.currentWeaponSpecializationBonus
  }

  get currentParade(): number | undefined {
    if (!this.currentWeaponSkillIsMelee()) return undefined
    return this.getParadeOfWeaponSkill(this._currentWeapon.skill) + this.currentWeaponSpecializationBonus
  }

  /** FK = FK basis + full TaW – full eBE (+2 with a Waffenspezialisierung in the weapon). */
  get currentLongRangeValue(): number | undefined {
    if (!this.currentWeaponSkillIsLongRange()) return undefined
    const skill = this._currentWeapon.skill
    const actualSkill = this.skills.find(s => s.getSkill().id === skill.id)
    return this.fernkampf_basis + (actualSkill?.value ?? 0) - this.weaponEncumbrance(skill)
      + this.currentWeaponSpecializationBonus
  }

  get attack(): number {
    return this.currentAttack
  }

  get parade(): number {
    return this.currentParade
  }

  currentWeaponSkillIsMelee(): boolean {
    return this._currentWeapon?.skill?.skillGroupId === 1;
  }

  currentWeaponSkillIsLongRange(): boolean {
    return this._currentWeapon?.skill?.skillGroupId === 8
  }

  get currentWeaponDamageText(): string {
    return this._currentWeapon ? this._currentWeapon.damageText : '0'
  }

  // Prefer the attribute objects: raising an attribute updates those in place.
  private attributeValue(id: 'MU' | 'IN' | 'CH' | 'KO' | 'KK'): number {
    const attribute = this.attributes && this.getAttribute(id)
    return attribute ? attribute.value : this[id]
  }

  get lifeBreakdown(): EnergyBreakdown {
    return lifeEnergy({
      KO: this.attributeValue('KO'),
      KK: this.attributeValue('KK'),
      modifier: this.lifeModifier,
      bought: this.lifeBought,
    })
  }

  get life(): number {
    return this.lifeBreakdown.max
  }

  get magicEnergyBreakdown(): EnergyBreakdown {
    return astralEnergy({
      MU: this.attributeValue('MU'),
      IN: this.attributeValue('IN'),
      CH: this.attributeValue('CH'),
      modifier: this.magicEnergyModifier,
      bought: this.magicEnergyBought,
      knowsMagic: !!this.knowsMagic,
    })
  }

  get magicEnergy(): number {
    return this.magicEnergyBreakdown.max
  }

  get currentLife(): number {
    return this.life - this.life_lost
  }

  get currentMagicEnergy(): number {
    return this.magicEnergy - this.magicEnergy_lost
  }

  /** AT of a melee skill: AT basis + AT share – half the eBE (the smaller half), + Hammerfaust/Unauer Schule. */
  getAttackOfWeaponSkill(weaponSkill: Skill): number {
    const skillDistribution = this._getDistributionOfSkill(weaponSkill)
    const share = skillDistribution ? skillDistribution.attack : 0
    return this.attack_basis + share - this.meleeEncumbranceOf(weaponSkill).attack
      + this.unarmedTechniqueBonusOf(weaponSkill)
  }

  get availablePoints(): number {
    return this.experience - this.experience_used;
  }

  /** PA of a melee skill: PA basis + PA share – half the eBE (the larger half), + Hammerfaust/Unauer Schule. */
  getParadeOfWeaponSkill(weaponSkill: Skill): number {
    const skillDistribution = this._getDistributionOfSkill(weaponSkill)
    const share = skillDistribution ? skillDistribution.parade : 0
    return this.parade_basis + share - this.meleeEncumbranceOf(weaponSkill).parade
      + this.unarmedTechniqueBonusOf(weaponSkill)
  }

  get fightTexts(): string[]{
    return this.currentWeapon ? [`${this.currentWeapon.name}`, `AT: ${this.currentAttack}, PA: ${this.currentParade}`, `TP: ${this.currentWeaponDamageText}`] : ['keine Waffe gesetzt', 'AT:', 'PA:']
  }
}
const SPECIAL_ABILITY_GROUP_ORDER = { allgemein: 0, kampf: 1, magie: 2 };

/** By group, then name, then parameter, as the server sorts them. */
function sortSpecialAbilities(list: HeroSpecialAbilityDto[]): HeroSpecialAbilityDto[] {
  return [...list].sort((a, b) =>
    SPECIAL_ABILITY_GROUP_ORDER[a.group] - SPECIAL_ABILITY_GROUP_ORDER[b.group] ||
    a.name.localeCompare(b.name, 'de') ||
    (a.parameterLabel ?? '').localeCompare(b.parameterLabel ?? '', 'de'))
}
