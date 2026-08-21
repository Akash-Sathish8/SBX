// Expert experience-rankings shared types + helpers. The rows live in the D1
// `experiences` table (seeded by scripts/seed-experiences.mjs from the CSV-built
// experiences.json); this lib is where venue/team pages, the home page, and
// rankings all consume one definition.
import type { Venue } from './espn';

// Expert-rated US experience (one row of the `experiences` table), re-exported
// so web and the API can't drift.
export type { Experience } from '@sbx/api';

// Best-effort: attach a venue photo to team-based experiences (e.g. "Chicago
// Cubs" → Wrigley) by matching the experience name to a venue's team. Events
// (Kentucky Derby, Indy 500) won't match and stay image-less — real or nothing.
export function expImage(name: string, venues: Venue[]): string | undefined {
  const n = name.toLowerCase();
  for (const ven of venues) {
    if (!ven.image) continue;
    for (const t of ven.teams || []) {
      const dn = (t.displayName || '').toLowerCase();
      if (dn.length > 5 && n.includes(dn)) return ven.image;
    }
  }
  return undefined;
}
