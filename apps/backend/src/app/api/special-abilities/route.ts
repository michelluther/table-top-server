/**
 * Special Abilities API Route
 *
 * GET /api/special-abilities - The catalog of Sonderfertigkeiten with their
 * checkable prerequisites, ordered by group and name.
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { prisma } from '@/lib/prisma';
import { mapSpecialAbilityToDto } from '@/lib/special-abilities';

export const GET = withAuth(async (_request: NextRequest) => {
  try {
    const abilities = await prisma.dsa_starter_specialability.findMany({
      include: { requirements: true },
      orderBy: [{ group: 'asc' }, { name: 'asc' }],
    });
    return NextResponse.json(abilities.map(mapSpecialAbilityToDto));
  } catch (error) {
    console.error('[API] Error fetching special abilities:', error);
    return NextResponse.json({ error: 'Failed to fetch special abilities' }, { status: 500 });
  }
});
