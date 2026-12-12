/**
 * Buying LE/AE with AP (Zukauf, DSA 4.1 Basisregelwerk S. 198ff.).
 *
 * The server prices the point itself from the SKT (dsa_starter_ascensions) and
 * enforces the cap (KO/2 for LE, CH for AE) and the hero's remaining AP.
 */

import type { PrismaClient } from '@/generated/prisma';
import {
  ENERGY_PURCHASE_COLUMN,
  nextEnergyPurchaseRow,
  type EnergyKind,
} from '@dsa-monorepo/constants';
import { characterLife, characterAstralEnergy } from './character-energies';

export type BuyEnergyResult = {
  heroId: number;
  energy: EnergyKind;
  /** Bought points after the purchase */
  bought: number;
  price: number;
  /** experience_used after the purchase */
  experienceUsed: number;
};

export async function buyEnergy(
  prisma: PrismaClient,
  heroId: number,
  energy: EnergyKind
): Promise<BuyEnergyResult> {
  if (energy !== 'life' && energy !== 'astral') {
    throw new Error(`Unknown energy: ${String(energy)}`);
  }

  const character = await prisma.dsa_starter_character.findUniqueOrThrow({
    where: { id: heroId },
    include: { dsa_starter_herotype: true },
  });

  let breakdown;
  if (energy === 'life') {
    breakdown = characterLife(character);
    if (breakdown.bought >= breakdown.boughtMax) {
      throw new Error(`LE already bought up to the cap of KO/2 = ${breakdown.boughtMax}`);
    }
  } else {
    if (!character.dsa_starter_herotype.knowsMagic) {
      throw new Error('Only characters that know magic can buy AE');
    }
    breakdown = characterAstralEnergy(character, true);
    if (breakdown.bought >= breakdown.boughtMax) {
      throw new Error(`AE already bought up to the cap of CH = ${breakdown.boughtMax}`);
    }
  }

  const row = nextEnergyPurchaseRow(breakdown.bought);
  const pricing = await prisma.dsa_starter_ascensions.findFirst({ where: { level: row } });
  if (!pricing) {
    throw new Error(`No SKT row for value ${row}`);
  }
  const price = ENERGY_PURCHASE_COLUMN[energy] === 'H' ? pricing.cost_h : pricing.cost_g;

  const availablePoints = character.experience - character.experience_used;
  if (availablePoints < price) {
    throw new Error(`Not enough AP: ${price} needed, ${availablePoints} available`);
  }

  const boughtColumn = energy === 'life' ? 'life_bought' : 'magic_energy_bought';
  // Only applies if nothing changed since the read, so two clicks can't both buy
  // the same point or overspend AP.
  const { count } = await prisma.dsa_starter_character.updateMany({
    where: {
      id: heroId,
      [boughtColumn]: breakdown.bought,
      experience_used: character.experience_used,
    },
    data: {
      [boughtColumn]: { increment: 1 },
      experience_used: { increment: price },
    },
  });
  if (count !== 1) {
    throw new Error('The character changed in the meantime, please try again');
  }

  return {
    heroId,
    energy,
    bought: breakdown.bought + 1,
    price,
    experienceUsed: character.experience_used + price,
  };
}
