import { useMemo } from 'react';
import type { Venue } from '@/api/types';

// A saved ranking keeps the two clubs' LOGOS but not their colours: `UserRanking`
// has no colour columns, and rank.tsx drops `game.away.color` / `game.home.color`
// when it builds the row. The ballot share card needs both, so they are resolved
// at render instead — from the venues list, whose tenant rows DO carry `color`.
//
// The join key is the logo URL rather than the team name: names on a ranking are
// `location || displayName` ("New York"), which collides across clubs in the same
// city, whereas an ESPN logo path ends in the team's own abbreviation and matches
// exactly. Every club that can appear as an away side is some venue's home tenant,
// so building the map from venues covers both sides of a matchup.

/** `…/i/teamlogos/mlb/500/nyy.png` -> `mlb/500/nyy.png`. Null when unmatched. */
export function logoKey(url?: string | null): string | null {
  if (!url) return null;
  const m = url.match(/\/teamlogos\/([^?#]+)/i);
  return m ? m[1].toLowerCase() : null;
}

export type TeamColors = Map<string, string>;

export function buildTeamColors(venues: Venue[] | undefined): TeamColors {
  const map: TeamColors = new Map();
  for (const v of venues ?? []) {
    for (const t of v.teams ?? []) {
      const k = logoKey(t.logo);
      if (k && t.color) map.set(k, t.color);
    }
  }
  return map;
}

export function useTeamColors(venues: Venue[] | undefined): TeamColors {
  return useMemo(() => buildTeamColors(venues), [venues]);
}

/** Look up a club's colour by its logo, falling back to the card's ink. */
export function colorFor(map: TeamColors, logo: string | undefined, fallback: string): string {
  return map.get(logoKey(logo) ?? '') ?? fallback;
}
