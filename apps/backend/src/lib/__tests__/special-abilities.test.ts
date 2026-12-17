import { describe, it, expect, beforeEach } from 'vitest';
import { getTestPrisma, clearTestData, seedTestData } from '../../../tests/helpers/testDb';
import {
  SpecialAbilityError,
  addSpecialAbility,
  clearSpecialAbilityReferences,
  removeSpecialAbility,
  setSpecialAbilityParameter,
} from '../special-abilities';

describe('Sonderfertigkeiten of a hero', () => {
  let heroId: number;
  let otherHeroId: number;
  let catalog: Record<'finte' | 'gewoehnung' | 'spezialisierung' | 'gelaende' | 'talentSpez', { id: number }>;
  let schwimmen: { id: number };

  beforeEach(async () => {
    const prisma = getTestPrisma();
    await clearTestData();
    const seeded = await seedTestData();
    heroId = seeded.testCharacter.id;
    const { id: _id, ...heroData } = seeded.testCharacter;
    otherHeroId = (await prisma.dsa_starter_character.create({ data: { ...heroData, name: 'Other Hero' } })).id;

    const sf = (data: { name: string; group?: string; parameter_kind?: string; parameter_hint?: string }) =>
      prisma.dsa_starter_specialability.create({
        data: { base_name: data.name, group: 'kampf', ...data },
      });
    catalog = {
      finte: await sf({ name: 'Finte' }),
      gewoehnung: await sf({ name: 'Rüstungsgewöhnung I', parameter_kind: 'armor' }),
      spezialisierung: await sf({ name: 'Waffenspezialisierung', parameter_kind: 'weapon' }),
      gelaende: await sf({ name: 'Geländekunde', group: 'allgemein', parameter_kind: 'text', parameter_hint: 'Gelände' }),
      talentSpez: await sf({ name: 'Talentspezialisierung', group: 'allgemein', parameter_kind: 'talent_text' }),
    };

    const group = await prisma.dsa_starter_skillgroup.create({
      data: { name: 'Körper', cost_per_increase: 4, title: 'Körperliche Talente' },
    });
    const type = await prisma.dsa_starter_skilltype.create({ data: { name: 'Körper', skill_group_id: group.id } });
    schwimmen = await prisma.dsa_starter_skill.create({
      data: { name: 'Schwimmen', type_id: type.id, dice1: 'GE', dice2: 'KO', dice3: 'KK', basis: true, weaponSkill: false },
    });
  });

  async function giveArmour(characterId: number, name = 'Kettenhemd') {
    const prisma = getTestPrisma();
    const armour = await prisma.dsa_starter_armor.create({ data: { name, ruestungs_schutz: 4, behinderung: 3 } });
    await prisma.dsa_starter_characterhasarmor.create({
      data: { character_id: characterId, armor_id: armour.id, isEquipped: true, isCarried: true },
    });
    return armour;
  }

  async function giveWeapon(characterId: number) {
    const prisma = getTestPrisma();
    const weapon = await prisma.dsa_starter_weapon.create({
      data: { name: 'Schwert', skill_id: schwimmen.id, hit_dices: 1, hit_add_points: 4, hit_extra_from_kk: 14 },
    });
    await prisma.dsa_starter_characterhasweapon.create({ data: { character_id: characterId, weapon_id: weapon.id } });
    return weapon;
  }

  const rows = () => getTestPrisma().dsa_starter_characterhasspecialability.findMany({ where: { character_id: heroId } });

  it('records an SF without parameter', async () => {
    const recorded = await addSpecialAbility(getTestPrisma(), heroId, catalog.finte.id);

    expect(recorded).toMatchObject({ name: 'Finte', group: 'kampf', parameterLabel: null, parameterMissing: false });
    expect(await rows()).toHaveLength(1);
  });

  it('refuses the same SF twice', async () => {
    await addSpecialAbility(getTestPrisma(), heroId, catalog.finte.id);

    await expect(addSpecialAbility(getTestPrisma(), heroId, catalog.finte.id)).rejects.toThrow(
      new SpecialAbilityError('Der Held hat Finte bereits.')
    );
  });

  it('takes an SF with a parameter once per parameter', async () => {
    await addSpecialAbility(getTestPrisma(), heroId, catalog.gelaende.id, { text: ' Wald ' });
    await addSpecialAbility(getTestPrisma(), heroId, catalog.gelaende.id, { text: 'Gebirge' });

    await expect(addSpecialAbility(getTestPrisma(), heroId, catalog.gelaende.id, { text: 'Wald' })).rejects.toThrow(
      'Der Held hat Geländekunde bereits.'
    );
    expect((await rows()).map((r) => r.parameter_text).sort()).toEqual(['Gebirge', 'Wald']);
  });

  it('asks for the text the SF needs', async () => {
    await expect(addSpecialAbility(getTestPrisma(), heroId, catalog.gelaende.id, { text: '  ' })).rejects.toThrow(
      'Geländekunde: Bitte Gelände angeben.'
    );
    await expect(
      addSpecialAbility(getTestPrisma(), heroId, catalog.gelaende.id, { text: 'x'.repeat(61) })
    ).rejects.toThrow('höchstens 60 Zeichen');
  });

  it('records a talent specialisation with talent and text', async () => {
    const recorded = await addSpecialAbility(getTestPrisma(), heroId, catalog.talentSpez.id, {
      skillId: schwimmen.id,
      text: 'Tauchen',
    });

    expect(recorded).toMatchObject({ skillId: schwimmen.id, parameterText: 'Tauchen', parameterLabel: 'Schwimmen: Tauchen' });
    await expect(
      addSpecialAbility(getTestPrisma(), heroId, catalog.talentSpez.id, { text: 'Tauchen' })
    ).rejects.toThrow('Talentspezialisierung: Bitte ein Talent wählen.');
  });

  it("ties Rüstungsgewöhnung I to one of the hero's own armour pieces", async () => {
    const own = await giveArmour(heroId);
    const othersArmour = await giveArmour(otherHeroId, 'Fremde Rüstung');

    const recorded = await addSpecialAbility(getTestPrisma(), heroId, catalog.gewoehnung.id, { armorId: own.id });

    expect(recorded).toMatchObject({ armorId: own.id, parameterLabel: 'Kettenhemd' });
    await expect(
      addSpecialAbility(getTestPrisma(), heroId, catalog.gewoehnung.id, { armorId: othersArmour.id })
    ).rejects.toThrow('Rüstungsgewöhnung I: Bitte ein Rüstungsstück des Helden wählen.');
  });

  it("keeps the SF without its weapon when the hero loses the weapon, and lets it point at another", async () => {
    const prisma = getTestPrisma();
    const old = await giveWeapon(heroId);
    const recorded = await addSpecialAbility(prisma, heroId, catalog.spezialisierung.id, { weaponId: old.id });

    expect(await clearSpecialAbilityReferences(prisma, heroId, { weaponId: old.id })).toBe(1);
    const [row] = await rows();
    expect(row).toMatchObject({ id: recorded.id, weapon_id: null });

    const replacement = await giveWeapon(heroId);
    const changed = await setSpecialAbilityParameter(prisma, heroId, recorded.id, { weaponId: replacement.id });
    expect(changed).toMatchObject({ weaponId: replacement.id, parameterMissing: false });
  });

  it("leaves other heroes' SFs alone when clearing references", async () => {
    const prisma = getTestPrisma();
    const armour = await giveArmour(heroId);
    await prisma.dsa_starter_characterhasarmor.create({ data: { character_id: otherHeroId, armor_id: armour.id } });
    await addSpecialAbility(prisma, heroId, catalog.gewoehnung.id, { armorId: armour.id });
    await addSpecialAbility(prisma, otherHeroId, catalog.gewoehnung.id, { armorId: armour.id });

    await clearSpecialAbilityReferences(prisma, heroId, { armorId: armour.id });

    const other = await prisma.dsa_starter_characterhasspecialability.findFirst({ where: { character_id: otherHeroId } });
    expect(other?.armor_id).toBe(armour.id);
  });

  it('reports a missing parameter after the armour piece is gone', async () => {
    const prisma = getTestPrisma();
    const armour = await giveArmour(heroId);
    const recorded = await addSpecialAbility(prisma, heroId, catalog.gewoehnung.id, { armorId: armour.id });
    await clearSpecialAbilityReferences(prisma, heroId, { armorId: armour.id });

    const again = await giveArmour(heroId, 'Lederzeug');
    await expect(setSpecialAbilityParameter(prisma, heroId, recorded.id, {})).rejects.toThrow(
      'Bitte ein Rüstungsstück des Helden wählen.'
    );
    expect(await setSpecialAbilityParameter(prisma, heroId, recorded.id, { armorId: again.id })).toMatchObject({
      parameterLabel: 'Lederzeug',
    });
  });

  it("removes only the hero's own SF", async () => {
    const prisma = getTestPrisma();
    const recorded = await addSpecialAbility(prisma, heroId, catalog.finte.id);

    await expect(removeSpecialAbility(prisma, otherHeroId, recorded.id)).rejects.toThrow(
      'Diese Sonderfertigkeit hat der Held nicht.'
    );
    await removeSpecialAbility(prisma, heroId, recorded.id);
    expect(await rows()).toHaveLength(0);
  });

  it('refuses unknown SFs and heroes', async () => {
    await expect(addSpecialAbility(getTestPrisma(), heroId, 999_999)).rejects.toThrow(
      'Diese Sonderfertigkeit gibt es nicht.'
    );
    await expect(addSpecialAbility(getTestPrisma(), 999_999, catalog.finte.id)).rejects.toThrow(
      'Diesen Helden gibt es nicht.'
    );
  });
});
