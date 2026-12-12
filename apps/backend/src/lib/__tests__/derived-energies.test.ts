import { describe, it, expect } from 'vitest';
import { lifeEnergy, astralEnergy } from '@dsa-monorepo/constants';

describe('lifeEnergy (DSA 4.1 LE)', () => {
  it('derives the basis from (KO + KO + KK) / 2 and adds modifier and bought points', () => {
    expect(lifeEnergy({ KO: 16, KK: 18, modifier: 11, bought: 4 })).toEqual({
      basis: 25,
      modifier: 11,
      bought: 4,
      boughtMax: 8,
      max: 40,
    });
  });

  it('rounds a half basis up', () => {
    // (15 + 15 + 15) / 2 = 22.5
    expect(lifeEnergy({ KO: 15, KK: 15, modifier: 0, bought: 0 }).basis).toBe(23);
  });

  it('follows a KO increase without touching modifier or bought points', () => {
    const before = lifeEnergy({ KO: 14, KK: 15, modifier: 10, bought: 5 });
    const after = lifeEnergy({ KO: 15, KK: 15, modifier: 10, bought: 5 });
    expect(after.max - before.max).toBe(after.basis - before.basis);
    expect(after.max).toBe(38);
  });

  it('caps bought points at KO / 2, rounded', () => {
    expect(lifeEnergy({ KO: 13, KK: 14, modifier: 0, bought: 0 }).boughtMax).toBe(7);
    expect(lifeEnergy({ KO: 14, KK: 10, modifier: 0, bought: 0 }).boughtMax).toBe(7);
  });

  it('allows a negative modifier (Niedrige Lebenskraft)', () => {
    expect(lifeEnergy({ KO: 12, KK: 12, modifier: -2, bought: 0 }).max).toBe(16);
  });
});

describe('astralEnergy (DSA 4.1 AE)', () => {
  it('derives the basis from (MU + IN + CH) / 2 for casters and caps bought points at CH', () => {
    expect(
      astralEnergy({ MU: 15, IN: 15, CH: 15, modifier: 12, bought: 10, knowsMagic: true })
    ).toEqual({
      basis: 23,
      modifier: 12,
      bought: 10,
      boughtMax: 15,
      max: 45,
    });
  });

  it('is zero for characters that do not know magic', () => {
    expect(
      astralEnergy({ MU: 15, IN: 14, CH: 13, modifier: 12, bought: 3, knowsMagic: false })
    ).toEqual({ basis: 0, modifier: 0, bought: 0, boughtMax: 0, max: 0 });
  });
});
