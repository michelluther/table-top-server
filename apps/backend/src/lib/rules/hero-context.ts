/**
 * Hero context for rules questions
 *
 * Reads a hero's current values from the character data and groups them as
 * labelled lines, so the model can compute with them and the panel can show
 * exactly which values were used.
 */

import type { RulesHeroDto } from '@dsa-monorepo/shared-types';
import type { PrismaClient } from '@/generated/prisma/client';
import { characterAstralEnergy, characterLife } from '@/lib/character-energies';

/**
 * Loads the hero's values, with all their talents and spells: the same values
 * whatever the question and the found sections, so answers don't depend on
 * which talent names happened to appear in the retrieved text.
 */
export type HeroContextLoader = (heroId: number) => Promise<RulesHeroDto | null>;

const round = (value: number) => Math.round(value);

function formatArmour(pieces: { name: string; ruestungs_schutz: number; behinderung: number }[]): string {
  if (pieces.length === 0) return 'keine angelegt';
  const rs = pieces.reduce((sum, p) => sum + p.ruestungs_schutz, 0);
  const be = pieces.reduce((sum, p) => sum + p.behinderung, 0);
  return `RS ${rs}, BE ${be} (${pieces.map((p) => p.name).join(', ')})`;
}

export function createHeroContextLoader(prisma: PrismaClient): HeroContextLoader {
  return async (heroId) => {
    const hero = await prisma.dsa_starter_character.findUnique({
      where: { id: heroId },
      include: {
        dsa_starter_characterhasarmor: { where: { isEquipped: true }, include: { dsa_starter_armor: true } },
        dsa_starter_actualskill: { include: { dsa_starter_skill: true } },
        dsa_starter_actualspellskill: { include: { dsa_starter_spell: true } },
        dsa_starter_herotype: true,
      },
    });
    if (!hero) return null;

    const { MU, KL, IN, CH, FF, GE, KO, KK } = hero;
    const life = characterLife(hero);
    const armour = hero.dsa_starter_characterhasarmor.map((a) => a.dsa_starter_armor);
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'de');
    const talents = hero.dsa_starter_actualskill
      .map(({ value, dsa_starter_skill: t }) => ({ name: t.name, text: `${t.name} ${value} (${t.dice1}/${t.dice2}/${t.dice3})` }))
      .sort(byName)
      .map((t) => t.text);
    const knowsMagic = hero.dsa_starter_herotype.knowsMagic;
    const astral = characterAstralEnergy(hero, knowsMagic);
    const spells = hero.dsa_starter_actualspellskill
      .map(({ value, dsa_starter_spell: s }) => ({ name: s.name, text: `${s.name} ${value} (${s.dice1}/${s.dice2}/${s.dice3})` }))
      .sort(byName)
      .map((s) => s.text);

    return {
      id: hero.id,
      name: hero.name,
      values: [
        {
          label: 'Eigenschaften',
          value: `MU ${MU}, KL ${KL}, IN ${IN}, CH ${CH}, FF ${FF}, GE ${GE}, KO ${KO}, KK ${KK}`,
        },
        {
          label: 'Basiswerte',
          value: [
            `AT-Basis ${round((MU + GE + KK) / 5)}`,
            `PA-Basis ${round((IN + GE + KK) / 5)}`,
            `INI-Basis ${round((MU + MU + IN + GE) / 5)}`,
            `FK-Basis ${round((IN + FF + KK) / 5)}`,
            `MR ${round((MU + KL + KO) / 5)}`,
          ].join(', '),
        },
        { label: 'Lebensenergie', value: `${life.max - hero.life_lost} von ${life.max}` },
        ...(knowsMagic
          ? [{ label: 'Astralenergie', value: `${astral.max - hero.magic_energy_lost} von ${astral.max}` }]
          : []),
        { label: 'Rüstung', value: formatArmour(armour) },
        ...(talents.length > 0 ? [{ label: 'Talente', value: talents.join(', ') }] : []),
        ...(spells.length > 0 ? [{ label: 'Zauber', value: spells.join(', ') }] : []),
        // Not stored in the character data yet (#59); said explicitly so the model asks instead of assuming.
        { label: 'Nicht erfasst', value: 'Sonderfertigkeiten, Wunden' },
      ],
    };
  };
}
